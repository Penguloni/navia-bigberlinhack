# Ton für den Hochkant-Teaser (31 s): gleiche Bausteine wie ton-v5.py (Flügel-Samples, Stimmen, Effekte)
import json, glob, os, numpy as np
from scipy.signal import butter, lfilter, fftconvolve
from scipy.io import wavfile
import pyloudnorm as pyln

import os as _os_arbeit
# Privater Arbeitsordner im eigenen Home (nicht das gemeinsame /tmp, in das andere Nutzer schreiben könnten)
ARBEIT = _os_arbeit.path.join(_os_arbeit.path.expanduser('~'), '.navia-film')
_os_arbeit.makedirs(ARBEIT, mode=0o700, exist_ok=True)
SR = 48000; rng = np.random.default_rng(9)
# Ablauf wie in hochkant.html
A = [('kalt', None, None, None, 5.9), ('elina', 1, .3, 5.5, None), ('elina', 2, .75, 3.06, None), ('elina', 6, .2, 3.97, None),
     ('liegt', None, None, None, 1.6), ('hoert', None, None, None, 4.1), ('elina', 5, 2.0, 5.55, None), ('ende', None, None, None, 4.6)]
START = []; t = 0.0
for name, k, a, b, d in A: START.append(t); t += d if d else b - a
DAUER = t; N = int(DAUER * SR) + SR
print('Dauer', round(DAUER, 2), [round(x, 2) for x in START])
stimme = np.zeros((N, 2)); musik = np.zeros((N, 2)); sfx = np.zeros((N, 2)); atmo = np.zeros((N, 2)); spaet = np.zeros((N, 2))
def lege(spur, start, sig, vol=1.0, pan=0.0):
    if sig.ndim == 1: sig = np.stack([sig * (1 - max(0, pan)), sig * (1 + min(0, pan))], 1)
    i = int(round(start * SR))
    if i < 0: sig = sig[-i:]; i = 0
    j = min(len(spur), i + len(sig))
    if j > i: spur[i:j] += sig[:j - i] * vol
def band(x, a, b): bb, aa = butter(2, [a / (SR / 2), b / (SR / 2)], 'band'); return lfilter(bb, aa, x, axis=0)
def tief(x, f): bb, aa = butter(2, f / (SR / 2), 'low'); return lfilter(bb, aa, x, axis=0)
def hoch(x, f): bb, aa = butter(2, f / (SR / 2), 'high'); return lfilter(bb, aa, x, axis=0)
zeit = lambda d: np.arange(int(d * SR)) / SR
note = lambda m: 440.0 * 2 ** ((m - 69) / 12)
def lies(p): sr, x = wavfile.read(p); return x.astype(float) / 32768
def rampe(x, a=.02, b=.02):
    x = x.copy(); n1, n2 = int(a * SR), int(b * SR)
    if n1: x[:n1] *= (np.linspace(0, 1, n1)[:, None] if x.ndim == 2 else np.linspace(0, 1, n1))
    if n2: x[-n2:] *= (np.linspace(1, 0, n2)[:, None] if x.ndim == 2 else np.linspace(1, 0, n2))
    return x
SAMP = {}
for p in glob.glob(f'{ARBEIT}/klang/npy/*.npy'):
    if os.path.getsize(p) > 50 * 1024 * 1024: continue  # Schutz: keine riesigen Dateien laden
    m, v = os.path.basename(p)[:-4].split('_'); SAMP[(int(m), int(v))] = np.load(p, allow_pickle=False)
TOENE = sorted(set(m for m, v in SAMP))
def klavier(m, vel=.5, dauer=2.0, los=.45):
    s = min(TOENE, key=lambda x: abs(x - m)); d = m - s
    lage = 6 if vel < .42 else 10 if vel < .78 else 14
    if (s, lage) not in SAMP: lage = 10
    x = SAMP[(s, lage)]; L = int((dauer + los) * SR)
    if d:
        r = 2 ** (d / 12); idx = np.arange(min(L, int(len(x) / r) - 1)) * r
        x = np.stack([np.interp(idx, np.arange(len(x)), x[:, c]) for c in (0, 1)], 1)
    x = x[:L].copy(); n = len(x); h = np.ones(n); a = int(dauer * SR)
    if a < n: h[a:] = np.exp(-np.arange(n - a) / SR / (los / 4))
    return x * h[:, None] * {6: 1.9, 10: 1.0, 14: .62}[lage] * (.55 + .7 * vel)
