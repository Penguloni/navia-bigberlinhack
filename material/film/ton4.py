# Musik (warmes Klavier mit weichem Puls) und dezente Effekte für die Motion-Grafik (84 s)
import json, numpy as np
from scipy.signal import butter, lfilter
from scipy.io import wavfile
import os as _os_arbeit
# Privater Arbeitsordner im eigenen Home (nicht das gemeinsame /tmp, in das andere Nutzer schreiben könnten)
ARBEIT = _os_arbeit.path.join(_os_arbeit.path.expanduser('~'), '.navia-film')
_os_arbeit.makedirs(ARBEIT, mode=0o700, exist_ok=True)
SR = 48000; DAUER = 84.0; N = int(SR * DAUER)
rng = np.random.default_rng(11)
note = lambda m: 440.0 * 2 ** ((m - 69) / 12)
musik = np.zeros(N); sfx = np.zeros(N)
def lege(spur, start, sig, vol=1.0):
    i = int(start * SR); j = min(len(spur), i + len(sig))
    if 0 <= i < len(spur): spur[i:j] += sig[:j - i] * vol
def band(x, a, b): bb, aa = butter(2, [a / (SR / 2), b / (SR / 2)], 'band'); return lfilter(bb, aa, x)
def tief(x, f): bb, aa = butter(2, f / (SR / 2), 'low'); return lfilter(bb, aa, x)
def hoch(x, f): bb, aa = butter(2, f / (SR / 2), 'high'); return lfilter(bb, aa, x)

# ---------- Klavier ----------
def klavier(m, dauer=2.4):
    n = int(dauer * SR); t = np.arange(n) / SR; f = note(m); s = np.zeros(n)
    for h, amp in enumerate([1, .55, .3, .18, .1, .06], start=1):
        s += amp * np.sin(2 * np.pi * f * h * (1 + .0004 * h * h) * t) * np.exp(-t * (1.1 + .9 * h))
    s *= np.minimum(1, t / .004); s[-int(.05 * SR):] *= np.linspace(1, 0, int(.05 * SR))
    return s
def flaeche(ms, dauer):
    n = int(dauer * SR); t = np.arange(n) / SR; s = np.zeros(n)
    for m in ms:
        for v in (-.05, .05): s += np.sin(2 * np.pi * note(m) * 2 ** (v / 12) * t) * .2
    hull = np.minimum(1, t / .9) * np.minimum(1, (dauer - t) / .9)
    return tief(s, 1200) * hull
BEAT = 60 / 90; TAKT = 4 * BEAT
HELL = [[38, 57, 62, 66], [37, 57, 61, 64], [35, 54, 59, 62], [31, 55, 59, 62]]   # D, A/C#, Hm, G
ERNST = [[35, 54, 59, 62], [31, 55, 59, 62], [38, 57, 62, 66], [33, 57, 61, 64]]  # Hm, G, D, A
still = lambda z: 44.85 <= z < 47.3
z = 0.0; k = 0
while z < DAUER - .1:
    ak = ERNST[k % 4] if 47.3 <= z < 56 else HELL[k % 4]
    if not still(z):
        laut = .6 if z < 7 else (.6 if z < 12 else .75)
        lege(musik, z, klavier(ak[0] + 12, 3.2) * .5, laut)                       # Bass im Klavier
        if z >= 7: lege(musik, z, flaeche(ak, TAKT + .5), .55 * laut)             # warme Fläche
        figur = [1, 2, 3, 2, 1, 3, 2, 3] if z >= 12 else [1, 3]
        schritt = TAKT / len(figur)
        for i, w in enumerate(figur):
            s = z + i * schritt
            if still(s) or s > DAUER - .3: continue
            lege(musik, s, klavier(ak[w] + 12, 2.0), (.30 if i % 2 == 0 else .22) * laut)
    z += TAKT; k += 1
# Schlussakkord
for m in (38, 50, 57, 62, 66, 69): lege(musik, 80.0, klavier(m + 12, 4.0), .28)
# weicher Puls im Durchgang
def puls():
    n = int(.25 * SR); t = np.arange(n) / SR; f = 52 + 60 * np.exp(-t * 28)
    return np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t * 14)
P = puls(); s = 12.0
while s < 79.5:
    if not still(s) and not (s > 44.5 and s < 47.3): lege(musik, s, P, .32 if s < 47.3 or s >= 56 else .22)
    s += BEAT * (1 if (12 <= s < 44.5 or 56 <= s < 79.5) else 2)
# Musik weich aus- und einblenden beim Sturz
h = np.ones(N); tt = np.arange(N) / SR
h *= np.clip((44.95 - tt) / .25, 0, 1) + np.clip((tt - 47.3) / 1.2, 0, 1) * (tt >= 47.3)
h = np.clip(h, 0, 1); musik *= h

