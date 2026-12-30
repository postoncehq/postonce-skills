#!/usr/bin/env python3
"""Look at a video, check it before posting, and fix its sound, start or format.

Needs Python 3.9+ and ffmpeg. Nothing is uploaded and the original is never changed.

  video.py look  VIDEO --out FOLDER             pictures of the start and the whole video, and every cut
  video.py check VIDEO --out FOLDER             what is wrong with it, and frames with the covered areas in red
  video.py frame VIDEO SECONDS --out FILE.jpg   one sharp frame
  video.py fix   VIDEO --out NEW.mp4 [--start SECONDS] [--convert]
"""
import argparse
import json
import math
import re
import shutil
import subprocess
import sys
import tempfile
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

LEVEL = -14  # LUFS, about what the apps play at
PEAK = -1.5
# Rough parts of a vertical screen that TikTok, Reels and Shorts cover with their own buttons and text.
TOP, BOTTOM, LEFT, RIGHT = 0.12, 0.23, 0.05, 0.13
HDR = ("smpte2084", "arib-std-b67")


def fail(message):
    sys.exit(f"error: {message}")


def run(command, strict=True):
    done = subprocess.run(command, capture_output=True, text=True, errors="replace")
    if strict and done.returncode:
        fail((done.stderr.strip().splitlines() or ["ffmpeg failed"])[-1])
    return done.stdout + done.stderr


def ffmpeg(*parts, strict=True):
    return run(["ffmpeg", "-hide_banner", "-nostdin", "-y", *map(str, parts)], strict)


def seconds_of(value):
    try:
        return max(0.0, float(value))
    except (TypeError, ValueError):
        return 0.0


def probe(path):
    if not (shutil.which("ffmpeg") and shutil.which("ffprobe")):
        fail("this needs ffmpeg. Ask the user before installing it")
    if not path.is_file():
        fail(f"there is no file {path}")
    text = run(["ffprobe", "-v", "error", "-show_streams", "-show_format", "-of", "json", str(path)])
    try:
        data = json.loads(text[text.index("{") : text.rindex("}") + 1])
    except ValueError:
        fail("this file can't be opened as a video")
    streams = data.get("streams", [])
    video = next(
        (s for s in streams if s["codec_type"] == "video" and not s.get("disposition", {}).get("attached_pic")), None
    )
    if not video:
        fail("this file has no video in it")
    audio = next((s for s in streams if s["codec_type"] == "audio"), None)
    whole = seconds_of(data["format"].get("duration"))
    picture = seconds_of(video.get("duration")) or whole
    if picture < 0.5:
        fail("this video is under half a second long")
    turn = next((abs(int(x["rotation"])) for x in video.get("side_data_list", []) if "rotation" in x), 0)
    size = (video["width"], video["height"])
    top, bottom = map(int, video.get("avg_frame_rate", "0/1").split("/"))
    return {
        "length": max(whole, picture),
        "picture": picture,
        "size": size[::-1] if turn % 180 == 90 else size,
        "fps": top / bottom if bottom else 0,
        "codec": video["codec_name"],
        "hdr": video.get("color_transfer") in HDR,
        "audio": audio,
        "format": data["format"].get("format_name", ""),
        "bytes": int(data["format"].get("size") or 0),
    }


def clock(seconds):
    return f"{int(seconds // 60)}:{seconds % 60:04.1f}"


def grab(path, moment, out, extra=""):
    """One frame. Near the end there may be none, so step back a little."""
    for back in (0, 0.1, 0.3):
        ffmpeg("-v", "error", "-ss", f"{max(0, moment - back):.3f}", "-i", path, "-frames:v", "1",
               *(["-vf", extra] if extra else []), "-q:v", "2", "-update", "1", out, strict=False)
        if out.exists() and out.stat().st_size:
            return True
    return False


