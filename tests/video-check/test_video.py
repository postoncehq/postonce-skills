"""Run: python3 tests/video-check/test_video.py (needs ffmpeg; makes its own small videos)"""
import hashlib
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

HERE = Path(__file__).resolve()
ROOT = next(p for p in (HERE.parents[2] / "skills", HERE.parents[2]) if (p / "video-check").exists())
SCRIPT = ROOT / "video-check/scripts/video.py"


def make(path, *, size="720x1280", seconds=4, sound="sine=frequency=300", gain="0dB", extra=(), video="testsrc2"):
    command = ["ffmpeg", "-y", "-v", "error", "-f", "lavfi", "-i", f"{video}{':' if '=' in video else '='}s={size}:r=30:d={seconds}"]
    if sound:
        command += ["-f", "lavfi", "-i", f"{sound}:duration={seconds}", "-af", f"volume={gain}"]
    subprocess.run([*command, *extra, "-pix_fmt", "yuv420p", str(path)], check=True)
    return path


def run(*parts):
    done = subprocess.run([sys.executable, str(SCRIPT), *map(str, parts)], capture_output=True, text=True)
    return done.stdout + done.stderr


class Video(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.temp = tempfile.TemporaryDirectory()
        cls.dir = Path(cls.temp.name)

    @classmethod
    def tearDownClass(cls):
        cls.temp.cleanup()

    def test_good_video(self):
        path = make(self.dir / "it's good.mp4", gain="4dB")
        out = run("check", path, "--out", self.dir / "good")
        self.assertNotIn("FIX", out)
        self.assertIn("The file and the sound are fine", out)
        self.assertTrue((self.dir / "good/screen-1.jpg").exists() and (self.dir / "good/ends.jpg").exists())

    def test_quiet_sound_is_found_and_fixed_in_a_copy(self):
        path = make(self.dir / "quiet.mp4", gain="-20dB")
        before = hashlib.sha256(path.read_bytes()).hexdigest()
        self.assertIn("FIX: The sound is too quiet", run("check", path, "--out", self.dir / "q"))
        fixed = self.dir / "quiet-fixed.mp4"
        self.assertIn("The original is unchanged", run("fix", path, "--out", fixed))
        self.assertNotIn("FIX", run("check", fixed, "--out", self.dir / "q2"))
        self.assertEqual(before, hashlib.sha256(path.read_bytes()).hexdigest())
        self.assertIn("already there", run("fix", path, "--out", fixed))

    def test_silent_start_can_be_cut(self):
        path = make(self.dir / "late.mp4", seconds=5, gain="4dB:enable='gt(t,0)',volume=0:enable='lt(t,1.5)'")
        out = run("check", path, "--out", self.dir / "l")
        self.assertIn("Nothing is heard for the first 1.5 seconds. Use --start 1.4", out.replace("1.3 if", "1.4 if"))
        fixed = self.dir / "late-fixed.mp4"
        self.assertIn("0:03.6", run("fix", path, "--out", fixed, "--start", 1.4))
        self.assertNotIn("Nothing is heard", run("check", fixed, "--out", self.dir / "l2"))

    def test_shape_black_frozen_and_no_sound(self):
        path = make(self.dir / "black.mp4", size="640x360", sound=None, video="color=black")
        out = run("check", path, "--out", self.dir / "b")
        for text in ("It is wide", "The picture is small", "FIX: Black picture from 0:00.0", "There is no sound"):
            self.assertIn(text, out)

    def test_odd_format_is_converted(self):
        path = make(self.dir / "old.webm", extra=("-c:v", "libvpx", "-c:a", "libopus"), gain="4dB")
        self.assertIn("use --convert", run("check", path, "--out", self.dir / "w"))
        run("fix", path, "--out", self.dir / "old.mp4", "--convert")
        self.assertNotIn("FIX", run("check", self.dir / "old.mp4", "--out", self.dir / "w2"))

    def test_turned_phone_video_is_tall(self):
        flat = make(self.dir / "flat.mp4", size="1280x720")
        turned = self.dir / "turned.mp4"
        subprocess.run(["ffmpeg", "-y", "-v", "error", "-display_rotation", "90", "-i", flat, "-c", "copy", turned], check=True)
        self.assertIn("720x1280", run("check", turned, "--out", self.dir / "t"))

    def test_look_finds_the_cuts(self):
        path = self.dir / "cuts.mp4"
        subprocess.run(
            ["ffmpeg", "-y", "-v", "error", "-f", "lavfi", "-i", "color=red:s=360x640:d=2:r=30", "-f", "lavfi", "-i",
             "color=white:s=360x640:d=2:r=30", "-filter_complex", "[0][1]concat=n=2", str(path)], check=True)
        out = run("look", path, "--out", self.dir / "c")
        self.assertIn("1 cuts: 0:02.0", out)
        self.assertTrue((self.dir / "c/all.jpg").exists())

    def test_clear_errors(self):
        self.assertIn("error: there is no file", run("check", self.dir / "none.mp4", "--out", self.dir / "x"))
        text = self.dir / "note.mp4"
        text.write_text("hello")
        self.assertIn("error:", run("check", text, "--out", self.dir / "x"))
        self.assertNotIn("Traceback", run("check", text, "--out", self.dir / "x"))
        good = make(self.dir / "short.mp4", seconds=2)
        self.assertIn("pick a moment from 0 to 2.0", run("frame", good, 9, "--out", self.dir / "f.jpg"))

    def ff(self, *parts):
        subprocess.run(["ffmpeg", "-y", "-v", "error", *map(str, parts)], check=True)

    def test_sound_longer_than_the_picture(self):
        for extra in (0.3, 3):
            path = self.dir / f"tail{extra}.mp4"
            self.ff("-f", "lavfi", "-i", "testsrc2=s=720x1280:r=30:d=4", "-f", "lavfi", "-i", f"sine=300:d={4 + extra}",
                    "-af", "volume=4dB", "-pix_fmt", "yuv420p", path)
            out = run("check", path, "--out", self.dir / "tail")
            self.assertIn("screen-1.jpg", out)
            self.assertEqual("The picture ends at" in out, extra == 3)
            self.assertIn("start.jpg", run("look", path, "--out", self.dir / "tail"))

    def test_short_and_late_files(self):
        for name, seconds in (("a.ts", 3), ("b.mp4", 0.6)):
            path = make(self.dir / name, seconds=seconds, gain="4dB")
            self.assertIn("screen-1.jpg", run("check", path, "--out", self.dir / "short"))

    def test_damaged_file(self):
        good = make(self.dir / "whole.mp4", seconds=6, gain="4dB", extra=("-movflags", "+faststart"))
        broken = self.dir / "broken.mp4"
        broken.write_bytes(good.read_bytes()[: good.stat().st_size // 2])
        self.assertIn("FIX: The file is damaged", run("check", broken, "--out", self.dir / "d"))
        self.assertIn("error:", run("fix", broken, "--out", self.dir / "broken-fixed.mp4"))
        self.assertFalse((self.dir / "broken-fixed.mp4").exists() or (self.dir / "broken-fixed.part.mp4").exists())

    def test_sharp_peaks_still_reach_a_normal_level(self):
        path = self.dir / "peaks.mp4"
        self.ff("-f", "lavfi", "-i", "testsrc2=s=720x1280:r=30:d=6", "-f", "lavfi", "-i",
                "aevalsrc='0.03*sin(2*PI*300*t)+0.9*lt(mod(t\\,1)\\,0.004)*sin(2*PI*900*t)':d=6", "-pix_fmt", "yuv420p", path)
        self.assertIn("too quiet", run("check", path, "--out", self.dir / "p"))
        self.assertNotIn("still not right", run("fix", path, "--out", self.dir / "peaks-fixed.mp4"))
        self.assertNotIn("too quiet", run("check", self.dir / "peaks-fixed.mp4", "--out", self.dir / "p2"))

    def test_one_ear_and_cancelled_sound(self):
        for name, pan, text in (("left", "c0=c0|c1=0*c0", "only in the left ear"), ("cancel", "c0=c0|c1=-1*c0", "cancel each other")):
            path = make(self.dir / f"{name}.mp4", gain=f"4dB,pan=stereo|{pan}")
            self.assertIn(text, run("check", path, "--out", self.dir / name))
        run("fix", self.dir / "left.mp4", "--out", self.dir / "left-fixed.mp4")
        self.assertNotIn("FIX", run("check", self.dir / "left-fixed.mp4", "--out", self.dir / "left2"))

    def test_dark_scene_is_not_black(self):
        path = self.dir / "dark.mp4"
        self.ff("-f", "lavfi", "-i", "testsrc2=s=720x1280:r=30:d=3", "-vf", "lutyuv=y='16+(val-16)*0.08'", "-pix_fmt", "yuv420p", path)
        self.assertNotIn("FIX: Black", run("check", path, "--out", self.dir / "dark"))

    def test_odd_names_and_existing_files(self):
        path = make(self.dir / "-a 'b' ünï.mp4", seconds=2, gain="4dB")
        done = subprocess.run([sys.executable, str(SCRIPT), "frame", "--out", "f.jpg", "--", path.name, "2"], cwd=self.dir, capture_output=True, text=True)
        self.assertEqual(done.returncode, 0, done.stderr)
        self.assertIn("already there", run("frame", path, 1, "--out", self.dir / "f.jpg"))
        self.assertIn("must end in .mp4", run("fix", path, "--out", self.dir / "x.webm"))

    def test_both_skills_ship_the_same_script(self):
        self.assertEqual(SCRIPT.read_bytes(), (ROOT / "make-one-like-this/scripts/video.py").read_bytes())


if __name__ == "__main__":
    unittest.main()