# ---------- Effekte ----------
def wusch(dauer=.6, a=300, b=4000):
    n = int(dauer * SR); t = np.arange(n) / SR; x = rng.standard_normal(n); out = np.zeros(n); blk = 1200
    for i in range(0, n, blk):
        p = i / n; f = a * (b / a) ** np.sin(np.pi * p)
        out[i:i + blk] = band(x[max(0, i - 400):i + blk], f * .7, min(f * 1.4, 20000))[-len(x[i:i + blk]):]
    return out * np.sin(np.pi * t / dauer) ** 1.5
def pop(f0=900):
    n = int(.12 * SR); t = np.arange(n) / SR; f = f0 * (1 + .6 * np.exp(-t * 40))
    return np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t * 38)
def tipp():
    n = int(.04 * SR); t = np.arange(n) / SR; return hoch(rng.standard_normal(n), 1800) * np.exp(-t * 180) + np.sin(2 * np.pi * 320 * t) * np.exp(-t * 90) * .5
def schlag():
    n = int(.6 * SR); t = np.arange(n) / SR; f = 38 + 50 * np.exp(-t * 12)
    return np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t * 6)
def glocke():
    n = int(2.5 * SR); t = np.arange(n) / SR
    return (np.sin(2 * np.pi * 1568 * t) + .5 * np.sin(2 * np.pi * 2350 * t) + .3 * np.sin(2 * np.pi * 3136 * t)) * np.exp(-t * 2.2) * np.minimum(1, t / .003)
W = lambda d=.6: wusch(d)
for z in (7.0, 11.55, 22.75, 34.75, 55.6, 67.55): lege(sfx, z - .1, W(.7), .55)
for z in (22.45, 22.9, 24.45, 26.65, 31.15, 35.0, 39.95, 50.4, 55.3): lege(sfx, z, W(.5), .3)
lege(sfx, 44.98, schlag(), .6)
for z in (45.05, 45.35, 45.75): lege(sfx, z, schlag(), .3)
for z in (13.2, 13.5, 14.6, 17.4, 21.75, 23.55, 25.0, 25.15, 36.0, 36.4, 37.9, 39.05, 41.4, 47.9, 48.6, 52.15, 60.3, 72.9):
    lege(sfx, z, pop(rng.uniform(700, 1100)), .22)
for i, x in enumerate([190, 500, 810, 1120, 1430, 1740]): lege(sfx, 68.3 + (6.2 * (x - 190) / 1550) * .9, pop(600 + i * 90), .2)
for g in range(4):
    for d in (0, .12): lege(sfx, 57.3 + g * .35 + d, pop(500 + g * 80 + d * 600), .14)
for i in range(3): lege(sfx, 59.4 + i * .2, pop(1300), .16)
for z in (35.2, 37.85, 39.05):
    for d in (0, .17): lege(sfx, z + d, tipp(), .25)
tipp_z = json.load(open(f'{ARBEIT}/film/tipp4.json'))[-1]['z'] + .3   # Senden
lege(sfx, tipp_z - .1, tipp(), .45); lege(sfx, 53.9, tipp(), .45)
lege(sfx, tipp_z + .05, wusch(1.0, 500, 6000), .3)                 # Nachricht fliegt zum Gerät
# Fernseher und Wasserkocher rauschen, ai-coustics zieht es weg
n = int(2.9 * SR); t = np.arange(n) / SR; rausch = band(rng.standard_normal(n), 500, 5000) * (.6 + .4 * np.sin(2 * np.pi * 3.1 * t))
rausch *= np.minimum(1, t / .4) * np.clip((2.8 - t) / .9, 0, 1); lege(sfx, 13.0, rausch, .12)
# Annas Handy vibriert im Takt des Wackelns
n = int(1.95 * SR); t = np.arange(n) / SR + 51.15
summen = np.sign(np.sin(2 * np.pi * 150 * t)) * (np.sin(t * 9) > -.2) * .5
lege(sfx, 51.15, tief(summen, 600), .2)
lege(sfx, 80.05, glocke(), .14); lege(sfx, 7.35, glocke(), .08)

# ---------- Mischen ----------
_, klicks = wavfile.read(f'{ARBEIT}/ton/klicks4.wav'); klicks = klicks.astype(float) / 32767
mix = musik / np.abs(musik).max() * .42 + sfx / np.abs(sfx).max() * .5 + klicks[:N] * .55
mix = np.tanh(mix * 1.1) / np.tanh(1.1)
wavfile.write(f'{ARBEIT}/ton/ton4.wav', SR, (mix / np.abs(mix).max() * .89 * 32767).astype(np.int16))
print('ok', round(float(np.sqrt(np.mean(mix ** 2))), 3))