def sheet(path, moments, out, columns, safe=False):
    """Frames side by side, read left to right."""
    red = "red@0.3:fill"
    shade = (
        f"drawbox=0:0:iw:ih*{TOP}:{red},drawbox=0:ih*{1 - BOTTOM}:iw:ih*{BOTTOM}:{red},"
        f"drawbox=0:ih*{TOP}:iw*{LEFT}:ih*{1 - TOP - BOTTOM:.2f}:{red},"
        f"drawbox=iw*{1 - RIGHT}:ih*0.5:iw*{RIGHT}:ih*{0.5 - BOTTOM:.2f}:{red},"
        if safe
        else ""
    )
    box = f"{shade}scale=300:534:force_original_aspect_ratio=decrease,pad=300:534:(ow-iw)/2:(oh-ih)/2,setsar=1,format=yuvj420p"
    with tempfile.TemporaryDirectory() as folder:
        files = [Path(folder) / f"{i:03d}.jpg" for i in range(len(moments))]
        with ThreadPoolExecutor(4) as pool:
            made = list(pool.map(lambda pair: grab(path, pair[0], pair[1], box), zip(moments, files)))
        kept = [(m, f) for m, f, ok in zip(moments, files, made) if ok]
        if not kept:
            fail("no picture could be read from this video")
        command = [part for _, f in kept for part in ("-i", f)]
        layout = "|".join(f"{(i % columns) * 308}_{(i // columns) * 542}" for i in range(len(kept)))
        chain = f"xstack=inputs={len(kept)}:layout={layout}:fill=white" if len(kept) > 1 else "null"
        ffmpeg("-v", "error", *command, "-filter_complex", chain, "-frames:v", "1", "-update", "1", "-q:v", "3", out)
    print(f"{out}, left to right:")
    for row in range(0, len(kept), columns):
        print("  " + "  ".join(clock(m) for m, _ in kept[row : row + columns]))


def spread(length, count):
    return [length * (i + 0.5) / count for i in range(count)]


def look(args):
    info = probe(args.video)
    wide, high = info["size"]
    length = info["picture"]
    args.out.mkdir(parents=True, exist_ok=True)
    print(f"{clock(length)} long, {wide}x{high}, {'with' if info['audio'] else 'no'} sound")
    log = ffmpeg("-i", args.video, "-an", "-vf", "scale=160:-2,select='gt(scene,0.28)',showinfo", "-f", "null", "-")
    cuts = [float(value) for value in re.findall(r"pts_time:([\d.]+)", log)]
    print(f"{len(cuts)} cuts: {', '.join(clock(value) for value in cuts) or 'none found'}")
    if cuts:
        print(f"a cut every {length / (len(cuts) + 1):.1f} seconds on average")
    print("Soft fades and small jumps on the same background can be missed.")
    sheet(args.video, [i / 8 for i in range(24) if i / 8 < length], args.out / "start.jpg", 8)
    sheet(args.video, spread(length, 24 if length > 12 else 12), args.out / "all.jpg", 8 if length > 12 else 6)


def loudness(path, start=0.0, before=""):
    log = ffmpeg(
        "-ss", start, "-i", path, "-vn", "-map", "0:a:0",
        "-af", f"{before}loudnorm=I={LEVEL}:TP={PEAK}:LRA=11:print_format=json", "-f", "null", "-",
    )
    found = json.loads(log[log.rindex("{") : log.rindex("}") + 1])
    return found, float(found["input_i"])


def ears(path, audio):
    """What is wrong between left and right, if anything: 'left', 'right' (the only side with sound) or 'cancel'."""
    if not audio or audio.get("channels") != 2:
        return None

    def levels(before=""):
        log = ffmpeg("-i", path, "-vn", "-map", "0:a:0", "-af", f"{before}astats=measure_overall=none:measure_perchannel=RMS_level", "-f", "null", "-")
        return [-120.0 if v == "-inf" else float(v) for v in re.findall(r"RMS level dB: (-?[\d.]+|-inf)", log)]

    sides = levels()
    if len(sides) != 2 or max(sides) < -60:
        return None
    if abs(sides[0] - sides[1]) > 20:
        return "left" if sides[0] > sides[1] else "right"
    together = levels("pan=mono|c0=0.5*c0+0.5*c1,")
    return "cancel" if together and max(sides) - together[0] > 12 else None


def decoded(log):
    times = re.findall(r"time=(\d+):(\d+):([\d.]+)", log)
    return int(times[-1][0]) * 3600 + int(times[-1][1]) * 60 + float(times[-1][2]) if times else 0.0


