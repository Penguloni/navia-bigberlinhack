# Musik und Geräusche für die schnelle Fassung (120 Schläge pro Minute), komplett selbst erzeugt
import numpy as np, wave
from scipy.signal import lfilter, butter
import os as _os_arbeit
# Privater Arbeitsordner im eigenen Home (nicht das gemeinsame /tmp, in das andere Nutzer schreiben könnten)
ARBEIT = _os_arbeit.path.join(_os_arbeit.path.expanduser('~'), '.navia-film')
_os_arbeit.makedirs(ARBEIT, mode=0o700, exist_ok=True)
SR = 48000; DAUER = 55.0; N = int(SR * DAUER)
rng = np.random.default_rng(11)
note = lambda m: 440.0 * 2 ** ((m - 69) / 12)
def huelle(n, a=.01, r=.3):
    e = np.ones(n); ka = max(1, int(a * SR)); kr = max(1, min(n, int(r * SR)))
    e[:ka] = np.linspace(0, 1, ka); e[-kr:] *= np.linspace(1, 0, kr); return e
def lege(spur, start, sig, vol=1.0):
    i = int(start * SR); j = min(len(spur), i + len(sig))
    if 0 <= i < len(spur): spur[i:j] += sig[:j - i] * vol
def tp(x, cut): a = np.exp(-2 * np.pi * cut / SR); return lfilter([1 - a], [1, -a], x)
def band(x, lo, hi): b, a = butter(2, [lo / (SR / 2), hi / (SR / 2)], 'band'); return lfilter(b, a, x)
def hp(x, f): b, a = butter(2, f / (SR / 2), 'high'); return lfilter(b, a, x)
BEAT = .5
HELL = [[50, 62, 66, 69], [45, 61, 64, 69], [47, 62, 66, 71], [43, 62, 67, 71]]
ERNST = [[47, 59, 62, 66], [43, 59, 62, 67]]
pad = np.zeros(N); bass = np.zeros(N); drums = np.zeros(N); pluck = np.zeros(N); sfx = np.zeros(N)
def teil(z):
    if z < 5.5: return 'intro'
    if 33.0 <= z < 41.25: return 'ernst'
    if z >= 50.25: return 'ende'
    return 'voll'
