#!/usr/bin/env python3
"""Make different versions of one video from footage you already have, and measure how much footage repeats.

  variations.py doctor
  variations.py compare NEW.json [EARLIER.json ...]
  variations.py render NEW.json --out v1.mp4
  variations.py openings v1.mp4 v2.mp4 ... --out openings.jpg

A cut list is a JSON file. Times are seconds in the source file. Paths are relative to the cut list.
  {
    "name": "v1",
    "speech": [{"file": "take.mov", "from": 12.4, "to": 15.1}, ...],     what is heard, and seen unless covered
    "covers": [{"file": "clip.mp4", "from": 3, "at": 2.5, "seconds": 2}],  silent pictures over the speech
    "look":   {"mirror": true, "zoom": 1.06, "speed": 1.05, "brightness": 0.02, "contrast": 1.05, "saturation": 1.1},
    "music":  {"file": "song.mp3", "from": 0, "volume": 0.12},
    "hook":   {"text": "Nobody cared", "seconds": 3, "y": 0.2, "size": 88, "color": "#ffffff", "box": "#000000"},
    "captions": {"words": {"take.mov": "take.words.json"}, "y": 0.68, "size": 64, "color": "#ffffff", "per_line": 3},
    "font": "/path/to/font.ttf"
  }
Cover "at" and "seconds" are on the finished cut before "look.speed". A photo cover needs no "from".
"look.mirror" flips the speech pieces only, because covers often show readable words. Any piece can carry its own
"mirror" (true or false) and "zoom".
A words file is [{"word": "Nobody", "start": 12.41, "end": 12.8}, ...] in source seconds.
Originals are only read, never changed.
"""
import argparse
import json
import math
import os
import shutil
import subprocess
import sys
import tempfile

W, H, FPS = 1080, 1920, 30
PHOTOS = (".jpg", ".jpeg", ".png", ".webp")
FONTS = ("/System/Library/Fonts/Supplemental/Arial Bold.ttf", "/Library/Fonts/Arial Bold.ttf",
         "C:/Windows/Fonts/arialbd.ttf", "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf",
         "/usr/share/fonts/dejavu-sans-fonts/DejaVuSans-Bold.ttf")


class Stop(Exception):
    pass


def number(value, label, low=None, high=None):
    if isinstance(value, bool) or not isinstance(value, (int, float)) or not math.isfinite(value):
        raise Stop(f"{label} must be a number.")
    if (low is not None and value < low) or (high is not None and value > high):
        raise Stop(f"{label} is {value}; it must be between {low} and {high}.")
    return float(value)


def load(path):
    try:
        with open(path, encoding="utf-8") as f:
            cut = json.load(f)
    except (OSError, ValueError) as e:
        raise Stop(f"Can't read {path}: {e}")
    if not isinstance(cut, dict) or not isinstance(cut.get("speech"), list) or not cut["speech"]:
        raise Stop(f'{path} needs a "speech" list with at least one piece.')
    here = os.path.dirname(os.path.abspath(path))
    full = lambda p: os.path.realpath(os.path.join(here, os.path.expanduser(p)))
    cut["label"], t = cut.get("name") or os.path.basename(path), 0.0
    for i, p in enumerate(cut["speech"], 1):
        where = f"{path}, speech {i}"
        if not isinstance(p, dict) or not p.get("file"):
            raise Stop(f'{where} needs a "file".')
        p["file"] = full(p["file"])
        p["from"], p["to"] = number(p.get("from"), where + ' "from"', 0), number(p.get("to"), where + ' "to"', 0)
        if p["to"] - p["from"] < .05:
            raise Stop(f'{where}: "to" must be after "from".')
        p["at"], p["seconds"] = t, p["to"] - p["from"]
        t += p["seconds"]
    cut["length"] = t
    covers = cut.setdefault("covers", [])
    for i, c in enumerate(covers, 1):
        where = f"{path}, cover {i}"
        if not isinstance(c, dict) or not c.get("file"):
            raise Stop(f'{where} needs a "file".')
        c["file"] = full(c["file"])
        c["photo"] = c["file"].lower().endswith(PHOTOS)
        c["from"] = 0.0 if c["photo"] else number(c.get("from", 0), where + ' "from"', 0)
        c["at"] = number(c.get("at"), where + ' "at"', 0)
        c["seconds"] = number(c.get("seconds"), where + ' "seconds"', .05)
        if c["at"] + c["seconds"] > t + .05:
            raise Stop(f"{where} runs past the end of the cut ({t:.1f}s).")
    covers.sort(key=lambda c: c["at"])
    for a, b in zip(covers, covers[1:]):
        if b["at"] < a["at"] + a["seconds"] - .001:
            raise Stop(f"{path}: two covers overlap at {b['at']:.1f}s.")
    if cut.get("music"):
        cut["music"]["file"] = full(cut["music"]["file"])
    if cut.get("captions"):
        cut["captions"]["words"] = {full(k): full(v) for k, v in (cut["captions"].get("words") or {}).items()}
    if cut.get("font"):
        cut["font"] = full(cut["font"])
    return cut