def spiel(t0, m, vel=.5, dauer=2.0, los=.45, vol=1.0): lege(musik, t0, klavier(m, vel, dauer, los), vol)
def flaeche(ms, dauer, vol=1.0, auf=1.2, ab=1.4, hell=900):
    t = zeit(dauer); out = np.zeros((len(t), 2))
    for m in ms:
        for c, vv in enumerate(((-.07, .03, .11), (-.11, -.02, .08))):
            for v in vv: f = note(m) * 2 ** (v / 12); out[:, c] += (2 * ((f * t + rng.random()) % 1) - 1) * .12
    out = tief(tief(out, hell), hell * 1.3); h = np.minimum(1, t / auf) * np.minimum(1, (dauer - t) / ab); return out * h[:, None] * vol
def saal(sek=2.3, vor=.025):
    n = int(sek * SR); t = np.arange(n) / SR; ir = rng.standard_normal((n, 2)) * np.exp(-t * 6.91 / sek)[:, None]
    ir = tief(ir, 5200); ir[:int(vor * SR)] = 0; return ir / np.sqrt((ir ** 2).sum(0))
# Effekte aus der Motion-Grafik (wolle, holz, rueckwaerts ...)
exec(open(_os_arbeit.path.join(_os_arbeit.path.dirname(_os_arbeit.path.abspath(__file__)), 'ton5.py')).read().split('# Wischer')[0].split('# ---------- Effekte, bewusst nicht von der Stange ----------')[1],
     {**globals(), 'klavier': lambda m, dauer=2.4, hart=1.0: klavier(m - 12, .4, dauer * .4, dauer * .6).mean(1)}, globals())
def holzfall(n=6, f0=780):
    out = np.zeros(int(1.4 * SR)); z = 0.0; a = 1.0
    for k in range(n):
        t = zeit(.3); f = f0 * (1 + .08 * rng.standard_normal())
        s = sum(amp * np.sin(2 * np.pi * f * p * t) * np.exp(-t * d) for p, amp, d in ((1, 1, 38), (2.61, .5, 60), (4.3, .3, 90)))
        s = s + hoch(rng.standard_normal(len(t)), 2500) * np.exp(-t * 400) * .5
        i = int(z * SR); out[i:i + len(s)] += s[:len(out) - i] * a; z += .28 * (.72 ** k); a *= .7
    return out
def bumm(): t = zeit(1.6); f = 30 + 50 * np.exp(-t * 9); return np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t * 3.2) * np.minimum(1, t / .004)
def band_rueck(d=.98):
    t = zeit(d); f = 260 + 2400 * (t / d) ** 1.6; pf = np.sin(2 * np.pi * np.cumsum(f) / SR) * (.6 + .4 * np.sin(2 * np.pi * 31 * t))
    ra = band(rng.standard_normal(len(t)), 900, 6500) * (.4 + .6 * t / d); return (pf * .35 + ra * .5) * np.minimum(1, t / .05) * np.minimum(1, (d - t) / .04)
def stoppuhr():
    def klick(): t = zeit(.03); return band(rng.standard_normal(len(t)), 2200, 7000) * np.exp(-t * 500) * 3 + np.sin(2 * np.pi * 3100 * t) * np.exp(-t * 300)
    s = np.zeros(int(.4 * SR)); c = klick(); s[:len(c)] += c; i = int(.131 * SR); s[i:i + len(c)] += c * .8; return s

# ---------- Stimmen ----------
for (name, k, a, b, d), st in zip(A, START):
    if name == 'elina':
        x = lies(f'{ARBEIT}/stimme/sauber{k}n.wav'); x = np.concatenate([x[234:], np.zeros(234)])
        lege(stimme, st, rampe(x[int(a * SR):int(b * SR)]))
