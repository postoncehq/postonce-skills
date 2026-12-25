"""Make a folder of synthetic test clips. Usage: make_clips.py FOLDER. No real footage is involved."""
import os
import shutil
import struct
import subprocess
import sys


def ff(*args):
    subprocess.run(["ffmpeg", "-v", "error", "-y", *map(str, args)], check=True, stdin=subprocess.DEVNULL)


# Flat patches with a known brightness above a checkerboard, encoded as HDR: 75% HLG signal is HDR's normal white.
def patches(levels):
    n = len(levels)
    cases = "".join(f"if(lt(X,{(i + 1) * 640 // n}),{round(64 + 876 * v)}," for i, v in enumerate(levels))
    return f"nullsrc=s=640x360:r=30:d=4,format=yuv420p10le,geq=lum='if(gt(Y,300),64+800*mod(floor(X/8)+floor(Y/8),2),{cases}64{')' * n})':cb=512:cr=512"


def hdr(path, transfer, levels):
    ff("-f", "lavfi", "-i", patches(levels), "-c:v", "libx265", "-x265-params", "log-level=error", "-crf", 10, "-preset", "ultrafast",
       "-vf", f"setparams=color_primaries=bt2020:color_trc={transfer}:colorspace=bt2020nc:range=tv",
       "-color_primaries", "bt2020", "-color_trc", transfer, "-colorspace", "bt2020nc", "-tag:v", "hvc1",
       "-metadata", "creation_time=2024-06-01T12:00:00Z", path)


def orient_jpeg(path, value):
    """Add an EXIF block with an orientation and a date."""
    with open(path, "rb") as f:
        d = f.read()
    date = b"2023:05:06 07:08:09\0"
    tiff = (b"II*\0" + struct.pack("<IH", 8, 2) + struct.pack("<HHII", 0x0112, 3, 1, value)
            + struct.pack("<HHII", 0x0132, 2, len(date), 38) + struct.pack("<I", 0) + date)
    seg = b"Exif\0\0" + tiff
    with open(path, "wb") as f:
        f.write(d[:2] + b"\xff\xe1" + struct.pack(">H", len(seg) + 2) + seg + d[2:])


def main(root):
    j = lambda *p: os.path.join(root, *p)
    for d in ("trip", "Family", "chats"):
        os.makedirs(j(d), exist_ok=True)
    x264 = ("-c:v", "libx264", "-preset", "ultrafast", "-pix_fmt", "yuv420p")
    made = ("-metadata", "creation_time=2024-03-14T12:00:00Z")
    gps = ("-metadata", "location=+45.0000-073.0000/", "-movflags", "use_metadata_tags")
    ff("-f", "lavfi", "-i", "testsrc2=s=1080x1920:r=30:d=6", "-f", "lavfi", "-i", "sine=d=6", *x264, "-c:a", "aac",
       *made, *gps, j("trip", "tall move.mp4"))
    # Still for 3 seconds, then a white block crosses the picture: the action starts at 3.0.
    ff("-f", "lavfi", "-i", "mandelbrot=s=1280x720:r=1:end_scale=0.3", "-f", "lavfi", "-i", "color=white:s=200x200:r=30:d=7",
       "-filter_complex", "[0:v]trim=end_frame=1,loop=209:1:0,fps=30,setpts=N/30/TB[b];"
       "[b][1:v]overlay=x='if(lt(t,3),-300,(t-3)*400)':y=260:shortest=1", "-t", 7, *x264, *made, j("trip", "starts at 3.mp4"))
    # Stored sideways with a rotation note, as phones do. Red is at the top when shown correctly.
    ff("-f", "lavfi", "-i", "testsrc2=s=1080x1920:r=30:d=4", "-vf", "drawbox=0:0:iw:300:red:fill,transpose=2",
       *x264, *made, j("side.mp4"))
    ff("-display_rotation", -90, "-i", j("side.mp4"), "-c", "copy", j("trip", "phone rotated.mov"))
    os.remove(j("side.mp4"))
    hdr(j("trip", "hlg.mov"), "arib-std-b67", (0, .25, .5, .75, 1))
    hdr(j("trip", "pq.mov"), "smpte2084", (.75, .58, .4, .25, 0))
    ff("-f", "lavfi", "-i", "testsrc2=s=640x360:r=30:d=4", "-vf", "lutrgb=r=val*0.04:g=val*0.04:b=val*0.04", *x264, j("dark.mp4"))
    # Night sky with one small burst of light: dark overall, but worth seeing.
    ff("-f", "lavfi", "-i", "color=black:s=640x360:r=30:d=4", "-vf",
       "drawbox=x=300:y=60:w=80:h=80:color=orange:t=8,drawbox=x=320:y=80:w=40:h=40:color=white:t=fill", *x264,
       j("trip", "fireworks.mp4"))
    ff("-f", "lavfi", "-i", "testsrc2=s=640x360:r=30:d=4", "-vf", "gblur=sigma=40", *x264, j("blurry.mp4"))
    ff("-f", "lavfi", "-i", "testsrc2=s=640x360:r=30:d=1", *x264, j("short.mp4"))
    ff("-f", "lavfi", "-i", "testsrc2=s=640x360:r=30:d=4", *x264, j("Screen Recording 2024-01-02.mp4"))
    ff("-f", "lavfi", "-i", "testsrc2=s=640x360:r=30:d=5", *x264, j("my passport.mp4"))
    ff("-f", "lavfi", "-i", "smptebars=s=640x360:r=30:d=5", *x264, j("Family", "home.mp4"))
    ff("-f", "lavfi", "-i", "rgbtestsrc=s=640x360:r=30:d=5", *x264, j("chats", "VID-20240505-WA0001.mp4"))
    shutil.copy(j("trip", "tall move.mp4"), j("copy.mp4"))
    ff("-i", j("trip", "tall move.mp4"), "-vf", "scale=360:640", *x264, "-crf", 30, j("smaller copy.mp4"))
    with open(j("broken.mp4"), "wb") as f:
        f.write(b"not a video" * 1000)
    ff("-f", "lavfi", "-i", "testsrc2=s=800x600", "-vf", "drawbox=0:0:iw:120:red:fill,transpose=2", "-frames:v", 1,
       j("photo.jpg"))
    orient_jpeg(j("photo.jpg"), 6)


if __name__ == "__main__":
    main(sys.argv[1])