# ---------- how much repeats ----------

def seen(cut):
    """What is on screen, as (file, from, to, at). A photo counts as the same picture wherever it is used."""
    out = [(c["file"], None if c["photo"] else c["from"], c["seconds"], c["at"]) for c in cut["covers"]]
    for p in cut["speech"]:
        spans = [(p["at"], p["at"] + p["seconds"])]
        for c in cut["covers"]:
            a, b = c["at"], c["at"] + c["seconds"]
            spans = [s for x, y in spans for s in ((x, min(y, a)), (max(x, b), y)) if s[1] - s[0] > .001]
        out += [(p["file"], p["from"] + x - p["at"], y - x, x) for x, y in spans]
    return sorted(out, key=lambda s: s[3])


def heard(cut):
    return [(p["file"], p["from"], p["seconds"], p["at"]) for p in cut["speech"]]


def repeated(new, old):
    """Stretches of the new cut, as (start, end), whose source footage is also in the old ones."""
    hits = []
    for f, a, n, at in new:
        for g, b, m, _ in old:
            if f != g:
                continue
            if a is None or b is None:
                hits.append((at, at + n))
            elif min(a + n, b + m) - max(a, b) > .001:
                hits.append((at + max(a, b) - a, at + min(a + n, b + m) - a))
    out = []
    for a, b in sorted(hits):
        if out and a <= out[-1][1] + .001:
            out[-1][1] = max(out[-1][1], b)
        else:
            out.append([a, b])
    return out


def measure(new, olds):
    total = lambda s: sum(b - a for a, b in s)
    pic = repeated(seen(new), [x for o in olds for x in seen(o)])
    voice = repeated(heard(new), [x for o in olds for x in heard(o)])
    opening = total([(a, min(b, 3)) for a, b in pic if a < 3]) / min(3, new["length"])
    return {"picture": total(pic) / new["length"], "voice": total(voice) / new["length"], "opening": opening,
            "longest": max(pic, key=lambda s: s[1] - s[0], default=None)}


def cmd_compare(a):
    new = load(a.new)
    print(f"{new['label']}: {new['length']:.1f}s before any speed change")
    if not a.earlier:
        print("Nothing to compare with. Give the cut lists of the original and of every earlier version.")
        return
    olds = [load(p) for p in a.earlier]
    rows = [(o["label"], measure(new, [o])) for o in olds]
    if len(olds) > 1:
        rows.append(("all of them together", measure(new, olds)))
    for label, m in rows:
        print(f"  against {label}: picture {m['picture']:.0%} repeated, voice {m['voice']:.0%}, first 3 seconds {m['opening']:.0%}")
    m = rows[-1][1]
    if m["longest"]:
        x, y = m["longest"]
        print(f"  longest repeated stretch: {x:.1f}s to {y:.1f}s ({y - x:.1f}s). Change this first.")
    p = m["picture"]
    print("  result: " + ("mostly new pictures (under 30% repeated)" if p < .3 else
                          "partly new (30% to 85% repeated)" if p < .85 else "mostly the same pictures (85% or more repeated)"))
    print("This is our own measure of reused footage, not Instagram's score. Mirror, zoom and speed don't lower it.")


