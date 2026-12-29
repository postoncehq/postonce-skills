"""End-to-end test on synthetic clips. Run: python3 tests/trial-reel-variations/test_variations.py"""
import hashlib
import json
import os
import subprocess
import sys
import tempfile
import unittest

HERE = os.path.dirname(os.path.abspath(__file__))
SCRIPT = os.path.join(HERE, "..", "..", "skills", "trial-reel-variations", "scripts", "variations.py")
sys.dont_write_bytecode = True
sys.path.insert(0, os.path.dirname(SCRIPT))
import variations as v  # noqa: E402


def ff(*args):
    subprocess.run(["ffmpeg", "-v", "error", "-y", *map(str, args)], check=True, stdin=subprocess.DEVNULL)


def digest(path):
    with open(path, "rb") as f:
        return hashlib.sha256(f.read()).hexdigest()


def pixel(path, t, x, y):
    """Average colour of a small patch, as (r, g, b)."""
    return tuple(subprocess.check_output(["ffmpeg", "-v", "error", "-ss", str(t), "-i", path, "-frames:v", "1", "-vf",
                                          f"crop=40:40:{x}:{y},scale=1:1:flags=area", "-f", "rawvideo", "-pix_fmt", "rgb24", "-"]))


class Variations(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.tmp = tempfile.TemporaryDirectory()
        j = lambda *p: os.path.join(cls.tmp.name, *p)
        cls.j = staticmethod(j)
        # The take: left half red, right half blue, for 10 seconds, then left half green. With a tone.
        def halves(left, right, n):
            return f"color={left}:s=270x960:r=30:d={n}[l];color={right}:s=270x960:r=30:d={n}[r];[l][r]hstack"
        ff("-filter_complex", f"{halves('red', 'blue', 10)}[a];{halves('lime', 'blue', 10)}[b];[a][b]concat=n=2[v];sine=440:d=20:r=48000[s]",
           "-map", "[v]", "-map", "[s]", "-pix_fmt", "yuv420p", j("take.mp4"))
        ff("-f", "lavfi", "-i", "color=white:s=1280x720:r=25:d=6", "-pix_fmt", "yuv420p", j("clip.mp4"))
        ff("-f", "lavfi", "-i", "color=yellow:s=400x400", "-frames:v", 1, j("photo.png"))
        ff("-f", "lavfi", "-i", "sine=880:d=2", j("song.wav"))
        ff("-f", "lavfi", "-i", "color=gray:s=540x960:r=30:d=3", "-f", "lavfi", "-i", "sine=300:d=3", "-vf",
           "format=yuv420p10le,setparams=color_primaries=bt2020:color_trc=arib-std-b67:colorspace=bt2020nc", "-c:v", "libx265",
           "-x265-params", "log-level=error", "-color_primaries", "bt2020", "-color_trc", "arib-std-b67", "-colorspace", "bt2020nc",
           "-tag:v", "hvc1", j("phone hdr's.mov"))
        with open(j("words.json"), "w") as f:
            json.dump([{"word": f"word{i}", "start": i, "end": i + .8} for i in range(20)], f)

    @classmethod
    def tearDownClass(cls):
        cls.tmp.cleanup()

    def cut(self, name, **k):
        with open(self.j(name + ".json"), "w") as f:
            json.dump({"name": name, **k}, f)
        return self.j(name + ".json")

    def run_it(self, *a, ok=True):
        r = subprocess.run([sys.executable, "-B", SCRIPT, *a], capture_output=True, text=True)
        self.assertEqual(r.returncode == 0, ok, r.stdout + r.stderr)
        return r.stdout + r.stderr

    def measured(self, new, *old):
        return v.measure(v.load(new), [v.load(o) for o in old])

    def test_repeats(self):
        t = lambda a, b, f="take.mp4": {"file": f, "from": a, "to": b}
        old = self.cut("old", speech=[t(0, 10)])
        self.assertAlmostEqual(self.measured(self.cut("same", speech=[t(0, 10)]), old)["picture"], 1)
        # A new order or a mirror is still the same footage; another take is not.
        self.assertAlmostEqual(self.measured(self.cut("order", speech=[t(5, 10), t(0, 5)], look={"mirror": True}), old)["picture"], 1)
        self.assertEqual(self.measured(self.cut("take2", speech=[t(10, 20)]), old)["picture"], 0)
        m = self.measured(self.cut("hook", speech=[t(12, 15), t(3, 10)]), old)
        self.assertAlmostEqual(m["picture"], .7)
        self.assertAlmostEqual(m["opening"], 0)
        self.assertAlmostEqual(m["longest"][0], 3)
        # A cover hides the picture, not the voice.
        m = self.measured(self.cut("covered", speech=[t(0, 10)], covers=[{"file": "clip.mp4", "from": 0, "at": 2, "seconds": 5}]), old)
        self.assertAlmostEqual(m["picture"], .5)
        self.assertAlmostEqual(m["voice"], 1)
        # The same photo repeats; the same clip at another moment does not.
        ph = {"file": "photo.png", "at": 0, "seconds": 2}
        a = self.cut("p1", speech=[t(0, 4)], covers=[ph, {"file": "clip.mp4", "from": 0, "at": 2, "seconds": 2}])
        b = self.cut("p2", speech=[t(10, 14)], covers=[ph, {"file": "clip.mp4", "from": 3, "at": 2, "seconds": 2}])
        self.assertAlmostEqual(self.measured(b, a)["picture"], .5)
        # Footage used twice in the old one counts once, and several old versions add up.
        self.assertAlmostEqual(self.measured(self.cut("n", speech=[t(0, 4)]), self.cut("o2", speech=[t(0, 2), t(1, 2)]))["picture"], .5)
        out = self.run_it("compare", self.cut("half", speech=[t(0, 4)]), self.cut("x", speech=[t(0, 1)]), self.cut("y", speech=[t(3, 4)]))
        self.assertIn("against all of them together: picture 50%", out)
        self.assertIn("not Instagram's score", out)

    def test_render(self):
        src = digest(self.j("take.mp4"))
        cut = self.cut("v1", speech=[{"file": "take.mp4", "from": 12, "to": 15}, {"file": "take.mp4", "from": 1, "to": 6}],
                       covers=[{"file": "clip.mp4", "from": 1, "at": 4, "seconds": 2}, {"file": "photo.png", "at": 6, "seconds": 1},
                               {"file": "take.mp4", "from": 1, "at": 7.2, "seconds": .8}],
                       look={"mirror": True, "zoom": 1.05, "speed": 1.25}, music={"file": "song.wav", "volume": .1},
                       hook={"text": "It's 100%: nobody cared", "seconds": 2, "box": "#000000"},
                       captions={"words": {"take.mp4": "words.json"}})
        out = self.j("v1.mp4")
        self.run_it("render", cut, "--out", out)
        self.assertAlmostEqual(v.probe(out)["seconds"], 6.4, delta=.1)
        r, g, b = pixel(out, .5, 1000, 900)  # mirrored: green is now on the right
        self.assertTrue(g > 200 and b < 60, (r, g, b))
        r, g, b = pixel(out, 2.7, 1000, 900)  # the second piece: red
        self.assertTrue(r > 200 and g < 60, (r, g, b))
        self.assertGreater(min(pixel(out, 4, 100, 900)), 230)  # the clip, at 4 to 6 before the speed change
        r, g, b = pixel(out, 5.2, 100, 900)  # the photo
        self.assertTrue(r > 200 and g > 200 and b < 80, (r, g, b))
        r, g, b = pixel(out, 6.1, 1000, 900)  # a cover is not mirrored unless asked: blue stays on the right
        self.assertTrue(b > 200 and r < 60, (r, g, b))
        plain, texted = pixel(out, 3, 40, 420), pixel(out, .5, 200, 372)
        self.assertGreater(plain[2], 200)
        self.assertLess(max(texted), 120, "the hook box should be dark")
        self.assertEqual(src, digest(self.j("take.mp4")))
        self.assertIn("already exists", self.run_it("render", cut, "--out", out, ok=False))
        self.run_it("openings", out, self.j("take.mp4"), "--out", self.j("openings.jpg"))
        size = subprocess.check_output(["ffprobe", "-v", "error", "-show_entries", "stream=width,height", "-of", "csv=p=0", self.j("openings.jpg")], text=True)
        self.assertEqual(size.strip(), "1080,960")

    def test_phone_hdr(self):
        cut = self.cut("hdr", speech=[{"file": "phone hdr's.mov", "from": 0, "to": 2}])
        self.run_it("render", cut, "--out", self.j("hdr.mp4"))
        s = json.loads(subprocess.check_output(["ffprobe", "-v", "error", "-show_streams", "-of", "json", self.j("hdr.mp4")]))["streams"][0]
        self.assertEqual((s["color_transfer"], s["pix_fmt"]), ("bt709", "yuv420p"))
        p = pixel(self.j("hdr.mp4"), 1, 500, 900)
        self.assertLess(max(p) - min(p), 8, "grey should stay grey")

    def test_captions(self):
        cut = v.load(self.cut("caps", speech=[{"file": "take.mp4", "from": 10, "to": 12}, {"file": "take.mp4", "from": 2, "to": 4}],
                              captions={"words": {"take.mp4": "words.json"}, "per_line": 3}))
        lines = v.caption_lines(cut)
        self.assertEqual([x[0] for x in lines], ["word10 word11", "word2 word3"], "a line must not run across a cut")
        self.assertAlmostEqual(lines[1][1], 2)

    def test_mistakes(self):
        t = {"file": "take.mp4", "from": 0, "to": 5}
        for name, spec, says in (
                ("late", dict(speech=[{"file": "take.mp4", "from": 18, "to": 25}]), "long, but"),
                ("silent", dict(speech=[{"file": "clip.mp4", "from": 0, "to": 2}]), "no sound"),
                ("gone", dict(speech=[{"file": "nope.mp4", "from": 0, "to": 2}]), "not found"),
                ("back", dict(speech=[{"file": "take.mp4", "from": 5, "to": 2}]), "must be after"),
                ("over", dict(speech=[t], covers=[{"file": "clip.mp4", "at": 4, "seconds": 3}]), "past the end"),
                ("both", dict(speech=[t], covers=[{"file": "clip.mp4", "at": 1, "seconds": 2}, {"file": "clip.mp4", "at": 2, "seconds": 1}]), "overlap"),
                ("fast", dict(speech=[t], look={"speed": 9}), "between"),
                ("empty", dict(speech=[]), "at least one")):
            self.assertIn(says, self.run_it("render", self.cut(name, **spec), "--out", self.j(name + ".mp4"), ok=False))
            self.assertFalse(os.path.exists(self.j(name + ".mp4")))


if __name__ == "__main__":
    unittest.main()
