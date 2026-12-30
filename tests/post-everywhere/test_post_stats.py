"""Run: python3 tests/post-everywhere/test_post_stats.py"""
import json
import subprocess
import sys
import unittest
from pathlib import Path

HERE = Path(__file__).resolve()
SCRIPT = next(
    path
    for path in (
        HERE.parents[2] / "skills/post-everywhere/scripts/post_stats.py",
        HERE.parents[2] / "post-everywhere/scripts/post_stats.py",
    )
    if path.exists()
)
NOW = "2027-01-20T12:00:00Z"


def answer(posts, **extra):
    """posts: (id, published_at, views)"""
    return {
        "data": {
            "accounts": [{"platform": "tiktok", "username": "ana", "metrics_status": "ok", **extra}],
            "posts": [
                {
                    "id": f"pp:{name}",
                    "post_id": name,
                    "destinations": [
                        {
                            "platform": "tiktok",
                            "account_id": "a1",
                            "username": "ana",
                            "url": f"https://tiktok.com/{name}?utm=1",
                            "published_at": at,
                            "views": views,
                            "likes": 0,
                            "saves": None,
                        }
                    ],
                }
                for name, at, views in posts
            ],
        }
    }


def run(command, data, *more):
    text = data if isinstance(data, str) else json.dumps(data)
    done = subprocess.run(
        [sys.executable, str(SCRIPT), command, "-", *more, "--now", NOW], input=text, capture_output=True, text=True
    )
    return done.stdout + done.stderr


def evenings(hour, views, days=range(1, 7), tag="e"):
    return [(f"{tag}{day}", f"2027-01-{day:02d}T{hour:02d}:10:00.5+00:00", views) for day in days]


class Times(unittest.TestCase):
    def test_finds_the_better_window_in_the_users_time_zone(self):
        posts = evenings(23, 400) + evenings(14, 100, range(1, 9), "d")
        out = run("times", answer(posts), "--tz", "America/Toronto")
        self.assertIn("4.0x its usual, from 6 of 14 posts", out)
        self.assertIn("Next: 2027-01-20T18:15:00-05:00", out)  # 23:10 UTC is 18:10 in Toronto

    def test_after_moves_the_slot(self):
        posts = evenings(23, 400) + evenings(14, 100, range(1, 9), "d")
        out = run("times", answer(posts), "--tz", "America/Toronto", "--after", "2027-01-27T20:00:00-05:00")
        self.assertIn("Next: 2027-01-28T18:15:00-05:00", out)

    def test_summer_time_keeps_the_local_hour(self):
        posts = evenings(23, 400) + evenings(14, 100, range(1, 9), "d")
        out = run("times", answer(posts), "--tz", "America/Toronto", "--after", "2027-06-01T00:00:00-04:00")
        self.assertIn("Next: 2027-06-01T18:15:00-04:00", out)

    def test_too_few_posts(self):
        self.assertIn("NOT ENOUGH DATA. 6 posts", run("times", answer(evenings(23, 400)), "--tz", "UTC"))

    def test_young_and_skipped_posts_do_not_count(self):
        posts = evenings(23, 400) + [("new", "2027-01-20T01:00:00Z", 1)]
        self.assertIn("5 posts", run("times", answer(posts), "--tz", "UTC", "--skip", "e1"))

    def test_one_viral_post_does_not_make_a_best_time(self):
        posts = evenings(9, 100, range(1, 13)) + evenings(20, 90, range(1, 5), "n") + [("viral", "2027-01-08T20:00:00Z", 90000)]
        self.assertIn("NO CLEAR BEST TIME", run("times", answer(posts), "--tz", "UTC"))

    def test_same_hour_every_day_is_not_a_finding(self):
        self.assertIn("NO CLEAR BEST TIME", run("times", answer(evenings(9, 100, range(1, 15))), "--tz", "UTC"))

    def test_luck_is_not_a_best_time(self):
        import random

        found = 0
        for seed in range(20):
            dice = random.Random(seed)
            posts = [
                (f"p{n}", f"2027-01-{n % 17 + 1:02d}T{dice.randrange(24):02d}:00:00Z", int(dice.lognormvariate(6, 1)))
                for n in range(60)
            ]
            found += "did best" in run("times", answer(posts), "--tz", "UTC")
        self.assertLessEqual(found, 5)  # about 1 in 10 is expected

    def test_a_time_the_clock_change_skips(self):
        posts = evenings(7, 400) + evenings(14, 100, range(1, 9), "d")  # 02:10 in Toronto
        out = run("times", answer(posts), "--tz", "America/Toronto", "--after", "2027-03-14T00:00:00-05:00")
        self.assertIn("Next: 2027-03-14T03:15:00-04:00", out)

    def test_zero_views(self):
        self.assertIn("0 views", run("times", answer(evenings(9, 0, range(1, 15))), "--tz", "UTC"))

    def test_csv(self):
        rows = "platform,account,published_at,views\n" + "".join(f"x,ana,{at},{views}\n" for _, at, views in evenings(9, 5))
        self.assertIn("x @ana: NOT ENOUGH DATA. 6 posts", run("times", rows, "--tz", "UTC"))

    def test_two_column_csv(self):
        rows = "published_at,views\n" + "".join(f"{at},{views}\n" for _, at, views in evenings(9, 5))
        self.assertIn("NOT ENOUGH DATA. 6 posts", run("times", rows, "--tz", "UTC"))
        self.assertIn("| 1.0x | 5 |", run("score", rows, "--post", "2027-01-03T09:10:00.5+00:00"))

    def test_csv_from_a_spreadsheet(self):
        rows = "\ufeffPublished at;Views\r\n" + "".join(f"{at};1,200\r\n" for _, at, _ in evenings(9, 5)) + ";\r\n"
        self.assertIn("| 1.0x | 1,200 |", run("score", rows, "--post", "2027-01-03T09:10:00.5+00:00"))
        self.assertIn("error: can't read the date", run("times", "published_at,views\n1/5/2027 18:30,4", "--tz", "UTC"))

    def test_missing_parts(self):
        self.assertIn("error: this isn't", run("times", {"data": None}, "--tz", "UTC"))
        out = run("times", answer(evenings(9, 5) + [("x", None, 5)]), "--tz", "UTC")
        self.assertIn("6 posts to learn from", out)
        self.assertIn("1 posts without a date", out)

    def test_bad_input(self):
        self.assertIn("error: unknown time zone", run("times", answer([]), "--tz", "Mars"))
        self.assertIn("error: this isn't a get_analytics answer", run("times", {"error": "no"}, "--tz", "UTC"))
        self.assertIn("reconnect", run("times", answer([], metrics_status="reconnect"), "--tz", "UTC"))


