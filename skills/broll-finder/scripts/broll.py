#!/usr/bin/env python3
"""Turn your camera roll into a library your AI can edit from. Needs Python 3.9+ and ffmpeg; nothing else.

Originals are only ever opened for reading. Everything this tool makes goes in
one folder, ~/broll-finder unless you pass --home.

Run `broll.py --help` for the commands and `broll.py COMMAND --help` for options.
"""
import argparse
import base64
import contextlib
import csv
import datetime as dt
import fnmatch
import hashlib
import hmac
import http.server
import importlib.util
import json
import math
import os
import re
import secrets
import shutil
import sqlite3
import struct
import subprocess
import sys
import tempfile
import threading
import time
import unicodedata
import urllib.parse
import urllib.request
import webbrowser
import zlib
from concurrent.futures import ThreadPoolExecutor

VIDEO = {".mp4", ".mov", ".m4v", ".avi", ".mkv", ".webm", ".3gp", ".mts", ".m2ts", ".mpg", ".mpeg", ".wmv"}
HEIC = {".heic", ".heif"}
PHOTO = {".jpg", ".jpeg", ".webp", ".png"} | HEIC
BUNDLES = (".photoslibrary", ".fcpbundle", ".imovielibrary", ".app", ".lrlibrary", ".aplibrary", ".theater")
MARKER = ".broll-finder"  # marks folders this tool made, so a scan never picks up its own clips
MIN_SECONDS = 2.0
SCREEN = re.compile(r"screen[ _-]?(shot|recording|recorder|capture|record)|rpreplay|simulator screen", re.I)
PRIVATE = re.compile(
    r"(?<![a-z])(passports?|visa|driv(er|ing)s?[ _-]?licen[cs]e|licen[cs]e|id[ _-]?cards?|identity|"
    r"(credit|debit|bank)[ _-]?cards?|bank[ _-]?statements?|payslips?|tax(es)?|medical|ssn|"
    r"private|hidden|locked|my[ _-]?eyes[ _-]?only|nudes?|nsfw|intimate)(?![a-z])", re.I)
# Apps whose files are often recognisable by name even after they leave the app's folder.
APPS = {
    "whatsapp": r"whatsapp|-wa\d{4}", "snapchat": r"snapchat", "telegram": r"telegram",
    "messenger": r"messenger|received_\d+", "instagram": r"instagram", "tiktok": r"tiktok|musically",
    "signal": r"(?<![a-z])signal(?![a-z])", "viber": r"viber", "facebook": r"facebook|fb_img",
}
# Scenes a Mac can recognise by itself. They are held back, not dropped: a pool can be a holiday.
HOLD = {"bed", "bedroom", "bedding", "pillow", "crib", "bath", "bathroom", "bathroom_room", "bathrobe", "shower",
        "toilet_seat", "swimsuit", "swimming", "pool", "sunbathing", "credit_card", "passport"}
WATER = {"swimsuit", "swimming", "pool", "sunbathing"}  # often wrong: a blue gym mat can pass for a pool
WEAK = "a weak guess"
PEOPLE = {"people", "adult", "child", "baby"}
PRIVATE_REASONS = ("private", "hidden by the person")
# Sheets are about 1320 x 1500 pixels. Models count image tokens differently, so give a range.
TOKENS_PER_SHEET = (1500, 3000)
BEATS = ("before", "struggle", "turning point", "win", "after")  # where in a story a clip fits
ENERGY = ("low", "medium", "high")
SHOTS = ("close", "medium", "wide", "pov", "screen")
SHEET_W, SHEET_H, BAR = 1320, 1500, 16
CELLS = {"tall": (132, 234), "wide": (264, 148), "square": (188, 188)}
SMALL = {"tall": (72, 126), "wide": (144, 80), "square": (102, 102)}  # for the blurred first look


class Stop(Exception):
    """A problem the person can fix. Shown without a traceback."""


# ---------- small helpers ----------

def say(*a):
    print(*a, flush=True)


def tool(name):
    path = shutil.which(name)
    if not path:
        raise Stop(f"{name} was not found. Install ffmpeg (it includes ffprobe): "
                   "macOS `brew install ffmpeg`, Windows `winget install ffmpeg`, Linux `sudo apt install ffmpeg`.")
    return path


def run(cmd, cwd=None, data=None, timeout=180):
    """Run a command and return (output bytes, error text). Error text is empty on success."""
    try:
        kw = {"input": data} if data is not None else {"stdin": subprocess.DEVNULL}
        p = subprocess.run(cmd, cwd=cwd, stdout=subprocess.PIPE, stderr=subprocess.PIPE, timeout=timeout, **kw)
    except subprocess.TimeoutExpired:
        return b"", "timed out"
    if p.returncode:
        return p.stdout, p.stderr.decode("utf-8", "replace").strip()[-300:] or f"exit code {p.returncode}"
    return p.stdout, ""


def write_atomic(path, data):
    """Write via a temporary file, so an interruption never leaves half a file."""
    if isinstance(data, str):
        data = data.encode("utf-8")
    tmp = f"{path}.{os.getpid()}.part"
    with open(tmp, "wb") as f:
        f.write(data)
    os.replace(tmp, path)


def write_json(path, obj):
    write_atomic(path, json.dumps(obj, indent=1, ensure_ascii=False) + "\n")


def read_json(path, default):
    if not os.path.exists(path):
        return default
    with open(path, encoding="utf-8") as f:
        return json.load(f)


def slug(text, limit=60):
    words = re.sub(r"[^\w]+", " ", str(text).lower().replace("_", " ")).split()
    out = ""
    for w in words:
        if out and len(out) + len(w) + 1 > limit:
            break
        out = f"{out}-{w}" if out else w[:limit]
    return out or "clip"


def label(row):
    return ("p" if row["kind"] == "photo" else "v") + str(row["id"])


def file_id(text):
    m = re.fullmatch(r"[vp]?(\d+)", str(text).strip().lower())
    if not m:
        raise Stop(f"'{text}' is not a file ID. IDs look like v12 or p7.")
    return int(m.group(1))


