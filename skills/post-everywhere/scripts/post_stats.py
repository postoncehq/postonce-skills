#!/usr/bin/env python3
"""Best times, scores and cover frames for the post-everywhere skill.

Needs Python 3.9+. Only `covers` and `frame` need ffmpeg. Nothing is uploaded.

  post_stats.py times  RESULT --tz America/Toronto [--after 2027-01-05T09:00-05:00]
  post_stats.py score  RESULT --post ID_OR_LINK [--post ...] [--skip ID_OR_LINK ...]
  post_stats.py covers VIDEO --out covers.jpg
  post_stats.py frame  VIDEO SECONDS --out cover.jpg

RESULT is the saved answer of get_analytics (JSON), or a CSV for one account with the columns
published_at,views and, if you have them, platform,account,post,likes,comments,shares,saves.
In a CSV without a post column, --post takes the published_at of the clip.
Use - to read it from standard input.
"""
import argparse
import csv
import json
import os
import random
import re
import shutil
import subprocess
import sys
from datetime import datetime, timedelta, timezone
from statistics import median
from urllib.parse import parse_qs, urlsplit

GROWING = timedelta(hours=48)  # younger posts are still collecting views
MIN_POSTS = 10  # an account needs this many posts before its times mean anything
MIN_WINDOW = 5  # and this many inside a window, and outside it
MIN_DAYS = 3  # on this many different days
WINDOW = 3  # hours
SHUFFLES = 1000
LUCK = 0.10  # a best time must beat 90% of random shuffles of the same views
METRICS = ("likes", "comments", "shares", "saves")


def fail(message):
    sys.exit(f"error: {message}")


def when(text):
    text = str(text).strip().replace("Z", "+00:00")
    # Python before 3.11 only reads 3 or 6 decimals.
    text = re.sub(r"\.(\d+)", lambda m: "." + m.group(1)[:6].ljust(6, "0"), text)
    try:
        value = datetime.fromisoformat(text)
    except ValueError:
        fail(f"can't read the date {text!r}. Write it like 2027-01-05T18:30-05:00")
    return value if value.tzinfo else value.replace(tzinfo=timezone.utc)


def number(value):
    if value in (None, "", "null"):
        return None
    if isinstance(value, str) and re.fullmatch(r"\s*\d{1,3}(,\d{3})+\s*", value):
        value = value.replace(",", "")
    try:
        return float(value)
    except (TypeError, ValueError):
        fail(f"can't read the number {value!r}")


def load(path):
    try:
        text = sys.stdin.read() if path == "-" else open(path, encoding="utf-8-sig").read()
    except OSError as error:
        fail(error)
    text = text.lstrip("\ufeff")
    notes = []
    if text.lstrip()[:1] not in "{[":
        lines = [line for line in text.splitlines() if line.strip(" ,;\t")]
        head = lines[0] if lines else ""
        reader = csv.reader(lines, delimiter=max(",;\t", key=head.count))
        names = [name.strip().lower().replace(" ", "_") for name in next(reader, [])]
        rows = [dict(zip(names, [cell.strip() for cell in line])) for line in reader]
        rows = [row for row in rows if row.get("published_at")]
        if not rows or not {"published_at", "views"} <= set(names):
            fail("expected get_analytics JSON, or a CSV with published_at,views")
        return [
            {
                "ids": {row.get("post") or "", row["published_at"]} - {""},
                "platform": row.get("platform") or "account",
                "account": row.get("account") or path,
                "name": row.get("account") or path,
                "at": when(row["published_at"]),
                "views": number(row.get("views")),
                **{key: number(row.get(key)) for key in METRICS},
            }
            for row in rows
        ], notes
    try:
        data = json.loads(text)
    except ValueError as error:
        fail(f"not valid JSON: {error}")
    if isinstance(data, list):  # a saved MCP answer: [{"type": "text", "text": "..."}]
        data = json.loads(data[0]["text"]) if data and "text" in data[0] else {}
    data = data.get("data", data)
    if not isinstance(data, dict) or not isinstance(data.get("posts"), list):
        fail("this isn't a get_analytics answer: there is no list of posts")
    if data.get("refreshing"):
        notes.append("PostOnce is still loading numbers. Wait a minute and call get_analytics again.")
    if data.get("truncated"):
        notes.append("The list is cut short. Ask for one account at a time with account_id.")
    for account in data.get("accounts", []):
        if account.get("metrics_status") not in (None, "ok"):
            notes.append(
                f"{account['platform']} @{account['username']}: numbers are missing ({account['metrics_status']})."
            )
    copies, undated = [], 0
    for post in data["posts"]:
        for item in post["destinations"]:
            if not item.get("published_at"):
                undated += 1
                continue
            copies.append(
                {
                    "ids": {post.get("post_id"), post.get("id"), item.get("url")} - {None},
                    "platform": item["platform"],
                    "account": item["account_id"],
                    "name": item.get("username") or item["account_id"],
                    "at": when(item["published_at"]),
                    "views": number(item.get("views")),
                    **{key: number(item.get(key)) for key in METRICS},
                }
            )
    if undated:
        notes.append(f"{undated} posts without a date were left out.")
    return copies, notes