# Pad und Zupfer, je Akkord 2 Takte (4 s)
z = 0.0
while z < DAUER:
    tl = teil(z); folge = ERNST if tl == 'ernst' else HELL
    ak = folge[int(z // 4) % len(folge)]
    n = int(4 * SR); tt = np.arange(n) / SR; sig = np.zeros(n)
    for m in ak[1:]:
        for d in (-.07, .07):
            ph = (tt * note(m) * 2 ** (d / 12)) % 1; sig += (2 * ph - 1) * .1
    cut = 700 + 1800 * min(1, z / 5.5) if tl == 'intro' else (800 if tl == 'ernst' else 2200)
    lege(pad, z, tp(sig, cut) * huelle(n, .3, .5), .5)
    if tl in ('voll', 'intro'):
        muster = [0, 1, 2, 1, 2, 0, 1, 2]
        for k in range(32):
            if tl == 'intro' and k % 2: continue
            m = ak[1:][muster[k % 8]] + 12 + (12 if k % 8 == 6 else 0)
            nz = int(.4 * SR); tz = np.arange(nz) / SR; f = note(m)
            s = (np.sin(2 * np.pi * f * tz) + .3 * np.sin(2 * np.pi * 3 * f * tz) * np.exp(-tz * 25)) * np.exp(-tz * 9)
            lege(pluck, z + k * BEAT / 4 * 2 / 2 * 1, s * huelle(nz, .002, .08), .13 if k % 2 == 0 else .08)
    # Bass: im vollen Teil auf den Achteln dazwischen (House), im ernsten Teil lang und tief
    for b in range(8):
        if tl == 'voll':
            nb = int(.22 * SR); tb = np.arange(nb) / SR; f = note(ak[0] - 12 if ak[0] > 45 else ak[0])
            s = np.tanh(2.2 * (np.sin(2 * np.pi * f * tb) + .4 * np.sin(4 * np.pi * f * tb))) * np.exp(-tb * 6)
            lege(bass, z + b * BEAT + BEAT / 2, s * huelle(nb, .004, .05), .42)
        elif tl == 'ernst' and b % 4 == 0:
            nb = int(2 * SR); tb = np.arange(nb) / SR; f = note(ak[0] - 12)
            lege(bass, z + b * BEAT, np.sin(2 * np.pi * f * tb) * huelle(nb, .2, .6), .45)
    z += 4
def kick():
    n = int(.3 * SR); tt = np.arange(n) / SR; f = 48 + 110 * np.exp(-tt * 35)
    return np.tanh(1.6 * np.sin(2 * np.pi * np.cumsum(f) / SR)) * np.exp(-tt * 10)
def klatsch():
    n = int(.22 * SR); tt = np.arange(n) / SR; return band(rng.standard_normal(n), 900, 5000) * np.exp(-tt * 20) * .9
def hat(offen=False):
    n = int((.18 if offen else .05) * SR); tt = np.arange(n) / SR; return hp(rng.standard_normal(n), 7000) * np.exp(-tt * (18 if offen else 80))
K, CL, H, HO = kick(), klatsch(), hat(), hat(True)
for i in range(int(DAUER / BEAT)):
    s = i * BEAT; tl = teil(s)
    if tl == 'voll':
        lege(drums, s, K, .95)
        if i % 2 == 1: lege(drums, s, CL, .45)
        lege(drums, s + BEAT / 2, HO, .16); lege(drums, s + BEAT / 4, H, .1); lege(drums, s + 3 * BEAT / 4, H, .1)
    elif tl == 'ernst' and i % 2 == 0:
        lege(drums, s, K, .55); lege(drums, s + .22, K, .35)          # Herzschlag
    elif tl == 'intro' and s >= 2.0:
        lege(drums, s, H, .12)
# Pumpen: Musik nach jedem Kick kurz leiser (nur im vollen Teil)
pump = np.ones(N)
for i in range(int(DAUER / BEAT)):
    s = i * BEAT
    if teil(s) == 'voll':
        a = int(s * SR); n = int(.25 * SR); pump[a:a + n] = np.minimum(pump[a:a + n], .45 + .55 * np.linspace(0, 1, n) ** .7)
# ---------- Geräusche ----------
def ton(f, d, vol=.5, ab=6):
    n = int(d * SR); tt = np.arange(n) / SR
    return (np.sin(2 * np.pi * f * tt) + .2 * np.sin(4 * np.pi * f * tt)) * np.exp(-tt * ab) * huelle(n, .004, .06) * vol
def wisch(start, d=.55, vol=.5):
    n = int(d * SR); x = rng.standard_normal(n); tt = np.arange(n) / SR; out = np.zeros(n)
    for k in range(10):
        a, b = k * n // 10, (k + 1) * n // 10; fc = 300 + 5000 * (k / 9) ** 1.5
        out[a:b] = band(x[a:b], max(150, fc * .5), min(20000, fc * 1.5 + 200))
    lege(sfx, start - d * .6, out * np.sin(np.pi * tt / d) ** 2, vol)
def schlag(start, vol=.8):  # Aufprall
    n = int(.8 * SR); tt = np.arange(n) / SR; f = 40 + 60 * np.exp(-tt * 12)
    lege(sfx, start, (np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-tt * 4) + tp(rng.standard_normal(n), 2500) * np.exp(-tt * 14) * .6), vol)
def plopp(start, hoehe=72, vol=.3):
    n = int(.12 * SR); tt = np.arange(n) / SR; f = note(hoehe) * (1 + 1.5 * np.exp(-tt * 60))
    lege(sfx, start, np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-tt * 35), vol)