# ---------- making the video ----------

def run(cmd):
    r = subprocess.run(cmd, capture_output=True, text=True, stdin=subprocess.DEVNULL)
    if r.returncode:
        raise Stop("ffmpeg failed:\n" + r.stderr.strip()[-1500:])
    return r.stdout


def probe(path):
    if not os.path.isfile(path):
        raise Stop(f"File not found: {path}")
    q = json.loads(run(["ffprobe", "-v", "error", "-show_streams", "-show_format", "-of", "json", path]))
    v = next((s for s in q["streams"] if s["codec_type"] == "video"), {})
    return {"seconds": float(q["format"].get("duration") or 0), "video": bool(v),
            "audio": any(s["codec_type"] == "audio" for s in q["streams"]),
            "hdr": {"arib-std-b67": "hlg", "smpte2084": "pq"}.get(v.get("color_transfer"))}


def hdr_table(folder, kind):
    """A colour table that turns phone HDR into normal colours, from the published HLG and PQ formulas.
    ffmpeg's usual filters for this (zscale, libplacebo) are often missing; lut3d is always there."""
    name = f"{kind}.cube"
    if os.path.exists(os.path.join(folder, name)):
        return name

    def light(e):
        if kind == "hlg":
            return e * e / 3 if e <= .5 else (math.exp((e - .55991073) / .17883277) + .28466892) / 12
        p = e ** (1 / 78.84375)
        return 10000 * (max(p - .8359375, 0) / (18.8515625 - 18.6875 * p)) ** (1 / .1593017578125)

    peak, knee = 1000 / 203, .6

    def squeeze(x):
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
                rgb = [max(0, v) for v in (1.6605 * r2 - .5876 * g2 - .0728 * b2, -.1246 * r2 + 1.1329 * g2 - .0083 * b2,
                                           -.0182 * r2 - .1006 * g2 + 1.1187 * b2)]
                m = max(rgb)
                k = squeeze(m) / m if m else 0
                lines.append(" ".join(f"{min(1, v * k) ** (1 / 2.2):.5f}" for v in rgb))
    with open(os.path.join(folder, name), "w") as f:
        f.write("\n".join(lines) + "\n")
    return name


def lines_of(words, per_line):
    """Group timed words into short caption lines. A sentence end or a pause starts a new line."""
    out, group = [], []
    for w in words:
        if group and (len(group) >= per_line or w[1] - group[-1][2] > .5 or group[-1][0][-1:] in ".?!"):
            out.append(group)
            group = []
        group.append(w)
    if group:
        out.append(group)
    lines = []
    for i, g in enumerate(out):
        end = g[-1][2] + .15
        if i + 1 < len(out):
            nxt = out[i + 1][0][1]
            end = nxt if nxt - g[-1][2] < .5 else end
        lines.append((" ".join(w[0] for w in g), g[0][1], end))
    return lines


def caption_lines(cut):
    """Caption lines on the finished cut. Words go to the piece that holds their middle."""
    c = cut.get("captions")
    if not c:
        return []
    files = {}
    for f, p in c["words"].items():
        try:
            with open(p, encoding="utf-8") as fh:
                files[f] = [(str(w["word"]).strip(), float(w["start"]), float(w["end"])) for w in json.load(fh)]
        except (OSError, ValueError, KeyError, TypeError) as e:
            raise Stop(f"Can't read the words file {p}: {e}")
    lines = []
    for p in cut["speech"]:  # one piece at a time, so a line never runs across a cut
        words = []
        if p["file"] not in files:
            raise Stop(f"No words file for {p['file']}, so its captions would be missing.")
        for w, a, b in files[p["file"]]:
            if w and p["from"] <= (a + b) / 2 < p["to"]:
                words.append((w, p["at"] + max(a, p["from"]) - p["from"], p["at"] + min(b, p["to"]) - p["from"]))
        lines += [(x, a, min(b, p["at"] + p["seconds"])) for x, a, b in lines_of(words, int(c.get("per_line", 3)))]
    return lines