def same(value):
    """One form for every way to write a post's id or link. Tracking is dropped, the post's own id is kept."""
    value = value.strip()
    if "://" not in value:
        return value
    link = urlsplit(value)
    host = re.sub(r"^(www|m|web)\.", "", link.netloc.lower())
    path = link.path.rstrip("/")
    query = parse_qs(link.query)
    video = re.match(r"/(?:shorts|live)/([^/]+)", path) if host == "youtube.com" else None
    if video or host == "youtu.be" or (host == "youtube.com" and "v" in query):
        return "youtube:" + (video.group(1) if video else query["v"][0] if "v" in query else path[1:])
    own = [f"{key}={query[key][0]}" for key in ("v", "story_fbid", "fbid", "id") if key in query]
    return host + path + "".join("?" + part for part in own)


def matches(copy, wanted):
    return same(wanted) in {same(value) for value in copy["ids"]}


def is_any(copy, wanted):
    return any(matches(copy, value) for value in wanted or [])


def by_account(copies):
    groups = {}
    for copy in copies:
        groups.setdefault((copy["platform"], copy["account"]), []).append(copy)
    return sorted(groups.items(), key=lambda pair: (pair[0][0], pair[1][0]["name"]))


def show(value):
    return "not reported" if value is None else f"{value:,.0f}"


def ranks(values):
    """1 for the lowest. Equal values share the middle rank."""
    order = sorted(range(len(values)), key=values.__getitem__)
    found = [0.0] * len(values)
    at = 0
    while at < len(order):
        end = at
        while end < len(order) and values[order[end]] == values[order[at]]:
            end += 1
        for index in order[at:end]:
            found[index] = (at + end + 1) / 2
        at = end
    return found


def best_window(posts, tz):
    """The 3 hours of the day that beat the rest by more than luck, or None and why.

    There are 24 windows to pick from, so the best one always looks good. To see how good luck
    alone would look, the same views are shuffled over the same posting times 1,000 times.
    """
    usual = median([post["views"] for post in posts])
    if not usual:
        return None, "its usual post has 0 views"
    total = len(posts)
    local = [post["at"].astimezone(tz) for post in posts]
    hours = [moment.hour for moment in local]
    windows = {}
    for start in range(24):
        inside = [index for index in range(total) if (hours[index] - start) % 24 < WINDOW]
        days = {local[index].date() for index in inside}
        if MIN_WINDOW <= len(inside) <= total - MIN_WINDOW and len(days) >= MIN_DAYS:
            windows[start] = inside
    if not windows:
        return None, f"no part of the day has {MIN_WINDOW} posts to compare with {MIN_WINDOW} at other times"

    def strongest(scores):
        by_hour = [0.0] * 24
        for hour, value in zip(hours, scores):
            by_hour[hour] += value
        found = []
        for start, inside in windows.items():
            count = len(inside)
            extra = sum(by_hour[(start + step) % 24] for step in range(WINDOW)) - count * (total + 1) / 2
            found.append((extra / (count * (total - count) * (total + 1) / 12) ** 0.5, start))
        return max(found)

    scores = ranks([post["views"] for post in posts])
    strength, start = strongest(scores)
    shuffled = random.Random(7)
    lucky = 0
    for _ in range(SHUFFLES):
        shuffled.shuffle(scores)
        lucky += strongest(scores)[0] >= strength - 1e-9
    inside = windows[start]
    score = median([posts[index]["views"] for index in inside]) / usual
    if (lucky + 1) / (SHUFFLES + 1) > LUCK or score < 1.1:
        return None, "the differences between times of day could easily be luck"
    minutes = median([((hours[index] - start) % 24) * 60 + local[index].minute for index in inside])
    minute = int(start * 60 + round(minutes / 15) * 15) % 1440
    return {"score": score, "count": len(inside), "start": start, "minute": minute}, None


