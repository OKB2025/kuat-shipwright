#!/usr/bin/env python3
"""The picture of the galaxy under the galaxy map (data/galaxy-map.webp).

Made from numbers only: a warm bulge, a disc that thins outward, four winding arms of young blue stars, dark dust
along their inner edges, pink clouds where stars form. No picture or official map is read. The disc is seen a little
from the side (SLANT); the places of the worlds on the map are not touched by it.

  python3 scripts/build-galaxy-map.py OUT.webp [pixels a side] [quality]

The square it covers is GM_PIC in js/app.js (map units, a tenth of a grid square): keep the two the same.
Needs numpy and Pillow. The same numbers give the same picture (SEED).
"""
import sys
import numpy as np
from PIL import Image

SEED = 1977
CX, CY = 89.5, 103.5              # Galaxy.BANDS.c, in map units
HALF = 140.0                      # half the side of the picture, in map units
SLANT = np.radians(31)            # how far the disc leans from face-on
AXIS = np.radians(-58)            # the direction of its long axis on the map
PITCH = np.radians(15.5)          # how tightly the arms wind
EDGE = 136.0                      # where the disc has faded, in map units along the long axis


def noise2(x, y, seed):
    """Smooth gradient noise, about -1..1."""
    rng = np.random.default_rng(seed)
    perm = rng.permutation(256)
    ang = rng.random(256) * 2 * np.pi
    gx, gy = np.cos(ang).astype(np.float32), np.sin(ang).astype(np.float32)
    xi, yi = np.floor(x).astype(np.int64), np.floor(y).astype(np.int64)
    xf, yf = (x - xi).astype(np.float32), (y - yi).astype(np.float32)
    u, v = xf * xf * xf * (xf * (xf * 6 - 15) + 10), yf * yf * yf * (yf * (yf * 6 - 15) + 10)

    def corner(i, j):
        h = perm[(perm[(xi + i) & 255] + yi + j) & 255]
        return gx[h] * (xf - i) + gy[h] * (yf - j)
    a, b, c, d = corner(0, 0), corner(1, 0), corner(0, 1), corner(1, 1)
    return ((a + (b - a) * u) + ((c + (d - c) * u) - (a + (b - a) * u)) * v) * 1.5


def fbm(x, y, seed, octaves=6, gain=.55, ridged=False):
    out, amp, tot, f = 0, 1.0, 0, 1.0
    for o in range(octaves):
        n = noise2(x * f + o * 17.3, y * f - o * 9.1, seed + o)
        out = out + amp * ((1 - np.abs(n) * 2) if ridged else n)
        tot += amp
        amp *= gain
        f *= 2.03
    return out / tot