def workers():
    return max(1, min(4, (os.cpu_count() or 2) // 2))


HEAVY = threading.BoundedSemaphore(2)  # several 4K videos at once can bring a computer to a halt


def decode(r, before, after, cwd, timeout=180):
    """Run ffmpeg on one original. Big videos take turns and use the graphics chip where there is one."""
    base = [tool("ffmpeg"), "-v", "error", "-y"]
    if r["kind"] == "photo" or r["w"] * r["h"] < 3_000_000:
        return run(base + before + after, cwd, timeout=timeout)
    with HEAVY:
        out, err = run(base + ["-hwaccel", "auto"] + before + after, cwd, timeout=timeout)
        return run(base + before + after, cwd, timeout=timeout) if err or (after[-1] == "-" and not out) else (out, err)


def each(fn, items, threads):
    """Run fn over items in parallel, results in order. Stopping drops the work that has not begun."""
    ex = ThreadPoolExecutor(max(1, threads))
    try:
        yield from ex.map(fn, items)
    finally:
        ex.shutdown(wait=True, cancel_futures=True)


# ---------- the project ----------

class Project:
    def __init__(self, home):
        self.home = os.path.abspath(os.path.expanduser(home))
        os.makedirs(self.home, exist_ok=True)
        marker = self.path(MARKER)
        if not os.path.exists(marker):
            write_atomic(marker, "Made by broll-finder. Scans skip this folder.\n")
        for d in ("cells", "sheets", "strips", "previews"):
            os.makedirs(self.path(d), exist_ok=True)
        self.db = sqlite3.connect(self.path("project.db"), timeout=30)
        self.db.row_factory = sqlite3.Row
        self.db.executescript("""
            create table if not exists files(
              id integer primary key, path text unique, source text, rel text, kind text, size int, mtime real,
              quick text, duration real, w int, h int, fps real, hdr text, orient int default 1,
              date text, date_from text, status text, reason text, frames text, hashes text,
              checked int default 0, mode text default 'find', taken text, turn int default 0,
              me real, me_at text);
            create index if not exists files_status on files(status);
            create index if not exists files_quick on files(quick);
            create table if not exists sheets(name text primary key, ids text, reviewed int default 0, tiles text);
            create table if not exists moments(
              id integer primary key, file int, start real, stop real, data text, unique(file, start, stop));
            create table if not exists settings(key text primary key, value text);
            create table if not exists prints(key text primary key, bits text);
        """)
        for table, col, kind in (("files", "checked", "int default 0"), ("files", "mode", "text default 'find'"),
                                 ("files", "taken", "text"), ("files", "turn", "int default 0"), ("files", "me", "real"),
                                 ("files", "me_at", "text"), ("sheets", "tiles", "text")):
            if col not in {r[1] for r in self.db.execute(f"pragma table_info({table})")}:
                self.db.execute(f"alter table {table} add column {col} {kind}")  # a project made by an earlier version

    def path(self, *parts):
        return os.path.join(self.home, *parts)

    def get(self, key, default=None):
        r = self.db.execute("select value from settings where key=?", (key,)).fetchone()
        return json.loads(r[0]) if r else default

    def set(self, key, value):
        self.db.execute("insert or replace into settings values(?,?)", (key, json.dumps(value)))
        self.db.commit()

    def file(self, fid):
        r = self.db.execute("select * from files where id=?", (fid,)).fetchone()
        if not r:
            raise Stop(f"There is no file with ID {fid}.")
        return r

    def mark(self, fid, status, reason=None):
        self.db.execute("update files set status=?, reason=? where id=?", (status, reason, fid))
        if status == "skipped":
            self.drop_cells(fid)

    def cells(self, fid):
        return self.path("cells", f"{fid}.z")

    def drop_cells(self, fid):
        if os.path.exists(self.cells(fid)):
            os.remove(self.cells(fid))

    def count(self, where, *args):
        return self.db.execute(f"select count(*) from files where {where}", args).fetchone()[0]

    def choices(self):
        return read_json(self.path("choices.json"), {})

    def need_consent(self):
        if not self.get("consent"):
            raise Stop("Stop: the person has not agreed yet. Tell them that small stills will go to the AI model "
                       "they are using while full videos stay on their computer, ask which folders, apps or dates "
                       "to leave out, then run `consent --agreed`.")


# ---------- reading files (never writing to them) ----------

def exif(path):
    """Orientation (1-8) and date from a JPEG or HEIC, without any image library."""
    with open(path, "rb") as f:
        head = f.read(262144)
    orient = 1
    i = head.find(b"Exif\0\0")
    if i >= 0 and head[:2] == b"\xff\xd8":
        t = head[i + 6:]
        try:
            e = "<" if t[:2] == b"II" else ">"
            at = struct.unpack(e + "I", t[4:8])[0]
            for k in range(struct.unpack(e + "H", t[at:at + 2])[0]):
                tag, _, _, val = struct.unpack(e + "HHIH", t[at + 2 + k * 12:at + 12 + k * 12])
                if tag == 0x0112 and 1 <= val <= 8:
                    orient = val
        except struct.error:
            pass
    m = re.search(rb"((?:19|20)\d\d):(\d\d):(\d\d) (\d\d:\d\d):\d\d", head)
    if not m:
        return orient, None
    y, mo, d, clock_time = [x.decode() for x in m.groups()]
    day = valid_date(y, mo, d)
    return orient, f"{day}T{clock_time}" if day else None


def valid_date(y, m, d):
    try:
        return dt.date(int(y), int(m), int(d)).isoformat()
    except ValueError:
        return None


def name_date(name):
    for m in re.finditer(r"(?<!\d)((?:19|20)\d\d)[-_.]?(\d\d)[-_.]?(\d\d)(?=\D|\d{6}|$)", name):
        d = valid_date(*m.groups())
        if d and d <= dt.date.today().isoformat():
            t = re.match(r"[-_ T]*([01]\d|2[0-3])[-_.:]?([0-5]\d)[-_.:]?[0-5]\d(?!\d)", name[m.end():])
            return f"{d}T{t.group(1)}:{t.group(2)}" if t else d
    return None


def probe(path, kind):
    """Size, length, colour type and date. Width and height are as displayed, after rotation."""
    out, err = run([tool("ffprobe"), "-v", "error", "-show_streams", "-show_format", "-of", "json", path], timeout=60)
    if err:
        return {"error": "unreadable"}
    q = json.loads(out)
    s = next((s for s in q.get("streams", []) if s.get("codec_type") == "video"
              and not s.get("disposition", {}).get("attached_pic")), None)
    if not s or not s.get("width"):
        return {"error": "unreadable"}
    w, h, orient, date, date_from = s["width"], s["height"], 1, None, None
    if kind == "photo":
        orient, date = exif(path)
        turned = orient >= 5
    else:
        rot = next((d["rotation"] for d in s.get("side_data_list", []) if "rotation" in d),
                   s.get("tags", {}).get("rotate", 0))
        turned = round(abs(float(rot))) % 180 == 90
        sar = s.get("sample_aspect_ratio", "1:1").split(":")
        if len(sar) == 2 and sar[0].isdigit() and int(sar[0]) and int(sar[1]):
            w = round(w * int(sar[0]) / int(sar[1]))
        tags = {k.lower(): v for k, v in {**s.get("tags", {}), **q["format"].get("tags", {})}.items()}
        local, utc = tags.get("com.apple.quicktime.creationdate", ""), tags.get("creation_time", "")
        if re.match(r"\d{4}-\d\d-\d\d", local):
            date = local[:16]
        elif re.match(r"\d{4}-\d\d-\d\dT\d\d:\d\d", utc):
            try:
                stamp = dt.datetime.strptime(utc[:16], "%Y-%m-%dT%H:%M").replace(tzinfo=dt.timezone.utc)
                date = stamp.astimezone().strftime("%Y-%m-%dT%H:%M") if stamp.year > 1990 else None
            except (ValueError, OverflowError):
                date = None
    if date:
        date_from = "recorded"
    if turned:
        w, h = h, w
    dovi = next((d.get("dv_profile") for d in s.get("side_data_list", []) if "dv_profile" in d), None)
    hdr = {"arib-std-b67": "hlg", "smpte2084": "pq"}.get(s.get("color_transfer"))
    try:
        a, b = s.get("avg_frame_rate", "0/1").split("/")
        fps = float(a) / float(b)
    except (ValueError, ZeroDivisionError):
        fps = 0
    dur = 0 if kind == "photo" else float(s.get("duration") or q["format"].get("duration") or 0)
    r = dict(w=w, h=h, duration=dur, fps=fps, hdr=hdr, orient=orient, date=date and date[:10], taken=date,
             date_from=date_from)
    if dovi == 5:  # its base picture has no standard colours, so it would come out green and purple
        r["error"] = "unsupported"
    elif kind == "video" and dur < MIN_SECONDS:
        r["error"] = "too short"
    return r


def quick_hash(path, size):
    h = hashlib.sha256(str(size).encode())
    with open(path, "rb") as f:
        h.update(f.read(65536))
        if size > 131072:
            f.seek(size // 2)
            h.update(f.read(65536))
            f.seek(-65536, 2)
            h.update(f.read(65536))
    return h.hexdigest()


def excluded(rel, patterns):
    low = rel.replace(os.sep, "/").lower()
    for p in patterns:
        q = p.strip().strip("/").lower()
        if not q:
            continue
        if q in APPS and re.search(APPS[q], low):
            return True
        if any(c in q for c in "*?["):
            if fnmatch.fnmatch(low, q) or fnmatch.fnmatch(low.rsplit("/", 1)[-1], q) or fnmatch.fnmatch(low, q + "/*"):
                return True
        elif f"/{q}/" in f"/{low}/" or low.rsplit("/", 1)[-1].startswith(q + "."):
            return True
    return False


def plain(path):
    return unicodedata.normalize("NFC", path.replace("\\", "/")).strip("/").lower()


def in_use(path, used):
    """Is this file named in a library the person already has? used: full paths or the last parts of one."""
    parts = plain(path).split("/")
    return any("/".join(parts[i:]) in used for i in range(len(parts)))


def cmd_used(pr, a):
    """Read which originals another library already used, in any JSON or CSV catalog. Nothing in it is changed."""
    p = os.path.abspath(os.path.expanduser(a.catalog))
    files = [os.path.join(p, n) for n in sorted(os.listdir(p)) if n.lower().endswith((".json", ".csv"))] \
        if os.path.isdir(p) else [p]
    names, clips = set(), set(pr.get("used_clips", []))

    def gather(x):
        if isinstance(x, dict):
            x = list(x.values())
        if isinstance(x, list):
            for y in x:
                gather(y)
        elif isinstance(x, str) and os.path.splitext(x)[1].lower() in VIDEO | PHOTO:
            names.add(plain(x))
            clip = os.path.normpath(os.path.join(os.path.dirname(f), x))
            if clip.startswith(os.path.dirname(f) + os.sep) and os.path.exists(clip):
                clips.add(clip)  # a finished clip of that library, to spot repeats with

    for f in files:
        try:
            with open(f, encoding="utf-8-sig", newline="") as fh:
                gather(list(csv.reader(fh)) if f.lower().endswith(".csv") else json.load(fh))
        except (OSError, ValueError) as e:
            raise Stop(f"Could not read {f}: {e}")
    if not names:
        raise Stop("No video or photo names were found there. Give a catalog file, or the folder it is in.")
    used = set(pr.get("used", [])) | names
    pr.set("used", sorted(used))
    pr.set("used_clips", sorted(clips))
    busy = {r["id"] for r in moment_rows(pr)}
    gone = [r["id"] for r in pr.db.execute("select * from files where status<>'skipped' and mode='find'")
            if r["id"] not in busy and r["reason"] != "restored" and in_use(r["path"], used)]
    leave_out(pr, gone, "already in a library")
    say(f"Found {len(names)} file names there. Left out {len(gone)} files now; later scans skip them too.")
    if clips:
        say(f"`pick` will also compare new moments with the {len(clips)} finished clips and photos in that library.")


def date_block(row, rules):
    """Why the date rules leave this file out, or None. Unknown dates stay out when rules are on."""
    if not (rules["after"] or rules["before"] or rules["skip"]):
        return None
    d = row["date"]
    if not d or (row["date_from"] == "file" and not rules.get("file_dates")):
        return "no reliable date"
    if (rules["after"] and d < rules["after"]) or (rules["before"] and d > rules["before"]):
        return "outside dates"
    # A name can be in UTC and a day off the local date. When leaving days out, either one counts.
    other = (name_date(os.path.basename(row["rel"])) or d)[:10]
    if any(a <= x <= b for a, b in rules["skip"] for x in (d, other)):
        return "excluded"
    return None


def parse_day(text):
    try:
        return dt.date.fromisoformat(text).isoformat()
    except ValueError:
        raise Stop(f"'{text}' is not a date. Use YYYY-MM-DD.")


def update_rules(pr, a):
    pats = pr.get("exclude", [])
    pats += [p for p in (a.exclude or []) if p not in pats]
    pr.set("exclude", pats)
    rules = pr.get("dates", {"after": None, "before": None, "skip": []})
    if a.after:
        rules["after"] = parse_day(a.after)
    if a.before:
        rules["before"] = parse_day(a.before)
    for span in a.exclude_dates or []:
        ends = span.split("..")
        rules["skip"].append([parse_day(ends[0]), parse_day(ends[-1])])
    if a.file_dates:
        rules["file_dates"] = True
    pr.set("dates", rules)
    return pats, rules


def cmd_scan(pr, a):
    tool("ffmpeg")
    pats, rules = update_rules(pr, a)
    if a.photos:
        pr.set("photos", True)
    if a.screens:
        pr.set("screens", True)
    screens = pr.get("screens")
    mode = "label" if a.label else "find"
    photos = a.label or pr.get("photos")
    todo, seen, bundles, tally = [], 0, [], {}
    for folder in a.folder:
        root = os.path.abspath(os.path.expanduser(folder))
        if not os.path.isdir(root):
            raise Stop(f"Folder not found: {root}")
        for d, dirs, names in os.walk(root):
            if MARKER in names:
                dirs[:] = []
                continue
            bundles += [os.path.join(d, x) for x in dirs if x.lower().endswith(BUNDLES)]
            dirs[:] = sorted(x for x in dirs if not x.startswith((".", "$")) and not x.lower().endswith(BUNDLES)
                             and x not in ("node_modules", "System Volume Information"))
            for n in sorted(names):
                ext = os.path.splitext(n)[1].lower()
                kind = "video" if ext in VIDEO else "photo" if ext in PHOTO else None
                if n.startswith("."):
                    continue
                if kind:
                    top = os.path.relpath(d, root).split(os.sep)[0]
                    tally.setdefault((root, top), {"video": 0, "photo": 0})[kind] += 1
                if not kind or (kind == "photo" and not photos):
                    continue
                p = os.path.join(d, n)
                try:
                    st = os.stat(p)
                except OSError:
                    continue
                if os.path.islink(p):
                    continue
                seen += 1
                todo.append((p, root, os.path.relpath(p, root), kind, st))
    old = {r["path"]: r for r in pr.db.execute("select * from files")}
    used, fresh = set(pr.get("used", [])), []

    def by_name(root, rel, kind):
        if excluded(rel, pats):
            return "excluded"
        if PRIVATE.search(rel):
            return "private name"
        if not screens and not a.label and (SCREEN.search(rel) or (kind == "photo" and rel.lower().endswith(".png"))):
            return "screen capture"
        if used and not a.label and in_use(os.path.join(root, rel), used):
            return "already in a library"
        return None

    for p, root, rel, kind, st in todo:
        r = old.get(p)
        if r and r["size"] == st.st_size and abs(r["mtime"] - st.st_mtime) < 1 and r["mode"] == mode:
            why = by_name(root, rel, kind) or date_block(r, rules)
            if why == "already in a library" and r["status"] != "skipped":
                continue  # `used` decided about this one already
            if why and r["reason"] != why and not (r["reason"] == "restored"):
                leave_out(pr, r["id"], why)
                continue
            lifted = r["status"] == "skipped" and r["reason"] in (
                "excluded", "outside dates", "no reliable date", "screen capture") and not why
            if not lifted:
                continue
        fresh.append((p, root, rel, kind, st))

    def look(x):
        p, root, rel, kind, st = x
        why = by_name(root, rel, kind)
        if why:  # files left out by name are not even opened
            return x, {"error": why}
        if getattr(st, "st_flags", 0) & 0x40000000:  # still in iCloud: opening it would download it
            return x, {"error": "cloud only"}
        if kind == "photo" and rel.lower().endswith(tuple(HEIC)) and not heic_tool():
            return x, {"error": "unsupported"}
        try:
            q = probe(p, kind)
            if a.label and q.get("error") == "too short" and q["duration"] >= .4:
                q.pop("error")  # a one-second clip is normal in a B-roll folder
            if not q.get("error"):
                q["quick"] = quick_hash(p, st.st_size)
        except OSError:
            q = {"error": "unreadable"}
        return x, q

    done = 0
    if fresh:
        for x, q in each(look, fresh, workers() * 2):
            p, root, rel, kind, st = x
            if not q.get("date"):
                q["taken"] = name_date(os.path.basename(p))
                q["date_from"] = "name" if q["taken"] else "file"
                q["date"] = (q["taken"] or "")[:10] or dt.date.fromtimestamp(st.st_mtime).isoformat()
            why = q.get("error") or date_block({**q, "rel": rel}, rules)
            if not why:
                twin = pr.db.execute("select id from files where quick=? and path<>? and (status<>'skipped' or "
                                     "reason in (?,?))", (q["quick"], p, *PRIVATE_REASONS)).fetchone()
                why = "duplicate file" if twin else "same evening as a private clip" if any(
                    near(q.get("taken"), t) for t in pr.get("private_times", [])) else None
            pr.db.execute("""insert into files(path,source,rel,kind,size,mtime,quick,duration,w,h,fps,hdr,orient,
                date,date_from,status,reason,mode,taken) values(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)
                on conflict(path) do update set size=excluded.size,mtime=excluded.mtime,quick=excluded.quick,
                duration=excluded.duration,w=excluded.w,h=excluded.h,fps=excluded.fps,hdr=excluded.hdr,
                orient=excluded.orient,date=excluded.date,date_from=excluded.date_from,status=excluded.status,
                reason=excluded.reason,mode=excluded.mode,taken=excluded.taken,me=null,me_at=null""",
                (p, root, rel, kind, st.st_size, st.st_mtime, q.get("quick"), q.get("duration"), q.get("w"),
                 q.get("h"), q.get("fps"), q.get("hdr"), q.get("orient", 1), q["date"], q["date_from"],
                 "skipped" if why else "new", why, mode, q.get("taken")))
            done += 1
            if done % 50 == 0:
                pr.db.commit()
            if done % 500 == 0:
                say(f"  checked {done} of {len(fresh)}")
    pr.db.commit()
    say(f"Using {seen} files, {len(fresh)} new or changed.")
    say("Seen on disk (compare with what the phone or app says it holds; copies are often incomplete):")
    for (root, top), n in sorted(tally.items(), key=lambda x: -sum(x[1].values()))[:15]:
        say(f"  {n['video']} videos, {n['photo']} photos  {'(top folder)' if top == '.' else top}")
    if not photos and any(n["photo"] for n in tally.values()):
        say("  Photos are not included. Add --photos to include them.")
    if bundles:
        say("Skipped app libraries (export from the app, or point at a folder of exported files): "
            + ", ".join(bundles[:5]))
    show_status(pr)
    show_estimate(pr)


def leave_out(pr, gone, why):
    """Skip files and make sure no sheet the AI has yet to open still contains them."""
    gone = {gone} if isinstance(gone, int) else set(gone)
    if not gone:
        return
    for s in pr.db.execute("select * from sheets where reviewed=0").fetchall():
        ids = json.loads(s["ids"])
        if gone & set(ids):
            p = pr.path("sheets", s["name"] + ".jpg")
            left = [t for t in json.loads(s["tiles"] or "[]") if t[0] not in gone]
            if left:  # a blurred sheet keeps its name and the other files
                draw_blurred(pr, p, left)
                pr.db.execute("update sheets set ids=?, tiles=? where name=?",
                              (json.dumps(sorted({t[0] for t in left})), json.dumps(left), s["name"]))
                continue
            if os.path.exists(p):
                os.remove(p)
            pr.db.execute("delete from sheets where name=?", (s["name"],))
            pr.db.executemany("update files set status=case when status='sheet' then 'new' else 'ready' end "
                              "where id=? and status in ('sheet','blur','clear')", [(i,) for i in ids])
    for i in gone:
        pr.mark(i, "skipped", why)
    pr.db.commit()
    paths = {pr.file(i)["path"] for i in gone}
    for lib in libraries(pr):
        cat = open_library(lib)
        left = [c for c in cat["clips"] if not (c.get("in_place") and c["source"] in paths)]
        if len(left) < len(cat["clips"]):
            save_catalog(lib, {**cat, "clips": left})


def libraries(pr):
    """Every folder of ours that has a catalog: the main one and one per account or brand."""
    root = pr.get("library") or pr.path("library")
    subs = [os.path.join(root, d) for d in sorted(os.listdir(root))] if os.path.isdir(root) else []
    return [d for d in [root, *subs] if os.path.exists(os.path.join(d, "catalog.json"))]


def cmd_exclude(pr, a):
    pats, rules = update_rules(pr, a)
    gone = {}
    for r in pr.db.execute("select * from files where status<>'skipped'").fetchall():
        why = "excluded" if excluded(r["rel"], pats) else date_block(r, rules)
        if why:
            gone[r["id"]] = why
    gone.update((pr.file(file_id(i))["id"], "excluded") for x in a.id or [] for i in x)
    for why in set(gone.values()):
        leave_out(pr, [i for i in gone if gone[i] == why], why)
    say(f"Left out {len(gone)} more files. Rules now: {pats or 'no names'}; dates {rules}.")


def near(a, b):
    """Filmed within 6 hours of each other, or on the same day when a time is unknown."""
    if not a or not b:
        return False
    if len(a) > 10 and len(b) > 10:
        return abs(dt.datetime.fromisoformat(a) - dt.datetime.fromisoformat(b)) <= dt.timedelta(hours=6)
    return a[:10] == b[:10]


def leave_out_private(pr, ids):
    """Leave out private files, every copy of them, and everything filmed around the same time."""
    kept = {r["id"] for r in moment_rows(pr) if pr.choices().get(f"m{r['mid']}", {}).get("keep")}
    times = pr.get("private_times", [])
    found = [pr.file(i) for i in ids]
    leave_out(pr, ids, "private")
    times += [r["taken"] for r in found if r["taken"]]
    pr.set("private_times", sorted(set(times)))
    around, copies = [], []
    for r in pr.db.execute("select * from files where status<>'skipped'").fetchall():
        if any(alike(r, p) for p in found):
            copies.append(r["id"])
        elif r["id"] not in kept and any(near(r["taken"], p["taken"]) for p in found):
            around.append(r["id"])
    leave_out(pr, copies, "private")
    leave_out(pr, around, "same evening as a private clip")
    if found:
        say(f"Left out {len(found)} private files, {len(copies)} copies and {len(around)} files filmed within 6 hours of them. "
            "Tell the person how many, not what they showed. `restore` brings back any they want.")
        if any(not r["taken"] for r in found):
            say("  Some have no recording time, so others from that evening could not be found. Ask the person.")


def cmd_private(pr, a):
    leave_out_private(pr, [file_id(i) for i in a.id])


def cmd_restore(pr, a):
    for i in a.id:
        r = pr.file(file_id(i))
        if not r["w"]:
            q = probe(r["path"], r["kind"])
            if q.get("error"):
                raise Stop(f"{label(r)} cannot be used: {q['error']}.")
            pr.db.execute("update files set duration=?,w=?,h=?,fps=?,hdr=?,orient=? where id=?",
                          (q["duration"], q["w"], q["h"], q["fps"], q["hdr"], q["orient"], r["id"]))
        pr.mark(r["id"], "new", "restored")
    pr.db.commit()
    say(f"Restored {len(a.id)}. Run `stills` to include them.")


def cmd_consent(pr, a):
    if not a.agreed:
        raise Stop("Add --agreed only after the person has said yes.")
    pr.set("consent", dt.datetime.now().isoformat(timespec="seconds"))
    say("Saved. Stills may now be put on sheets for the AI to look at.")


# ---------- pictures ----------

def heic_tool():
    return shutil.which("sips") or shutil.which("heif-convert")


def photo_input(r, tmp):
    """A path ffmpeg can read, plus its orientation. HEIC becomes a temporary JPEG."""
    if os.path.splitext(r["path"])[1].lower() not in HEIC:
        return r["path"], r["orient"]
    out = os.path.join(tmp, "photo.jpg")
    t = heic_tool()
    cmd = ([t, "-s", "format", "jpeg", "-s", "formatOptions", "best", r["path"], "--out", out]
           if t.endswith("sips") else [t, "-q", "95", r["path"], out])
    _, err = run(cmd)
    if err or not os.path.exists(out):
        raise OSError(err or "HEIC conversion failed")
    return out, exif(out)[0]


TURN = {2: "hflip", 3: "hflip,vflip", 4: "vflip", 5: "transpose=0", 6: "transpose=1", 7: "transpose=3", 8: "transpose=2"}


def hdr_table(pr, kind):
    """Write a colour table that turns iPhone-style HDR into normal colours. Returns its file name.

    Built from the published HLG (BT.2100) and PQ (ST 2084) formulas and used with ffmpeg's
    lut3d filter, which every ffmpeg build has. The usual filters (zscale, libplacebo) are often missing.
    """
    name = f"{kind}.cube"
    if os.path.exists(pr.path(name)):
        return name

    def light(e):  # signal to light: scene light 0-1 for HLG, nits for PQ
        if kind == "hlg":
            return e * e / 3 if e <= .5 else (math.exp((e - .55991073) / .17883277) + .28466892) / 12
        p = e ** (1 / 78.84375)
        return 10000 * (max(p - .8359375, 0) / (18.8515625 - 18.6875 * p)) ** (1 / .1593017578125)

    peak, knee = 1000 / 203, .6  # 203 nits is HDR's normal white

    def squeeze(x):  # leave shadows and mid-tones alone, ease highlights down to white
        if x <= knee:
            return x
        v, top = (min(x, peak) - knee) / (1 - knee), (peak - knee) / (1 - knee)
        return knee + (1 - knee) * v * (1 + v / top ** 2) / (1 + v)

    n = 33
    steps = [light(i / (n - 1)) for i in range(n)]
    lines = [f"LUT_3D_SIZE {n}"]
    for b in steps:
        for g in steps:
            for r in steps:
                c = (r, g, b)
                if kind == "hlg":
                    y = .2627 * r + .678 * g + .0593 * b
                    c = [1000 * v * y ** .2 for v in c]
                r2, g2, b2 = [v / 203 for v in c]
                rgb = [max(0, v) for v in (1.6605 * r2 - .5876 * g2 - .0728 * b2,
                                           -.1246 * r2 + 1.1329 * g2 - .0083 * b2,
                                           -.0182 * r2 - .1006 * g2 + 1.1187 * b2)]
                m = max(rgb)
                k = squeeze(m) / m if m else 0
                lines.append(" ".join(f"{min(1, v * k) ** (1 / 2.2):.5f}" for v in rgb))
    write_atomic(pr.path(name), "\n".join(lines) + "\n")
    return name


def colour(pr, r, size=""):
    """HDR to ordinary colour. Give a size to shrink first: converting every pixel of a 4K frame is slow."""
    if not r["hdr"]:
        return f"scale={size}," if size else ""
    return (f"scale={size + ':' if size else ''}in_color_matrix=bt2020,format=gbrp10le,"
            f"lut3d=file={hdr_table(pr, r['hdr'])}:interp=tetrahedral,")


def shape(r):
    x = r["w"] / r["h"]
    return "tall" if x < .85 else "wide" if x > 1.18 else "square"


QUARTER = {90: "transpose=1", 180: "hflip,vflip", 270: "transpose=2"}


def seen_shape(r):
    """The shape after turning a sideways file upright. `shape` stays as stored, so copies still match."""
    return {"tall": "wide", "wide": "tall"}.get(shape(r), "square") if r["turn"] in (90, 270) else shape(r)


def turned(pic, cell, out, by):
    """A still, turned clockwise and fitted to the other cell shape."""
    (w, h), (ow, oh) = cell, out
    rows = []
    for y in range(oh):
        for x in range(ow):
            u, v = (x + .5) / ow, (y + .5) / oh
            u, v = {90: (v, 1 - u), 180: (1 - u, 1 - v), 270: (1 - v, u)}[by]
            i = (int(v * h) * w + int(u * w)) * 3
            rows.append(pic[i:i + 3])
    return b"".join(rows)


def cmd_turn(pr, a):
    """Remember which way up a sideways file goes. The original stays as it is."""
    for i in a.id:
        pr.db.execute("update files set turn=? where id=?", (a.by, pr.file(file_id(i))["id"]))
    pr.db.commit()
    for s in pr.db.execute("select * from sheets where reviewed=0 and tiles is not null").fetchall():
        tiles = json.loads(s["tiles"])
        if {t[0] for t in tiles} & {file_id(i) for i in a.id}:
            draw_blurred(pr, pr.path("sheets", s["name"] + ".jpg"), tiles)
    say(f"{len(a.id)} files will be shown, previewed and cut turned {a.by} degrees clockwise.")


def grab(pr, r, t, cell, src=None, orient=1, large=None, by=None, small=None):
    """One still as raw pixels, plus 17 x 8 numbers used to spot blur, darkness and copies.
    With large, also writes a bigger picture there for the scene check, which misses too much in tiny ones.
    With small, also writes a raw square one there for the downloaded scene check."""
    w, h = cell
    turn = TURN.get(orient, "") if by is None else QUARTER.get(by, "")
    seek = [] if r["kind"] == "photo" else ["-ss", f"{t:.3f}"]
    # Photos are turned here from their own EXIF, because ffmpeg versions differ in whether they do it.
    flags = ["-noautorotate"] if r["kind"] == "photo" else []
    edge = "0 -1 0 -1 4 -1 0 -1 0"
    graph = (f"[0:v:0]{turn + ',' if turn else ''}scale=iw*sar:ih,setsar=1,"
             f"{colour(pr, r, '480:480:force_original_aspect_ratio=decrease')}format=gbrp,split={3 + bool(large) + bool(small)}[a][b][c]"
             f"{'[d]' if large else ''}{'[e]' if small else ''};{'[d]format=bgr24[large];' if large else ''}"
             f"{f'[e]scale={SCENE_SIDE}:{SCENE_SIDE}:flags=bicubic,format=rgb24[small];' if small else ''}"
             f"[a]scale={w}:{h}:force_original_aspect_ratio=decrease,pad={w}:{h}:(ow-iw)/2:(oh-ih)/2,format=rgb24[pic];"
             f"[b]convolution='{edge}:{edge}:{edge}',scale=8:8:flags=area[edges];"
             f"[c]scale=9:8:flags=area[tiny];[edges][tiny]hstack,pad={w}:8,format=rgb24[nums];"
             "[pic][nums]vstack[out]")
    out, err = decode(r, ["-threads", "2", *flags, *seek, "-i", src or r["path"]],
                      ["-filter_complex", graph, *(["-map", "[large]", "-frames:v", "1", large] if large else []),
                       *(["-map", "[small]", "-frames:v", "1", "-f", "rawvideo", small] if small else []),
                       "-map", "[out]", "-frames:v", "1", "-f", "rawvideo", "-pix_fmt", "rgb24", "-"], pr.home)
    size = w * h * 3
    if err or len(out) != size + w * 24:
        return None
    pic, nums = out[:size], out[size:]
    grey = [[sum(nums[y * w * 3 + x * 3:y * w * 3 + x * 3 + 3]) / 3 for x in range(17)] for y in range(8)]
    tiny = [row[8:] for row in grey]
    bits = 0
    for row in tiny:
        for x in range(8):
            bits = bits * 2 + (row[x] > row[x + 1] + .5)
    return dict(t=t, large=large, small=small, pic=pic, sharp=max(max(row[:8]) for row in grey), light=sum(map(sum, tiny)) / 72, bright=max(map(max, tiny)),
                hash=bits)


def sample_times(dur, every, most=0):
    """Times spread over the whole video. Past 40 stills the gap widens, but never beyond 5 seconds,
    because one good moment can hide in a long flat clip."""
    n = max(3, math.ceil(dur / every))
    if n > 40:
        n = max(40, math.ceil(dur / max(every, 5)))
    n = min(n, most) if most else n
    return [round(min((i + .5) * dur / n, dur - .15), 2) for i in range(n)]


def apart(a, b):
    return bin(a ^ b).count("1")


def changed(a, b):
    """Has even a small part of the picture changed? Someone far away covers very few pixels."""
    a, b = a[1::3], b[1::3]
    return sum(abs(x - y) > 24 for x, y in zip(a, b)) > len(a) * .002


def scene_reason(labels, light):
    """Why one still should be held back for the person, or None. labels: {name: confidence}"""
    hit = sorted(HOLD & set(labels))
    if hit:
        # Real swimwear can score just as low, so a weak guess is still held back. The person sees those first.
        weak = set(hit) <= WATER and max(labels[x] for x in hit) < .5
        return "maybe private: " + hit[0].replace("_", " ") + (f", {WEAK}" if weak else "")
    return "maybe private: people in the dark" if PEOPLE & set(labels) and light < 60 else None


def can_name_scenes():
    return sys.platform == "darwin" and bool(shutil.which("osascript"))


# The optional check for every computer: the picture half of Google's SigLIP 2, plus our own small scorer in
# scenes.json. The checksum makes sure nothing else is ever loaded.
SCENE_FILE = {"siglip2_vision_int8.onnx": (
    "onnx/vision_model_int8.onnx", 94553333, "0dd31785a2713f1113ef2272472165c69d580473dae38d7b47568ac587795e70")}
SCENE_SOURCE = ("https://huggingface.co/onnx-community/siglip2-base-patch16-224-ONNX/resolve/"
                "dedd1e35000301332db9d8d769b3c0f9d5af72ad/")
SCENE_SIDE = 224  # the model looks at pictures of this size


class Scenes:
    """Scores one picture for each kind of private scene. Everything stays on this computer."""

    def __init__(self, folder):
        try:
            import numpy
            import onnxruntime
        except ImportError:
            raise Stop("The private-scene check needs ONNX Runtime. Ask the person, then run:\n"
                       f"  {sys.executable} -m pip install onnxruntime\nOr turn the check off: `scenes --off`.")
        if not models_ready(folder, SCENE_FILE):
            raise Stop("The private-scene check needs its file (95 MB). Ask the person, then run `scenes --download`, "
                       "or turn the check off: `scenes --off`.")
        self.np = numpy
        with open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "scenes.json"), encoding="utf-8") as f:
            made = json.load(f)
        self.names, self.limits = list(made["scenes"]), [x["limit"] for x in made["scenes"].values()]
        rows = [numpy.frombuffer(base64.b64decode(x["numbers"]), "<f2") for x in made["scenes"].values()]
        self.weights = numpy.stack(rows).astype(numpy.float32)
        options = onnxruntime.SessionOptions()
        options.intra_op_num_threads = 2  # several files are checked at once
        options.log_severity_level = 3
        # Older Intel and AMD chips can overflow on this kind of model; this makes them use the exact way.
        options.add_session_config_entry("session.x64quantprecision", "1")
        self.model = onnxruntime.InferenceSession(
            os.path.join(folder, next(iter(SCENE_FILE))), options, providers=["CPUExecutionProvider"])

    def scores(self, path):
        """{scene: 0 to 1} for a raw picture of SCENE_SIDE x SCENE_SIDE."""
        np = self.np
        x = np.fromfile(path, np.uint8).reshape(SCENE_SIDE, SCENE_SIDE, 3).astype(np.float32) / 127.5 - 1
        v = self.model.run(["pooler_output"], {"pixel_values": x.transpose(2, 0, 1)[None]})[0][0]
        v = np.append(v / np.linalg.norm(v), 1)
        return dict(zip(self.names, (1 / (1 + np.exp(-(self.weights @ v)))).tolist()))

    def reason(self, frames):
        """Why these stills should be held back for the person, or None."""
        for g in frames:
            try:
                got = self.scores(g["small"])
            except Exception:  # whatever went wrong, the person looks first
                return "not checked for private scenes"
            over = {n: got[n] - most for n, most in zip(self.names, self.limits) if got[n] >= most}
            dark = over.pop("people", None) is not None and g["light"] < 60
            if over:
                return "maybe private: " + max(over, key=over.get)
            if dark:
                return "maybe private: people in the dark"
        return None


def scene_model(pr):
    """The optional check, if the person turned it on."""
    return Scenes(pr.get("scenes")) if pr.get("scenes") else None


def cmd_scenes(pr, a):
    """The optional check for private scenes. It works on every computer and sends nothing."""
    if a.off:
        pr.set("scenes", None)
        say("The downloaded private-scene check is off." + (
            " This Mac's own check still runs." if can_name_scenes() else ""))
        return
    folder = os.path.abspath(os.path.expanduser(a.models)) if a.models else pr.get("scenes") or pr.path("models")
    if a.download and not models_ready(folder, SCENE_FILE):
        download_models(folder, SCENE_FILE, SCENE_SOURCE, "SigLIP 2 on Hugging Face")
    if a.download or a.models:
        Scenes(folder)  # say now if something is missing, not halfway through the stills
        pr.set("scenes", folder)
    if not pr.get("scenes"):
        say("The downloaded private-scene check is off. `scenes --download` turns it on (95 MB).")
        return
    say("The private-scene check is on. It runs on this computer and sends nothing.")
    before = pr.count("status in ('ready','blur') and checked=0")
    if before:
        say(f"{before} files already have stills from before, and are not checked again. Look at them on the blurred "
            "sheets as usual, or start with a new --home to check everything.")


def scene_check(frames):
    """On a Mac, name the scenes on this computer before any AI sees them. Returns a reason to hold, or None."""
    script = os.path.join(os.path.dirname(os.path.abspath(__file__)), "scenes.js")
    out, err = run(["osascript", "-l", "JavaScript", script, *[g["large"] for g in frames]])
    lines = out.decode("utf-8", "replace").strip().splitlines()
    if err or len(lines) != len(frames) or any(not x.startswith("ok") for x in lines):
        return "not checked for private scenes"  # when in doubt, the person looks first
    for line, g in zip(lines, frames):
        why = scene_reason({k: float(v) for k, v in (x.rsplit(":", 1) for x in line.split()[1:])}, g["light"])
        if why:
            return why
    return None


def make_stills(pr, r, every, most, scenes=None):
    """Returns (frames worth showing, all hashes, reason to skip, reason to hold back)."""
    with tempfile.TemporaryDirectory() as tmp:
        cell, look = CELLS[shape(r)], r["reason"] != "restored"
        name, scenes = can_name_scenes() and look, scenes if look else None
        large = lambda i: os.path.join(tmp, f"{i}.bmp") if name else None
        small = lambda i: os.path.join(tmp, f"{i}.raw") if scenes else None
        if r["kind"] == "photo":
            src, orient = photo_input(r, tmp)
            got = [grab(pr, r, 0, cell, src, orient, large(0), small=small(0))]
        else:
            got = [grab(pr, r, t, cell, large=large(i), small=small(i)) for i, t in enumerate(sample_times(r["duration"], every, most))]
        show, hashes, why = choose_stills(r, [g for g in got if g])
        hold = None if why else (name and scene_check(show)) or (scenes and scenes.reason(show)) or None
        return show, hashes, why, hold


def choose_stills(r, got):
    if not got:
        return [], [], "unreadable"
    if r["mode"] == "label":  # somebody already chose these clips, so none is dropped for its looks
        return [g for i, g in enumerate(got) if not i or changed(g["pic"], got[i - 1]["pic"])], [
            g["hash"] for g in got], None
    lit = [g for g in got if g["light"] >= 16 or g["bright"] >= 40]  # fireworks and night streets stay in
    if not lit:
        return [], [], "too dark"
    good = [g for g in lit if g["sharp"] >= 2]
    if not good:
        return [], [], "too blurry"
    show = [good[0]]
    for g in good[1:]:  # a still that looks like the one before it teaches the AI nothing
        if changed(g["pic"], show[-1]["pic"]):
            show.append(g)
    if len(show) == 1 and len(good) > 1:
        show.append(good[-1])
    return show, [g["hash"] for g in got], None


def alike(a, b):
    """Do two checked files show the same thing, such as a chat app's smaller copy?"""
    if a["id"] == b["id"] or a["kind"] != b["kind"] or not a["hashes"] or not b["hashes"] or shape(a) != shape(b):
        return False
    if a["date"] != b["date"] if a["kind"] == "photo" else abs(a["duration"] - b["duration"]) > .3:
        return False
    x, y = json.loads(a["hashes"]), json.loads(b["hashes"])
    gaps = [apart(int(i), int(j)) for i, j in zip(x, y)]
    return len(x) == len(y) and sum(gaps) / len(gaps) <= 4 and max(gaps) <= 9


def twin_of(pr, r, hashes):
    """A file that was already used, or left out as private, and shows the same thing as this one."""
    me = {**dict(r), "hashes": json.dumps([str(h) for h in hashes])}
    where = ("date=?", (r["date"],)) if r["kind"] == "photo" else (
        "duration between ? and ?", (r["duration"] - .3, r["duration"] + .3))
    return next((o for o in pr.db.execute(
        f"select * from files where kind=? and {where[0]} and hashes is not null and (status<>'skipped' or "
        "reason in (?,?)) order by status<>'skipped'", (r["kind"], *where[1], *PRIVATE_REASONS)) if alike(me, o)), None)


def cmd_stills(pr, a):
    if a.every <= 0 or 0 < a.max_per_video < 3:
        raise Stop("--every must be above 0 and --max-per-video at least 3.")
    rows = pr.db.execute(f"select * from files where status='new'{only_me(pr)} order by kind='photo', id limit ?",
                         (a.batch,)).fetchall()
    for kind in {r["hdr"] for r in rows if r["hdr"]}:
        hdr_table(pr, kind)
    scenes = scene_model(pr) if rows else None
    if rows and not scenes and not can_name_scenes():
        say("This computer has no check for private scenes yet. `scenes --download` adds one (95 MB); ask first.")
    start, done, frames = time.time(), 0, 0

    def work(r):
        if a.minutes and time.time() - start > a.minutes * 60:
            return r, None
        try:
            if not os.path.exists(r["path"]):
                return r, ([], [], "missing", None)
            return r, make_stills(pr, r, a.every, a.max_per_video, scenes)
        except OSError:
            return r, ([], [], "unreadable", None)

    if rows:
        for r, res in each(work, rows, workers()):
            if res is None:
                continue
            show, hashes, why, hold = res
            done += 1
            frames += len(hashes)
            if why == "missing":  # a drive may be unplugged; try again next time
                say(f"  {label(r)} is not reachable. Is the drive connected?")
                continue
            if not why and r["reason"] != "restored":
                o = twin_of(pr, r, hashes)
                if o and o["reason"] in PRIVATE_REASONS:
                    why = "private"
                elif r["mode"] == "label":
                    pass
                elif o and o["status"] == "ready" and r["w"] * r["h"] > o["w"] * o["h"]:
                    pr.mark(o["id"], "skipped", "looks the same as another")  # keep the better copy
                elif o:
                    why = "looks the same as another"
            if why:
                pr.mark(r["id"], "skipped", why)
            else:
                write_atomic(pr.cells(r["id"]), zlib.compress(b"".join(g["pic"] for g in show), 1))
                pr.db.execute("update files set status=?, reason=coalesce(?,reason), frames=?, hashes=? where id=?",
                              ("held" if hold else "ready", hold, json.dumps([g["t"] for g in show]),
                               json.dumps([str(h) for h in hashes]), r["id"]))
            pr.db.commit()  # after every file, so stopping loses nothing
            if done % 50 == 0:
                say(f"  {done} of {len(rows)}")
    if frames >= 20:
        pr.set("seconds_per_still", (time.time() - start) / frames)
    say(f"Took {frames} stills from {done} files in {time.time() - start:.0f} s. Nothing has been sent anywhere.")
    show_status(pr)


# ---------- finding the person themselves (optional, off until they turn it on) ----------

# Two small models from OpenCV's own collection. The checksums make sure nothing else is ever loaded.
FACE_FILES = {
    "face_detection_yunet_2023mar.onnx": ("face_detection_yunet/face_detection_yunet_2023mar.onnx", 232589,
                                          "8f2383e4dd3cfbb4553ea8718107fc0423210dc964f9f4280604804ed2552fa4"),
    "face_recognition_sface_2021dec.onnx": ("face_recognition_sface/face_recognition_sface_2021dec.onnx", 38696353,
                                            "0ba9fbfa01b5270c96627c4ef784da859931e02f04419c829e83484087c34e79"),
}
FACE_SOURCE = "https://media.githubusercontent.com/media/opencv/opencv_zoo/main/models/"
MAYBE, SURE = .363, .45  # .363 is the limit OpenCV gives for "the same person"; video needs a little more


def models_ready(folder, files=FACE_FILES):
    for name, (_, size, digest) in files.items():
        p = os.path.join(folder, name)
        if not os.path.exists(p) or os.path.getsize(p) != size:
            return False
        with open(p, "rb") as f:
            if hashlib.sha256(f.read()).hexdigest() != digest:
                return False
    return True


def download_models(folder, files=FACE_FILES, source=FACE_SOURCE, whose="OpenCV on GitHub"):
    os.makedirs(folder, exist_ok=True)
    for name, (part, size, digest) in files.items():
        say(f"Downloading {name} ({size / 1e6:.1f} MB) from {whose}...")
        try:
            with urllib.request.urlopen(source + part, timeout=60) as r:
                data = r.read(size + 1)
        except OSError as e:
            raise Stop(f"The download failed: {e}")
        if hashlib.sha256(data).hexdigest() != digest:
            raise Stop(f"{name} is not the file it should be, so it was not saved.")
        write_atomic(os.path.join(folder, name), data)


class Faces:
    """Finds faces and turns each into a list of numbers to compare. Everything stays on this computer."""

    def __init__(self, folder):
        os.environ.setdefault("OPENCV_LOG_LEVEL", "ERROR")  # newer versions print warnings that mean nothing here
        try:
            import cv2
            import numpy
            cv2.FaceDetectorYN, cv2.FaceRecognizerSF
        except (ImportError, AttributeError):
            raise Stop("This option needs OpenCV 4.8 or newer. Ask the person, then run:\n"
                       f"  {sys.executable} -m pip install opencv-python-headless")
        if not models_ready(folder):
            raise Stop("This option needs two files from OpenCV (39 MB). Ask the person, then run `me --download`.")
        self.cv2, self.np, self.folder, self.own = cv2, numpy, folder, threading.local()

    def look(self, data, w, h):
        """[(size of the face, its numbers)], biggest first."""
        if not hasattr(self.own, "find"):  # these are not safe to share between threads
            a, b = (os.path.join(self.folder, n) for n in FACE_FILES)
            self.own.find = self.cv2.FaceDetectorYN.create(a, "", (w, h), .8)
            self.own.know = self.cv2.FaceRecognizerSF.create(b, "")
        img = self.np.frombuffer(data, self.np.uint8).reshape(h, w, 3)
        self.own.find.setInputSize((w, h))
        _, found = self.own.find.detect(img)
        out = []
        for f in found if found is not None else []:
            if min(f[2], f[3]) < 28:  # too small to tell people apart
                continue
            v = self.own.know.feature(self.own.know.alignCrop(img, f)).flatten()
            out.append((float(f[2] * f[3]), unit(v.tolist())))
        return sorted(out, key=lambda x: -x[0])


def unit(v):
    n = math.sqrt(sum(x * x for x in v)) or 1
    return [x / n for x in v]


def same(a, b):
    return sum(x * y for x, y in zip(a, b))


def face_frames(pr, r, every=2.0, most=0):
    """(second, pixels, width, height) for stills big enough to recognise somebody."""
    w, h = (r["h"], r["w"]) if r["turn"] in (90, 270) else (r["w"], r["h"])
    k = min(1, 1280 / max(w, h))
    w, h = max(2, round(w * k)), max(2, round(h * k))
    with tempfile.TemporaryDirectory() as tmp:
        photo = r["kind"] == "photo"
        src, orient = photo_input(r, tmp) if photo else (r["path"], 1)
        vf = ",".join(x for x in (TURN.get(orient), QUARTER.get(r["turn"]),
                                  colour(pr, r, f"{w}:{h}").strip(","), "setsar=1,format=bgr24") if x)
        for t in [0] if photo else sample_times(r["duration"], every, most):
            out, _ = decode(r, ["-threads", "2", *(["-noautorotate"] if photo else ["-ss", f"{t:.3f}"]), "-i", src],
                            ["-map", "0:v:0", "-vf", vf, "-frames:v", "1", "-f", "rawvideo", "-pix_fmt", "bgr24", "-"], pr.home)
            if len(out) == w * h * 3:
                yield t, out, w, h


def only_me(pr):
    """An extra condition for the file list while the person only wants clips with themselves in them."""
    if not pr.get("only_me"):
        return ""
    n = pr.count("me is null and status not in ('skipped','sheet')")
    if n:
        say(f"{n} files have not been searched for the person yet. Run `me --find`.")
    return f" and me>={MAYBE}"


def teach(pr, faces, path):
    """One average face per picture or video, taken only from stills where the person is clearly the main one."""
    p = os.path.abspath(os.path.expanduser(path))
    ext = os.path.splitext(p)[1].lower()
    kind = "photo" if ext in PHOTO else "video" if ext in VIDEO else None
    if not kind or not os.path.exists(p):
        raise Stop(f"{path} is not a photo or video that can be read.")
    q = probe(p, kind)
    if not q.get("w"):
        raise Stop(f"{path} cannot be used: {q.get('error', 'unreadable')}.")
    good, crowd = [], False
    for _, data, w, h in face_frames(pr, {**q, "path": p, "kind": kind, "turn": 0}, 2, 12):
        got = faces.look(data, w, h)
        if len(got) > 1 and got[1][0] > got[0][0] / 4:
            crowd = True
        elif got:
            good.append(got[0][1])
    if not good:
        raise Stop(f"{path}: " + ("more than one person is in it. Use one where they are alone." if crowd else
                                  "no clear face was found. Use one that is closer and facing the camera."))
    middle = unit([sum(x) for x in zip(*good)])
    if min(same(middle, v) for v in good) < MAYBE:
        raise Stop(f"{path}: it seems to show different people. Use one where they are alone.")
    return middle


def cmd_me(pr, a):
    """Find clips the person is in themselves. Off until they ask for it; only for their own face."""
    mine, folder = pr.path("me.json"), a.models or pr.get("models") or pr.path("models")
    if a.forget:
        if os.path.exists(mine):
            os.remove(mine)
        pr.db.execute("update files set me=null, me_at=null")
        pr.set("only_me", False)
        say("Forgot their face and every match. The two OpenCV files are still in " + folder)
        return
    if a.only:
        if a.only == "on" and not os.path.exists(mine):
            raise Stop("First show what they look like: `me --teach PHOTO --agreed`.")
        pr.set("only_me", a.only == "on")
        say("New stills and sheets will show only files the person seems to be in." if a.only == "on" else
            "New stills and sheets will show every file again.")
    if a.download:
        download_models(folder)
        say("Saved in " + folder)
    if a.models:
        pr.set("models", os.path.abspath(os.path.expanduser(a.models)))
        folder = pr.get("models")
    if a.teach:
        if not a.agreed:
            raise Stop("Ask first: this measures the person's own face on this computer to find them in their footage. "
                       "Nothing is sent, and `me --forget` deletes it. Add --agreed once they said yes.")
        faces = Faces(folder)
        known = [teach(pr, faces, p) for p in a.teach]
        old = [] if a.fresh else read_json(mine, [])
        everyone = old + known
        if any(max(same(v, u) for u in everyone if u is not v) < MAYBE for v in everyone if len(everyone) > 1):
            raise Stop("These do not all look like the same person, so nothing was saved. Check them, or add --fresh "
                       "to start over.")
        write_json(mine, everyone)
        os.chmod(mine, 0o600)
        pr.db.execute("update files set me=null, me_at=null")
        pr.db.commit()
        say(f"Knows their face from {len(everyone)} photos or videos. Next: `me --find`.")
    if a.find:
        known = read_json(mine, [])
        if not known:
            raise Stop("First show what they look like: `me --teach PHOTO --agreed`.")
        faces, start, done = Faces(folder), time.time(), 0
        rows = pr.db.execute("select * from files where status<>'skipped' and me is null order by id limit ?",
                             (a.batch,)).fetchall()
        for kind in {r["hdr"] for r in rows if r["hdr"]}:
            hdr_table(pr, kind)

        def work(r):
            if a.minutes and time.time() - start > a.minutes * 60:
                return r, None
            try:
                if not os.path.exists(r["path"]):
                    return r, None
                return r, [(round(max((same(v, k) for _, v in faces.look(d, w, h) for k in known), default=0), 3), t)
                           for t, d, w, h in face_frames(pr, r)]
            except OSError:
                return r, []

        for r, got in each(work, rows, workers()):
            if got is None:
                continue
            best = max((s for s, _ in got), default=0)
            pr.db.execute("update files set me=?, me_at=? where id=?",
                          (best, json.dumps([t for s, t in got if s >= MAYBE]), r["id"]))
            pr.db.commit()  # after every file, so stopping loses nothing
            done += 1
            if done % 50 == 0:
                say(f"  {done} of {len(rows)}")
        say(f"Searched {done} files in {time.time() - start:.0f} s. Nothing was sent anywhere.")
        left = pr.count("status<>'skipped' and me is null")
        if left:
            say(f"{left} files still to search. Run it again.")
    if a.find or a.list:
        rows = pr.db.execute("select * from files where status<>'skipped' and me>=? order by me desc", (MAYBE,)).fetchall()
        sure = sum(r["me"] >= SURE for r in rows)
        say(f"The person seems to be in {len(rows)} files: {sure} likely, {len(rows) - sure} less certain. "
            "It can pick the wrong person and miss small or turned faces, so check by eye.")
        for r in rows[:80]:
            at = json.loads(r["me_at"])
            say(f"  {label(r)} {'likely' if r['me'] >= SURE else 'maybe'} {r['me']:.2f}"
                + ("" if r["kind"] == "photo" else " at " + ", ".join(clock(t) for t in at[:8]) + " s"))
    if not any((a.only, a.download, a.models, a.teach, a.find, a.list)):
        raise Stop("Say what to do: --download, --teach, --find, --list, --only on|off or --forget.")


# ---------- contact sheets ----------

FONT = {"0": "0E11131519110E", "1": "040C040404040E", "2": "0E11010204081F", "3": "1F02040201110E",
        "4": "02060A121F0202", "5": "1F101E0101110E", "6": "0608101E11110E", "7": "1F010204080808",
        "8": "0E11110E11110E", "9": "0E11110F01020C", ".": "00000000000C0C", "v": "00001111110A04",
        "p": "00001E111E1010", " ": "00000000000000"}


def stamp(buf, width, x, y, text, ink):
    for ch in text:
        rows = bytes.fromhex(FONT[ch])
        for ry, bits in enumerate(rows):
            for rx in range(5):
                if bits >> (4 - rx) & 1:
                    for dy in (0, 1):
                        i = ((y + ry * 2 + dy) * width + x + rx * 2) * 3
                        buf[i:i + 6] = ink * 2
        x += 12


def blurred(pic, cell, small):
    """A small copy made of large blocks: enough to tell a beach from a bedroom, not who is there."""
    (w, h), (sw, sh) = cell, small
    nx, ny = sw // 4, sh // 4
    blocks = []
    for by in range(ny):
        ys = range(by * h // ny, max(by * h // ny + 1, (by + 1) * h // ny), 2)
        row = []
        for bx in range(nx):
            x0, x1 = bx * w // nx * 3, max(bx * w // nx + 1, (bx + 1) * w // nx) * 3
            part = b"".join(pic[y * w * 3 + x0:y * w * 3 + x1] for y in ys)
            n = len(part) // 3
            row.append(bytes(sum(part[c::3]) // n for c in range(3)))
        blocks.append(row)
    return b"".join(blocks[y * ny // sh][x * nx // sw] for y in range(sh) for x in range(sw))


def save_sheet(path, frames, cell, width=SHEET_W):
    """frames: [(raw pixels, label text, colour group)]. Labels are drawn here: many ffmpeg builds cannot."""
    w, h = cell
    cols = width // w
    lines = math.ceil(len(frames) / cols)
    width = cols * w if lines > 1 else len(frames) * w
    full = lines * (h + BAR)
    buf = bytearray(width * full * 3)
    for n, (pic, text, group) in enumerate(frames):
        x, y = (n % cols) * w, (n // cols) * (h + BAR)
        paper, ink = ((255, 216, 74), (0, 0, 0)) if group % 2 else ((255, 255, 255), (0, 0, 0))
        for k in range(BAR):
            i = ((y + k) * width + x) * 3
            buf[i:i + w * 3] = bytes(paper) * w
        stamp(buf, width, x + 1, y + 1, text, bytes(ink))
        for k in range(h):
            i = ((y + BAR + k) * width + x) * 3
            buf[i:i + w * 3] = pic[k * w * 3:(k + 1) * w * 3]
    data, err = run([tool("ffmpeg"), "-v", "error", "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", f"{width}x{full}",
                     "-i", "-", "-vf", "pad=ceil(iw/2)*2:ceil(ih/2)*2", "-frames:v", "1", "-q:v", "4",
                     "-f", "mjpeg", "-"], data=bytes(buf))
    if err:
        raise Stop(f"Could not write a sheet: {err}")
    write_atomic(path, data)


def clock(t):
    return f"{t:.1f}" if t < 1000 else f"{t:.0f}"


def load_cells(pr, r, only=None):
    """The stills of one file, upright. only: which ones, when not all are needed."""
    w, h = cell = CELLS[shape(r)]
    with open(pr.cells(r["id"]), "rb") as f:
        raw = zlib.decompress(f.read())
    pics = [raw[i:i + w * h * 3] for i in range(0, len(raw), w * h * 3)]
    pics = pics if only is None else [pics[i] for i in only]
    return [turned(p, cell, CELLS[seen_shape(r)], r["turn"]) for p in pics] if r["turn"] else pics


def draw_blurred(pr, path, tiles):
    """Draw a blurred sheet. tiles: [[file, which still]] in order, so it can be drawn again without a file."""
    by_file = {}
    for i, k in tiles:
        by_file.setdefault(i, []).append(k)
    cut, form = [], None
    for g, (i, ks) in enumerate(by_file.items()):
        r = pr.file(i)
        form = form or seen_shape(r)  # one sheet, one tile size, even if a file was turned later
        for pic in load_cells(pr, r, ks):
            cut.append((blurred(pic, CELLS[seen_shape(r)], SMALL[form]), label(r)[:SMALL[form][0] // 12], g))
    save_sheet(path, cut, SMALL[form])


def cmd_sheets(pr, a):
    pr.need_consent()
    ready = pr.db.execute(f"select * from files where status in ('ready','clear'){only_me(pr)} order by id").fetchall()
    if any(r["kind"] == "photo" and not r["checked"] for r in ready) and not a.photos_unchecked:
        ready = [r for r in ready if r["kind"] == "video" or r["checked"]]
        say("Photos are held back until the person has used the `check` page, because photos often include "
            "ID documents and bank cards. Only pass --photos-unchecked if they said to skip that.")
    # Files nobody has looked at yet go on blurred sheets first. Only cleared ones are shown clearly.
    fresh = [r for r in ready if r["status"] == "ready" and not r["checked"]]
    blur = lay_out(pr, fresh, True)
    clear = lay_out(pr, [r for r in ready if r["status"] == "clear" or r["checked"]], False)
    say(f"Made {blur} blurred sheets and {clear} clear ones.")
    held = pr.count("status='held'")
    if held:
        say(f"{held} files are held back as maybe private. `check --held` lets the person show them to you.")
    next_sheets(pr)


def lay_out(pr, files, blur):
    """Fill sheets with stills, one shape at a time. Returns how many sheets were made."""
    prefix, made = ("blur" if blur else "sheet"), 0
    for form, cell in CELLS.items():
        rows, out = [r for r in files if seen_shape(r) == form], SMALL[form] if blur else cell
        room = (SHEET_W // out[0]) * (SHEET_H // (out[1] + BAR))
        page_of, ids, tiles = [], [], []

        def flush():
            nonlocal made
            if not page_of:
                return
            n = pr.get("last_" + prefix, 0) + 1
            name = f"{prefix}-{n:05d}"
            save_sheet(pr.path("sheets", name + ".jpg"), page_of, out)
            pr.db.execute("insert into sheets(name,ids,tiles) values(?,?,?)",
                          (name, json.dumps(sorted(set(ids))), json.dumps(tiles) if blur else None))
            pr.set("last_" + prefix, n)
            made += 1
            page_of.clear()
            ids.clear()
            tiles.clear()

        for g, r in enumerate(rows):
            pics = [(p, t, k) for k, (p, t) in enumerate(zip(load_cells(pr, r), json.loads(r["frames"])))]
            if page_of and len(page_of) + len(pics) > room:  # keep each file on one sheet where it fits
                flush()
            while pics:
                part, pics = pics[:room - len(page_of)], pics[room - len(page_of):]
                for pic, t, k in part:
                    tiles.append([r["id"], k])
                    text = label(r) + ("" if blur or r["kind"] == "photo" else " " + clock(t))
                    page_of.append((blurred(pic, cell, out) if blur else pic, text[:out[0] // 12], g))
                ids.append(r["id"])
                if pics:
                    flush()
            pr.db.execute("update files set status=? where id=?", (prefix, r["id"]))
        flush()
        pr.db.commit()
        if not blur:
            for r in rows:
                pr.drop_cells(r["id"])
    return made


def cmd_screen(pr, a):
    """Say which files on the blurred sheets look private. The rest may then be shown clearly."""
    names, ids = [x.replace(".jpg", "") for x in a.sheet], set()
    for name in names:
        row = pr.db.execute("select * from sheets where name=? and reviewed=0", (name,)).fetchone()
        if not row or not name.startswith("blur-"):
            raise Stop(f"{name} is not a blurred sheet waiting to be looked at.")
        ids |= set(json.loads(row["ids"]))
    private, unsure, skip = [{file_id(x) for x in v or []} for v in (a.private, a.unsure, a.skip)]
    named = private | unsure | skip
    if named - ids:
        raise Stop("These are not on the sheets you named: " + ", ".join(map(str, sorted(named - ids))))
    pr.db.executemany("update sheets set reviewed=1 where name=?", [(n,) for n in names])
    waiting = {i for (x,) in pr.db.execute("select ids from sheets where reviewed=0 and name like 'blur-%'")
               for i in json.loads(x)}  # a long video can cover several sheets: all of them must be fine
    for i in ids - named - waiting:
        pr.db.execute("update files set status='clear' where id=? and status='blur'", (i,))
    for i in unsure:
        pr.mark(i, "held", "maybe private")
    pr.db.commit()
    leave_out(pr, skip - private - unsure, "not useful")
    leave_out_private(pr, sorted(private))
    ok = pr.count("status='clear'")
    say(f"{ok} files are ready for clear sheets. Run `sheets`." if not waiting else
        "Look at the other blurred sheets too.")
    next_sheets(pr)


def next_sheets(pr, most=5):
    rows = pr.db.execute("select name from sheets where reviewed=0 order by name").fetchall()
    rows = [r for r in rows if r["name"].startswith("blur-")] or rows
    if rows:
        say(f"{len(rows)} {'blurred ' if rows[0]['name'].startswith('blur-') else ''}sheets to look at. Next:")
        for r in rows[:most]:
            say("  " + pr.path("sheets", r["name"] + ".jpg"))
    return len(rows)


def cmd_strip(pr, a):
    """A closer look at some stretches, to find the second where the movement starts."""
    pr.need_consent()
    jobs = []
    for x in a.id:
        name, _, part = x.partition(":")
        m = re.fullmatch(r"(\d+(?:\.\d+)?)-(\d+(?:\.\d+)?)", part)
        if not m and (part or a.start is None or a.to is None):
            raise Stop("Say which seconds, such as `strip v12:4-9 v15:0-3`, or `strip v12 --from 4 --to 9`.")
        jobs.append(strip_plan(pr, name, *(map(float, m.groups()) if m else (a.start, a.to)), a.fps))
    # All frames of all stretches share the same workers, so asking for many at once is quickest.
    todo = [(r, t, cell) for r, cell, times, _ in jobs for t in times]
    for kind in {r["hdr"] for r, _, _, _ in jobs if r["hdr"]}:
        hdr_table(pr, kind)
    got = each(lambda x: grab(pr, x[0], x[1], x[2], by=x[0]["turn"]), todo, workers())
    for r, cell, times, out in jobs:
        frames = [g for g in [next(got) for _ in times] if g]
        if not frames:
            say(f"{label(r)}: no frames could be read there.")
            continue
        save_sheet(out, [(g["pic"], label(r) + " " + f"{g['t']:.2f}", 0) for g in frames], cell)
        say(out)


def strip_plan(pr, name, start, stop, fps):
    r = pr.file(file_id(name))
    if r["status"] != "sheet":
        raise Stop(f"{label(r)} was left out ({r['reason']})." if r["status"] == "skipped" else
                   f"{label(r)} has not been cleared to be shown yet. Use `sheets` and `screen` first.")
    if r["kind"] == "photo":
        raise Stop("Photos have no timeline.")
    start, stop = max(0, start), min(stop, r["duration"])
    if stop <= start:
        raise Stop(f"That range is empty. {label(r)} is {r['duration']:.1f} s long.")
    n = min(24, max(2, round((stop - start) * fps)))
    cell = {"tall": (220, 390), "wide": (440, 248), "square": (330, 330)}[seen_shape(r)]
    times = [round(min(start + i * (stop - start) / n, r["duration"] - .15), 2) for i in range(n)]
    return r, cell, times, pr.path("strips", f"{label(r)}-{start:g}-{stop:g}.jpg")


# ---------- moments ----------

def cmd_moments(pr, a):
    raw = sys.stdin.read() if a.file == "-" else open(a.file, encoding="utf-8").read()
    try:
        d = json.loads(raw)
    except ValueError as e:
        raise Stop(f"That is not valid JSON: {e}")
    if not isinstance(d, dict):
        raise Stop("Expected an object with sheets and moments.")
    rows, ready, problems = [], {}, []
    names = [str(s).replace(".jpg", "") for s in d.get("sheets", [])]
    for s in names:
        if s.startswith("blur-"):
            problems.append(f"{s} is a blurred sheet; use `screen` for it")
        elif not pr.db.execute("select 1 from sheets where name=?", (s,)).fetchone():
            problems.append(f"unknown sheet {s}")
    for n, m in enumerate(d.get("moments", []), 1):
        try:
            r = pr.file(file_id(m["id"]))
            if r["status"] != "sheet":
                raise Stop(f"file was left out ({r['reason']})" if r["status"] == "skipped" else
                           "file has not been shown on a clear sheet yet")
            keep = check_labels({"rotate": r["turn"], **m})
            if r["kind"] == "photo":
                t0 = t1 = 0
            elif r["mode"] == "label" and "from" not in m:
                t0, t1 = 0, round(r["duration"], 2)  # the whole clip
            else:
                t0, t1 = round(float(m["from"]), 2), round(min(float(m["to"]), r["duration"]), 2)
                if t0 < 0 or not (.3 if r["mode"] == "label" else .8) <= t1 - t0 <= 30:
                    raise Stop(f"{t0} to {t1} s is not a 0.8 to 30 second stretch of a {r['duration']:.1f} s video")
            if r["mode"] == "label":
                ready.setdefault(keep.get("library", ""), []).append((r, keep, t0, t1))
            else:
                rows.append((r["id"], t0, t1, json.dumps(keep, ensure_ascii=False)))
        except (Stop, KeyError, TypeError, ValueError) as e:
            problems.append(f"moment {n} ({m.get('id') if isinstance(m, dict) else m}): "
                            + (f"{e} is missing" if isinstance(e, KeyError) else str(e)))
    if problems:
        raise Stop("Nothing was saved. Fix these and send it again:\n  " + "\n  ".join(problems))
    for r in rows:  # sending the same moment again updates its words and keeps its number
        pr.db.execute("insert into moments(file,start,stop,data) values(?,?,?,?) "
                      "on conflict(file,start,stop) do update set data=excluded.data", r)
    for name, clips in ready.items():
        label_in_place(pr, name, clips)
    pr.db.executemany("update sheets set reviewed=1 where name=?", [(s,) for s in names])
    pr.db.commit()
    say(f"Saved {len(rows) + sum(map(len, ready.values()))} moments and marked {len(names)} sheets as done.")
    if not next_sheets(pr):
        say("No sheets left in this batch.")
    c, found = pr.choices(), moment_rows(pr)
    if len(found) >= 5 and not any(c.get(f"m{r['mid']}", {}).get("keep") for r in found):
        say("The person has not kept anything yet. Let them `pick` from these before you look for more.")


def feelings():
    return json.loads(page("feelings.json"))


def check_labels(m, partial=False):
    """Check one clip's labels and return the ones that are kept. Fixed lists are what make clips findable."""
    for k in ("what", "bucket", "emotion"):
        if not (partial and k not in m) and not str(m.get(k, "")).strip():
            raise Stop(f"'{k}' is missing")
    for k in ("feelings", "good_for", "buckets", "not_for"):
        if k in m and not (isinstance(m[k], list) and all(isinstance(x, str) and x.strip() for x in m[k])):
            raise Stop(f"'{k}' must be a list of words or phrases")
    if not partial or "good_for" in m:
        if not m.get("good_for"):
            raise Stop("'good_for' needs 2 to 4 phrases")
    if not partial or "feelings" in m:
        known, given = feelings(), m.get("feelings") or []
        if not 1 <= len(given) <= 3 or any(x not in known for x in given):
            raise Stop("'feelings' needs 1 to 3 of: " + ", ".join(known))
    for k, allowed in (("beat", BEATS), ("energy", ENERGY), ("shot", SHOTS)):
        if m.get(k) and m[k] not in allowed:
            raise Stop(f"'{k}' must be one of: {', '.join(allowed)}")
    if m.get("rotate", 0) not in (0, 90, 180, 270):
        raise Stop("'rotate' must be 90, 180 or 270")
    return {k: m[k] for k in LABELS + ("rotate", "library") if m.get(k)}


LABELS = ("what", "bucket", "buckets", "emotion", "feelings", "energy", "beat", "shot", "good_for", "not_for",
          "people", "proof", "text")


def entry_for(r, m, file, t0, t1, **more):
    """One catalog entry. t0 and t1 are the movement, in seconds of the clip itself."""
    photo = r["kind"] == "photo"
    kind = "proof" if m.get("proof") else "photo" if photo else "broll"
    date = r["date"] if r["date_from"] != "file" else None
    return dict(file=file, kind=kind, media=r["kind"], description=m["what"], bucket=m["bucket"],
                buckets=list(dict.fromkeys([m["bucket"], *m.get("buckets", [])])), emotion=m["emotion"],
                feelings=m["feelings"], energy=m.get("energy", ""), beat=m.get("beat", ""), shot=m.get("shot", ""),
                good_for=m["good_for"], not_for=m.get("not_for", []), people=m.get("people", ""), text=bool(m.get("text")), date=date,
                date_from=r["date_from"] if date else None, use=USES[kind],
                moments=[] if photo else [{"from": round(t0, 2), "to": round(t1, 2), "what": m["what"]}], **more)


def label_in_place(pr, name, clips):
    """Add clips the person already has to a catalog. The files stay where they are, untouched."""
    root = os.path.abspath(pr.get("library") or pr.path("library"))
    open_library(root)
    pr.set("library", root)
    lib = os.path.join(root, slug(name, 40)) if name else root
    cat = open_library(lib)
    paths = {r["path"] for r, *_ in clips}
    old = [c for c in cat["clips"] if c.get("in_place") and c["source"] in paths]
    learned = {}
    for c in old:  # labelling again replaces the words but keeps what past rejections taught
        learned.setdefault(c["source"], []).extend(c["not_for"])
    cat["clips"] = [c for c in cat["clips"] if c not in old]
    for r, m, t0, t1 in clips:
        photo = r["kind"] == "photo"
        e = entry_for(r, m, r["path"], t0, t1, seconds=None if photo else round(r["duration"], 2), width=r["w"],
                      height=r["h"], source=r["path"], source_from=None if photo else 0,
                      source_to=None if photo else round(r["duration"], 2), pick_from=t0, pick_to=t1, in_place=True,
                      rotate=m.get("rotate", 0))
        e["not_for"] = list(dict.fromkeys([*e["not_for"], *learned.get(r["path"], [])]))
        cat["clips"].append(e)
    save_catalog(lib, cat)
    say(f"Labelled {len(clips)} clips where they are. The library has {len(cat['clips'])}: {lib}")


def moment_rows(pr):
    return pr.db.execute("""select m.id mid, m.start, m.stop, m.data, f.* from moments m join files f on f.id=m.file
                            where f.status<>'skipped' order by f.kind='photo', m.id""").fetchall()


def video_filter(pr, r, m, longest, vertical=False, quick=False):
    turn = QUARTER[m["rotate"]] + "," if m.get("rotate") else ""
    w, h = (r["h"], r["w"]) if m.get("rotate") in (90, 270) else (r["w"], r["h"])
    crop = ""
    if vertical:
        vw, vh = longest * 9 // 16 // 2 * 2, longest
        size, crop = f"scale={vw}:{vh}:force_original_aspect_ratio=increase", f"crop={vw}:{vh},"
    else:
        k = min(1, longest / max(w, h))
        size = f"scale={max(2, round(w * k / 2) * 2)}:{max(2, round(h * k / 2) * 2)}"
    # The last step relabels the picture as ordinary colour, so players do not treat it as HDR.
    first = f"{longest}:{longest}:force_original_aspect_ratio=decrease" if quick and r["hdr"] else ""
    return (f"{colour(pr, r, first)}{turn}{size}:out_color_matrix=bt709:out_range=tv,{crop}setsar=1,format=yuv420p,"
            "setparams=range=tv:color_primaries=bt709:color_trc=bt709:colorspace=bt709")


def encode(pr, r, m, t0, t1, out, longest, crf, preset, sound=False, vertical=False, quick=False):
    fps = min(60, r["fps"] or 30)
    fps = min((24, 25, 30, 50, 60), key=lambda f: abs(f - fps))
    part = out + ".part.mp4"
    _, err = decode(r, ["-ss", f"{t0:.3f}", "-i", r["path"], "-t", f"{t1 - t0:.3f}"],
                    ["-map", "0:v:0", *(["-map", "0:a:0?", "-c:a", "aac", "-b:a", "160k"] if sound else ["-an"]),
                     "-vf", f"{video_filter(pr, r, m, longest, vertical, quick)},fps={fps}",
                     "-c:v", "libx264", "-preset", preset, "-crf", str(crf),
                     "-color_primaries", "bt709", "-color_trc", "bt709", "-colorspace", "bt709",
                     "-map_metadata", "-1", "-map_chapters", "-1", "-movflags", "+faststart", part], pr.home, 600)
    if err or not os.path.exists(part) or os.path.getsize(part) < 1000:
        if os.path.exists(part):
            os.remove(part)
        return err or "no picture came out"
    os.replace(part, out)
    return ""


def photo_out(pr, r, m, out, longest):
    with tempfile.TemporaryDirectory() as tmp:
        src, orient = photo_input(r, tmp)
        turn = ",".join(x for x in (TURN.get(orient), QUARTER.get(m.get("rotate"))) if x)
        size = f"scale='min({longest},iw)':'min({longest},ih)':force_original_aspect_ratio=decrease"
        data, err = run([tool("ffmpeg"), "-v", "error", "-noautorotate", "-i", src, "-vf",
                         (turn + "," if turn else "") + size, "-map_metadata", "-1", "-frames:v", "1", "-q:v", "2",
                         "-f", "mjpeg", "-"])
    if err or not data:
        return err or "no picture came out"
    write_atomic(out, data)
    return ""


# ---------- repeats ----------

# The same moment often exists twice: a chat app's copy, a longer export, a version with a caption or a black border.
# Whole files then differ, so the moments themselves are compared, four pictures a second. On a real library of
# 334 clips, true repeats scored 0 to 5, two harder ones 8 and 11, and different clips from the same place 8 and up.
REPEAT, MAYBE_REPEAT = 6, 11.5
CROPS = (1, .94, .88)


def moment_print(known, path, start=0, length=None, turn=0):
    """What a stretch of video looks like over time, as one row of 64-bit numbers per crop. Kept, so it is made once."""
    try:
        st = os.stat(path)
    except OSError:
        return None
    key = f"{path}|{st.st_size}|{st.st_mtime_ns}|{start}|{length}|{turn}"
    if key in known:
        return key, [[int(x) for x in row] for row in json.loads(known[key])]
    n = len(CROPS)
    graph = (f"[0:v:0]fps=4,scale=180:180:flags=area,{QUARTER[turn] + ',' if turn else ''}format=gray,split={n}"
             + "".join(f"[a{i}]" for i in range(n)) + ";"
             + "".join(f"[a{i}]crop=iw*{c}:ih*{c},scale=9:8:flags=area[b{i}];" for i, c in enumerate(CROPS))
             + "".join(f"[b{i}]" for i in range(n)) + f"vstack={n}[out]")
    with HEAVY if length else contextlib.nullcontext():  # originals can be 4K; finished clips are small
        out, err = run([tool("ffmpeg"), "-v", "error", "-threads", "2", "-ss", f"{start:.3f}",
                        *(["-t", f"{length:.3f}"] if length else []), "-i", path, "-filter_complex", graph,
                        "-map", "[out]", "-f", "rawvideo", "-pix_fmt", "gray", "-"])
    if err:
        return None
    rows = [[] for _ in CROPS]
    for i in range(0, len(out) - 72 * n + 1, 72 * n):
        for c in range(n):
            p, bits = out[i + c * 72:i + c * 72 + 72], 0
            for y in range(8):
                for x in range(8):
                    bits = bits * 2 + (p[y * 9 + x] > p[y * 9 + x + 1])
            rows[c].append(bits)
    return key, rows


def difference(a, b):
    """How unlike two moments are, 0 to 64, wherever they overlap best by at least 2 seconds."""
    best = 64
    for p, q in ((0, 0), (1, 0), (2, 0), (0, 1), (0, 2)):
        x, y = a[p], b[q]
        need = min(8, len(x), len(y))
        for shift in range(need - len(x), len(y) - need + 1) if need >= 3 else ():
            i = max(0, -shift)
            n = min(len(x), len(y) - shift) - i
            total, limit = 0, best * n
            for k in range(i, i + n):
                total += apart(x[k], y[k + shift])
                if total >= limit:
                    break
            else:
                # Plain black or plain sky gives almost no pattern, so a match there proves nothing.
                if sum(bin(v).count("1") for v in x[i:i + n]) >= 6 * n:
                    best = total / n
    return best


def find_repeats(pr, rows):
    """{moment: (score, what it repeats)} for moments nobody has chosen yet."""
    choices = pr.choices()
    videos = [r for r in rows if r["kind"] == "video" and os.path.exists(r["path"])]
    new = [r for r in videos if f"m{r['mid']}" not in choices]
    clips = {}
    for lib in libraries(pr):
        for c in read_json(os.path.join(lib, "catalog.json"), {"clips": []})["clips"]:
            clips[os.path.join(lib, c["file"])] = "in the library: " + c["file"]
    for p in pr.get("used_clips", []):
        clips.setdefault(p, "in the library they already have: " + os.path.basename(p))
    clips = {p: x for p, x in clips.items() if os.path.splitext(p)[1].lower() in VIDEO and os.path.exists(p)}
    if not new or len(videos) + len(clips) < 2:
        return {}
    known = {r["key"]: r["bits"] for r in pr.db.execute("select * from prints")}
    if len(clips) > 40 and len(known) < len(clips):
        say(f"Comparing with the {len(clips)} clips already in the library. The first time can take a few minutes.")
    jobs = [(r["path"], r["start"], round(r["stop"] - r["start"], 2), json.loads(r["data"]).get("rotate", 0))
            for r in videos] + [(p,) for p in clips]
    got = []
    for x in each(lambda j: moment_print(known, *j), jobs, workers()):
        got.append(x and x[1])
        if x and x[0] not in known:
            pr.db.execute("insert or replace into prints values(?,?)",
                          (x[0], json.dumps([[str(v) for v in row] for row in x[1]])))
            pr.db.commit()
    mine, theirs = got[:len(videos)], list(zip(clips.values(), got[len(videos):]))
    out = {}
    for i, r in enumerate(videos):
        if r not in new or not mine[i]:
            continue
        best = min(((difference(mine[i], g), name) for name, g in theirs if g), default=(64, ""))
        for k, o in enumerate(videos):
            # The earlier or already chosen one stays. A second cut from the same file is made on purpose, such as
            # after "starts at the wrong moment", so it is always shown.
            if o["id"] == r["id"] or not mine[k] or not (f"m{o['mid']}" in choices or o["mid"] < r["mid"]):
                continue
            said = choices.get(f"m{o['mid']}", {}).get("keep")
            why = {True: "kept before", False: "turned down before"}.get(said, "in this round")
            best = min(best, (difference(mine[i], mine[k]), f"{why}: m{o['mid']} {json.loads(o['data'])['what']}"))
        if best[0] <= MAYBE_REPEAT:
            out[r["mid"]] = (round(best[0], 1), best[1])
    return out


def make_previews(pr, leave=()):
    todo = []
    for r in moment_rows(pr):
        if r["mid"] in leave:
            continue
        m = json.loads(r["data"])
        key = hashlib.sha256(f"{r['path']}|{r['start']}|{r['stop']}|{m.get('rotate', 0)}".encode()).hexdigest()[:10]
        out = pr.path("previews", f"m{r['mid']}-{key}" + (".jpg" if r["kind"] == "photo" else ".mp4"))
        todo.append((r, m, out))
    need = [x for x in todo if not os.path.exists(x[2])]
    for kind in {x[0]["hdr"] for x in need if x[0]["hdr"]}:
        hdr_table(pr, kind)

    def work(x):
        r, m, out = x
        if not os.path.exists(r["path"]):
            return "the original is not reachable"
        return (photo_out(pr, r, m, out, 1280) if r["kind"] == "photo"
                else encode(pr, r, m, r["start"], r["stop"], out, 960, 26, "veryfast", quick=True))

    if need:
        say(f"Making {len(need)} small previews. The page opens when they are ready.")
    for n, ((r, _, _), err) in enumerate(zip(need, each(work, need, workers())), 1):
        if err:
            say(f"  m{r['mid']} ({label(r)}): {err}")
        if n % 5 == 0 or n == len(need):
            say(f"  {n} of {len(need)}")
    return [x for x in todo if os.path.exists(x[2])]


# ---------- the local pages ----------

class Pages(http.server.ThreadingHTTPServer):
    daemon_threads = True

    def __init__(self, port, routes, posts):
        self.routes, self.posts, self.token = routes, posts, secrets.token_urlsafe(16)
        self.lock, self.finished, self.last = threading.Lock(), False, time.monotonic()
        super().__init__(("127.0.0.1", port), Handler)


class Handler(http.server.BaseHTTPRequestHandler):
    protocol_version = "HTTP/1.1"

    def log_message(self, *a):
        pass

    def allowed(self):
        """Only this page, on this computer: checks the host, the origin and a one-time key in the address."""
        self.server.last = time.monotonic()
        port = self.server.server_address[1]
        hosts = {f"127.0.0.1:{port}", f"localhost:{port}"}
        origin = self.headers.get("Origin")
        if self.headers.get("Host") not in hosts or (origin and origin not in {"http://" + h for h in hosts}):
            return None
        parts = urllib.parse.urlsplit(self.path).path.split("/", 2)
        if len(parts) < 3 or not hmac.compare_digest(parts[1].encode(), self.server.token.encode()):
            return None
        return "/" + parts[2]

    def reply(self, code, body=b"", kind="application/json", extra=()):
        self.send_response(code)
        self.send_header("Content-Type", kind)
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.send_header("Referrer-Policy", "no-referrer")
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("Content-Security-Policy", "default-src 'self'; style-src 'unsafe-inline'; "
                                                    "script-src 'unsafe-inline'; img-src 'self'; media-src 'self'")
        for k, v in extra:
            self.send_header(k, v)
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self):
        path = self.allowed()
        if path is None:
            return self.reply(403, b"{}")
        for prefix, fn in self.server.routes:
            if path == prefix or (prefix.endswith("/") and prefix != "/" and path.startswith(prefix)):
                with self.server.lock:
                    got = fn(path[len(prefix):])
                if got is None:
                    break
                body, kind = got
                return self.send_file(body, kind) if isinstance(body, str) else self.reply(200, body, kind)
        self.reply(404, b"{}")

    def send_file(self, path, kind):
        """Browsers, Safari above all, need byte ranges to play video."""
        size = os.path.getsize(path)
        a, b, code, extra = 0, size - 1, 200, [("Accept-Ranges", "bytes")]
        m = re.fullmatch(r"bytes=(\d*)-(\d*)", self.headers.get("Range", ""))
        if m and (m.group(1) or m.group(2)):
            if m.group(1):
                a, b = int(m.group(1)), min(int(m.group(2) or size - 1), size - 1)
            else:
                a = max(0, size - int(m.group(2)))
            if a > b:
                return self.reply(416, b"", kind, [("Content-Range", f"bytes */{size}")])
            code = 206
            extra.append(("Content-Range", f"bytes {a}-{b}/{size}"))
        with open(path, "rb") as f:
            f.seek(a)
            body = f.read(b - a + 1)
        try:
            self.reply(code, body, kind, extra)
        except (BrokenPipeError, ConnectionResetError):
            pass

    def do_POST(self):
        path = self.allowed()
        length = int(self.headers.get("Content-Length") or 0)
        if path is None or length > 1_000_000:
            self.close_connection = True
            return self.reply(403, b"{}")
        body = self.rfile.read(length)
        fn = self.server.posts.get(path)
        if not fn:
            return self.reply(404, b"{}")
        try:
            with self.server.lock:
                out = fn(json.loads(body or b"{}"))
            self.reply(200, json.dumps(out).encode())
        except (ValueError, KeyError, TypeError, AttributeError):
            return self.reply(400, b"{}")
        if self.server.finished:
            threading.Thread(target=self.server.shutdown, daemon=True).start()


def serve(server, name, open_it, done=None, idle=0):
    """Runs until Finish. With done, also stops once done() is true and the page has been quiet for idle seconds."""
    url = f"http://127.0.0.1:{server.server_address[1]}/{server.token}/"
    say(f"{name}: {url}\nIt runs only on this computer. Leave this command running until the person clicks Finish.")
    if open_it:
        webbrowser.open(url)
    def watch():
        while not server.finished:
            time.sleep(min(1, idle / 4))
            if done() and time.monotonic() - server.last > idle:
                say("Everything was chosen, so the page closed by itself.")
                return server.shutdown()

    if done and idle:
        threading.Thread(target=watch, daemon=True).start()
    try:
        server.serve_forever(poll_interval=.2)
    except KeyboardInterrupt:
        pass
    server.server_close()


def page(name):
    p = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "assets", name)
    with open(p, "rb") as f:
        return f.read()


def cmd_pick(pr, a):
    like = find_repeats(pr, moment_rows(pr))
    sure = {} if a.repeats else {i: x for i, x in like.items() if x[0] <= REPEAT}
    pr.set("repeats", sorted(sure))
    if sure:
        say(f"Left {len(sure)} repeats off the page (`pick --repeats` shows them):")
    for i, x in sure.items():
        say(f"  m{i} is already {x[1]}")
    for i in like:
        if i not in sure:
            say(f"  m{i} may be a repeat, so compare them: {like[i][1]}")
    clips = make_previews(pr, sure)
    if not clips:
        raise Stop("There are no new moments to show." if sure else "There are no moments to show yet.")
    media = {f"m{r['mid']}": out for r, _, out in clips}
    before = pr.choices()
    this_round = [k for k in media if k not in before]
    told = []
    info = [{"id": f"m{r['mid']}", "photo": r["kind"] == "photo", "what": m["what"],
             "bucket": ("Proof · " if m.get("proof") else "") + m["bucket"], "library": m.get("library", ""), "feelings": m["feelings"],
             "emotion": m["emotion"], "energy": m.get("energy", ""), "text": bool(m.get("text")), "good_for": m["good_for"], "date": r["date"] if r["date_from"] != "file" else "",
             "like": like.get(r["mid"], ("", ""))[1], "file": label(r)} for r, m, _ in clips]

    def state(_):
        return json.dumps({"clips": info, "choices": pr.choices(), "round": this_round}).encode(), "application/json"

    def clip(cid):
        p = media.get(cid)
        return (p, "image/jpeg" if p.endswith(".jpg") else "video/mp4") if p else None

    def choose(d):
        if d["id"] not in media or d.get("keep") not in (True, False, None):
            raise ValueError
        c = pr.choices()
        c.pop(d["id"], None)
        now = dt.datetime.now(dt.timezone.utc).isoformat(timespec="microseconds")
        if d["keep"] is not None:  # None means undo
            c[d["id"]] = {"keep": d["keep"], "at": now}
        write_json(pr.path("choices.json"), c)
        return {"at": now}

    def finish(d):
        why = [str(x)[:60] for x in d.get("why", [])][:10]
        note = str(d.get("note", "")).strip()[:500]
        if why or note:
            told.append({"at": dt.datetime.now(dt.timezone.utc).isoformat(timespec="seconds"), "clips": this_round,
                         "why": why, "note": note})
            write_json(pr.path("feedback.json"), read_json(pr.path("feedback.json"), []) + told)
        server.finished = True
        return {"done": True}

    server = Pages(a.port, [("/", lambda _: (page("picker.html"), "text/html; charset=utf-8")), ("/state", state),
                            ("/clip/", clip)], {"/choose": choose, "/finish": finish})
    serve(server, "Picker", a.open, lambda: set(media) <= set(pr.choices()), a.idle)
    c = pr.choices()
    say(f"Kept {sum(c[k]['keep'] for k in media if k in c)}, said no to "
        f"{sum(not c[k]['keep'] for k in media if k in c)}, {sum(k not in c for k in media)} still to decide. "
        f"Saved in {pr.path('choices.json')}")
    for keep, title in ((True, "Kept"), (False, "Not kept")):
        some = [x for x in info if x["id"] in this_round and x["id"] in c and c[x["id"]]["keep"] == keep]
        if some:
            say(f"{title} this round:")
        for x in some:
            say(f"  {x['id']} {x['what']} ({', '.join([*x['feelings'], *([x['energy']] if x['energy'] else [])])})")
    c = [c[k]["keep"] for k in this_round if k in c]
    if told:
        say(f"Why, in their words: {feedback_text(told[-1])}")
    elif len(c) >= 3 and not any(c):
        say("They kept nothing from this round and gave no reason. Ask what was wrong before you look for more.")


def feedback_text(f):
    return "; ".join([*f["why"], *([f["note"]] if f["note"] else [])])


def bitmap(w, h, rgb):
    """Raw pixels as a BMP, which every browser can show."""
    pad = b"\0" * (-w * 3 % 4)
    bgr = bytearray(rgb)
    bgr[0::3], bgr[2::3] = rgb[2::3], rgb[0::3]
    rows = b"".join(bytes(bgr[y * w * 3:(y + 1) * w * 3]) + pad for y in range(h - 1, -1, -1))
    return (b"BM" + struct.pack("<IHHI", 54 + len(rows), 0, 0, 54)
            + struct.pack("<IiiHHIIiiII", 40, w, h, 1, 24, 0, len(rows), 2835, 2835, 0, 0) + rows)


def cmd_check(pr, a):
    rows = {r["id"]: dict(r) for r in pr.db.execute(
        f"select * from files where status in ('held'{'' if a.held else ",'ready','blur','clear'"}) "
        "order by status<>'held', coalesce(reason,'') not like ?, kind, reason, id", ("%" + WEAK,))}
    if not rows:
        raise Stop("Nothing is held back." if a.held else "Nothing to check. Run `stills` first.")

    def state(_):
        return json.dumps([{"id": i, "name": label(r), "file": r["rel"], "held": r["reason"] if r["status"] == "held" else ""}
                           for i, r in rows.items()]).encode(), "application/json"

    def thumb(i):
        r = rows.get(int(i)) if i.isdigit() else None
        if not r:
            return None
        w, h = CELLS[seen_shape(r)]
        pics = load_cells(pr, r)
        n = min(len(pics), 4)
        pics = [pics[k * len(pics) // n] for k in range(n)]
        wide = b"".join(p[y * w * 3:(y + 1) * w * 3] for y in range(h) for p in pics)
        return bitmap(w * n, h, wide), "image/bmp"

    hidden = []

    def finish(d):
        hidden.extend(i for i in d["hide"] if i in rows)
        server.finished = True
        return {"done": True}

    server = Pages(a.port, [("/", lambda _: (page("check.html"), "text/html; charset=utf-8")), ("/state", state),
                            ("/thumb/", thumb)], {"/finish": finish})
    serve(server, "Private check", a.open)
    if not server.finished:
        raise Stop("The check was closed before Finish, so nothing changed.")
    for i in hidden:
        leave_out(pr, i, "hidden by the person")
        for r in [r for r in rows.values() if r["id"] not in hidden and alike(r, rows[i])]:
            leave_out(pr, r["id"], "hidden by the person")  # another copy of the same thing
    # Whatever the person saw and left visible may be shown clearly.
    pr.db.executemany("update files set status='ready', reason=null where id=? and status in ('held','blur','clear')",
                      [(i,) for i in rows if i not in hidden])
    # With --held the person has not seen the files on the blurred sheets, so those still need screening.
    for s in [] if a.held else pr.db.execute("select * from sheets where reviewed=0 and name like 'blur-%'").fetchall():
        p = pr.path("sheets", s["name"] + ".jpg")
        if os.path.exists(p):
            os.remove(p)
        pr.db.execute("delete from sheets where name=?", (s["name"],))
    pr.db.executemany("update files set checked=1 where id=?", [(i,) for i in rows])  # later batches need their own
    pr.db.commit()
    say(f"Hid {len(hidden)} of {len(rows)} files. They will not be shown to the AI.")


# ---------- the library ----------

FIELDS = ["file", "kind", "media", "description", "bucket", "buckets", "emotion", "feelings",
          "energy", "beat", "shot", "good_for", "not_for", "people", "text", "date",
          "date_from", "seconds", "width", "height", "source", "source_from", "source_to", "use", "in_place", "rotate"]
USES = {
    "broll": "cut in at moments.from, where the movement starts; the seconds around it are spare",
    "photo": "a plain picture: choose the crop and add a zoom in the edit",
    "proof": "only when the line is about what it shows, for 1 to 2 seconds with a zoom; never as filler",
}
LIB_README = """# My B-roll

Short clips cut from my own footage. The originals were not changed.

- `catalog.json` describes every clip. `catalog.csv` is the same list for a spreadsheet.
- **Cut in at `moments.from`** (`cut_in_at` in the CSV). The movement starts there. The seconds before and after
  are spare, for starting earlier or running longer on purpose.
- `kind`: `broll` is footage, `photo` is a plain picture, `proof` is a screen, number or document that is only
  used when the line is about it.
- `emotion` is what shows on the person. `feelings` is the mood the clip gives a video, from a fixed list, so
  "sad" or "achievement" always finds the same kind of clip. `beat` is the part of a story it suits.
- `good_for` lists the kinds of script lines a clip suits, `not_for` the ones it was tried for and failed.
- `text`: true means words are burned into the picture, such as a caption from a chat app.
- `rotate` is how many degrees clockwise to turn the clip in the edit. Cut clips are already upright.
- `in_place`: true means the clip stayed in its own folder and `file` is its full path.
- `source`, `source_from` and `source_to` say which original a clip came from, in seconds.

AI agents: read `catalog.json` first and open the clip before suggesting it. It must show what the line says,
and its emotion must match the line. If nothing passes both, use no B-roll.
"""


def open_library(path):
    """Make or open a library folder, refusing one that holds somebody's other files."""
    os.makedirs(path, exist_ok=True)
    if not os.path.exists(os.path.join(path, MARKER)):
        if os.listdir(path):
            raise Stop(f"{path} already has other files in it. Choose a new or empty folder with --library.")
        write_atomic(os.path.join(path, MARKER), "Made by broll-finder. Scans skip this folder.\n")
    return read_json(os.path.join(path, "catalog.json"), {"version": 1, "clips": []})


def save_catalog(path, cat):
    write_json(os.path.join(path, "catalog.json"), cat)
    with open(os.path.join(path, "catalog.csv"), "w", newline="", encoding="utf-8-sig") as f:
        w = csv.writer(f)
        w.writerow(FIELDS + ["cut_in_at"])
        for c in cat["clips"]:
            w.writerow([csv_cell(c.get(k)) for k in FIELDS] + [c["moments"][0]["from"] if c["moments"] else ""])
    if not os.path.exists(os.path.join(path, "README.md")):
        write_atomic(os.path.join(path, "README.md"), LIB_README)


def cmd_cut(pr, a):
    if a.spare < 0:
        raise Stop("--spare cannot be negative.")
    root = os.path.abspath(os.path.expanduser(a.library or pr.get("library") or pr.path("library")))
    choices, groups = pr.choices(), {}
    for r in moment_rows(pr):  # one library per account or brand, when the moments name one
        if choices.get(f"m{r['mid']}", {}).get("keep"):
            m = json.loads(r["data"])
            groups.setdefault(slug(m["library"], 40) if m.get("library") else "", []).append((r, m))
    open_library(root)
    pr.set("library", root)
    for name in sorted(groups) or [""]:
        cut_into(pr, a, os.path.join(root, name) if name else root, groups.get(name, []))


def cut_into(pr, a, lib, picked):
    cat = open_library(lib)
    # Clips labelled in place may sit on a drive that is unplugged now, so those entries always stay.
    cat["clips"] = [c for c in cat["clips"] if c.get("in_place") or os.path.exists(os.path.join(lib, c["file"]))]
    have = {(c["source"], c["pick_from"], c["pick_to"]) for c in cat["clips"] if not c.get("in_place")}
    used, jobs = {c["file"].lower() for c in cat["clips"]}, []
    for r, m in picked:
        if (r["path"], r["start"], r["stop"]) in have:
            continue
        date = r["date"] if r["date_from"] != "file" else None
        ext = ".jpg" if r["kind"] == "photo" else ".mp4"
        base = f"{slug(m['bucket'], 40)}/{slug(m['what'])}__{slug(m['emotion'], 24)}__{date or 'undated'}"
        name, n = base + ext, 2
        while name.lower() in used or os.path.exists(os.path.join(lib, name)):
            name, n = f"{base}-{n}{ext}", n + 1
        used.add(name.lower())
        jobs.append((r, m, name, date))
    for kind in {x[0]["hdr"] for x in jobs if x[0]["hdr"]}:
        hdr_table(pr, kind)

    def work(x):
        r, m, name, date = x
        out, photo = os.path.join(lib, name), r["kind"] == "photo"
        try:
            st = os.stat(r["path"])
        except OSError:
            return None, "the original is not reachable"
        if st.st_size != r["size"]:
            return None, "the original changed since the scan; scan again"
        os.makedirs(os.path.dirname(out), exist_ok=True)
        t0, t1 = max(0, r["start"] - a.spare), min(r["duration"] or 0, r["stop"] + a.spare)
        err = photo_out(pr, r, m, out, 4096) if photo else encode(pr, r, m, t0, t1, out, 1920, 18, "medium",
                                                                  a.sound, a.vertical)
        if err:
            return None, err
        q = probe(out, r["kind"])
        return entry_for(r, m, name, r["start"] - t0, min(r["stop"] - t0, q["duration"]),
                         seconds=None if photo else round(q["duration"], 2), width=q["w"], height=q["h"],
                         source=r["path"], source_from=None if photo else round(t0, 2),
                         source_to=None if photo else round(t1, 2), pick_from=r["start"], pick_to=r["stop"],
                         in_place=False), ""

    made, failed = 0, []
    for (r, _, _, _), (entry, err) in zip(jobs, each(work, jobs, workers() // 2)):
        if err:
            failed.append(f"m{r['mid']} ({label(r)}): {err}")
            continue
        cat["clips"].append(entry)
        made += 1
        write_json(os.path.join(lib, "catalog.json"), cat)  # after every clip, so it can be stopped and continued
    save_catalog(lib, cat)
    say(f"Cut {made} new clips. The library has {len(cat['clips'])}: {lib}")
    for x in failed:
        say("  not cut: " + x)


def csv_cell(v):
    v = "; ".join(map(str, v)) if isinstance(v, list) else "" if v is None else v
    return "'" + v if isinstance(v, str) and v[:1] in "=+-@" and v else v  # spreadsheets would run it as a formula


COMMON = set("a an the and or but if of to in on at for with from by is are was were be been it its this that i my me "
             "we our you your he she they them his her their so as not no do did does have has had just very can will "
             "would could about into out up when what who how there here than then too all get got "
             "go goes going went keep keeps kept".split())


def words(text):
    out = []
    for w in re.findall(r"\w+", str(text).lower()):
        if w in COMMON or len(w) < 2:
            continue
        for end in ("ing", "ed", "es", "s"):
            if w.endswith(end) and len(w) - len(end) >= 3:
                w = w[:-len(end)]
                break
        w = w[:-1] if len(w) > 4 and w[-1] == "e" else w
        out.append(w[:-1] + "i" if len(w) > 3 and w[-1] == "y" else w)  # party, parties and partying are one word
    return out


def library(pr, wanted):
    """Open a library by folder path, or by the name of an account or brand."""
    root = pr.get("library") or pr.path("library")
    named = os.path.join(root, slug(wanted, 40)) if wanted else root
    lib = named if os.path.exists(os.path.join(named, "catalog.json")) else os.path.abspath(
        os.path.expanduser(wanted or root))
    cat = read_json(os.path.join(lib, "catalog.json"), None)
    if not cat or not cat["clips"]:
        others = [os.path.basename(d) for d in libraries(pr) if d != root]
        raise Stop(f"There are no clips in {lib} yet." + (f" Use --library with one of: {', '.join(others)}"
                                                         if others else ""))
    return lib, cat


def entries(lib, cat, file):
    want = os.path.abspath(os.path.expanduser(file))
    hit = [c for c in cat["clips"] if file.replace(os.sep, "/") == c["file"] or want == os.path.join(lib, c["file"])]
    if not hit:
        raise Stop(f"{file} is not in {lib}.")
    return hit


def cmd_not_for(pr, a):
    """Remember that a clip was tried for a line and rejected."""
    lib, cat = library(pr, a.library)
    for c in entries(lib, cat, a.file):
        if a.line not in c["not_for"]:
            c["not_for"].append(a.line)
    save_catalog(lib, cat)
    say(f"Saved: not for \"{a.line}\".")


def cmd_fix(pr, a):
    """Correct labels in the catalog. The clip and its file name stay as they are."""
    lib, cat = library(pr, a.library)
    try:
        new = json.loads(a.labels)
    except ValueError as e:
        raise Stop(f"That is not valid JSON: {e}")
    extra = set(new) - set(LABELS) if isinstance(new, dict) else {"that"}
    if extra or not new:
        raise Stop(f"Cannot change {', '.join(sorted(extra)) or 'nothing'}. Labels are: {', '.join(LABELS)}")
    check_labels(new, partial=True)
    hit = entries(lib, cat, a.file)
    if a.at is not None:
        hit = [c for c in hit if c["moments"] and abs(c["moments"][0]["from"] - a.at) < .01]
    if len(hit) != 1:
        raise Stop("That file has several moments. Say which one with --at SECOND (its moments.from).")
    c = hit[0]
    for k, v in new.items():
        if k == "what":
            c["description"] = v
            for x in c["moments"]:
                x["what"] = v
        elif k == "proof":
            c["kind"] = "proof" if v else "photo" if c["media"] == "photo" else "broll"
            c["use"] = USES[c["kind"]]
        else:
            c[k] = v
    c["buckets"] = list(dict.fromkeys([c["bucket"], *c["buckets"]]))
    save_catalog(lib, cat)
    say(f"Fixed the labels of {c['file']}.")


def cmd_feelings(pr, a):
    for name, f in feelings().items():
        say(f"{name}: {f['looks']}")


def cmd_overview(pr, a):
    """What the library is rich in, and what it lacks."""
    lib, cat = library(pr, a.library)
    clips = cat["clips"]
    say(f"{len(clips)} clips in {lib}")
    for title, names, of in (("Feelings", [k for k in feelings() if k != "neutral"], lambda c: c["feelings"]),
                             ("Story", BEATS, lambda c: [c["beat"]]),
                             ("Subjects", sorted({b for c in clips for b in c["buckets"]}), lambda c: c["buckets"])):
        n = {k: sum(k in of(c) for c in clips) for k in names}
        have = sorted((k for k in names if n[k]), key=lambda k: -n[k])
        say(f"{title}: " + (", ".join(f"{k} {n[k]}" for k in have) or "none labelled"))
        if title != "Subjects" and len(have) < len(names):
            say("  nothing for: " + ", ".join(k for k in names if not n[k]))


def shared_run(a, b):
    """The longest run of words two phrases share, such as "got back up". Runs with only small words count as 0."""
    x, y = (re.findall(r"[\w']+", t.lower().replace("\u2019", "'")) for t in (a, b))
    best = 0
    for i in range(len(x)):
        for j in range(len(y)):
            n = 0
            while i + n < len(x) and j + n < len(y) and x[i + n] == y[j + n]:
                n += 1
            if n > best and words(" ".join(x[i:i + n])):
                best = n
    return best


def line_feelings(line):
    """The feelings a script line asks for, in the order they come. "I was not happy" does not ask for happy."""
    text = " " + re.sub(r"[^\w'-]+", " ", line.lower().replace("\u2019", "'")) + " "
    stems, found = text.split(), []
    for name, f in feelings().items():
        last = None
        for cue in f["lines"] + [name]:
            if " " in cue or "'" in cue or "-" in cue:
                at = text.find(f" {cue} ")
                if cue.endswith("going") and re.match(r" (up|down) ", text[at + len(cue) + 1:]):
                    at = -1  # "the numbers keep going up" is not about a person
                before = text[:at].split() if at >= 0 else None
            else:
                want = words(cue)
                i = next((i for i, w in enumerate(stems) if want and words(w) == want), None)
                before = stems[:i] if i is not None else None
            if before is not None and not any(w in ("not", "no", "never", "without") or w.endswith("n't")
                                              for w in before[-2:]):
                last = max(last or 0, len(before))
        if last is not None:
            found.append((last, name))
    return [name for _, name in sorted(found, key=lambda x: x[0])]


def cmd_find(pr, a):
    lib, cat = library(pr, a.library)
    known = feelings()
    for x in a.feeling or []:
        if x not in known:
            raise Stop(f"'{x}' is not on the list. Use: {', '.join(known)}")
    clips = [c for c in cat["clips"] if (not a.feeling or set(a.feeling) & set(c["feelings"]))
             and (not a.beat or c["beat"] == a.beat) and (not a.energy or c["energy"] == a.energy)
             and not (a.no_text and c.get("text"))
             and (not a.after or (c["date"] or "") >= parse_day(a.after))
             and (not a.before or "0" < (c["date"] or "") <= parse_day(a.before))]
    if not clips:
        say("No clip fits those filters.")
        return
    mood = line_feelings(a.line or "")
    if mood:
        say("The line reads as: " + ", ".join(mood))
    docs = [{**{w: 1 for w in words(" ".join([*c["buckets"], c["file"].replace("/", " ")]))},
             **{w: 2 for w in words(c["description"] + " " + c["emotion"])},
             **{w: 3 for w in words(" ".join(c["good_for"]))}} for c in clips]
    seen = {}
    for d in docs:
        for w in d:
            seen[w] = seen.get(w, 0) + 1
    q = set(words(a.line or ""))
    feel = 2.2 * math.log(1 + len(clips))  # a shared feeling beats one word that happens to match
    # A line ends where it is heading: in "I failed and got back up", getting up counts most.
    weight = {k: 1 if k == mood[-1] else .5 for k in mood}

    def phrase(c):
        n = max((shared_run(a.line, g) for g in c["good_for"]), default=0) if a.line else 0
        return 2 * n if n >= 3 else 0

    ranked = sorted(((sum(d[w] * math.log(1 + len(clips) / seen[w]) for w in q if w in d) + phrase(clips[i])
                      + feel * sum(v for k, v in weight.items() if k in clips[i]["feelings"]), i)
                     for i, d in enumerate(docs)), key=lambda x: (-x[0], x[1]))
    if a.line and not a.all:
        ranked = [x for x in ranked if x[0] > 0][:a.top]
        if not ranked:
            say("No clip shares a word or a feeling with that line. Run `find --all` and judge by meaning.")
    for s, i in ranked:
        c = clips[i]
        say(json.dumps({"match": round(s, 1), "kind": c["kind"], "file": os.path.join(lib, c["file"]), "shows": c["description"],
                        "emotion": c["emotion"], "feelings": c["feelings"], "energy": c["energy"],
                        "beat": c["beat"], "good_for": c["good_for"], "not_for": c["not_for"],
                        "date": c["date"], "cut_in_at": c["moments"][0]["from"] if c["moments"] else None,
                        "seconds": c["seconds"], **({"text": "has words on the picture"} if c.get("text") else {}),
                        **({"rotate": c["rotate"]} if c.get("rotate") else {})},
                       ensure_ascii=False))


# ---------- status ----------

def show_status(pr):
    say("Files: " + ", ".join(f"{n} {name}" for name, n in (
        ("waiting for stills", pr.count("status='new'")), ("with stills ready", pr.count("status in ('ready','blur','clear')")),
        ("held back for the person", pr.count("status='held'")),
        ("on sheets", pr.count("status='sheet'")), ("left out", pr.count("status='skipped'")))))
    for r in pr.db.execute("select reason, count(*) n from files where status='skipped' group by reason order by n desc"):
        tip = " (`scan --file-dates` goes by the date on the file)" if r["reason"] == "no reliable date" else ""
        say(f"  left out: {r['n']} {r['reason']}{tip}")


def show_estimate(pr, every=2.0, most=0):
    rows = pr.db.execute("select * from files where status in ('new','ready')").fetchall()
    room = {k: (SHEET_W // w) * (SHEET_H // (h + BAR)) for k, (w, h) in CELLS.items()}
    stills, new, load = 0, 0, dict.fromkeys(CELLS, 0)
    for r in rows:
        n = 1 if r["kind"] == "photo" else (len(json.loads(r["frames"])) if r["frames"] and r["status"] == "ready"
                                            else len(sample_times(r["duration"], every, most)))
        stills += n
        new += n if r["status"] == "new" else 0
        load[shape(r)] += n
    small = {k: (SHEET_W // w) * (SHEET_H // (h + BAR)) for k, (w, h) in SMALL.items()}
    sheets = sum(math.ceil(n / room[k]) + math.ceil(n / small[k]) for k, n in load.items())
    rate = pr.get("seconds_per_still")
    mins = new * (rate or .25) / 60
    say(f"Estimate for {len(rows)} files, {sum(r['duration'] or 0 for r in rows) / 3600:.1f} hours of video:")
    say(f"  this computer: about {max(1, math.ceil(mins))} min to take {new} stills"
        + ("" if rate else " (a guess until the first batch is timed)"))
    say(f"  AI: up to {sheets} sheets, about {sheets * TOKENS_PER_SHEET[0]:,} to {sheets * TOKENS_PER_SHEET[1]:,} "
        "tokens to look at them once, plus closer looks and writing")


def cmd_status(pr, a):
    say(f"Folder: {pr.home}")
    show_status(pr)
    waiting = next_sheets(pr)
    c, ms, gone = pr.choices(), moment_rows(pr), pr.get("repeats", [])
    open_ = [r for r in ms if f"m{r['mid']}" not in c and r["mid"] not in gone]
    say(f"Moments: {len(ms)} found, {sum(1 for r in ms if c.get('m%d' % r['mid'], {}).get('keep'))} kept, "
        f"{len(open_)} waiting for a choice")
    for f in read_json(pr.path("feedback.json"), [])[-3:]:
        say(f"Why a round was rejected: {feedback_text(f)}")
    say(f"Agreed to show stills to the AI: {'yes' if pr.get('consent') else 'NOT YET'}")
    if pr.count("status in ('new','ready')"):
        show_estimate(pr)
    blur = pr.db.execute("select 1 from sheets where reviewed=0 and name like 'blur-%'").fetchone()
    step = ("look at the blurred sheets above, then `screen`" if blur else
            "look at the sheets above, then `moments`" if waiting else "`check` (optional), then `sheets`"
            if pr.count("status in ('ready','clear')") else "`stills`" if pr.count("status='new'") else
            "`pick`" if open_ else "`cut`, then `find`" if ms else
            "`overview` and `find`" if libraries(pr) else "`scan`")
    say("Next: " + step)


def cmd_list(pr, a):
    q = "select * from files" + (" where status='skipped'" if a.skipped else "")
    for r in pr.db.execute(q + " order by id"):
        if a.reason and a.reason != r["reason"]:
            continue
        # A private file's name can say a lot, so it is only printed when asked for.
        hide = r["reason"] in ("private name", "excluded", "hidden by the person", "private",
                               "same evening as a private clip") and not a.names
        say(f"{label(r)}\t{r['status']}\t{r['reason'] or ''}\t{r['date']}\t{(r['duration'] or 0):.1f}s\t"
            + ("(name hidden)" if hide else r["rel"]))


def cmd_clean(pr, a):
    """Delete the stills and previews this tool made. Choices, the project and the library stay."""
    for d in ("sheets", "strips", "previews"):
        for f in os.listdir(pr.path(d)):
            keep = d == "sheets" and pr.db.execute("select 1 from sheets where name=? and reviewed=0",
                                                   (f[:-4],)).fetchone()
            if not keep:
                os.remove(pr.path(d, f))
    say("Deleted viewed sheets, close-ups and previews.")


def cmd_doctor(pr, a):
    for t in ("ffmpeg", "ffprobe"):
        say(f"{t}: {run([tool(t), '-version'])[0].decode().splitlines()[0]}")
    enc = run([tool("ffmpeg"), "-hide_banner", "-encoders"])[0]
    if b"libx264" not in enc:
        raise Stop("This ffmpeg cannot write H.264 (no libx264). Install the full build.")
    say(f"python: {sys.version.split()[0]}\nHEIC photos: {'yes' if heic_tool() else 'no (will be left out)'}\n"
        f"private scenes spotted on this computer: {'yes' if can_name_scenes() or pr.get('scenes') else 'not yet, see `scenes`'}\n"
        f"finding clips the person is in (optional): "
        f"{'yes' if importlib.util.find_spec('cv2') else 'needs OpenCV, see `me`'}\nReady.")


def main():
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument("--home", default=os.environ.get("BROLL_HOME", "~/broll-finder"), help="where the work is kept")
    sub = p.add_subparsers(dest="cmd", required=True, metavar="COMMAND")

    def add(name, fn, text):
        s = sub.add_parser(name, help=text, description=text)
        s.set_defaults(fn=fn)
        return s

    def rules(s):
        s.add_argument("--exclude", action="append", metavar="NAME",
                       help="folder, file pattern or app to leave out, e.g. Family, '*.avi', whatsapp")
        s.add_argument("--after", metavar="YYYY-MM-DD", help="only files from this day on")
        s.add_argument("--before", metavar="YYYY-MM-DD", help="only files up to this day")
        s.add_argument("--exclude-dates", action="append", metavar="FROM..TO", help="leave out a day or a range")
        s.add_argument("--file-dates", action="store_true",
                       help="with a date rule: also trust the date on the file itself, when nothing better is known")

    add("doctor", cmd_doctor, "check that ffmpeg works")
    s = add("scan", cmd_scan, "list the videos in a folder and estimate the work")
    s.add_argument("folder", nargs="+")
    s.add_argument("--photos", action="store_true", help="also include photos")
    s.add_argument("--label", action="store_true",
                   help="these are finished clips: label them where they are, without picking or cutting")
    s.add_argument("--screens", action="store_true", help="also include screenshots and screen recordings, as proof clips")
    rules(s)
    s = add("exclude", cmd_exclude, "leave out more folders, apps, dates or files")
    rules(s)
    s.add_argument("--id", action="append", nargs="+", help="single files, e.g. v12 v15")
    s = add("used", cmd_used, "skip originals that a library you already have was made from")
    s.add_argument("catalog", help="its JSON or CSV catalog, or the folder that is in")
    s = add("restore", cmd_restore, "bring back files that were left out")
    s.add_argument("id", nargs="+")
    s = add("consent", cmd_consent, "record that the person agreed to show stills to the AI")
    s.add_argument("--agreed", action="store_true")
    s = add("stills", cmd_stills, "take small stills on this computer and drop unusable files")
    s.add_argument("--batch", type=int, default=100, help="files per run (default 100)")
    s.add_argument("--minutes", type=float, default=0, help="stop starting new files after this long")
    s.add_argument("--every", type=float, default=2, help="seconds between stills (default 2)")
    s.add_argument("--max-per-video", type=int, default=0, help="fewer stills for long videos (default: no limit)")
    s = add("scenes", cmd_scenes, "optional check that holds back private scenes, on any computer")
    s.add_argument("--download", action="store_true", help="fetch the SigLIP 2 file this needs (95 MB) and turn it on")
    s.add_argument("--models", metavar="FOLDER", help="use the file from another folder")
    s.add_argument("--off", action="store_true", help="stop using it")
    s = add("check", cmd_check, "a local page where the person hides private files before the AI sees anything")
    s.add_argument("--port", type=int, default=0)
    s.add_argument("--held", action="store_true", help="only the files that were held back, likely mistakes first")
    s.add_argument("--open", action="store_true", help="open the browser")
    s = add("me", cmd_me, "optional: find the clips the person is in, on this computer")
    s.add_argument("--download", action="store_true", help="fetch the two OpenCV files this needs (39 MB)")
    s.add_argument("--models", metavar="FOLDER", help="use OpenCV files that are already in this folder")
    s.add_argument("--teach", nargs="+", metavar="FILE", help="photos or videos where the person is alone")
    s.add_argument("--agreed", action="store_true", help="the person said yes to measuring their face")
    s.add_argument("--fresh", action="store_true", help="with --teach: forget earlier photos first")
    s.add_argument("--find", action="store_true", help="search the footage")
    s.add_argument("--batch", type=int, default=500, help="files per run (default 500)")
    s.add_argument("--minutes", type=float, default=0, help="stop starting new files after this long")
    s.add_argument("--list", action="store_true", help="show the matches again")
    s.add_argument("--only", choices=("on", "off"), help="show only those files in new stills and sheets")
    s.add_argument("--forget", action="store_true", help="delete the face and all matches")
    s = add("sheets", cmd_sheets, "put the stills on contact sheets for the AI")
    s.add_argument("--photos-unchecked", action="store_true")
    s = add("screen", cmd_screen, "clear the blurred sheets: name the files that look private")
    s.add_argument("sheet", nargs="+")
    s.add_argument("--private", nargs="+", metavar="ID", help="leave out, with copies and the same evening")
    s.add_argument("--unsure", nargs="+", metavar="ID", help="hold back until the person has looked")
    s.add_argument("--skip", nargs="+", metavar="ID", help="leave out as clearly not useful, such as a plain selfie")
    s = add("turn", cmd_turn, "say which way up a sideways file goes")
    s.add_argument("id", nargs="+")
    s.add_argument("--by", type=int, choices=(0, 90, 180, 270), required=True, help="degrees clockwise")
    s = add("private", cmd_private, "leave out private files, their copies and the same evening")
    s.add_argument("id", nargs="+")
    s = add("strip", cmd_strip, "a closer look at parts of videos: strip v12:4-9 v15:0-3")
    s.add_argument("id", nargs="+")
    s.add_argument("--from", dest="start", type=float)
    s.add_argument("--to", type=float)
    s.add_argument("--fps", type=float, default=3)
    s = add("moments", cmd_moments, "save the moments found on the sheets (JSON file, or - for stdin)")
    s.add_argument("file")
    s = add("pick", cmd_pick, "a local page: right arrow keeps, left rejects, up undoes")
    s.add_argument("--port", type=int, default=0)
    s.add_argument("--repeats", action="store_true", help="also show moments that repeat a clip they already have")
    s.add_argument("--idle", type=float, default=180,
                   help="close this many seconds after everything is chosen, even without Finish (default 180; 0 = never)")
    s.add_argument("--open", action="store_true", help="open the browser")
    s = add("cut", cmd_cut, "cut the kept moments into the library")
    s.add_argument("--library", help="folder for the clips (default: library inside the home folder)")
    s.add_argument("--spare", type=float, default=1.5,
                   help="spare seconds kept before and after the moment (default 1.5)")
    s.add_argument("--sound", action="store_true", help="keep the sound (default: silent)")
    s.add_argument("--vertical", action="store_true", help="crop everything to 9:16")
    s = add("find", cmd_find, "search the library for a script line")
    s.add_argument("line", nargs="?")
    s.add_argument("--library", metavar="FOLDER_OR_NAME")
    s.add_argument("--top", type=int, default=12)
    s.add_argument("--feeling", action="append", help="only clips with this feeling, e.g. sad (can be repeated)")
    s.add_argument("--beat", choices=BEATS, help="only clips for this part of a story")
    s.add_argument("--energy", choices=ENERGY)
    s.add_argument("--after", metavar="YYYY-MM-DD", help="only clips filmed from this day on")
    s.add_argument("--before", metavar="YYYY-MM-DD", help="only clips filmed up to this day")
    s.add_argument("--no-text", action="store_true", help="leave out clips with words burned into the picture")
    s.add_argument("--all", action="store_true", help="list every clip, best word matches first")
    s = add("fix", cmd_fix, "correct a clip's labels in the catalog")
    s.add_argument("file")
    s.add_argument("labels", help='JSON with only what changes, e.g. \'{"feelings": ["sad"]}\'')
    s.add_argument("--at", type=float, help="which moment, when one file has several")
    s.add_argument("--library", metavar="FOLDER_OR_NAME")
    add("feelings", cmd_feelings, "list the feelings and what each looks like")
    s = add("overview", cmd_overview, "what the library has plenty of, and what it lacks")
    s.add_argument("--library", metavar="FOLDER_OR_NAME")
    s = add("not-for", cmd_not_for, "remember that a clip did not fit a script line")
    s.add_argument("file")
    s.add_argument("line")
    s.add_argument("--library", metavar="FOLDER_OR_NAME")
    add("status", cmd_status, "where things stand and what to do next")
    s = add("list", cmd_list, "list files")
    s.add_argument("--skipped", action="store_true")
    s.add_argument("--reason")
    s.add_argument("--names", action="store_true", help="also show the names of private files")
    add("clean", cmd_clean, "delete stills and previews that are no longer needed")
    a = p.parse_args()
    try:
        a.fn(Project(a.home), a)
    except Stop as e:
        sys.exit(str(e))
    except KeyboardInterrupt:
        sys.exit("Stopped. Run the same command again to continue.")


if __name__ == "__main__":
    main()
