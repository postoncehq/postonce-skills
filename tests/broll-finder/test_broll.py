"""End-to-end test on synthetic clips. Run: python3 tests/broll-finder/test_broll.py"""
import csv
import hashlib
import json
import os
import re
import shutil
import signal
import subprocess
import sys
import tempfile
import time
import unittest
import urllib.error
import urllib.request
from concurrent.futures import ThreadPoolExecutor

HERE = os.path.dirname(os.path.abspath(__file__))
SCRIPT = os.path.join(HERE, "..", "..", "skills", "broll-finder", "scripts", "broll.py")
sys.dont_write_bytecode = True
sys.path.insert(0, HERE)
sys.path.insert(0, os.path.dirname(SCRIPT))
import make_clips  # noqa: E402


def sums(root):
    out = {}
    for d, _, names in os.walk(root):
        for n in names:
            p = os.path.join(d, n)
            with open(p, "rb") as f:
                out[os.path.relpath(p, root)] = (hashlib.sha256(f.read()).hexdigest(), os.stat(p).st_mtime_ns)
    return out


def info(path):
    return json.loads(subprocess.check_output(["ffprobe", "-v", "error", "-show_streams", "-show_format", "-of", "json", path]))


def grey(path, t, crop, n):
    vf = f"crop={crop},scale={n}:1:flags=area"
    return list(subprocess.check_output(["ffmpeg", "-v", "error", "-ss", str(t), "-i", path, "-frames:v", "1", "-vf", vf,
                                         "-f", "rawvideo", "-pix_fmt", "gray", "-"]))


def rgb(path, crop):
    return list(subprocess.check_output(["ffmpeg", "-v", "error", "-i", path, "-frames:v", "1", "-vf",
                                         f"crop={crop},scale=1:1:flags=area", "-f", "rawvideo", "-pix_fmt", "rgb24", "-"]))