def klick(start, vol=.4):
    n = int(.03 * SR); tt = np.arange(n) / SR
    lege(sfx, start, hp(rng.standard_normal(n), 2000) * np.exp(-tt * 250) * vol)
def steigen(ende, d=1.6, vol=.35):  # Anlauf vor einem Wechsel
    n = int(d * SR); tt = np.arange(n) / SR; x = rng.standard_normal(n); out = np.zeros(n)
    for k in range(16):
        a, b = k * n // 16, (k + 1) * n // 16; fc = 400 + 7000 * (k / 15) ** 2
        out[a:b] = band(x[a:b], fc * .6, min(20000, fc * 1.4))
    lege(sfx, ende - d, out * (tt / d) ** 2, vol)
for i, w in enumerate([0.05, 0.5, 0.95]): plopp(w, 67 + i * 2, .35)
for i, w in enumerate([2.0, 2.3, 2.6, 2.9, 3.2]): plopp(w, 69 + i, .3)
for (zt) in [1.75, 3.25, 5.25, 16.75, 40.75, 46.75, 50.25]: wisch(zt + .15)
steigen(3.55, 1.2, .3); schlag(3.55, .9); steigen(5.5, 1.5, .25); schlag(33.0, 1.0); steigen(41.25, 1.4, .35); schlag(41.25, .6); schlag(50.6, .8)
for a in [6.6, 11.4, 33.15]: lege(sfx, a, ton(note(76), .5, .3)); lege(sfx, a + .12, ton(note(81), .7, .3))
for k in range(4): lege(sfx, 12.5 + k * .35, ton(note([76, 79, 81, 79][k]), .4, .15, 9))
for a in [8.45, 12.5, 19.3, 19.8, 24.6, 29.3, 35.0, 39.5]: plopp(a, 76, .3)
for i, w in enumerate([17.15, 17.55, 30.0, 30.3, 30.6, 30.9]): plopp(w, 70 + (i % 3) * 3, .3)
klick(21.85, .55); klick(24.4, .55); klick(40.35, .55)
for k in range(12): klick(22.6 + k * .1 + rng.uniform(-.015, .015), .2)
lege(sfx, 24.45, ton(note(84), .4, .28, 10)); lege(sfx, 24.55, ton(note(88), .7, .28, 8))
lege(sfx, 27.1, ton(note(72), 1.4, .35, 2.5)); lege(sfx, 27.35, ton(note(79), 1.6, .3, 2.5))
lege(sfx, 34.6, ton(note(79), .5, .35, 4)); lege(sfx, 34.9, ton(note(74), .8, .35, 3))
for r in range(2):
    for k, m in enumerate([83, 79, 83, 86, 83]): lege(sfx, 36.7 + r * 1.2 + k * .1, ton(note(m), .22, .22, 12))
for i, a in enumerate([41.25, 42.25, 43.25, 44.25, 45.25]): schlag(a, .35); plopp(a + .12, 74 + i * 2, .25)
for i in range(5): plopp(48.6 + i * .1, 72 + i * 2, .22)
# Schlussakkord
nn = int(4.4 * SR); tt = np.arange(nn) / SR; sg = np.zeros(nn)
for m in [62, 66, 69, 74, 78]: sg += np.sin(2 * np.pi * note(m) * tt) * .15
lege(pad, 50.6, sg * huelle(nn, .3, 2.5), .9)
musik = (pad * .8 + pluck * .9 + bass) * pump + drums * .6
mix = musik * .6 + sfx * .85
mix *= huelle(N, .05, 1.8)
mix /= np.max(np.abs(mix)) / .9
pcm = (np.clip(mix, -1, 1) * 32767).astype(np.int16)
with wave.open(f'{ARBEIT}/ton/demo2-ton.wav', 'wb') as w:
    w.setnchannels(1); w.setsampwidth(2); w.setframerate(SR); w.writeframes(pcm.tobytes())
print('ok')
