"""Lighting setups: relight footage of a person in 9 lighting schemes. Original OpenCV work.

Every function has the effects-engine contract: fn(img, progress, amount, frame, seed) -> img
(BGR uint8 in and out, amount 0..1, stateless and deterministic, the source is never modified).
The face is found with YuNet (library/models/yunet) and the person is cut out with PP-HumanSeg
(library/models/pphumanseg), so the light sits on the person wherever they are in the frame. Light maps are built at reduced size and scaled up.

Names: light_<scheme>. Shown in every theme's effects catalog under the "Lighting" group.
"""
import math
from functools import lru_cache
from pathlib import Path
import cv2
import numpy as np

MODELS = Path(__file__).resolve().parents[1] / 'models'
MODEL = MODELS / 'yunet' / 'face_detection_yunet_2026may.onnx'
SEG_MODEL = MODELS / 'pphumanseg' / 'human_segmentation_pphumanseg_2023mar.onnx'
WORK = 360            # light maps are computed at this width


# ---------- finding the person ----------
@lru_cache(maxsize=1)
def _detector():
    if not MODEL.exists(): return None
    try: return cv2.FaceDetectorYN.create(str(MODEL), '', (320, 320), 0.6, 0.3, 5)
    except Exception: return None

def find_face(img):
    """(cx, cy, fw, fh) of the largest face in this picture, in 0..1 of the frame, or None."""
    h, w = img.shape[:2]; s = 320 / max(h, w); small = cv2.resize(img, (max(8, int(w * s)), max(8, int(h * s))), interpolation=cv2.INTER_AREA)
    det = _detector()
    if det is None: return None
    det.setInputSize((small.shape[1], small.shape[0])); _, faces = det.detect(small)
    if faces is None or not len(faces): return None
    x, y, fw, fh = max(faces, key=lambda f: f[2] * f[3])[:4]
    return ((x + fw / 2) / small.shape[1], (y + fh / 2) / small.shape[0], fw / small.shape[1], fh / small.shape[0])


_last = {}
def _face(img, frame):
    """The face of this frame (find_face), the last one found, or a centred guess."""
    key = (img.shape[:2], int(frame))
    if key in _last: return _last[key]
    found = find_face(img) or _last.get('any', (.5, .3, .16, .1))
    _last.clear(); _last[key] = found; _last['any'] = found
    return found


def _person(face, h, w):
    """Soft mask (0..1, h x w) of head, shoulders and body hanging from the face."""
    cx, cy, fw, fh = face; m = np.zeros((h, w), np.float32)
    X, Y, FW, FH = cx * w, cy * h, fw * w, fh * h
    cv2.ellipse(m, (int(X), int(Y - FH * .1)), (int(FW * .62), int(FH * .8)), 0, 0, 360, 1, -1)
    top = Y + FH * .55
    body = np.array([[X - FW * .45, top], [X + FW * .45, top], [X + FW * 1.55, top + FH * 1.1], [X + FW * 1.5, h],
                     [X - FW * 1.5, h], [X - FW * 1.55, top + FH * 1.1]], np.int32)
    cv2.fillPoly(m, [body], 1)
    return cv2.GaussianBlur(m, (0, 0), max(1.5, FW * .12))


@lru_cache(maxsize=1)
def _segmenter():
    if not SEG_MODEL.exists(): return None
    try: return cv2.dnn.readNet(str(SEG_MODEL))
    except Exception: return None

_cut = {}
def _seg(net, img):
    """PP-HumanSeg person probability of a picture, at the model's 192x192."""
    x = cv2.resize(img, (192, 192), interpolation=cv2.INTER_AREA)[:, :, ::-1].astype(np.float32) / 255
    net.setInput(cv2.dnn.blobFromImage((x - .5) / .5)); return net.forward()[0, 1]