class Base(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.tmp = tempfile.mkdtemp(prefix="broll test's ")  # a space and a quote, as real folders have
        cls.src = os.path.join(cls.tmp, "my footage")
        shutil.copytree(FOOTAGE, cls.src)

    @classmethod
    def tearDownClass(cls):
        shutil.rmtree(cls.tmp)

    def setUp(self):
        self.home = tempfile.mkdtemp(dir=self.tmp)
        self.before = sums(self.src)

    def tearDown(self):
        self.assertEqual(self.before, sums(self.src), "an original changed")

    def cmd(self, *a):
        return [sys.executable, "-B", SCRIPT, "--home", self.home, *map(str, a)]

    def b(self, *a, ok=True, data=None):
        p = subprocess.run(self.cmd(*a), capture_output=True, text=True, input=data)
        self.assertEqual(p.returncode == 0, ok, p.stdout + p.stderr)
        self.assertNotIn("Traceback", p.stderr)
        return p.stdout + p.stderr

    def files(self):
        rows = [x.split("\t") for x in self.b("list", "--names").splitlines()]
        return {x[5]: dict(id=x[0], status=x[1], why=x[2], date=x[3]) for x in rows}

    def ready(self, *scan):
        self.b("scan", self.src, *scan)
        self.b("stills")
        self.b("consent", "--agreed")
        self.sheets()
        return self.files()

    def sheets(self, *flags, private=()):
        """Blurred sheets, cleared, then the clear ones."""
        out = self.b("sheets", *flags)
        blur = sorted(set(re.findall(r"blur-\d+", out)))
        if blur:
            self.b("screen", *blur, *(["--private", *private] if private else []))
            out = self.b("sheets", *flags)
        return out

    def moment(self, f, a=.5, z=2.5, what="A thing happens", **more):
        return {"id": f["id"], "from": a, "to": z, "what": what, "bucket": "Tests", "emotion": "calm",
                "feelings": ["neutral"], "good_for": ["testing a line"], **more}

    def save(self, *moments, ok=True):
        return self.b("moments", "-", ok=ok, data=json.dumps({"sheets": [], "moments": moments}))

    def keep(self, n):
        with open(os.path.join(self.home, "choices.json"), "w") as f:
            json.dump({f"m{i}": {"keep": True, "at": str(i)} for i in range(1, n + 1)}, f)

    def catalog(self, lib=None):
        with open(os.path.join(lib or os.path.join(self.home, "library"), "catalog.json"), encoding="utf-8") as f:
            return json.load(f)["clips"]


class Sorting(Base):
    def test_what_is_left_out(self):
        f = self.ready("--exclude", "family", "--exclude", "whatsapp", "--photos")
        j = os.path.join
        why = {n: x["why"] for n, x in f.items() if x["status"] == "skipped"}
        self.assertEqual(why, {
            "dark.mp4": "too dark", "blurry.mp4": "too blurry", "short.mp4": "too short", "broken.mp4": "unreadable",
            "Screen Recording 2024-01-02.mp4": "screen capture", "my passport.mp4": "private name",
            j("Family", "home.mp4"): "excluded", j("chats", "VID-20240505-WA0001.mp4"): "excluded",
            j("trip", "tall move.mp4"): "duplicate file", "smaller copy.mp4": "looks the same as another"})
        self.assertEqual(f["photo.jpg"]["status"], "ready", "photos wait for the private check")
        self.assertEqual(f["photo.jpg"]["date"], "2023-05-06")
        self.assertNotIn("passport", self.b("list"))

    def test_consent_and_late_exclusion(self):
        self.b("scan", self.src)
        self.b("stills")
        self.assertIn("has not agreed", self.b("sheets", ok=False))
        self.assertIn("has not agreed", self.b("strip", "v4", "--from", 0, "--to", 1, ok=False))
        self.b("consent", "--agreed")
        self.sheets()
        n = len(os.listdir(os.path.join(self.home, "sheets")))
        self.b("exclude", "--exclude", "trip")
        self.assertLess(len(os.listdir(os.path.join(self.home, "sheets"))), n, "sheets with that file must go")
        self.b("stills")
        self.sheets()
        f = self.files()
        self.assertTrue(all(x["why"] for n, x in f.items() if n.startswith("trip")))

    def test_long_videos_and_counts(self):
        import broll
        for dur in (4, 70, 600, 3600):
            t = broll.sample_times(dur, 2)
            self.assertLessEqual(max(b - a for a, b in zip(t, t[1:])), 5.01, "no gap over 5 s in a long video")
            self.assertTrue(t[0] < 3 and t[-1] > dur - 3)
        still = bytes(132 * 234 * 3)
        far = bytearray(still)
        for y in range(100, 112):  # somebody small and far away
            far[(y * 132 + 60) * 3:(y * 132 + 66) * 3] = b"\xff" * 18
        self.assertTrue(broll.changed(bytes(far), still))
        self.assertFalse(broll.changed(still, still))
        out = self.b("scan", self.src)
        self.assertRegex(out, r"6 videos, 0 photos  trip")
        self.assertIn("Photos are not included", out)

    def test_dates(self):
        self.b("scan", self.src, "--after", "2024-01-01", "--exclude-dates", "2024-06-01")
        f = self.files()
        self.assertEqual(f["copy.mp4"]["status"], "new")
        self.assertEqual(f[os.path.join("trip", "hlg.mov")]["why"], "excluded")
        self.assertEqual(f["dark.mp4"]["why"], "no reliable date")

    def test_used_elsewhere_and_dates_in_names(self):
        cat = os.path.join(self.home, "their catalog.json")
        with open(cat, "w") as fh:
            json.dump({"clips": [{"file": "x/nice.mp4", "from_video": "Trip/HLG.mov"}, {"file": "y.mp4", "src": ["fireworks.mp4"]}]}, fh)
        self.b("scan", self.src)
        self.assertIn("Left out 2 files now", self.b("used", cat))
        self.b("scan", self.src)
        f = self.files()
        self.assertEqual({n for n, x in f.items() if x["why"] == "already in a library"},
                         {os.path.join("trip", n) for n in ("hlg.mov", "fireworks.mp4")})
        self.assertIn("No video or photo names", self.b("used", self.src + "/trip", ok=False))
        self.b("restore", f[os.path.join("trip", "hlg.mov")]["id"])
        self.b("scan", self.src)
        self.assertEqual(self.files()[os.path.join("trip", "hlg.mov")]["why"], "restored")
        # Recorded on the 14th by the clock here, the 15th in the name: leaving out either day leaves out the file.
        import broll
        row = dict(date="2024-03-14", date_from="recorded", rel="2024-03-15_app.mp4")
        for day, why in (("2024-03-14", "excluded"), ("2024-03-15", "excluded"), ("2024-03-16", None)):
            self.assertEqual(broll.date_block(row, {"after": None, "before": None, "skip": [[day, day]]}), why)

    def test_file_dates(self):
        import broll
        row = dict(date="2018-05-01", date_from="file", rel="Snapchat-123.jpg")
        rules = {"after": None, "before": "2018-12-31", "skip": []}
        self.assertEqual(broll.date_block(row, rules), "no reliable date")
        self.assertIsNone(broll.date_block(row, {**rules, "file_dates": True}))
        self.assertEqual(broll.date_block(row, {**rules, "before": "2017-12-31", "file_dates": True}), "outside dates")
        self.assertIsNone(broll.date_block(row, {"after": None, "before": None, "skip": [], "file_dates": True}))
        self.assertIn("--file-dates", self.b("scan", self.src, "--before", "2018-12-31"))

    def test_own_library_is_not_scanned(self):
        inside = os.path.join(self.src, "x")
        subprocess.run([sys.executable, "-B", SCRIPT, "--home", inside, "status"], check=True, capture_output=True)
        shutil.copy(os.path.join(self.src, "copy.mp4"), inside)
        try:
            self.b("scan", self.src)
            self.assertFalse([n for n in self.files() if n.startswith("x" + os.sep)])
        finally:
            shutil.rmtree(inside)


class Cutting(Base):
    def test_cut_and_find(self):
        f = self.ready()
        t = lambda n: f[os.path.join("trip", n)]
        self.save(self.moment(t("starts at 3.mp4"), 3, 6, "A block crosses", good_for=["something changed"]),
                  self.moment(t("phone rotated.mov"), what="Red on top"),
                  self.moment(t("hlg.mov"), what="HLG"), self.moment(t("pq.mov"), what="PQ"),
                  self.moment(f["copy.mp4"], what="=Bars/../move"), self.moment(f["copy.mp4"], 3, 5, "=Bars/../move"))
        self.keep(6)
        self.b("cut")
        lib = os.path.join(self.home, "library")
        c = {x["description"]: x for x in self.catalog()}
        self.assertEqual(len(self.catalog()), 6)
        self.assertEqual(len({x["file"] for x in self.catalog()}), 6)
        p = lambda d: os.path.join(lib, c[d]["file"])
        x = c["A block crosses"]
        self.assertEqual((x["source_from"], round(x["source_to"], 1)), (1.5, 7), "1.5 s spare each side, inside the video")
        self.assertEqual((x["moments"][0]["from"], x["moments"][0]["to"], x["kind"]), (1.5, 4.5, "broll"))
        block = lambda t: grey(p("A block crosses"), t, "40:40:40:300", 1)[0]
        self.assertTrue(block(1.3) < 240 < block(1.52), "moments.from must be where the movement starts")
        self.assertEqual((c["Red on top"]["width"], c["Red on top"]["height"]), (1080, 1920))
        r, g, b = rgb(p("Red on top"), "600:100:200:50")
        self.assertTrue(r > 200 and g < 40 and b < 40, (r, g, b))
        # Black stays black, HDR white lands near the top but is not clipped, and brightness always rises.
        for name, order in (("HLG", 1), ("PQ", -1)):
            v = grey(p(name), 1, "iw:200:0:20", 5)[::order]
            self.assertEqual(v, sorted(v), name)
            self.assertTrue(v[0] < 4 and 215 < v[3] < 245 and v[4] > 250, (name, v))
            s = next(s for s in info(p(name))["streams"] if s["codec_type"] == "video")
            self.assertEqual((s["color_transfer"], s["pix_fmt"]), ("bt709", "yuv420p"))
        q = info(p("=Bars/../move"))
        self.assertEqual([s["codec_type"] for s in q["streams"]], ["video"], "silent")
        self.assertFalse(re.search("location|creation", json.dumps(q["format"].get("tags", {}))), "no private details")
        with open(os.path.join(lib, "catalog.csv"), encoding="utf-8-sig") as fh:
            self.assertTrue(all(not x["description"].startswith("=") for x in csv.DictReader(fh)))
        self.assertIn("a-block-crosses", self.b("find", "everything changed", "--top", 1))
        self.assertIn("No clip shares a word", self.b("find", "zebra"))
        self.assertEqual(len(self.b("find", "zebra", "--all").splitlines()), 6)
        self.assertIn("Cut 0 new", self.b("cut"))
        self.b("not-for", x["file"], "nothing ever changes")
        self.assertIn("nothing ever changes", self.b("find", "something changed", "--top", 1))

    def test_options_and_photo(self):
        f = self.ready("--photos")
        self.sheets("--photos-unchecked")
        self.save(self.moment(f["copy.mp4"], 2, 4), {k: v for k, v in self.moment(f["photo.jpg"], what="Photo").items()
                                                    if k not in ("from", "to")},
                  self.moment(f[os.path.join("trip", "starts at 3.mp4")], 3, 5, "Wide"))
        self.keep(3)
        lib = os.path.join(self.tmp, "clips out")
        self.b("cut", "--library", lib, "--spare", 0, "--sound", "--vertical")
        c = {x["description"]: x for x in self.catalog(lib)}
        a = c["A thing happens"]
        self.assertEqual((a["source_from"], a["source_to"], a["moments"][0]["from"]), (2, 4, 0))
        self.assertEqual(len(info(os.path.join(lib, a["file"]))["streams"]), 2)
        self.assertEqual((c["Wide"]["width"], c["Wide"]["height"]), (1080, 1920))
        ph = c["Photo"]
        self.assertEqual((ph["width"], ph["height"]), (800, 600), "photo must be upright")
        self.assertEqual((ph["kind"], ph["media"], ph["moments"]), ("photo", "photo", []))
        r, g, b = rgb(os.path.join(lib, ph["file"]), "600:60:100:20")
        self.assertTrue(r > 200 and g < 60 and b < 60, (r, g, b))
        self.assertIn("already has other files", self.b("cut", "--library", self.src, ok=False))

    def test_proof_and_separate_libraries(self):
        f = self.ready("--screens")
        s = f["Screen Recording 2024-01-02.mp4"]
        self.assertEqual(s["status"], "sheet", "screens are included when asked for")
        self.save(self.moment(s, what="Sales page", proof=True, buckets=["Money"], library="My Shop"),
                  self.moment(f["copy.mp4"], what="Bars", library="Gym page"))
        self.keep(2)
        self.b("cut")
        root = os.path.join(self.home, "library")
        shop, gym = self.catalog(os.path.join(root, "my-shop")), self.catalog(os.path.join(root, "gym-page"))
        self.assertEqual([(c["kind"], c["buckets"]) for c in shop], [("proof", ["Tests", "Money"])])
        self.assertEqual([c["description"] for c in gym], ["Bars"])
        self.assertNotIn("Bars", self.b("find", "--all", "--library", "My Shop"))
        self.assertIn("gym-page, my-shop", self.b("find", "bars", ok=False))

    def test_bad_moments_save_nothing(self):
        f = self.ready()
        out = self.save(self.moment(f["copy.mp4"]), self.moment(f["copy.mp4"], 5, 99, bucket=""),
                        self.moment(f["dark.mp4"]), {"id": "v999"}, {"id": f["copy.mp4"]["id"]}, ok=False)
        self.assertIn("Nothing was saved", out)
        self.assertIn("0 found", self.b("status"))


class Private(Base):
    def test_blurred_first_and_same_evening(self):
        d = os.path.join(self.tmp, "nights")
        os.makedirs(d)
        for name, vf in (("20240301_220000", "negate"), ("20240302_013000", "hflip"), ("20240302_190000", "vflip")):
            make_clips.ff("-i", os.path.join(self.src, "trip", "starts at 3.mp4"), "-vf", vf, "-c:v", "libx264",
                          "-preset", "ultrafast", "-map_metadata", "-1", os.path.join(d, name + ".mp4"))
        self.b("scan", d)
        self.b("stills")
        self.b("consent", "--agreed")
        f = self.files()
        first = f["20240301_220000.mp4"]["id"]
        self.assertIn("blur-00001", self.b("sheets"))
        self.assertIn("not been cleared", self.b("strip", first, "--from", 0, "--to", 1, ok=False))
        self.save(self.moment(f["20240301_220000.mp4"]), ok=False)
        self.assertIn("not on the sheets", self.b("screen", "blur-00001", "--private", "v99", ok=False))
        out = self.b("screen", "blur-00001", "--private", first)
        self.assertIn("1 private files, 0 copies and 1 files", out)
        self.assertIn("Made 0 blurred sheets and 1 clear", self.b("sheets"))
        f = self.files()
        self.assertEqual([f[k + ".mp4"]["why"] or f[k + ".mp4"]["status"] for k in (
            "20240301_220000", "20240302_013000", "20240302_190000")],
            ["private", "same evening as a private clip", "sheet"])
        self.assertNotIn("20240301", "".join(x for x in self.b("list").splitlines() if "private\t" in x).replace("2024-", ""))
        # Copies that turn up later stay out: an exact one, a smaller one, and another clip from that night.
        src = os.path.join(d, "20240301_220000.mp4")
        shutil.copy(src, os.path.join(d, "exact.mp4"))
        make_clips.ff("-i", src, "-vf", "scale=640:-2", "-c:v", "libx264", "-preset", "ultrafast", os.path.join(d, "small.mp4"))
        make_clips.ff("-i", os.path.join(self.src, "copy.mp4"), "-map_metadata", "-1", "-c", "copy",
                      os.path.join(d, "20240301_233000.mp4"))
        self.b("scan", d)
        self.b("stills")
        f = self.files()
        self.assertEqual((f["exact.mp4"]["why"], f["small.mp4"]["why"], f["20240301_233000.mp4"]["why"]),
                         ("duplicate file", "private", "same evening as a private clip"))

    def test_leaving_out_while_blurred_sheets_wait(self):
        import sqlite3
        self.b("scan", self.src)
        self.b("stills")
        self.b("consent", "--agreed")
        self.b("sheets")
        f = self.files()
        tall, side, wide = f["copy.mp4"]["id"], f[os.path.join("trip", "phone rotated.mov")]["id"], f[os.path.join("trip", "hlg.mov")]["id"]

        def waiting():
            db = sqlite3.connect(os.path.join(self.home, "project.db"))
            out = {n: json.loads(i) for n, i in db.execute("select name, ids from sheets where reviewed=0")}
            db.close()
            return out

        was = waiting()
        name = next(n for n, ids in was.items() if int(tall[1:]) in ids)
        path = os.path.join(self.home, "sheets", name + ".jpg")
        size = lambda: info(path)["streams"][0]["width"]
        before = size()
        self.b("exclude", "--id", tall)
        self.assertEqual(waiting(), {**was, name: [i for i in was[name] if i != int(tall[1:])]}, "same sheets, one file less")
        self.assertLess(size(), before, "and its stills are gone from the picture")
        self.b("turn", side, "--by", 270)
        self.b("screen", *was, "--skip", wide)
        out = self.b("sheets")
        f = self.files()
        self.assertEqual(f[os.path.join("trip", "hlg.mov")]["why"], "not useful")
        self.assertIn("1 clear", out, "the turned file now shares a sheet with the wide ones")
        self.assertEqual(f[os.path.join("trip", "phone rotated.mov")]["status"], "sheet")
        strip = self.b("strip", side + ":0-1").strip()
        s = info(strip)["streams"][0]
        self.assertEqual((s["width"], s["height"]), (1320, 264), "three wide frames")
        # Red was at the top; a quarter turn to the left puts it on the left.
        r, g, b = rgb(strip, "20:150:10:60")
        self.assertTrue(r > 200 and g < 60 and b < 60, (r, g, b))
        self.save(self.moment(f[os.path.join("trip", "phone rotated.mov")], text=True))
        self.keep(1)
        self.b("cut")
        c = self.catalog()[0]
        self.assertEqual((c["width"], c["height"], c["text"]), (1920, 1080, True))
        self.assertIn("has words on the picture", self.b("find", "--all"))
        self.assertIn("No clip fits", self.b("find", "--all", "--no-text"))

    def test_scenes(self):
        import broll
        self.assertEqual(broll.scene_reason({"bedroom": .3, "people": .9}, 120), "maybe private: bedroom")
        self.assertEqual(broll.scene_reason({"people": .5}, 30), "maybe private: people in the dark")
        self.assertIsNone(broll.scene_reason({"people": .9, "kitchen": .8}, 120))
        # A blue mat can pass for a pool, and real swimwear can score as low: both stay held, but marked.
        self.assertEqual(broll.scene_reason({"pool": .37, "swimsuit": .11}, 120), "maybe private: pool, a weak guess")
        self.assertEqual(broll.scene_reason({"pool": .3, "swimsuit": .7}, 120), "maybe private: pool")
        self.assertEqual(broll.scene_reason({"pool": .3, "bed": .2}, 120), "maybe private: bed")
        self.assertIsNone(broll.scene_reason({"night_sky": .9}, 10))
        if sys.platform == "darwin":  # the real thing answers and lets a test pattern through
            still = os.path.join(self.home, "still.bmp")
            with open(still, "wb") as fh:
                fh.write(broll.bitmap(480, 270, bytes([90, 160, 90]) * 480 * 270))
            self.assertIsNone(broll.scene_check([dict(large=still, light=130)]))
            self.assertIn("not checked", broll.scene_check([dict(large=still + ".gone", light=130)]))


    def scene_box(self, scores):
        """The downloaded check with a stand-in for the model, so the test needs no download."""
        import broll
        box = broll.Scenes.__new__(broll.Scenes)
        box.names, box.limits, seen = ["bank card", "bed", "people"], [.5, .4, .5], []

        def look(path):
            seen.append(os.path.getsize(path))
            return dict(zip(box.names, scores))
        box.scores = look
        return box, seen

    def test_downloaded_scene_check(self):
        import broll
        still = os.path.join(self.home, "still.raw")
        with open(still, "wb") as fh:
            fh.write(bytes(224 * 224 * 3))
        frame = lambda light: [dict(small=still, light=light)]
        self.assertIsNone(self.scene_box([.1, .1, .9])[0].reason(frame(120)))
        self.assertEqual(self.scene_box([.6, .45, .9])[0].reason(frame(120)), "maybe private: bank card")
        self.assertEqual(self.scene_box([.1, .1, .9])[0].reason(frame(30)), "maybe private: people in the dark")
        box, _ = self.scene_box([.1, .1, .1])  # one bad still among good ones holds the file back
        self.assertIn("not checked", box.reason(frame(120) + [dict(small=still + ".gone", light=120)]))

    def test_downloaded_scene_check_in_stills(self):
        import broll
        self.b("scan", self.src)
        pr = broll.Project(self.home)
        videos = pr.db.execute("select * from files where status='new' and kind='video' limit 2").fetchall()
        box, seen = self.scene_box([.1, .9, .1])
        for r in videos:
            show, _, why, hold = broll.make_stills(pr, r, 2, 4, box)
            if not why:
                self.assertTrue((hold or "").startswith("maybe private"))
        self.assertEqual(set(seen), {224 * 224 * 3})  # every still arrives in the size the model needs

    def test_scenes_needs_its_file(self):
        import broll
        pr = broll.Project(self.home)
        self.assertIsNone(broll.scene_model(pr))
        with open(os.path.join(self.home, "siglip2_vision_int8.onnx"), "wb") as fh:
            fh.write(b"not the model")
        pr.set("scenes", self.home)
        pr.db.commit()
        with self.assertRaises(broll.Stop):  # turned on but broken: stop, never carry on unchecked
            broll.scene_model(pr)
        self.assertIn("is off", self.b("scenes", "--off"))
        self.assertIsNone(broll.scene_model(broll.Project(self.home)))

    def test_scene_numbers(self):
        import base64
        with open(os.path.join(os.path.dirname(SCRIPT), "scenes.json"), encoding="utf-8") as fh:
            made = json.load(fh)["scenes"]
        self.assertIn("people", made)
        for x in made.values():
            self.assertEqual(len(base64.b64decode(x["numbers"])), 769 * 2)
            self.assertTrue(0 < x["limit"] < 1)


class FakeFaces:
    """Stands in for OpenCV: the average colour of the picture is the person."""
    def __init__(self, folder):
        pass

    def look(self, data, w, h):
        import broll
        blue, green, red = (sum(data[c::3 * 97]) for c in range(3))
        return [(100.0, broll.unit([blue, green, red]))]


class Me(Base):
    def test_only_clips_with_the_person(self):
        import argparse
        import contextlib
        import io

        import broll
        d = os.path.join(self.tmp, "people")
        os.makedirs(d)
        for name, colour in (("me old", "red"), ("me new", "0xee1111"), ("friend", "blue"), ("nobody", "green")):
            make_clips.ff("-f", "lavfi", "-i", f"color={colour}:s=640x360:r=30:d=4", "-c:v", "libx264", "-preset",
                          "ultrafast", "-pix_fmt", "yuv420p", os.path.join(d, name + ".mp4"))
        selfie, friend = os.path.join(d, "me new.mp4"), os.path.join(d, "friend.mp4")
        self.b("scan", d)
        self.assertIn("Ask first", self.b("me", "--teach", selfie, ok=False))
        self.assertIn("First show", self.b("me", "--only", "on", ok=False))
        self.assertIn("Say what to do", self.b("me", ok=False))
        pr = broll.Project(self.home)

        def me(**kw):
            a = dict.fromkeys(("download", "models", "teach", "agreed", "fresh", "find", "list", "only", "forget"))
            out = io.StringIO()
            with contextlib.redirect_stdout(out):
                broll.cmd_me(pr, argparse.Namespace(**{**a, "batch": 500, "minutes": 0, **kw}))
            return out.getvalue()

        real, broll.Faces = broll.Faces, FakeFaces
        try:
            with self.assertRaisesRegex(broll.Stop, "same person"):
                me(teach=[selfie, friend], agreed=True)
            self.assertFalse(os.path.exists(os.path.join(self.home, "me.json")))
            me(teach=[selfie], agreed=True)
            out = me(find=True)
        finally:
            broll.Faces = real
        f = self.files()
        self.assertIn("in 2 files: 2 likely", out)
        self.assertEqual(set(re.findall(r"v\d+", out)), {f["me old.mp4"]["id"], f["me new.mp4"]["id"]})
        if os.name != "nt":
            self.assertEqual(os.stat(os.path.join(self.home, "me.json")).st_mode & 0o077, 0, "only this user can read it")
        self.b("me", "--only", "on")
        self.assertIn("from 2 files", self.b("stills"))
        self.b("me", "--only", "off")
        self.assertIn("from 2 files", self.b("stills"))
        self.b("me", "--forget")
        self.assertFalse(os.path.exists(os.path.join(self.home, "me.json")))
        self.assertIn("in 0 files", self.b("me", "--list"))
        pr.db.close()

    def test_wrong_model_files_are_refused(self):
        import broll
        for n, (_, size, _) in broll.FACE_FILES.items():
            with open(os.path.join(self.home, n), "wb") as fh:
                fh.truncate(size)
        self.assertFalse(broll.models_ready(self.home))


class Labels(Base):
    def test_label_clips_already_owned(self):
        f = self.ready("--label", "--exclude", "Family")
        j = os.path.join
        for n in ("dark.mp4", "blurry.mp4", "short.mp4", "Screen Recording 2024-01-02.mp4", "smaller copy.mp4", "photo.jpg"):
            self.assertIn(f[n]["status"], ("sheet", "ready"), n + " was chosen by the person, so it stays")
        self.assertEqual(f["my passport.mp4"]["why"], "private name")
        short = {k: v for k, v in self.moment(f["short.mp4"], what="Medal held up", feelings=["achievement"]).items()
                 if k not in ("from", "to")}
        self.save(short, self.moment(f["copy.mp4"], 0, 2, "Walks alone in rain", feelings=["sad", "lonely"], beat="struggle"),
                  self.moment(f["copy.mp4"], 3, 5, "Laughs with friends", feelings=["happy"]))
        c = self.catalog()
        self.assertEqual([x["file"] for x in c], [j(self.src, n) for n in ("short.mp4", "copy.mp4", "copy.mp4")])
        self.assertEqual((c[0]["moments"][0]["from"], c[0]["moments"][0]["to"], c[0]["in_place"]), (0, 1, True))
        self.assertIn("0 found", self.b("status"))  # nothing to pick or cut
        self.b("not-for", c[0]["file"], "easy money")
        self.b("fix", c[1]["file"], '{"feelings": ["tired"]}', "--at", 0)
        self.assertIn("several moments", self.b("fix", c[1]["file"], '{"feelings": ["sad"]}', ok=False))
        self.assertIn("needs 1 to 3 of", self.b("fix", c[0]["file"], '{"feelings": ["meh"]}', ok=False))
        self.assertEqual(self.catalog()[1]["feelings"], ["tired"])
        self.save({**short, "what": "Gold medal held up"})
        again = [x for x in self.catalog() if x["file"] == j(self.src, "short.mp4")]
        self.assertEqual([(x["description"], x["not_for"]) for x in again], [("Gold medal held up", ["easy money"])])
        self.b("cut")
        self.assertEqual(len(self.catalog()), 3, "cutting must not drop clips labelled in place")
        self.b("exclude", "--id", f["short.mp4"]["id"])
        self.assertEqual(len(self.catalog()), 2)

    def test_word_forms(self):
        import broll
        self.assertEqual(len({broll.words(w)[0] for w in ("party", "parties", "partying", "partied")}), 1)
        self.assertEqual(len({broll.words(w)[0] for w in ("pack", "packing", "packed")}), 1)

    def test_finding_by_feeling(self):
        os.makedirs(os.path.join(self.home, "library"))
        shows = {"happy": "Friends dancing in a kitchen", "achievement": "Runner lifts a cup", "inspired": "Hiker reaches a ridge at sunrise",
                 "excited": "Kids race to the sea", "loved": "Grandparent hugs a child", "free": "Car on an empty coast road",
                 "calm": "Tea by a window", "determined": "Boxer hits a bag at dawn", "nervous": "Speaker paces backstage",
                 "sad": "Head in hands on the stairs", "lonely": "One diner in an empty cafe", "tired": "Eyes rubbed at a desk",
                 "stuck": "Commuter stares at the floor", "frustrated": "Laptop slammed shut", "surprised": "Hands over an open mouth",
                 "funny": "Hat blown into a pond"}
        clips = [dict(file=f"a/{n}.mp4", kind="broll", media="video", description=v, bucket="Life", buckets=["Life"], emotion="",
                      feelings=[k], energy="high" if k == "excited" else "low", beat="struggle" if k in ("sad", "stuck") else "",
                      shot="", good_for=[], not_for=[], date="2024-01-01" if k == "calm" else "2020-01-01", seconds=3,
                      moments=[{"from": 1.5, "to": 2}], use="") for n, (k, v) in enumerate(shows.items())]
        with open(os.path.join(self.home, "library", "catalog.json"), "w") as fh:
            json.dump({"version": 1, "clips": clips}, fh)
        top = lambda *a: [json.loads(x)["feelings"][0] for x in self.b("find", *a).splitlines() if x.startswith("{")]
        for line, want in {"I was terrified to post my first video": "nervous", "That was my lowest point": "sad",
                           "We finally hit our first milestone": "achievement", "It\u2019s never too late to chase the dream": "inspired",
                           "I ate lunch by myself for a year": "lonely", "I was completely burned out": "tired",
                           "I felt trapped in my 9 to 5": "stuck", "Nobody saw the hard work": "determined",
                           "My parents always had my back": "loved", "Now I can work from anywhere": "free",
                           "I failed and got back up": "determined", "I was happy until I lost it all": "sad",
                           "I couldn't believe what happened next": "surprised", "Then everything went wrong": "frustrated"}.items():
            self.assertEqual(top(line, "--top", 1), [want], line)
        self.assertNotIn("happy", top("I was not happy"))
        self.assertNotIn("reads as", self.b("find", "the numbers keep going up"))
        import broll
        self.assertEqual(broll.shared_run("I failed and got back up", "I fell and got back up"), 4)
        self.assertEqual(broll.shared_run("the numbers keep going up", "you have to keep going"), 0)
        self.assertEqual(top("--feeling", "sad"), ["sad"])
        self.assertEqual(top("--beat", "struggle"), ["sad", "stuck"])
        self.assertEqual(top("--after", "2023-01-01"), ["calm"])
        self.assertIn("nothing for: before, turning point, win, after", self.b("overview"))


class Pages(Base):
    def start(self, *name):
        p = subprocess.Popen(self.cmd(*name), stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True)
        self.said = ""  # what it printed before the page opened
        for line in p.stdout:
            self.said += line
            m = re.search(r"http://\S+", line)
            if m:
                return p, m.group(0)
        self.fail("the page did not start")

    def call(self, url, body=None, **headers):
        q = urllib.request.Request(url, None if body is None else json.dumps(body).encode(), headers)
        try:
            with urllib.request.urlopen(q, timeout=10) as r:
                return r.status, r.read(), r.headers
        except urllib.error.HTTPError as e:
            return e.code, e.read(), e.headers

    def test_picker(self):
        f = self.ready()
        self.save(self.moment(f["copy.mp4"], 0, 2), self.moment(f["copy.mp4"], 2, 4), self.moment(f["copy.mp4"], 4, 6))
        p, url = self.start("pick")
        path = os.path.join(self.home, "choices.json")

        def saved():
            with open(path) as fh:
                return {k: v["keep"] for k, v in json.load(fh).items()}

        self.assertIn(b"ArrowRight", self.call(url)[1])
        self.assertNotRegex(self.call(url)[1].decode(), r"https?://", "the page must work offline")
        at = json.loads(self.call(url + "choose", {"id": "m1", "keep": True})[1])["at"]
        with open(path) as fh:
            self.assertEqual(json.load(fh)["m1"]["at"], at, "the page and the file must agree, or undo picks the wrong clip")
        self.call(url + "choose", {"id": "m2", "keep": False})
        self.assertEqual(saved(), {"m1": True, "m2": False})
        self.call(url + "choose", {"id": "m2", "keep": None})
        self.assertEqual(saved(), {"m1": True})
        code, body, h = self.call(url + "clip/m1", Range="bytes=0-99")
        self.assertEqual((code, len(body)), (206, 100))
        self.assertTrue(h["Content-Range"].startswith("bytes 0-99/"))
        root = re.match(r"http://[^/]+", url).group(0)
        self.assertEqual(self.call(root + "/wrong/state")[0], 403)
        self.assertEqual(self.call(url + "state", Host="evil.example")[0], 403)
        self.assertEqual(self.call(url + "choose", {"id": "m3", "keep": True}, Origin="http://evil.example")[0], 403)
        self.assertEqual(self.call(url + "choose", {"id": "m99", "keep": True})[0], 400)
        self.assertEqual(self.call(url + "clip/../project.db")[0], 404)
        p.kill()  # a crash must not lose choices
        p.communicate()
        p, url = self.start("pick")
        self.assertEqual({k: v["keep"] for k, v in json.loads(self.call(url + "state")[1])["choices"].items()}, {"m1": True})
        self.call(url + "finish", {})
        out, _ = p.communicate(timeout=10)
        self.assertIn("Kept 1, said no to 0, 2 still to decide", out)
        p, url = self.start("pick", "--idle", 1)
        time.sleep(1.6)
        for i in ("m2", "m3"):  # still open after a quiet spell, because not everything was chosen
            self.assertEqual(self.call(url + "choose", {"id": i, "keep": False})[0], 200)
        out, _ = p.communicate(timeout=10)  # no Finish
        self.assertIn("closed by itself", out)
        self.assertIn("Kept 1, said no to 2, 0 still", out)

    def test_a_rejected_round(self):
        f = self.ready()
        c = f["copy.mp4"]
        out = self.b("strip", c["id"] + ":0-2", f[os.path.join("trip", "hlg.mov")]["id"] + ":1-3.5")
        self.assertEqual(sum(os.path.exists(x) for x in out.splitlines()), 2, out)
        self.assertIn("Say which seconds", self.b("strip", c["id"], ok=False))
        self.assertIn("Say which seconds", self.b("strip", c["id"] + ":4", ok=False))
        self.assertIn("range is empty", self.b("strip", c["id"] + ":90-95", ok=False))
        self.assertNotIn("not kept anything", self.save(*[self.moment(c, i, i + 1) for i in range(4)]))
        self.assertIn("not kept anything", self.save(self.moment(c, 4, 5)))
        for answer, want in (({}, "gave no reason"), ({"why": ["Too far away"], "note": " Not me "}, "Too far away; Not me")):
            p, url = self.start("pick")
            ids = json.loads(self.call(url + "state")[1])["round"]
            for i in ids:
                self.call(url + "choose", {"id": i, "keep": False})
            self.assertEqual(json.loads(self.call(url + "state")[1])["round"], ids, "a reload is still the same round")
            self.call(url + "finish", answer)
            out = p.communicate(timeout=10)[0]
            self.assertIn(want, out)
            self.assertIn("Not kept this round:\n  m", out)
            self.save(*[self.moment(c, i + .5, i + 1.5) for i in range(3)])
        self.assertIn("rejected: Too far away; Not me", self.b("status"))

    def test_private_check(self):
        self.b("scan", self.src, "--photos")
        self.b("stills")
        f = self.files()
        p, url = self.start("check")
        i = int(f["copy.mp4"]["id"][1:])
        self.assertEqual(self.call(url + f"thumb/{i}")[1][:2], b"BM")
        self.call(url + "finish", {"hide": [i]})
        p.communicate(timeout=10)
        self.b("consent", "--agreed")
        self.sheets()
        f = self.files()
        self.assertEqual(f["copy.mp4"]["why"], "hidden by the person")
        self.assertEqual(f["photo.jpg"]["status"], "sheet")

    def test_held_files_need_the_person(self):
        import sqlite3
        self.b("scan", self.src)
        self.b("stills")
        self.b("consent", "--agreed")
        f = self.files()
        one, two = f["copy.mp4"]["id"], f[os.path.join("trip", "starts at 3.mp4")]["id"]
        db = sqlite3.connect(os.path.join(self.home, "project.db"))
        db.execute("update files set status='held', reason='maybe private: pool' where id in (?,?)", (one[1:], two[1:]))
        db.commit()
        db.close()
        self.assertIn("2 files are held back", self.sheets())
        self.assertIn("not been cleared", self.b("strip", one, "--from", 0, "--to", 1, ok=False))
        p, url = self.start("check")
        self.assertEqual([x["held"] for x in json.loads(self.call(url + "state")[1])], ["maybe private: pool"] * 2)
        self.call(url + "finish", {"hide": [int(two[1:])]})
        p.communicate(timeout=10)
        self.assertIn("0 blurred sheets and 1 clear", self.b("sheets"))
        f = self.files()
        self.assertEqual((f["copy.mp4"]["status"], f["copy.mp4"]["why"]), ("sheet", ""))
        self.assertEqual(f[os.path.join("trip", "starts at 3.mp4")]["why"], "hidden by the person")


    def test_check_only_held(self):
        import sqlite3
        self.b("scan", self.src)
        self.b("stills")
        self.assertIn("Nothing is held back", self.b("check", "--held", ok=False))
        f = self.files()
        one, two = (int(f[os.path.join("trip", n)]["id"][1:]) for n in ("hlg.mov", "starts at 3.mp4"))
        db = sqlite3.connect(os.path.join(self.home, "project.db"))
        db.execute("update files set status='held', reason='maybe private: bed' where id=?", (min(one, two),))
        db.execute("update files set status='held', reason='maybe private: pool, a weak guess' where id=?", (max(one, two),))
        db.commit()
        db.close()
        self.b("consent", "--agreed")
        out = self.b("sheets")
        blur = re.findall(r"blur-\d+", out)
        self.assertTrue(blur, out)
        p, url = self.start("check", "--held")
        self.assertEqual([x["id"] for x in json.loads(self.call(url + "state")[1])], [max(one, two), min(one, two)], "weak guesses first")
        self.call(url + "finish", {"hide": [min(one, two)]})
        self.assertIn("Hid 1 of 2", p.communicate(timeout=10)[0])
        self.assertTrue(os.path.exists(os.path.join(self.home, "sheets", blur[0] + ".jpg")), "the others still need screening")
        self.assertEqual(self.files()["copy.mp4"]["status"], "blur")

    def test_repeats(self):
        """The same moment in another export, longer, smaller, with a caption and a black border."""
        many = os.path.join(self.tmp, "repeats")
        os.makedirs(many)
        v = lambda out, src, *a: subprocess.run(["ffmpeg", "-v", "error", "-y", *src, *a, "-c:v", "libx264", "-preset", "ultrafast",
                                                 "-pix_fmt", "yuv420p", os.path.join(many, out)], check=True, stdin=subprocess.DEVNULL)
        # Mandelbrot is the same in every run; ffmpeg's gradients are random, even with a seed.
        move = lambda x, y: ["-f", "lavfi", "-i", f"mandelbrot=s=480x640:r=30:end_pts=120:start_x={x}:start_y={y},trim=duration=9"]
        v("a.mp4", move(-.75, .1))
        v("b.mp4", ["-ss", "1", "-t", "6.5", "-i", os.path.join(many, "a.mp4")], "-vf",
          "drawbox=0:500:iw:40:black:fill,scale=360:-2")
        v("d.mp4", ["-ss", "1", "-t", "7", "-i", os.path.join(many, "a.mp4")], "-vf", "scale=360:-2,pad=iw*1.2:ih*1.2:-1:-1:black")
        v("c.mp4", move(-1.75, -.02))
        self.b("scan", many)
        self.b("stills")
        self.b("consent", "--agreed")
        self.sheets()
        f = self.files()
        self.assertEqual(f["b.mp4"]["status"], "sheet", "different lengths, so the whole files do not match")
        a, b, c, d = (f[n + ".mp4"] for n in "abcd")
        self.save(self.moment(a, 2, 6, "First"), self.moment(b, 1.5, 5, "Again"), self.moment(c, 2, 6, "Other"),
                  self.moment(a, 5, 8.5, "Second cut"), self.moment(d, 1.5, 5, "Border"))
        p, url = self.start("pick")
        self.assertEqual([x["what"] for x in json.loads(self.call(url + "state")[1])["clips"]], ["First", "Other", "Second cut", "Border"])
        self.call(url + "choose", {"id": "m1", "keep": True})
        self.call(url + "choose", {"id": "m3", "keep": False})
        self.call(url + "choose", {"id": "m4", "keep": False})
        self.call(url + "choose", {"id": "m5", "keep": False})
        self.call(url + "finish", {})
        out = self.said
        p.communicate(timeout=10)
        self.assertIn("m2 is already in this round: m1 First", out)
        self.assertIn("m5 may be a repeat, so compare them: in this round: m1 First", out)
        self.assertIn("0 waiting for a choice", self.b("status"))
        self.b("cut")
        self.assertEqual(len(self.catalog()), 1)
        self.assertIn("m2 is already in the library", self.b_pick_repeats())
        # A library made another way: its finished clips count too.
        other = tempfile.mkdtemp(dir=self.tmp)
        shutil.copy(os.path.join(many, "a.mp4"), os.path.join(other, "mine.mp4"))
        with open(os.path.join(other, "list.json"), "w") as fh:
            json.dump([{"file": "mine.mp4", "from": "elsewhere/x.mov"}], fh)
        self.home = tempfile.mkdtemp(dir=self.tmp)
        self.b("scan", many)
        self.assertIn("1 finished clips", self.b("used", other))
        self.b("stills")
        self.b("consent", "--agreed")
        self.sheets()
        self.save(self.moment(self.files()["b.mp4"], 1.5, 5, "Again"))
        self.assertIn("no new moments", self.b("pick", ok=False))

    def b_pick_repeats(self):
        p, url = self.start("pick", "--repeats")
        shown = {x["what"]: x["like"] for x in json.loads(self.call(url + "state")[1])["clips"]}
        self.assertIn("in the library", shown["Again"])
        self.assertEqual(shown["Other"], "")
        self.call(url + "finish", {})
        p.communicate(timeout=10)
        p, url = self.start("pick")
        self.call(url + "finish", {})
        p.communicate(timeout=10)
        return self.said


class Interrupted(Base):
    def test_stills_and_cut_resume(self):
        many = os.path.join(self.tmp, "many")
        os.makedirs(many)
        for i in range(24):  # different pictures, so none is dropped as a copy
            make_clips.ff("-f", "lavfi", "-i", f"cellauto=s=320x180:r=30:rule={18 + i * 4}:seed={i + 1}", "-t", 3,
                          "-c:v", "libx264", "-preset", "ultrafast", "-pix_fmt", "yuv420p", os.path.join(many, f"{i:02}.mp4"))
        before = sums(many)
        self.b("scan", many)
        count = lambda s: sum(x["status"] == s for x in self.files().values())

        def stop(args, enough):
            p = subprocess.Popen(self.cmd(*args), stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
            end = time.time() + 30
            while not enough() and p.poll() is None and time.time() < end:
                time.sleep(.01)
            p.send_signal(signal.SIGKILL if hasattr(signal, "SIGKILL") else signal.SIGTERM)
            p.wait()

        stop(["stills"], lambda: count("new") < 24)
        left = count("new")
        self.assertTrue(0 < left < 24, left)
        self.assertIn(f"from {left} files", self.b("stills"))
        self.assertEqual(count("new"), 0)
        good = [x for x in self.files().values() if x["status"] == "ready"]
        self.assertGreater(len(good), 8)
        self.b("consent", "--agreed")
        self.sheets()
        self.save(*[self.moment(x, 0, 2.5, f"Pattern {n}") for n, x in enumerate(good)])
        self.keep(len(good))
        cat = os.path.join(self.home, "library", "catalog.json")
        stop(["cut"], lambda: os.path.exists(cat))
        n = len(self.catalog())
        self.assertTrue(0 < n < len(good), n)
        self.b("cut")
        self.assertEqual(len(self.catalog()), len(good))
        self.assertTrue(all(os.path.exists(os.path.join(self.home, "library", c["file"])) for c in self.catalog()))
        self.assertEqual(before, sums(many))


if __name__ == "__main__":
    FOOTAGE = os.environ.get("BROLL_TEST_CLIPS")
    if FOOTAGE or sys.argv[1:]:
        if not FOOTAGE:
            sys.exit("Run without arguments.")
        unittest.main()
    with tempfile.TemporaryDirectory() as t:
        make_clips.main(os.path.join(t, "clips"))
        env = {**os.environ, "BROLL_TEST_CLIPS": os.path.join(t, "clips")}
        names = [t.id().split(".", 1)[1] for c in unittest.defaultTestLoader.loadTestsFromModule(sys.modules[__name__])
                 for t in c]

        def one(name):
            p = subprocess.run([sys.executable, "-B", __file__, name], env=env, capture_output=True, text=True)
            print(("ok    " if p.returncode == 0 else "FAILED ") + name + ("" if p.returncode == 0 else "\n" + p.stdout + p.stderr),
                  flush=True)
            return p.returncode

        with ThreadPoolExecutor(max(2, min(6, (os.cpu_count() or 2) // 2))) as pool:  # each test starts ffmpeg itself
            failed = sum(map(bool, pool.map(one, names)))
        print(f"{len(names)} tests, {failed} failed")
        sys.exit(bool(failed))