class Score(unittest.TestCase):
    def test_usual_leaves_the_clip_out(self):
        posts = evenings(9, 100) + [("clip", "2027-01-17T09:00:00Z", 450)]
        out = run("score", answer(posts), "--post", "https://tiktok.com/clip")
        self.assertIn("| tiktok @ana | 4.5x | 450 | 100 (6 posts) | 0 | not reported | not reported | not reported | 75h |", out)
        self.assertIn("rests on only 6 posts", out)

    def test_links_that_differ_only_after_the_question_mark(self):
        data = answer(evenings(9, 100) + [("clip", "2027-01-17T09:00:00Z", 450)])
        for index, post in enumerate(data["data"]["posts"]):
            post["destinations"][0]["url"] = f"https://www.youtube.com/watch?v=v{index}&utm=1"
        for link in ("https://youtu.be/v6?si=a", "https://youtube.com/shorts/v6", "https://www.youtube.com/watch?v=v6"):
            out = run("score", data, "--post", link)
            self.assertEqual(out.count("| tiktok @ana"), 1, out)
            self.assertIn("| 4.5x |", out)

    def test_a_young_clip_just_under_usual_is_not_a_loss(self):
        out = run("score", answer(evenings(9, 100) + [("clip", "2027-01-17T09:00:00Z", 80)]), "--post", "clip")
        self.assertIn("too early to call it below usual", out)

    def test_early_missing_and_thin(self):
        posts = [("clip", "2027-01-20T09:00:00Z", 450)]
        out = run("score", answer(posts), "--post", "clip", "--post", "gone")
        self.assertIn("no score", out)
        self.assertIn("3h (too early)", out)
        self.assertIn("gone isn't in these numbers", out)


if __name__ == "__main__":
    unittest.main()