def _probability(net, img, w, h, face=None):
    """How likely each pixel is the person (0..1, h x w), straight from the model.
    With `face`, a second pass on a crop around the head (hair included) replaces the head region: the model then sees the
    hair at several times the resolution, so its outline follows the hair instead of a blob."""
    prob = cv2.resize(_seg(net, img), (w, h), interpolation=cv2.INTER_CUBIC)
    if face is None: return prob
    H, W = img.shape[:2]; cx, cy, fw, fh = face
    x0, x1 = max(0, int((cx - fw * 2.1) * W)), min(W, int((cx + fw * 2.1) * W)); y0, y1 = max(0, int((cy - fh * 2.4) * H)), min(H, int((cy + fh * 1.8) * H))
    if x1 - x0 > 32 and y1 - y0 > 32:
        head = _seg(net, img[y0:y1, x0:x1])
        a0, a1, b0, b1 = int(x0 * w / W), int(x1 * w / W), int(y0 * h / H), int(y1 * h / H)
        if a1 > a0 + 4 and b1 > b0 + 4:
            sub = cv2.resize(head, (a1 - a0, b1 - b0), interpolation=cv2.INTER_CUBIC)
            gy, gx = np.mgrid[0:b1 - b0, 0:a1 - a0].astype(np.float32)          # feather the crop's own edges into the whole-frame pass
            sides = [gx, gy, (a1 - a0 - 1) - gx] + ([] if y1 >= H else [(b1 - b0 - 1) - gy])      # no feather where the crop meets the frame's bottom
            k = np.clip(np.minimum.reduce(sides) / max(4., (a1 - a0) * .08), 0, 1)
            prob[b0:b1, a0:a1] = sub * k + prob[b0:b1, a0:a1] * (1 - k)
    return prob