def check(args):
    info = probe(args.video)
    wide, high = info["size"]
    length = info["picture"]
    fix, see = [], []
    print(f"{clock(length)} long, {wide}x{high}, {info['fps']:.0f} frames a second, {info['bytes'] / 1e6:.0f} MB")

    log = ffmpeg("-i", args.video, "-an", "-vf", "scale=320:-2,blackdetect=d=0.2:pix_th=0.04,freezedetect=n=-60dB:d=2", "-f", "null", "-", strict=False)
    if decoded(log) < length - max(0.5, length * 0.03):
        fix.append(f"The file is damaged: it says {clock(length)}, but the picture stops at {clock(decoded(log))}. Export it again. A copy can't repair it.")
    if wide >= high:
        see.append(f"It is {'square' if wide == high else 'wide'}. Short-form apps show it small. Fine for a normal YouTube, LinkedIn or X video.")
    elif abs(wide / high - 9 / 16) > 0.02:
        see.append("It is tall, but not 9:16, so there will be bars or a crop.")
    if min(wide, high) < 720:
        fix.append(f"The picture is small ({wide}x{high}) and will look blurry. Export it again at 1080x1920.")
    if info["codec"] not in ("h264", "hevc") or not re.search("mp4|mov", info["format"]):
        fix.append(f"The file is {info['codec']} in {info['format'].split(',')[0]}. Some apps refuse it: use --convert.")
    if info["hdr"]:
        see.append("It is HDR, as many iPhone videos are, so colours can look washed out in some apps.")
    if length > 180:
        see.append("It is over 3 minutes, so YouTube won't treat it as a Short.")
    for start, end in re.findall(r"black_start:([\d.]+) black_end:([\d.]+)", log):
        first = float(start) < 0.1
        (fix if first else see).append(f"Black picture from {clock(float(start))} to {clock(float(end))}.")
    for start in re.findall(r"freeze_start: ([\d.]+)", log):
        see.append(f"Nothing moves for 2 seconds or more from {clock(float(start))}.")

    if not info["audio"]:
        see.append("There is no sound. Fine if music is added in the app.")
    else:
        if seconds_of(info["audio"].get("duration")) > length + 0.5:
            fix.append(f"The picture ends at {clock(length)} but the sound goes on to {clock(seconds_of(info['audio']['duration']))}.")
        level, loud = loudness(args.video)
        if loud < -50:
            fix.append("The sound is there but almost silent.")
        else:
            peak = float(level["input_tp"])
            print(f"sound level {loud:.0f} LUFS, highest peak {peak:.1f} dB")
            side = ears(args.video, info["audio"])
            if side == "cancel":
                fix.append("The left and right sound cancel each other out, so it nearly disappears on a phone speaker. Export it in mono.")
            elif side:
                fix.append(f"The sound is only in the {side} ear.")
            if loud < LEVEL - 5:
                fix.append(f"The sound is too quiet ({LEVEL - loud:.0f} dB under what the apps play at).")
            elif loud > LEVEL + 5:
                fix.append(f"The sound is too loud ({loud - LEVEL:.0f} dB over what the apps play at).")
            if peak > 0.5:
                see.append("The loudest moments go over the limit and can crackle. Lowering the level won't undo distortion that is already recorded.")
            log = ffmpeg("-i", args.video, "-vn", "-map", "0:a:0", "-af", f"silencedetect=n={loud - 22:.0f}dB:d=0.7", "-f", "null", "-")
            starts = [float(x) for x in re.findall(r"silence_start: (-?[\d.]+)", log)]
            ends = [float(x) for x in re.findall(r"silence_end: ([\d.]+)", log)]
            for index, start in enumerate(starts):
                end = ends[index] if index < len(ends) else info["length"]
                if start < 0.1:
                    fix.append(f"Nothing is heard for the first {end:.1f} seconds. Use --start {max(0, end - 0.15):.1f} if nothing important is shown there.")
                elif end - start >= 1.5:
                    where = "at the end" if end > info["length"] - 0.2 else "in the middle"
                    see.append(f"{end - start:.1f} seconds of silence {where}, from {clock(start)}.")
    for line in fix:
        print("FIX: " + line)
    for line in see:
        print("LOOK: " + line)
    if not fix and not see:
        print("The file and the sound are fine.")

    args.out.mkdir(parents=True, exist_ok=True)
    for old in args.out.glob("screen-*.jpg"):
        old.unlink()
    first = [i / 4 for i in range(12) if i / 4 < length]
    last = [length - 1 + i / 6 for i in range(6)] if length > 4 else []
    sheet(args.video, first + last, args.out / "ends.jpg", 6)
    count = min(48, max(6, math.ceil(length / 1.5)))
    moments = spread(length, count)
    for page in range(0, count, 12):
        sheet(args.video, moments[page : page + 12], args.out / f"screen-{page // 12 + 1}.jpg", 6, high > wide)
    print(f"One frame every {length / count:.1f} seconds. Words that come and go faster can be missed.")