def smooth(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def plane(x, y):
    """Map place (from the centre) to the place in the disc itself."""
    c, s = np.cos(AXIS), np.sin(AXIS)
    return x * c + y * s, (-x * s + y * c) / np.cos(SLANT)


def unplane(u, v):
    c, s = np.cos(AXIS), np.sin(AXIS)
    v = v * np.cos(SLANT)
    return u * c - v * s, u * s + v * c


def arm_phase(r, th):
    """0 on the crest of an arm, growing outward across it; two strong arms and two weak ones between them."""
    return th - np.log(np.maximum(r, 2) / 14) / np.tan(PITCH)


def arms(r, ph, wob):
    a = ph + wob
    strong = np.exp(-(1 - np.cos(2 * a)) * 2.6)
    weak = np.exp(-(1 - np.cos(2 * a + np.pi)) * 4.2)
    return strong + weak * .52 * smooth(26, 48, r)


def stamp(img, x, y, sig, col, amp):
    """Add a soft round light."""
    n = img.shape[0]
    k = max(1, int(np.ceil(sig * 3.2)))
    ix, iy = int(round(x)), int(round(y))
    x0, x1, y0, y1 = max(0, ix - k), min(n, ix + k + 1), max(0, iy - k), min(n, iy + k + 1)
    if x0 >= x1 or y0 >= y1:
        return
    gx = np.exp(-(np.arange(x0, x1) - x) ** 2 / (2 * sig * sig))
    gy = np.exp(-(np.arange(y0, y1) - y) ** 2 / (2 * sig * sig))
    g = (gy[:, None] * gx[None, :]).astype(np.float32) * amp
    for c in range(3):
        img[y0:y1, x0:x1, c] += g * col[c]


def build(n):
    px = 2 * HALF / n                                                       # map units a pixel
    g = ((np.arange(n) + .5) * px - HALF).astype(np.float32)
    X, Y = np.meshgrid(g, g)
    U, V = plane(X, Y)
    R = np.hypot(U, V)
    # The disc's edge is not a clean ellipse.
    ragged = fbm(U / 34, V / 34, SEED + 50, 4)
    Re = R * (1 + .10 * ragged)
    TH = np.arctan2(V, U)
    ph = arm_phase(R, TH)
    # Unwound: noise laid out here is drawn out along the arms.
    un = TH - np.log(np.maximum(R, 2) / 14) / np.tan(PITCH) * .8
    A, B = R * np.cos(un), R * np.sin(un)
    wob = .55 * fbm(A / 30, B / 30, SEED + 1, 3) + .20 * fbm(U / 9, V / 9, SEED + 5, 4)
    arm = arms(R, ph, wob)
    clump = fbm(U / 7.5, V / 7.5, SEED + 10, 7, .62)
    along = fbm(A / 13, B / 13, SEED + 20, 6, .6)
    spur = np.clip(fbm(A / 8, B / 8, SEED + 25, 6, .6, True), 0, 1)
    fade = 1 - smooth(EDGE * .60, EDGE, Re)
    inner = smooth(9, 24, R)

    # Light, before dust.
    old = np.exp(-Re / 30.0) * .95 + np.exp(-Re / 75.0) * .20
    old = old * (1 + .22 * along) * (.66 + .42 * np.clip(arm, 0, 1.1) + .30 * (1 - inner)) * (1 - smooth(EDGE * .72, EDGE * 1.05, Re))
    young = (arm ** 1.15) * np.clip(.50 + 1.05 * clump + .55 * along, 0.02, None) ** 1.35
    young = young * inner * fade * (np.exp(-Re / 78.0) * 1.12 + .10)
    floc = np.clip(spur - .52, 0, 1) * 1.0 * inner * fade * np.exp(-Re / 80.0) * np.clip(.8 + clump, 0, None)
    # The bulge stands out of the disc, so it is rounder than the disc.
    c, s = np.cos(AXIS), np.sin(AXIS)
    bu, bv = X * c + Y * s, (-X * s + Y * c) / .94
    Rb = np.hypot(bu, bv)
    bulge = 1.55 * np.exp(-(Rb / 7.2) ** 1.05) + .62 * np.exp(-(Rb / 16.0) ** 1.25)

    # Dust: along the inner side of every arm, in threads, and thin threads over the inner disc.
    off = .36 + .10 * clump
    lane = arms(R, ph + off, wob)
    lane = np.clip(lane, 0, 1.2) ** 1.7
    un2 = TH - np.log(np.maximum(R, 2) / 14) / np.tan(PITCH) * .55           # less drawn out: threads that branch
    A2, B2 = R * np.cos(un2) + 3.2 * clump, R * np.sin(un2) + 3.2 * along
    fil = np.clip(.45 * fbm(A / 11, B / 11, SEED + 30, 5, .55, True) + .55 * fbm(A2 / 10, B2 / 10, SEED + 33, 7, .6, True) + .03, 0, 1)
    web = np.clip(fbm(U / 11 + .6 * clump, V / 11 - .5 * along, SEED + 40, 7, .6, True), 0, 1)
    prof = smooth(5, 17, R) * (1 - smooth(EDGE * .55, EDGE * .98, Re))
    tau = lane * (.35 + 3.1 * np.clip(fil - .30, 0, 1)) * 1.15 + 2.3 * np.clip(web - .56, 0, 1) * (.35 + arm) + 1.5 * np.clip(fil - .55, 0, 1)
    tau = tau * prof
    near = .5 + .5 * np.tanh(V / 14.0)                                      # the near side of the leaning disc
    tau_b = tau * (.25 + 1.15 * near)                                       # dust before the bulge only on that side
    ext = lambda t, k: np.exp(-t * k)
    red = (.72, 1.0, 1.42)

    warm, mid, blue, corec = (1.0, .80, .56), (1.0, .90, .76), (.44, .64, 1.0), (1.0, .84, .60)
    mix = smooth(14, 80, R)[..., None]
    old_c = np.array(warm, np.float32) * (1 - mix) + np.array(mid, np.float32) * .92 * mix
    img = np.zeros((n, n, 3), np.float32)
    for k in range(3):
        img[..., k] += old * old_c[..., k] * ext(tau, red[k])
        img[..., k] += (young * 1.42 * blue[k] + floc * .34 * (.62, .76, 1.0)[k]) * ext(tau * .72, red[k])
        img[..., k] += bulge * corec[k] * ext(tau_b, red[k])

    # Places where stars are born (pink) and young clusters (blue white), strung along the arms.
    rng = np.random.default_rng(SEED)
    weight = np.clip(young, 0, None) ** 1.4 * smooth(13, 26, R)
    cum = np.cumsum(weight.ravel().astype(np.float64))
    lights = np.zeros_like(img)

    def pick(m):
        i = np.searchsorted(cum, rng.random(m) * cum[-1])
        return i % n + rng.random(m) - .5, i // n + rng.random(m) - .5
    q = n / 1536.0
    x, y = pick(520)
    for a, b, e in zip(x, y, rng.random(520)):
        sig = (1.1 + 3.4 * e ** 4) * q
        stamp(lights, a, b, sig, (1.0, .36, .46), .10 + .20 * e)
        stamp(lights, a, b, sig * .4, (1.0, .78, .82), .14 + .22 * e)
    x, y = pick(1500)
    for a, b, e in zip(x, y, rng.random(1500)):
        stamp(lights, a, b, (.75 + 1.5 * e ** 5) * q, (.62, .78, 1.0), .12 + .42 * e ** 2)
    # Star clouds too fine to tell apart: grain that follows the light.
    lum = img.mean(2)
    m = 230000
    cs = np.cumsum((lum ** .8 * (R > 4)).ravel().astype(np.float64))
    i = np.searchsorted(cs, rng.random(m) * cs[-1])
    flux = np.clip(.012 / (rng.random(m) + .012) ** .62, 0, .5).astype(np.float32)
    tint = rng.random(m)[:, None].astype(np.float32)
    colr = np.array([1.0, .82, .62], np.float32) * (1 - tint) + np.array([.72, .84, 1.0], np.float32) * tint
    np.add.at(lights.reshape(-1, 3), i, flux[:, None] * colr * 1.5)
    for k in range(3):
        img[..., k] += lights[..., k] * ext(tau * .35, red[k])

    # A photograph's response: the arms are lifted, the core does not burn out into a white hole.
    L = img.mean(2, keepdims=True)
    T = np.arcsinh(L * 5.2) / np.arcsinh(5.2 * 2.6)
    out = img / np.maximum(L, 1e-6) * T
    g_ = out.mean(2, keepdims=True)
    out = g_ + (out - g_) * 1.26
    out = np.clip(out, 0, None)
    out = out / (1 + np.maximum(out - .72, 0) * .75)
    out = np.clip(out * 1.02, 0, 1) ** 1.10
    # The sky behind it; the picture's rim is the map's own background colour, so its square never shows.
    sky = np.array([5, 8, 17], np.float32) / 255
    rim = smooth(1.0, .86, np.maximum(np.abs(X), np.abs(Y)) / HALF)[..., None]
    out = sky + (1 - sky) * out * rim
    # Half a level of noise keeps the dark parts from showing steps.
    out = out + (rng.random(out.shape) - .5) / 255 * 1.4 * rim
    return Image.fromarray((np.clip(out, 0, 1) * 255 + .5).astype(np.uint8), 'RGB')


if __name__ == '__main__':
    name = sys.argv[1]
    size = int(sys.argv[2]) if len(sys.argv) > 2 else 1280
    quality = int(sys.argv[3]) if len(sys.argv) > 3 else 92
    im = build(size)
    if name.endswith('.webp'):
        im.save(name, quality=quality, method=6)
    else:
        im.save(name)