def text_track(cut, folder, speed, length):
    """One see-through picture per change of text, listed for ffmpeg. Returns None when there is no text."""
    hook, caps, lines = cut.get("hook"), cut.get("captions") or {}, caption_lines(cut)
    if not hook and not lines:
        return None
    try:
        from PIL import Image, ImageDraw, ImageFont
    except ImportError:
        raise Stop("Text needs Pillow. Ask the user, then run: python3 -m pip install Pillow")
    font_file = cut.get("font") or next((f for f in FONTS if os.path.exists(f)), None)
    if not font_file:
        raise Stop('No font found. Add "font": "/path/to/font.ttf" to the cut list.')

    def write(draw, text, y, size, color, box):
        font = ImageFont.truetype(font_file, int(size))
        rows, row = [], ""
        for word in text.split():
            if row and draw.textlength(f"{row} {word}", font=font) > W * .82:
                rows.append(row)
                row = word
            else:
                row = f"{row} {word}".strip()
        body, edge = "\n".join(rows + [row]), 0 if box else max(3, int(size) // 14)
        at, kw = (W / 2, H * y), dict(font=font, anchor="ma", align="center", spacing=size * .25, stroke_width=edge)
        l, t, r, b = draw.multiline_textbbox(at, body, **kw)
        if l < 0 or r > W or b > H * .85:
            raise Stop(f'"{text}" does not fit on screen. Shorten it, make it smaller or move it up.')
        if box:
            pad = size * .3
            draw.rounded_rectangle((l - pad, t - pad, r + pad, b + pad), pad, fill=box)
        draw.multiline_text(at, body, fill=color, stroke_fill="#000000", **kw)

    hook_end = min(number(hook.get("seconds", 3), "hook seconds", .3), length) if hook else 0
    # The hook's seconds are finished seconds; caption times are before the speed change.
    timed = [(x, a / speed, min(b / speed, length)) for x, a, b in lines]
    marks = sorted({0.0, length, hook_end} | {t for _, a, b in timed for t in (a, b)})
    marks = sorted({round(m * FPS) for m in marks})
    listing, made = [], {}
    for a, b in zip(marks, marks[1:]):
        mid = (a + b) / 2 / FPS
        key = (bool(hook) and mid < hook_end, next((x for x, s, e in timed if s <= mid < e), None))
        if key not in made:
            im = Image.new("RGBA", (W, H), (0, 0, 0, 0))
            d = ImageDraw.Draw(im)
            if key[0]:
                write(d, hook["text"], hook.get("y", .2), hook.get("size", 88), hook.get("color", "#ffffff"), hook.get("box"))
            if key[1]:
                write(d, key[1], caps.get("y", .68), caps.get("size", 64), caps.get("color", "#ffffff"), caps.get("box"))
            made[key] = f"text{len(made):04}.png"
            im.save(os.path.join(folder, made[key]))
        listing += [f"file {made[key]}", f"duration {(b - a) / FPS:.6f}"]
    listing.append(listing[-2])
    with open(os.path.join(folder, "text.txt"), "w") as f:
        f.write("\n".join(listing) + "\n")
    return "text.txt"


def cmd_render(a):
    cut, out = load(a.new), os.path.abspath(a.out)
    if os.path.exists(out):
        raise Stop(f"{out} already exists. Pick a new name, so no version is overwritten.")
    look = cut.get("look") or {}
    speed = number(look.get("speed", 1), "speed", .5, 2)
    items = [("speech", p) for p in cut["speech"]] + [("cover", c) for c in cut["covers"]]
    info = {f: probe(f) for f in {i["file"] for _, i in items}}
    for kind, i in items:
        q = info[i["file"]]
        if not q["video"]:
            raise Stop(f"{i['file']} has no picture.")
        if kind == "speech" and not q["audio"]:
            raise Stop(f"{i['file']} has no sound, so it can't be used as speech. Use it as a cover.")
        if not i.get("photo") and i["from"] + i["seconds"] > q["seconds"] + .1:
            raise Stop(f"{i['file']} is {q['seconds']:.1f}s long, but the cut list asks for {i['from'] + i['seconds']:.1f}s.")
    length = cut["length"] / speed
    folder = tempfile.mkdtemp(prefix="variations-")
    try:
        cmd, graph = ["ffmpeg", "-v", "error", "-n"], []
        eq = (f"eq=brightness={number(look.get('brightness', 0), 'brightness', -.5, .5)}"
              f":contrast={number(look.get('contrast', 1), 'contrast', .5, 2)}"
              f":saturation={number(look.get('saturation', 1), 'saturation', 0, 3)}")
        for n, (kind, i) in enumerate(items):
            q, s = info[i["file"]], i["seconds"]
            cmd += (["-loop", "1", "-framerate", str(FPS), "-t", f"{s:.4f}", "-i", i["file"]] if i.get("photo")
                    else ["-ss", f"{i['from']:.4f}", "-t", f"{s:.4f}", "-i", i["file"]])
            zoom = number(i.get("zoom", look.get("zoom", 1)), "zoom", 1, 3)
            w, h = round(W * zoom / 2) * 2, round(H * zoom / 2) * 2
            colour = (f"scale=in_color_matrix=bt2020,format=gbrp10le,lut3d=file={hdr_table(folder, q['hdr'])}:interp=tetrahedral,"
                      if q["hdr"] else "")
            size = f"scale={w}:{h}:force_original_aspect_ratio=increase,crop={W}:{H},setsar=1,"
            flip = "hflip," if i.get("mirror", kind == "speech" and look.get("mirror", False)) else ""
            start = f"+{i['at']:.4f}/TB" if kind == "cover" else ""
            frames = f"tpad=stop_mode=clone:stop_duration=1,trim=duration={s:.4f},"
            graph.append(f"[{n}:v:0]setpts=PTS-STARTPTS,fps={FPS},{size}{colour}{flip}{eq},"
                         f"scale=out_color_matrix=bt709:out_range=tv,format=yuv420p,"
                         f"setparams=color_primaries=bt709:color_trc=bt709:colorspace=bt709:range=tv,{frames}setpts=PTS-STARTPTS{start}[v{n}]")
            if kind == "speech":
                graph.append(f"[{n}:a:0]asetpts=PTS-STARTPTS,aformat=sample_rates=48000:channel_layouts=stereo,apad,"
                             f"atrim=duration={s:.4f},afade=t=in:d=0.01,afade=t=out:st={max(0, s - .01):.4f}:d=0.01[a{n}]")
        k = len(cut["speech"])
        graph.append("".join(f"[v{n}][a{n}]" for n in range(k)) + f"concat=n={k}:v=1:a=1[base][voice]")
        last = "base"
        for n in range(k, len(items)):
            c = items[n][1]
            graph.append(f"[{last}][v{n}]overlay=eof_action=pass:enable='gte(t,{c['at']:.4f})*lt(t,{c['at'] + c['seconds']:.4f})'[o{n}]")
            last = f"o{n}"
        graph.append(f"[{last}]setpts=PTS/{speed},fps={FPS}[fast]")
        extra, last = len(items), "fast"
        text = text_track(cut, folder, speed, length)
        if text:
            cmd += ["-f", "concat", "-safe", "0", "-i", text]
            graph.append(f"[{extra}:v:0]fps={FPS},format=rgba[text];[fast][text]overlay=eof_action=pass[texted]")
            extra, last = extra + 1, "texted"
        graph.append(f"[{last}]format=yuv420p[vout]")
        graph.append(f"[voice]atempo={speed}[said]")
        last, m = "said", cut.get("music")
        if m:
            if not probe(m["file"])["audio"]:
                raise Stop(f"{m['file']} has no sound.")
            cmd += ["-stream_loop", "-1", "-ss", str(number(m.get("from", 0), "music from", 0)), "-i", m["file"]]
            graph.append(f"[{extra}:a:0]aformat=sample_rates=48000:channel_layouts=stereo,volume={number(m.get('volume', .12), 'music volume', 0, 2)},"
                         f"atrim=duration={length:.4f},afade=t=out:st={max(0, length - 1):.4f}:d=1[song];"
                         "[said][song]amix=inputs=2:duration=first:normalize=0[mixed]")
            last = "mixed"
        graph.append(f"[{last}]loudnorm=I=-14:TP=-1.5:LRA=11,aresample=48000[aout]")
        cmd += ["-filter_complex", ";".join(graph), "-map", "[vout]", "-map", "[aout]", "-t", f"{length:.4f}",
                "-c:v", "libx264", "-crf", "18", "-preset", "medium", "-pix_fmt", "yuv420p", "-colorspace", "bt709",
                "-color_primaries", "bt709", "-color_trc", "bt709", "-color_range", "tv", "-c:a", "aac", "-b:a", "192k",
                "-map_metadata", "-1", "-movflags", "+faststart", out]
        r = subprocess.run(cmd, capture_output=True, text=True, stdin=subprocess.DEVNULL, cwd=folder)
        if r.returncode:
            if os.path.exists(out):
                os.remove(out)
            raise Stop("ffmpeg failed:\n" + r.stderr.strip()[-1500:])
    finally:
        shutil.rmtree(folder, ignore_errors=True)
    got = probe(out)["seconds"]
    if abs(got - length) > .15:
        raise Stop(f"{out} is {got:.2f}s but should be {length:.2f}s. Don't use it.")
    print(f"Made {out} ({got:.1f}s). Watch it from start to end before showing it to anyone.")


def cmd_openings(a):
    """A picture with one row per video: the frames at 0, 1, 2 and 3 seconds."""
    if os.path.exists(a.out):
        raise Stop(f"{a.out} already exists. Pick a new name.")
    cmd, graph, n = ["ffmpeg", "-v", "error", "-n"], [], 0
    for v in a.videos:
        q = probe(v)
        for t in (0, 1, 2, 3):
            cmd += ["-ss", f"{min(t, max(0, q['seconds'] - .1)):.2f}", "-i", v]
            graph.append(f"[{n}:v:0]trim=end_frame=1,scale=270:480:force_original_aspect_ratio=decrease,pad=270:480:(ow-iw)/2:(oh-ih)/2,setsar=1[f{n}]")
            n += 1
    for r in range(len(a.videos)):
        graph.append("".join(f"[f{r * 4 + c}]" for c in range(4)) + f"hstack=inputs=4[r{r}]")
    rows = len(a.videos)
    graph.append("".join(f"[r{r}]" for r in range(rows)) + (f"vstack=inputs={rows}[out]" if rows > 1 else "null[out]"))
    run(cmd + ["-filter_complex", ";".join(graph), "-map", "[out]", "-frames:v", "1", "-update", "1", a.out])
    print(f"Made {a.out}. Rows, top to bottom: " + ", ".join(os.path.basename(v) for v in a.videos))


def cmd_doctor(_):
    missing = [t for t in ("ffmpeg", "ffprobe") if not shutil.which(t)]
    print("ffmpeg: " + ("missing. Get it at https://ffmpeg.org/download.html" if missing else "ready"))
    try:
        import PIL
        print(f"Pillow (for text on screen): ready ({PIL.__version__})")
    except ImportError:
        print("Pillow (for text on screen): missing. To add it: python3 -m pip install Pillow")
    print("Default font: " + (next((f for f in FONTS if os.path.exists(f)), None) or 'none found, so set "font" in the cut list'))
    if missing:
        raise Stop("ffmpeg is needed to make videos. `compare` works without it.")


def main():
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    s = p.add_subparsers(dest="cmd", required=True)
    s.add_parser("doctor").set_defaults(go=cmd_doctor)
    c = s.add_parser("compare")
    c.add_argument("new")
    c.add_argument("earlier", nargs="*")
    c.set_defaults(go=cmd_compare)
    c = s.add_parser("render")
    c.add_argument("new")
    c.add_argument("--out", required=True)
    c.set_defaults(go=cmd_render)
    c = s.add_parser("openings")
    c.add_argument("videos", nargs="+")
    c.add_argument("--out", required=True)
    c.set_defaults(go=cmd_openings)
    a = p.parse_args()
    try:
        a.go(a)
    except Stop as e:
        sys.exit(f"Stopped: {e}")


if __name__ == "__main__":
    main()