messer = pyln.Meter(SR)
x = lies(f'{ARBEIT}/v5/navia/notruf.wav')[:int(3.3 * SR)]; x = pyln.normalize.loudness(x, messer.integrated_loudness(x), -18.5)
navia = np.zeros((N, 2)); frei = START[5] + 1.19; lege(navia, START[5] + 1.44, rampe(x, .005, .06))

# ---------- Musik ----------
k0 = START[0]
spiel(k0 + 2.85, 26, .35, 3.2, 1.5, .6); spiel(k0 + 2.85, 38, .3, 3.2, 1.5, .45); spiel(k0 + 3.55, 77, .25, 1.6, 1.2, .4); spiel(k0 + 3.55, 81, .22, 1.6, 1.2, .32)
BEAT = 60 / 76; TAKT = 4 * BEAT
MOLL = [([38, 50], [57, 62, 65, 69]), ([34, 46], [58, 62, 65, 70]), ([41, 53], [57, 60, 65, 69]), ([36, 48], [55, 60, 64, 67])]
MUSTER = [0, 1, 2, 3, 2, 1, 2, 1]; stopp = START[4]
for takt in range(4):
    z = START[1] + takt * TAKT; bass, arp = MOLL[takt]
    if z >= stopp: break
    for b in bass: spiel(z, b, .38, TAKT + .2, .8, .8)
    for i in range(8):
        s = z + i * BEAT / 2
        if s < stopp - .05: spiel(s, arp[MUSTER[i]], .3 if i % 2 else .36, .9, .6, .55)
    if takt in (0, 2):
        for d, m, dd in ((0, 69, 1.2), (1.5, 74, .5), (2, 76, .8), (3, 77, 2.4)):
            if z + d * BEAT < stopp - .1: spiel(z + d * BEAT, m, .3, dd, .9, .5)
    lege(musik, z, flaeche(arp, TAKT + .6, .16, 1.0, 1.0))
# Sturz: Stille, Brummen, warmes D-Dur wenn Navia sie hört
lang = frei - stopp; t_ = zeit(lang); brumm = (np.sin(2 * np.pi * 36.7 * t_) * .6 + np.sin(2 * np.pi * 73.4 * t_) * .25) * np.minimum(1, t_ / 1.2) * (.5 + .5 * t_ / lang)
lege(spaet, stopp + .1, rampe(brumm, .5, .15), .35)
for m in (26, 38, 45, 54, 57, 62, 66): spiel(frei, m, .52, 3.6, 1.6, .62)
lege(musik, frei, flaeche([50, 57, 62, 66], 4.2, .26, .25, 1.6, 1300))
# Pille: ruhige Achtel in D-Dur
HELL = [([26, 38], [62, 66, 69, 74]), ([25, 37], [61, 64, 69, 73]), ([23, 35], [62, 66, 71, 74]), ([31, 43], [62, 67, 71, 74])]
z = START[6]; i = 0
while z < START[7] - .05:
    bass, arp = HELL[(i + 2) % 4]
    for b in bass: spiel(z, b, .4, 1.7, .6, .55)
    for k in range(8):
        s = z + k * .4
        if s < START[7] - .05: spiel(s, arp[[0, 1, 2, 3, 2, 1, 2, 3][k]], .3, .5, .4, .4)
    z += 3.2; i += 1
# Schluss
e0 = START[7]
for m in (26, 38, 45, 54, 57, 62, 64, 66, 69, 86): spiel(e0, m, .62, 4.0, 2.0, .75)
lege(musik, e0, flaeche([50, 57, 62, 64, 66], DAUER - e0 + .2, .24, .3, 2.0, 1500))
for d, m in ((.6, 81), (1.0, 86), (1.4, 88), (1.8, 90), (2.6, 93)): spiel(e0 + d, m, .3, 1.4, 1.2, .4)
ir = saal(); nass = np.stack([fftconvolve(musik[:, c], ir[:, c])[:N] for c in (0, 1)], 1); musik = musik * .8 + nass * .55
tor = np.ones(N); a_, b_, r_ = int(stopp * SR), int(frei * SR) - int(.02 * SR), int(.03 * SR); tor[a_:b_] = 0; tor[a_ - r_:a_] = np.linspace(1, 0, r_); tor[b_:b_ + r_] = np.linspace(0, 1, r_)
musik *= tor[:, None]
musik += spaet * .8 + np.stack([fftconvolve(spaet[:, c], saal(1.4)[:, c])[:N] for c in (0, 1)], 1) * .45

