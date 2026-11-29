# Gerät wie der echte Prototyp: große dunkle Holzplatte oben (Knopf bleibt), Lichtring am Rand, goldenes NAVIA unten im Stoff
import numpy as np
from PIL import Image, ImageFilter
import os as _os_arbeit
# Privater Arbeitsordner im eigenen Home (nicht das gemeinsame /tmp, in das andere Nutzer schreiben könnten)
ARBEIT = _os_arbeit.path.join(_os_arbeit.path.expanduser('~'), '.navia-film')
_os_arbeit.makedirs(ARBEIT, mode=0o700, exist_ok=True)
rng = np.random.default_rng(3)
im = np.array(Image.open(f'{ARBEIT}/film/a/geraet-creme.png').convert('RGBA')).astype(float)
H, W = im.shape[:2]; yy, xx = np.mgrid[0:H, 0:W].astype(float)

# --- Holzplatte: Ellipse innerhalb des Lichtrings ---
cx, cy, rx, ry = 290.0, 67.0, 226.0, 58.5
u, v = (xx - cx) / rx, (yy - cy) / ry; r = np.sqrt(u * u + v * v)
def rauschen(n, glatt):
    x = rng.standard_normal(n); k = np.ones(glatt) / glatt; return np.convolve(x, k, mode='same')
# Maserung: Linien quer, leicht gewellt, dazu feines Rauschen
welle = np.interp(v * 40, np.arange(-60, 60), rauschen(120, 5) * 6)
maser = np.sin((v * 30 + welle + 0.6 * np.sin(u * 3.1)) * 2.2) * 0.5 + 0.5
fein = np.array(Image.fromarray((rng.random((H, W)) * 255).astype(np.uint8)).resize((W // 2, H // 6)).resize((W, H), Image.BILINEAR)) / 255.0
dunkel, hell = np.array([52, 32, 17]), np.array([104, 70, 42])
t = np.clip(0.25 + 0.55 * maser ** 1.6 + 0.25 * (fein - 0.5), 0, 1)[..., None]
holz = dunkel + (hell - dunkel) * t
# Licht: hinten heller, Rand dunkler (Fase), leichter Glanz
licht = 1.0 + 0.18 * (-v) - 0.35 * np.clip((r - 0.86) / 0.14, 0, 1) ** 1.5
glanz = np.exp(-(((u + 0.25) / 0.5) ** 2 + ((v + 0.35) / 0.35) ** 2)) * 0.22
holz = holz * licht[..., None] + 255 * glanz[..., None] * 0.35
# Schatten des Knopfs nach unten rechts
sch = np.exp(-(((xx - 300) / 60) ** 2 + ((yy - 84) / 14) ** 2)) * 0.45
holz = holz * (1 - sch[..., None])
platte = np.clip((1 - r) / 0.012, 0, 1)  # weiche Kante
# Knopf aus dem Original behalten (Deckfläche, Seite, Unterkante)
knopf = ((((xx - 288) / 49) ** 2 + ((yy - 52) / 16) ** 2) <= 1) | ((np.abs(xx - 288) <= 48.5) & (yy >= 52) & (yy <= 68)) | ((((xx - 288) / 48.5) ** 2 + ((yy - 68) / 13) ** 2) <= 1)
knopf = np.array(Image.fromarray((knopf * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(1.0))) / 255.0
mask = platte * (1 - knopf)
im[..., :3] = im[..., :3] * (1 - mask[..., None]) + holz * mask[..., None]

# --- Goldenes NAVIA im unteren Viertel des Stoffs, leicht um den Zylinder gebogen ---
wm = Image.open(f'{ARBEIT}/film/a/navia-wortmarke-creme.png').convert('RGBA')
bw = 214; bh = round(wm.size[1] * bw / wm.size[0]); wm = np.array(wm.resize((bw, bh), Image.LANCZOS)).astype(float)
alpha = wm[..., 3] / 255.0
R = 300.0; mx, my = 289.0, 640.0
out_a = np.zeros((H, W))
for yi in range(bh):
    for xi in range(bw):
        if alpha[yi, xi] <= 0: continue
        s = xi - bw / 2; th = s / R; x = mx + R * np.sin(th); y = my - bh / 2 + yi - 0.26 * R * (1 - np.cos(th))
        xi2, yi2 = int(round(x)), int(round(y))
        if 0 <= xi2 < W and 0 <= yi2 < H: out_a[yi2, xi2] = max(out_a[yi2, xi2], alpha[yi, xi])
out_a = np.array(Image.fromarray((out_a * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(0.6))) / 255.0
gy = np.clip((yy - (my - bh / 2)) / bh, 0, 1)[..., None]
gold = np.array([236, 206, 132]) * (1 - gy) + np.array([170, 128, 52]) * gy
lum = im[..., :3].mean(axis=2, keepdims=True) / 255.0
gold = gold * np.clip(0.78 + 0.45 * (lum - 0.72), 0.6, 1.1)        # Strickmuster scheint durch
a = (out_a * 0.96)[..., None]
im[..., :3] = im[..., :3] * (1 - a) + gold * a
Image.fromarray(np.clip(im, 0, 255).astype(np.uint8)).save(f'{ARBEIT}/film/a/geraet-holz.png')
print('ok')