def _matte(img, prob, rough, w, h):
    """A probability as a soft matte at working size, edges snapped to the picture; `rough` where nobody was found."""
    m = rough
    if prob is not None:
        guide = cv2.resize(img, (w, h), interpolation=cv2.INTER_AREA)
        try: prob = cv2.ximgproc.guidedFilter(guide, prob.astype(np.float32), max(2, w // 90), 1e-3)
        except AttributeError: pass
        m = np.clip((prob - .5) * 3 + .5, 0, 1).astype(np.float32)
        if m.mean() < .01: m = rough                      # nobody found: fall back to the estimate
    return cv2.GaussianBlur(m, (0, 0), max(.6, w * .003))


def _refine(img, rough, w, h, frame, face=None):
    """Soft person matte at working size: PP-HumanSeg, edges snapped to the picture; the face-based estimate if the model is missing."""
    key = (img.shape[:2], int(frame), w)
    if key in _cut: return _cut[key]
    net = _segmenter(); m = _matte(img, None if net is None else _probability(net, img, w, h, face), rough, w, h)
    _cut.clear(); _cut[key] = m
    return m


def _full_size(img, m):
    """A working-size matte at the picture's own size, its edges snapped to the picture."""
    H, W = img.shape[:2]
    hw, hh = max(2, W // 2), max(2, H // 2); r = max(2, hw // 120)            # guided filter at half size (as signature.person does)
    I = cv2.cvtColor(cv2.resize(img, (hw, hh), interpolation=cv2.INTER_AREA), cv2.COLOR_BGR2GRAY).astype(np.float32) / 255
    p = cv2.resize(m, (hw, hh), interpolation=cv2.INTER_LINEAR); box = lambda x: cv2.boxFilter(x, -1, (2 * r + 1, 2 * r + 1))
    mI, mp = box(I), box(p); a = (box(I * p) - mI * mp) / (box(I * I) - mI * mI + 2e-3); p = np.clip(box(a) * I + box(mp - a * mI), 0, 1)
    return np.clip((cv2.resize(p, (W, H), interpolation=cv2.INTER_LINEAR) - .5) * 1.6 + .5, 0, 1).astype(np.float32)


def person_mask(img, frame=0):
    """The person in this exact picture as a full-size soft matte (H x W float32, 0..1), edges snapped to the picture.
    Used by pipeline/composite.py for overlays with "behind": "person". The per-frame caches are dropped first: an effect
    may already have cut out a differently framed picture (before zoom or layout placement) at the same frame number."""
    H, W = img.shape[:2]; w = min(WORK, W); h = max(2, round(H * w / W))
    _last.pop((img.shape[:2], int(frame)), None); _cut.pop((img.shape[:2], int(frame), w), None)
    face = _face(img, frame)
    return _full_size(img, _refine(img, _person(face, h, w), w, h, frame, face))


class SteadyPerson:
    """The person cut out of a clip, steady from one frame to the next. person_mask() looks at one picture alone, so over a
    background that is not the room itself its small changes of mind show: a shoulder gone for half a second, hair that shimmers.
    Here the model sees each frame twice, the second time mirrored (a pale sleeve it loses one way it mostly finds the other), and
    each frame is judged together with others on either side of it, close ones and some up to a second away. Each is first moved to
    where this frame has it (optical flow) and counted only where its colour is the same there, so a fast hand leaves no trail. A
    frame that sees the person counts for more than one that does not: the model loses clothes far more often than it takes the
    wall for some. The head is judged with the `close` nearest frames only: hair moves too freely, and from further away the places
    it has been would hang beside it as wisps. Last, the room that shows through loose hair is taken out (clear_hair).
      read(index) gives a frame of the clip (or None); `cuts` are the frames a new shot starts on (never looked across)."""
    def __init__(self, read, cuts=(), steps=(1, 2, 3, 4, 8, 12, 16, 20, 24, 30), close=4):
        self.read, self.cuts, self.steps, self.close, self.reach, self.seen, self.net = read, sorted(cuts), steps, close, max(steps), {}, _segmenter()
        self.flow = cv2.DISOpticalFlow_create(cv2.DISOPTICAL_FLOW_PRESET_ULTRAFAST)

    def _both_ways(self, img, w, h, face):
        """The model's answer for the picture, and below the face also for its mirror image: whichever sees more of the person.
        The head keeps the first answer, so the outline of the hair stays as fine as it is."""
        prob = _probability(self.net, img, w, h, face)
        mirrored = _probability(self.net, img[:, ::-1], w, h, (1 - face[0], *face[1:]))[:, ::-1]
        below = np.clip((np.arange(h, dtype=np.float32) - face[1] * h) / max(1., face[3] * h / 2), 0, 1)[:, None]
        return np.maximum(prob, mirrored * below).astype(np.float32)

    def _look(self, index):
        if index not in self.seen:
            img = self.read(index) if index >= 0 else None
            if img is None: self.seen[index] = None; return None
            H, W = img.shape[:2]; w = min(WORK, W); h = max(2, round(H * w / W)); face = _face(img, index)
            small = cv2.resize(img, (w, h), interpolation=cv2.INTER_AREA)
            self.seen[index] = dict(img=img, w=w, h=h, face=face, grey=cv2.cvtColor(small, cv2.COLOR_BGR2GRAY),
                                    colour=cv2.GaussianBlur(small, (0, 0), 2.8),
                                    prob=None if self.net is None else self._both_ways(img, w, h, face))
        return self.seen[index]

    def mask(self, index):
        """The person in frame `index` as a full-size soft matte, and the frame itself: (matte, picture)."""
        for old in [k for k, v in self.seen.items() if abs(k - index) > self.reach or k == index and v and v['img'] is None]: del self.seen[old]
        for k, v in self.seen.items():
            if k < index and v: v['img'] = None            # a frame already cut out: only what the next ones compare with is kept
        first = max([c for c in self.cuts if c <= index], default=0); end = min([c for c in self.cuts if c > index], default=index + self.reach + 1)
        near = range(max(first, index - self.reach), min(end, index + self.reach + 1))
        for k in near: self._look(k)                      # in order, so the clip is read straight through
        here = self._look(index)
        if here is None: return None, None
        prob, colour = here['prob'], here['colour'].astype(np.float32)
        if prob is not None:
            weight = .08 + .92 * prob; total = prob * weight; gy, gx = np.mgrid[0:here['h'], 0:here['w']].astype(np.float32)
            head = None
            for step, k in ((step, index + way * step) for step in self.steps for way in (-1, 1)):
                if head is None and step > self.close: head = total / weight
                other = self._look(k) if k in near else None
                if other is None: continue
                flow = self.flow.calc(here['grey'], other['grey'], None); x, y = gx + flow[..., 0], gy + flow[..., 1]
                moved = lambda a: cv2.remap(a, x, y, cv2.INTER_LINEAR, borderMode=cv2.BORDER_REPLICATE)
                same = np.exp(-(np.abs(moved(other['colour']) - colour).max(axis=2) / 18) ** 2)
                seen = moved(other['prob']); same *= .08 + .92 * seen; total += seen * same; weight += same
            prob = total / weight
            if head is not None:                              # the head from the close frames, the body from all of them, blended at the chin
                cy, fh = here['face'][1] * here['h'], here['face'][3] * here['h']
                body = np.clip((np.arange(here['h'], dtype=np.float32) - cy - fh * .4) / max(1., fh * .25), 0, 1)[:, None]
                prob = head * (1 - body) + prob * body
        img, w, h = here['img'], here['w'], here['h']
        return clear_hair(img, _full_size(img, _matte(img, prob, _person(here['face'], h, w), w, h)), here['face'])


def clear_hair(img, mask, face):
    """The room seen through loose hair, taken out: (matte, picture). A bright wall behind the outer strands is inside the
    matte, so over another background it is a pale rim round the head. Near the outline of the head each pixel is placed
    between the hair's colour and the room's; what is room goes, but only where the two differ a lot (hair in front of a dark
    cupboard is left alone), only where hair lies behind it (a white shoulder in front of a white wall stays) and only where it
    joins up with the room outside (a shine inside the hair stays)."""
    H, W = img.shape[:2]; cx, cy, fw, fh = face; x, y, fw, fh = cx * W, cy * H, fw * W, fh * H
    x0, x1, y0, y1 = max(0, int(x - fw * 1.5)), min(W, int(x + fw * 1.5)), max(0, int(y - fh * 1.5)), min(H, int(y + fh * .45))
    if x1 - x0 < 32 or y1 - y0 < 32: return mask, img
    part = np.s_[y0:y1, x0:x1]; size = ((x1 - x0) // 2, (y1 - y0) // 2); deep = fw * .08             # half size; how far in the wall shows
    if deep < 2: return mask, img
    pic, m = cv2.resize(img[part], size, interpolation=cv2.INTER_AREA).astype(np.float32), cv2.resize(mask[part], size, interpolation=cv2.INTER_AREA)
    def around(which, s):
        """The mean colour of the pixels in `which` near each pixel, and how many there are (a wide blur, so made small: it is quick)."""
        which = which.astype(np.float32); few = (max(1, size[0] // 4), max(1, size[1] // 4))
        wide = lambda a: cv2.GaussianBlur(cv2.resize(a, few, interpolation=cv2.INTER_AREA), (0, 0), max(.5, s / 4))
        n = wide(which); colour = wide(pic * which[..., None]) / np.maximum(n, 1e-4)[..., None]
        return cv2.resize(colour, size, interpolation=cv2.INTER_LINEAR), cv2.resize(n, size, interpolation=cv2.INTER_LINEAR)
    inside = cv2.distanceTransform((m > .5).astype(np.uint8), cv2.DIST_L2, 5)
    room, rooms = around(m < .02, deep * .9)
    ring = (inside > deep * .6) & (inside < deep * 2.4); behind = around(ring, deep * 1.1)[1]                                # what lies just further in
    hair, hairs = around(ring & (pic.mean(2) < room.mean(2) * .62), deep * 1.1)                                             # the hair there: not skin, not more wall
    line = room - hair; apart = (line ** 2).sum(2); t = ((pic - hair) * line).sum(2) / np.maximum(apart, 1)                  # 0 = hair, 1 = room
    sure = np.clip((np.sqrt(apart) - 130) / 70, 0, 1) * np.clip(rooms / .02, 0, 1) * np.clip(hairs / .02, 0, 1)
    sure *= np.clip((hairs / np.maximum(behind, 1e-4) - .4) / .25, 0, 1)                                                    # a pale jacket has more jacket behind it, not hair
    sure *= np.clip((deep * 1.25 - inside) / (deep * .5), 0, 1)                                                             # near the outline only
    sure *= np.clip((size[1] - np.arange(size[1], dtype=np.float32)) / max(1., fh * .125), 0, 1)[:, None]                    # fading out beside the jaw
    sure *= np.clip((46 - np.sqrt(((pic - (hair + line * t[..., None])) ** 2).sum(2))) / 18, 0, 1)                            # skin is neither of the two
    is_room = (np.clip((t - .32) / .38, 0, 1) * sure).astype(np.float32); outside = (m < .5).astype(np.float32)
    allowed, joined = np.maximum(is_room, outside), outside
    for _ in range(int(deep * 1.6)): joined = np.minimum(cv2.dilate(joined, np.ones((3, 3), np.uint8)), allowed)
    stays = 1 - np.where(m < .5, is_room, joined); full = (x1 - x0, y1 - y0)
    stays = np.clip(cv2.resize(stays.astype(np.float32), full, interpolation=cv2.INTER_LINEAR), 0, 1)
    matte, picture = mask.copy(), img.copy(); matte[part] *= stays; k = stays[..., None]
    picture[part] = np.clip(np.rint(img[part] * k + cv2.resize(hair, full, interpolation=cv2.INTER_LINEAR) * (1 - k)), 0, 255).astype(np.uint8)
    return matte, picture


def lift_person(img, mask):
    """The person ready to be laid on another picture: (colours, alpha), from a picture and its person matte.
    The matte is drawn in a little (the model's edge sits a few px out on the wall), and at its soft edge, where the picture
    still holds the room (a white wall glows round the hair), pixels take the person's own colour, spread outward from inside."""
    r = max(2, round(img.shape[1] / 120)); m = cv2.erode(mask, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (2 * r + 1, 2 * r + 1)))
    m = cv2.GaussianBlur(m, (0, 0), r * .5)
    core = (m > .97).astype(np.float32); s = max(3., img.shape[1] / 180); inside = img.astype(np.float32) * core[..., None]
    near = cv2.GaussianBlur(core, (0, 0), s); own = cv2.GaussianBlur(inside, (0, 0), s) / np.maximum(near, 1e-3)[..., None]
    # A fingertip or a strand of hair has no solid inside of its own that close: it takes its colour from further in (found at a
    # quarter of the size, which is quick), and keeps the picture's where there is none at all. Without this it comes out black.
    thin = near < .02
    if (thin & (m > .004)).any():
        size = (max(1, img.shape[1] // 4), max(1, img.shape[0] // 4)); full = (img.shape[1], img.shape[0])
        far = cv2.GaussianBlur(cv2.resize(core, size, interpolation=cv2.INTER_AREA), (0, 0), s)
        wide = cv2.GaussianBlur(cv2.resize(inside, size, interpolation=cv2.INTER_AREA), (0, 0), s) / np.maximum(far, 1e-3)[..., None]
        far, wide = cv2.resize(far, full, interpolation=cv2.INTER_LINEAR), cv2.resize(wide, full, interpolation=cv2.INTER_LINEAR)
        found = np.clip((far - .001) / .004, 0, 1)[..., None]; wide = wide * found + img * (1 - found)
        trust = np.maximum(np.clip((near - .004) / .016, 0, 1), 1 - np.clip(m / .02, 0, 1))[..., None]; own = own * trust + wide * (1 - trust)
    keep = np.clip((m - .7) / .28, 0, 1)[..., None]
    return img * keep + own * (1 - keep), m


def lay_behind(img, mask, colours, alpha):
    """A graphic laid between the room and the person, who stays in front: the new picture, from the picture, its person matte,
    and the graphic's colours and alpha (0..1). It is drawn as if solid (the person, lifted, over it), then mixed into the picture
    by its own alpha, so the room shows through a see-through graphic as much as anywhere else. Mixing the lifted person in
    first instead would darken it twice: away from the person its colour is black."""
    person, m = lift_person(img, mask)
    m, a = m[..., None], alpha[..., None]
    solid = person * m + colours * (1 - m)
    return np.clip(img * (1 - a) + solid * a, 0, 255).astype(np.uint8)


@lru_cache(maxsize=4)
def _grid(h, w):
    y, x = np.mgrid[0:h, 0:w].astype(np.float32)
    return x / max(1, w - 1), y / max(1, h - 1)


def _ss(e0, e1, x): t = np.clip((x - e0) / (e1 - e0), 0, 1); return t * t * (3 - 2 * t)
def _col(hexrgb): v = hexrgb.lstrip('#'); return np.array([int(v[4:6], 16), int(v[2:4], 16), int(v[0:2], 16)], np.float32) / 255
def _lum(f): return (f[..., 0] * .114 + f[..., 1] * .587 + f[..., 2] * .299)[..., None]


class Scene:
    """Everything a lighting scheme needs, at working size, plus helpers to finish at full size."""
    def __init__(self, img, frame, seed):
        self.img, self.H, self.W = img, img.shape[0], img.shape[1]
        self.w = min(WORK, self.W); self.h = max(2, round(self.H * self.w / self.W))
        self.face = _face(img, frame); self.frame, self.seed = frame, seed
        self.x, self.y = _grid(self.h, self.w)
        self._rough = _person(self.face, self.h, self.w); self._mask = None
        cx, cy, fw, fh = self.face; self.cx, self.cy, self.fw, self.fh = cx, cy, fw, fh
        self.aspect = self.H / self.W

    @property
    def mask(self):
        """The person as a soft matte (cached per frame)."""
        if self._mask is None: self._mask = _refine(self.img, self._rough, self.w, self.h, self.frame)
        return self._mask

    def dist(self, px, py):
        """Distance from (px, py) in frame widths."""
        return np.sqrt((self.x - px) ** 2 + ((self.y - py) * self.aspect) ** 2)

    def up(self, a):
        """A working-size map (h x w or h x w x 3) at full size, as float32 with a colour axis."""
        a = cv2.resize(a.astype(np.float32), (self.W, self.H), interpolation=cv2.INTER_LINEAR)
        return a if a.ndim == 3 else a[..., None]


def _finish(img, out, amount):
    out = np.clip(out, 0, 1)
    if amount < 1: out = img.astype(np.float32) / 255 * (1 - amount) + out * amount
    return np.clip(np.rint(out * 255), 0, 255).astype(np.uint8)


def _relight(s, light, ambient, tint=None, lift=0.0, sat=1.0, contrast=1.0):
    """Multiply the footage by an RGB light map (working size, h x w x 3) on top of a tinted ambient."""
    f = s.img.astype(np.float32) / 255
    if sat != 1: g = _lum(f); f = g + (f - g) * sat
    if contrast != 1: f = np.clip((f - .5) * contrast + .5, 0, 1)
    amb = np.ones(3, np.float32) * ambient if tint is None else _col(tint) * ambient
    return f * (amb + s.up(light)) + lift


def _add(out, s, glow):
    """Screen-blend an RGB glow (working size) on top: light in the air, flares, haze."""
    g = np.clip(s.up(glow), 0, 1)
    return 1 - (1 - np.clip(out, 0, 1)) * (1 - g)


def _gobo_rects(s, rects, angle, soft):
    """Hard light through openings (windows, blinds): rects in 0..1 frame space, sheared by angle."""
    m = np.zeros((s.h, s.w), np.float32)
    for x0, y0, x1, y1 in rects:
        k = math.tan(math.radians(angle)); pts = np.array([[x0, y0], [x1, y0], [x1 + k * (y1 - y0), y1], [x0 + k * (y1 - y0), y1]]) * [s.w, s.h]
        cv2.fillPoly(m, [pts.astype(np.int32)], 1)
    return cv2.GaussianBlur(m, (0, 0), max(.5, s.w * soft))


def _leaves(s, scale, seed):
    """Dappled light through leaves: thresholded smooth noise."""
    rng = np.random.default_rng(seed); n = rng.random((max(2, int(s.h / scale)), max(2, int(s.w / scale)))).astype(np.float32)
    n = cv2.resize(n, (s.w, s.h), interpolation=cv2.INTER_CUBIC); n = cv2.GaussianBlur(n, (0, 0), s.w * .01)
    return _ss(.5, .56, n)


def _rim(s, width=.012):
    """A thin band just inside the person's outline."""
    m = s.mask; inner = cv2.GaussianBlur(m, (0, 0), s.w * width)
    return np.clip((m - inner) * 2.5, 0, 1) * (m > .2) * _ss(s.cy + s.fh * 5, s.cy - s.fh, s.y)   # strongest on head and shoulders


# ---------- the 9 schemes ----------
def spotlight(s, p):
    pool = np.exp(-(s.dist(s.cx, s.cy + s.fh * .3) / max(.3, s.fw * 1.4)) ** 2)
    return _relight(s, pool[..., None] * _col('#fff1dc') * 1.35, .1)

def rim(s, p):
    edge = _rim(s, .01)
    out = _relight(s, (s.mask * .35)[..., None] * _col('#d9e6ff'), .22, '#9aa6c0', sat=.85)
    return _add(out, s, edge[..., None] * _col('#f2f6ff') * 1.1)

def flashlight(s, p):
    ox, oy = math.sin(p * math.pi * 2) * .03, math.cos(p * math.pi * 1.3) * .02
    r = max(.17, s.fw * .8); pool = _ss(r, r * .82, s.dist(s.cx + ox, s.cy + oy))
    return _relight(s, pool[..., None] * _col('#fffaf0') * 1.35, .1, '#8890a8')

def golden_hour(s, p):
    leaves = cv2.GaussianBlur(_leaves(s, 6, s.seed), (0, 0), s.w * .004) * _ss(.1, .75, s.x)
    light = (.4 + leaves * .4)[..., None] * _col('#ffb060')
    return _relight(s, light, .55, '#ffcf9a', sat=1.15)

def neon(s, p):
    flick = 1 - .08 * (math.sin(s.frame * 2.7) > .9)
    pink = _ss(.55, 0, s.x) * flick
    cyan = _ss(.6, 1, s.x) * .45
    light = pink[..., None] * _col('#ff2fa8') * 1.3 + cyan[..., None] * _col('#25d8ff')
    out = _relight(s, light, .12, '#5a4a70', sat=.6)
    return _add(out, s, (_ss(.12, 0, s.x) * (1 - s.mask))[..., None] * _col('#ff2fa8') * .6)

def projector(s, p):
    flare = np.exp(-(s.dist(s.cx + s.fw * .3, s.cy - s.fh * .55) / .06) ** 2)
    haze = np.exp(-(s.dist(s.cx + s.fw * .3, s.cy - s.fh * .55) / .3) ** 2) * .5
    ang = np.arctan2((s.y - (s.cy - s.fh * .55)) * s.aspect, s.x - (s.cx + s.fw * .3))
    rays = (np.cos(ang * 9 + p) ** 16) * np.exp(-(s.dist(s.cx + s.fw * .3, s.cy - s.fh * .55) / .2) ** 2) * .5
    out = _relight(s, (s.mask * .2)[..., None] * _col('#aef0ff'), .3, '#3e7e8c', sat=.7)
    return _add(out, s, (flare + haze + rays)[..., None] * _col('#d6fbff'))

def under_light(s, p):
    key = _ss(s.cy - s.fh * .8, s.cy + s.fh * .6, s.y) * np.exp(-((s.x - s.cx) / max(.3, s.fw * 1.8)) ** 2) * (.3 + .7 * s.mask)
    return _relight(s, key[..., None] * _col('#ffd6a8') * 1.4, .18, '#7a7a98')

def low_key(s, p):
    key = np.exp(-(s.dist(s.cx - .04, s.cy + s.fh * .3) / .28) ** 2) * (.3 + .7 * s.mask)
    return _relight(s, key[..., None] * _col('#f6ecdf') * 1.05, .05, contrast=1.2)

def silhouette(s, p):
    glow = np.exp(-(s.dist(s.cx, s.cy + s.fh) / .55) ** 2)
    bg = (.65 + .45 * glow)[..., None] * _col('#fff0dc')
    f = s.img.astype(np.float32) / 255
    m = s.up(np.clip(s.mask * 1.15, 0, 1))
    dark = f * .07 + _lum(f) * .03
    out = s.up(bg) * (1 - m) + dark * m
    return _add(out, s, (_rim(s, .006) * .35)[..., None] * _col('#ffe8c8'))


SCHEMES = {
    'spotlight': (spotlight, 'Spotlight', 'A warm pool of light from above on the person; the room falls away to near-black.'),
    'rim': (rim, 'Rim light', 'Dark, cool scene; a thin bright outline traces the person.'),
    'flashlight': (flashlight, 'Flashlight', 'A hard round beam on the face that drifts a little; everything else dark.'),
    'golden_hour': (golden_hour, 'Golden hour', 'Low warm sun with leaf shadows dappled across the scene.'),
    'neon': (neon, 'Neon', 'Hot magenta from one side, a cyan touch from the other, dark in between.'),
    'projector': (projector, 'Projector', 'A bright lamp flaring behind the head through haze, teal room.'),
    'under_light': (under_light, 'Under light', 'Light from below: the campfire or horror look.'),
    'low_key': (low_key, 'Low key', 'Mostly shadow: one small key on the face, deep blacks.'),
    'silhouette': (silhouette, 'Silhouette', 'Bright hazy background, the person a dark shape with a faint edge.'),
}


def _make(fn):
    def run(img, progress, amount, frame, seed):
        s = Scene(img, frame, seed)
        return _finish(img, fn(s, progress), amount)
    return run

LIGHTS = {'light_' + k: _make(v[0]) for k, v in SCHEMES.items()}