# ---------- Effekte ----------
roh = hoch(lies(f'{ARBEIT}/v5/k4roh.wav'), 70)
t1 = roh[int(2.9 * SR):int(3.85 * SR)]; t2 = roh[int(3.85 * SR):int(4.35 * SR)]; t2 = np.interp(np.arange(int(len(t2) / .4)) * .4, np.arange(len(t2)), t2)
lege(sfx, k0 + .3, rampe(t1, .2, .01), 1.4); lege(sfx, k0 + 1.25, rampe(tief(t2, 3000), .01, .05), 1.8)
lege(sfx, k0 + 2.5, bumm(), .55); lege(sfx, k0 + 2.52, holzfall(), .22, .25)
lege(sfx, k0 + 4.8, band_rueck(.98), .3); lege(sfx, k0 + 4.82, rueckwaerts([62, 65, 69, 74], .95), .25)
for st, (name, k, a, b, d) in zip(START, A):
    if name == 'elina': lege(sfx, st - .05, wolle(.45), .2, .3)
lege(sfx, START[4], bumm(), .2)
lege(sfx, START[5] + .4, wolle(.6), .5)
sw = rueckwaerts([50, 57, 62, 66], .8); lege(sfx, frei + .02 - len(sw) / SR, sw, .2)
lege(sfx, START[5] + 1.74, stoppuhr(), .35, .2)
for i, m in enumerate((74, 78, 81, 86)): lege(sfx, e0 + .05 + i * .12, kalimba(m, 2.2), .12)
sw = rueckwaerts([62, 66, 69, 74], .9); lege(sfx, e0 + .02 - len(sw) / SR, sw, .18)
# Fernseher im Nebenraum
qu = [lies(f'{ARBEIT}/stimme/roh{k}.wav') for k in (2, 3, 5)] + [lies(f'{ARBEIT}/v5/navia/{n}.wav') for n in ('notruf', 'erinnerung')]
tv = band(np.concatenate([q[::-1] for q in qu] * 2), 280, 3400); tv /= np.abs(tv).max()
kl = saal(.6, .01); tv = np.stack([fftconvolve(tv, kl[:, c])[:len(tv)] for c in (0, 1)], 1) * .7 + np.stack([tv, tv], 1) * .3
lege(atmo, k0, rampe(tv[int(3 * SR):int(7.8 * SR)], .4, .25), .07)
lege(atmo, stopp, rampe(tv[int(12 * SR):int((12 + frei - stopp + .3) * SR)], .3, .3), .06)

# ---------- Mischen ----------
gesprochen = np.abs(stimme).max(1) + np.abs(navia).max(1)
h = np.convolve((gesprochen > .02).astype(float), np.ones(2400) / 2400, 'same')
duck = np.zeros(N); a, r = np.exp(-1 / (.04 * SR)), np.exp(-1 / (.35 * SR)); v = 0.0
for i in range(0, N, 480):
    ziel = h[i:i + 480].max(); v = ziel + (v - ziel) * (a ** 480 if ziel > v else r ** 480); duck[i:i + 480] = v
mix = stimme * .6 + navia * .72 + musik / np.abs(musik).max() * .8 * (1 - .7 * duck)[:, None] + sfx / np.abs(sfx).max() * .75 * (1 - .25 * duck)[:, None] + atmo * 1.4
mix = mix[:int(DAUER * SR)]; n = int(1.0 * SR); mix[-n:] *= np.linspace(1, 0, n)[:, None] ** 1.5
mix = np.tanh(mix * 1.05) / np.tanh(1.05)
wavfile.write(f'{ARBEIT}/v5/ton-hochkant.wav', SR, (mix / np.abs(mix).max() * .9 * 32767).astype(np.int16))
print('ok', round(len(mix) / SR, 2))
