"""Run: python3 tests/make-a-carousel/test_carousel.py (needs Node.js 22, ffmpeg and a Chrome-type browser)"""
import json
import subprocess
import tempfile
import unittest
from pathlib import Path

HERE = Path(__file__).resolve()
ROOT = next(p for p in (HERE.parents[2] / "skills", HERE.parents[2]) if (p / "make-a-carousel").exists())
SCRIPT = ROOT / "make-a-carousel/scripts/carousel.mjs"


class Carousel(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.dir = Path(self.temp.name)

    def tearDown(self):
        self.temp.cleanup()

    def draw(self, **data):
        (self.dir / "carousel.json").write_text(json.dumps(data))
        done = subprocess.run(["node", str(SCRIPT), "carousel.json"], cwd=self.dir, capture_output=True, text=True, timeout=90)
        return done.returncode, done.stdout + done.stderr

    def sizes(self):
        found = []
        for path in sorted((self.dir / "slides").glob("slide-*.jpg")):
            out = subprocess.check_output(["ffprobe", "-v", "error", "-show_entries", "stream=width,height", "-of", "csv=p=0", str(path)], text=True)
            found.append(out.strip())
        return found

    def picture(self):
        subprocess.run(["ffmpeg", "-y", "-v", "error", "-f", "lavfi", "-i", "testsrc2=s=900x1200", "-frames:v", "1", str(self.dir / "me.png")], check=True)
        return "me.png"

    def test_bold(self):
        code, out = self.draw(look="bold", handle="@me", color="#14532d", slides=[
            {"title": "One *bold* idea", "text": "For you"}, {"label": "About", "number": "Half", "title": "of them"},
            {"title": "Steps", "list": ["One", "Two"]}, {"title": "Bye", "ask": "Save this"}])
        self.assertEqual(code, 0, out)
        self.assertEqual(self.sizes(), ["1080,1350"] * 4)
        self.assertTrue((self.dir / "slides/all.jpg").exists())

    def test_photo_tall(self):
        code, out = self.draw(look="photo", tall=True, slides=[{"title": "Look", "picture": self.picture()}, {"title": "Done", "text": "Follow me"}])
        self.assertEqual(code, 0, out)
        self.assertEqual(self.sizes(), ["1080,1920"] * 2)

    def test_post(self):
        code, out = self.draw(look="post", name="Sam", handle="@sam", slides=[{"title": "Hi"}, {"text": "<b>plain</b> & safe"}])
        self.assertEqual(code, 0, out)
        self.assertEqual(self.sizes(), ["1080,1350"] * 2)

    def test_too_much_text_saves_nothing(self):
        code, out = self.draw(look="bold", slides=[{"title": "Fine"}, {"title": "Long", "text": "many words here " * 300}])
        self.assertEqual(code, 1, out)
        self.assertIn("Too much text on slide 2", out)
        self.assertEqual(self.sizes(), [])

    def test_missing_picture(self):
        code, out = self.draw(look="photo", slides=[{"title": "Look", "picture": "nope.png"}, {"title": "Bye"}])
        self.assertEqual(code, 1, out)
        self.assertIn("nope.png", out)


if __name__ == "__main__":
    unittest.main()