def frame(args):
    info = probe(args.video)
    if not 0 <= args.seconds <= info["picture"]:
        fail(f"pick a moment from 0 to {info['picture']:.1f} seconds")
    if args.out.exists():
        fail(f"{args.out} is already there. Pick a new name")
    if not grab(args.video, args.seconds, args.out):
        fail("no picture could be read there")
    print(args.out)


def sound(path, start, side):
    """The filter that brings the sound to a normal level, measured before it is used."""
    keep = {"left": "pan=stereo|c0=c0|c1=c0,", "right": "pan=stereo|c0=c1|c1=c1,"}.get(side, "")
    level, loud = loudness(path, start, keep)
    if loud < -50:
        return "", None
    even = (
        f"{keep}loudnorm=I={LEVEL}:TP={PEAK}:LRA=11:measured_I={level['input_i']}:measured_TP={level['input_tp']}"
        f":measured_LRA={level['input_lra']}:measured_thresh={level['input_thresh']}:offset={level['target_offset']}:linear=true"
    )
    result = loudness(path, start, even + ",")[1]
    gain = LEVEL - loud
    for _ in range(4):  # a few sharp peaks can hold the level down: hold the peaks instead
        if abs(result - LEVEL) <= 1.5:
            break
        even = f"{keep}volume={gain:.1f}dB,alimiter=limit=0.84:level=false"
        result = loudness(path, start, even + ",")[1]
        gain += LEVEL - result
    return even, result


def fix(args):
    info = probe(args.video)
    out = args.out
    if out.suffix.lower() != ".mp4":
        fail("the new file must end in .mp4")
    if out.exists():
        fail(f"{out} is already there. Pick a new name")
    if not 0 <= args.start < info["picture"] - 0.5:
        fail(f"--start must be from 0 to {info['picture'] - 0.5:.1f}")
    command = ["-v", "error", "-ss", args.start, "-i", args.video, "-map", "0:v:0"]
    # A cut in the middle of a group of frames needs a new encode, or the start would freeze.
    if args.convert or args.start or info["codec"] not in ("h264", "hevc"):
        chain = "scale=trunc(iw/2)*2:trunc(ih/2)*2,format=yuv420p"
        if info["hdr"]:
            if " zscale " not in ffmpeg("-filters"):
                fail("this video is HDR, and this ffmpeg can't turn it into normal colours. Export it as SDR in the editor")
            chain = ("zscale=t=linear:npl=203,format=gbrpf32le,zscale=p=bt709,tonemap=mobius:desat=0,"
                     "zscale=t=bt709:m=bt709:r=tv,") + chain
        command += ["-c:v", "libx264", "-crf", "17", "-preset", "medium", "-vf", chain]
    else:
        command += ["-c:v", "copy"] + (["-tag:v", "hvc1"] if info["codec"] == "hevc" else [])
    result = None
    if info["audio"]:
        even, result = sound(args.video, args.start, ears(args.video, info["audio"]))
        command += ["-map", "0:a:0", "-c:a", "aac", "-b:a", "192k", "-ar", "48000"] + (["-af", even] if even else [])
    part = out.with_name(out.stem + ".part.mp4")
    try:
        ffmpeg(*command, "-movflags", "+faststart", part)
        made = probe(part)
        if made["picture"] < info["picture"] - args.start - max(0.5, info["picture"] * 0.03):
            fail("part of this file can't be read, so the copy would be cut short. Export the video again")
        part.rename(out)
    finally:
        part.unlink(missing_ok=True)
    print(f"{out}: {clock(made['picture'])} long. The original is unchanged.")
    if result is not None:
        print(f"sound level now {result:.0f} LUFS" + ("" if abs(result - LEVEL) <= 2 else ", still not right. Fix it in the editor"))
    elif info["audio"]:
        print("The sound is almost silent, so it was left as it is.")


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    commands = parser.add_subparsers(dest="command", required=True)
    full = lambda text: Path(text).expanduser().absolute()
    for name, action in (("look", look), ("check", check), ("frame", frame), ("fix", fix)):
        part = commands.add_parser(name)
        part.add_argument("video", type=full)
        if name == "frame":
            part.add_argument("seconds", type=float)
        part.add_argument("--out", required=True, type=full)
        if name == "fix":
            part.add_argument("--start", type=float, default=0.0)
            part.add_argument("--convert", action="store_true")
        part.set_defaults(run=action)
    args = parser.parse_args()
    args.run(args)


if __name__ == "__main__":
    main()