def next_slot(minute, tz, after):
    day = after.astimezone(tz).date()
    while True:
        slot = datetime(day.year, day.month, day.day, minute // 60, minute % 60, tzinfo=tz)
        slot = slot.astimezone(timezone.utc).astimezone(tz)  # a time the clock change skips moves on
        if slot.astimezone(timezone.utc) >= after.astimezone(timezone.utc):
            return slot
        day += timedelta(days=1)


def times(args):
    try:
        from zoneinfo import ZoneInfo

        tz = ZoneInfo(args.tz)
    except Exception:
        fail(f"unknown time zone {args.tz!r}. Use a name like Europe/London (on Windows: pip install tzdata)")
    now = when(args.now) if args.now else datetime.now(timezone.utc)
    after = when(args.after) if args.after else now + timedelta(minutes=30)
    copies, notes = load(args.result)
    for (platform, _), group in by_account(copies):
        posts = [
            copy
            for copy in group
            if copy["views"] is not None and now - copy["at"] >= GROWING and not is_any(copy, args.skip)
        ]
        label = f"{platform} @{group[0]['name']}"
        if len(posts) < MIN_POSTS:
            print(f"{label}: NOT ENOUGH DATA. {len(posts)} posts to learn from, {MIN_POSTS} needed.")
            continue
        best, why = best_window(posts, tz)
        if not best:
            print(f"{label}: NO CLEAR BEST TIME. {len(posts)} posts, but {why}.")
            continue
        print(
            f"{label}: {best['start']:02d}:00-{(best['start'] + WINDOW) % 24:02d}:00 did best: "
            f"{best['score']:.1f}x its usual, from {best['count']} of {len(posts)} posts. "
            f"Next: {next_slot(best['minute'], tz, after).isoformat()}"
        )
    for note in notes:
        print(f"note: {note}")


def score(args):
    now = when(args.now) if args.now else datetime.now(timezone.utc)
    copies, notes = load(args.result)
    missing = [value for value in args.post if not any(matches(copy, value) for copy in copies)]
    rows = []
    for (platform, _), group in by_account(copies):
        others = [
            copy["views"]
            for copy in group
            if copy["views"] is not None
            and now - copy["at"] >= GROWING
            and not is_any(copy, args.post)
            and not is_any(copy, args.skip)
        ]
        usual = median(others) if len(others) >= 3 else None
        for copy in group:
            if is_any(copy, args.post):
                result = copy["views"] / usual if usual and copy["views"] is not None else None
                rows.append((result, copy, usual, len(others)))
    rows.sort(key=lambda row: (row[0] is not None, row[0] or 0), reverse=True)
    print("| Where | Score | Views | Its usual | Likes | Comments | Shares | Saves | Age |")
    print("|---|---|---|---|---|---|---|---|---|")
    for result, copy, usual, count in rows:
        hours = (now - copy["at"]).total_seconds() / 3600
        cells = [
            f"{copy['platform']} @{copy['name']}",
            f"{result:.1f}x" if result is not None else "no score",
            show(copy["views"]),
            f"{show(usual)} ({count} posts)" if usual is not None else f"unknown ({count} posts)",
            *[show(copy[key]) for key in METRICS],
            f"{hours:.0f}h" + (" (too early)" if hours < 48 else ""),
        ]
        print("| " + " | ".join(cells) + " |")
        if result is not None and 0.7 <= result < 1 and hours < 168:
            notes.append(
                f"{copy['platform']} @{copy['name']}: too early to call it below usual. "
                "It is compared with older posts that had more time to collect views."
            )
        if usual is not None and count < 10:
            notes.append(f"{copy['platform']} @{copy['name']}: its usual rests on only {count} posts.")
    for value in missing:
        notes.append(f"{value} isn't in these numbers. It may be older than the range, not live, or on another platform.")
    for note in notes:
        print(f"note: {note}")


def run(command):
    done = subprocess.run(command, capture_output=True, text=True)
    if done.returncode:
        fail((done.stderr.strip().splitlines() or ["ffmpeg failed"])[-1])
    return done.stdout


def need_ffmpeg():
    if not (shutil.which("ffmpeg") and shutil.which("ffprobe")):
        fail("this needs ffmpeg. Ask the user before installing it, or ask them for the moment they want")


def duration(video):
    need_ffmpeg()
    probe = ["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", video]
    try:
        return float(run(probe))
    except ValueError:
        fail("can't read how long this video is")


def covers(args):
    length = duration(args.video)
    if length < 1:
        fail("this video is under a second long, too short to choose from")
    # The middle of each of 12 equal parts, so neither a fade-in nor a fade-out is picked.
    moments = [length * (index + 0.5) / 12 for index in range(12)]
    command = ["ffmpeg", "-y", "-v", "error"]
    for moment in moments:
        command += ["-ss", f"{moment:.3f}", "-i", args.video]
    fit = "scale=270:480:force_original_aspect_ratio=decrease,pad=270:480:(ow-iw)/2:(oh-ih)/2,setsar=1"
    chain = "".join(f"[{i}:v]trim=end_frame=1,{fit}[f{i}];" for i in range(12))
    layout = "|".join(f"{(i % 4) * 280}_{(i // 4) * 490}" for i in range(12))
    chain += "".join(f"[f{i}]" for i in range(12)) + f"xstack=inputs=12:layout={layout}:fill=white"
    run(command + ["-filter_complex", chain, "-frames:v", "1", "-update", "1", args.out])
    print(f"The video is {length:.1f} seconds long.")
    print(f"{args.out}: 3 rows of 4, left to right")
    for row in range(3):
        print("  ".join(f"{moments[row * 4 + column]:.2f}s" for column in range(4)))


def frame(args):
    length = duration(args.video)
    if not 0 <= args.seconds < length:
        fail(f"pick a moment from 0 to {length:.1f} seconds")
    before = os.stat(args.out).st_mtime_ns if os.path.exists(args.out) else None
    run(
        ["ffmpeg", "-y", "-v", "error", "-ss", str(args.seconds), "-i", args.video]
        + ["-frames:v", "1", "-q:v", "2", "-update", "1", args.out]
    )
    if not os.path.exists(args.out) or os.stat(args.out).st_mtime_ns == before:
        fail("there is no frame at that moment. Pick an earlier one")
    print(f"{args.out} (TikTok: video_cover_timestamp_ms {round(args.seconds * 1000)})")


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    commands = parser.add_subparsers(dest="command", required=True)
    part = commands.add_parser("times", help="each account's best time of day")
    part.add_argument("result")
    part.add_argument("--tz", required=True, help="the user's time zone, like America/Toronto")
    part.add_argument("--after", help="earliest moment for the next slot; default: in 30 minutes")
    part.add_argument("--skip", action="append", help="a post to leave out, such as a trial reel")
    part.add_argument("--now", help=argparse.SUPPRESS)
    part.set_defaults(run=times)
    part = commands.add_parser("score", help="one clip against each account's usual")
    part.add_argument("result")
    part.add_argument("--post", action="append", required=True, help="PostOnce post id or public link")
    part.add_argument("--skip", action="append", help="a post to leave out of the usual, such as a trial reel")
    part.add_argument("--now", help=argparse.SUPPRESS)
    part.set_defaults(run=score)
    part = commands.add_parser("covers", help="12 frames on one sheet")
    part.add_argument("video")
    part.add_argument("--out", required=True)
    part.set_defaults(run=covers)
    part = commands.add_parser("frame", help="save one frame as the cover")
    part.add_argument("video")
    part.add_argument("seconds", type=float)
    part.add_argument("--out", required=True)
    part.set_defaults(run=frame)
    args = parser.parse_args()
    args.run(args)


if __name__ == "__main__":
    main()
