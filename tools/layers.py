"""Cuts reference/sunset.png into depth layers using reference/depth.png.

Each layer gets a soft matte (guided filter on the photo), and the pixels hidden behind
nearer layers are inpainted so the parallax never reveals a hole.

  python3 tools/layers.py   ->  concepts/los-angeles/layers/{plate,far,mid,palm,grass}[-half].webp
"""
import numpy as np
from PIL import Image

SRC = 'reference/sunset.png'
DEPTH = 'reference/depth.png'
OUT = 'concepts/los-angeles/layers'

img = np.asarray(Image.open(SRC).convert('RGB')).astype(np.float32) / 255.0
d = np.asarray(Image.open(DEPTH).convert('L')).astype(np.float32)
H, W = d.shape
yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
xx /= W
yy /= H
lum = img @ np.array([0.299, 0.587, 0.114], dtype=np.float32)


def box(a, r):
    """Mean filter with edge padding, (2r+1)^2 window."""
    if r <= 0:
        return a
    p = np.pad(a, ((r + 1, r), (r + 1, r)) + ((0, 0),) * (a.ndim - 2), mode='edge').astype(np.float64)
    c = p.cumsum(0).cumsum(1)
    n = 2 * r + 1
    s = c[n:, n:] - c[:-n, n:] - c[n:, :-n] + c[:-n, :-n]
    return (s / (n * n)).astype(np.float32)


def blur(a, r):
    return box(box(box(a, r), r), r)


def smoothstep(e0, e1, x):
    t = np.clip((x - e0) / (e1 - e0), 0, 1)
    return t * t * (3 - 2 * t)


def guided(I, p, r, eps):
    mI, mp = box(I, r), box(p, r)
    cov = box(I * p, r) - mI * mp
    var = box(I * I, r) - mI * mI
    a = cov / (var + eps)
    b = mp - a * mI
    return np.clip(box(a, r) * I + box(b, r), 0, 1)


def dilate(m, r):
    return (box(m.astype(np.float32), r) > 1e-4).astype(np.float32)


def erode(m, r):
    return (box(m.astype(np.float32), r) > 1 - 1e-4).astype(np.float32)


def pushpull(v, w):
    """Fill v where w == 0 from the surrounding pixels (pyramid inpaint)."""
    if v.ndim == 2:
        return pushpull(v[..., None], w)[..., 0]
    vs, ws = [v * w[..., None]], [w]
    while min(vs[-1].shape[:2]) > 1:
        a, b = vs[-1], ws[-1]
        ph, pw = a.shape[0] % 2, a.shape[1] % 2
        a = np.pad(a, ((0, ph), (0, pw), (0, 0)))
        b = np.pad(b, ((0, ph), (0, pw)))
        a = a[0::2, 0::2] + a[1::2, 0::2] + a[0::2, 1::2] + a[1::2, 1::2]
        b = b[0::2, 0::2] + b[1::2, 0::2] + b[0::2, 1::2] + b[1::2, 1::2]
        vs.append(a)
        ws.append(b)
    out = vs[-1] / np.maximum(ws[-1][..., None], 1e-6)
    for a, b in zip(vs[-2::-1], ws[-2::-1]):
        up = np.repeat(np.repeat(out, 2, 0), 2, 1)[: a.shape[0], : a.shape[1]]
        up = box(up, 1)
        cov = np.clip(b, 0, 1)[..., None]
        own = a / np.maximum(b[..., None], 1e-6)
        out = own * cov + up * (1 - cov)
    return out


# ---- hard depth classes -------------------------------------------------------------
palm_band = (d >= 86) & (d <= 114)
palm = palm_band & (((yy < 0.70) & (xx > 0.15) & (xx < 0.35)) | ((xx > 0.245) & (xx < 0.292) & (yy < 0.835)))
grass = (d >= 75) & ~palm
mid = (d >= 13) & ~palm & ~grass
far = (d >= 3) & (d < 13)
classes = {'far': far, 'mid': mid, 'palm': palm, 'grass': grass}
order = ['far', 'mid', 'palm', 'grass']


def save(name, rgb, a=None):
    rgb8 = (np.clip(rgb, 0, 1) * 255 + 0.5).astype(np.uint8)
    if a is None:
        im = Image.fromarray(rgb8, 'RGB')
    else:
        a8 = (np.clip(a, 0, 1) * 255 + 0.5).astype(np.uint8)
        im = Image.fromarray(np.dstack([rgb8, a8]), 'RGBA')
    im.save(f'{OUT}/{name}.webp', quality=90, alpha_quality=96, method=6)
    im.resize((W // 2, H // 2), Image.LANCZOS).save(f'{OUT}/{name}-half.webp', quality=88, alpha_quality=96, method=6)
    print('wrote', name)


# ---- back plate: sky + distant mountains, everything else painted out ----------------
front_all = dilate(far | mid | palm | grass, 16)
plate = pushpull(img, 1 - front_all)
# soften only the inpainted part so the fill reads as haze, keep real sky pixels crisp
soft = np.dstack([blur(plate[..., c], 10) for c in range(3)])
m = blur(front_all, 4)[..., None]
plate = plate * (1 - m) + soft * m
save('plate', plate)

# ---- cut-out layers ------------------------------------------------------------------
for i, name in enumerate(order):
    own = classes[name].astype(np.float32)
    front = np.zeros_like(own)
    for n in order[i + 1:]:
        front = np.maximum(front, classes[n].astype(np.float32))

    # soft matte of this layer plus everything in front of it, against what is behind
    solid = np.maximum(own, front)
    matte = guided(lum, solid, 10, 2e-3)
    matte = np.where(dilate(solid, 12) > 0, matte, 0)
    matte = np.maximum(matte, erode(solid, 5))
    matte = smoothstep(0.08, 0.92, matte)

    # where nearer layers cover this one: guess whether it continues underneath
    front_d = dilate(front, 6)
    est = pushpull(own, 1 - front_d)
    est = smoothstep(0.35, 0.65, blur(est, 3))
    fd = blur(front_d, 2)
    alpha = matte * (1 - fd) + est * fd

    # colour: trust only pixels well inside this layer, bleed them outward
    conf = erode(own, 3) * (1 - front_d)
    fill = pushpull(img, conf)
    k = (smoothstep(0.75, 1.0, matte) * (1 - fd))[..., None]
    rgb = fill * (1 - k) + img * k
    save(name, rgb, alpha)

print('done')
