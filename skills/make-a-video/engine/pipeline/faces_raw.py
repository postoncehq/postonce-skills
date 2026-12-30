"""Where the speaker's face is in the stretches of a recording that a cut keeps: for the quick cut (pipeline/precut.mjs).
  python pipeline/faces_raw.py <video> <out.json> <yunet.onnx> <from>-<to> [<from>-<to> ...]      (seconds of the recording)
Looks 5 times a second at the picture as the footage will have it (filled to 9:16, as pipeline/footage.mjs fills it), so
the boxes are the ones pipeline/faces.py would find on the cut clip; a talking head moves little in a fifth of a second,
and precut.mjs draws the line between two looks. Writes {"rate": 5, "stretches": [{"from", "boxes": [[x, y, w, h] | null, ...]}]}
with boxes as 0..1 of the frame; box i of a stretch is the picture at from + i / rate seconds.
Only the kept stretches are read, each by its own ffmpeg, side by side: under a second for a minute of talking.
"""
import json, os, subprocess, sys
from concurrent.futures import ThreadPoolExecutor
import cv2
import numpy as np

source, output, model = sys.argv[1:4]
stretches = [tuple(float(x) for x in a.split('-')) for a in sys.argv[4:]]
if not stretches: sys.exit(__doc__)
RATE, W, H = 5, 360, 640      # pipeline/faces.py looks at the 1080x1920 clip at 640 px on its long side: the same picture
cv2.setNumThreads(1)      # one thread a stretch; the stretches run side by side

def look(stretch):
    start, end = stretch
    reader = subprocess.Popen(['ffmpeg', '-v', 'error', '-threads', '2', '-ss', f'{start:.4f}', '-t', f'{end - start + 1 / RATE:.4f}', '-i', source, '-an',
                               '-vf', f'fps={RATE}:start_time=0,scale={W}:{H}:force_original_aspect_ratio=increase,crop={W}:{H}', '-f', 'rawvideo', '-pix_fmt', 'bgr24', '-'], stdout=subprocess.PIPE)
    detector, boxes, size = cv2.FaceDetectorYN.create(model, '', (W, H), 0.6, 0.3, 50), [], W * H * 3
    while True:
        raw = reader.stdout.read(size)
        if len(raw) < size: break
        _, faces = detector.detect(np.frombuffer(raw, dtype=np.uint8).reshape(H, W, 3))
        if faces is None or not len(faces): boxes.append(None); continue
        x, y, w, h = max(faces, key=lambda f: f[2] * f[3])[:4]
        boxes.append([round(float(x) / W, 4), round(float(y) / H, 4), round(float(w) / W, 4), round(float(h) / H, 4)])
    reader.wait()
    return {'from': start, 'boxes': boxes}

with ThreadPoolExecutor(min(len(stretches), os.cpu_count() or 2)) as pool: found = list(pool.map(look, stretches))
if not any(s['boxes'] for s in found): sys.exit('This recording has no picture that can be read.')
with open(output + '.part', 'w') as f: json.dump({'rate': RATE, 'stretches': found}, f)
os.replace(output + '.part', output)
