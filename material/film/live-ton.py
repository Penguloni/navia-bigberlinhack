# Ton für den echten Teil (26 s): Elinas Stimme gesäubert, Klavier darunter (leiser, wenn sie spricht),
# Sturz mit dringlichem Klavier, Effekte wie in der Motion-Grafik, am Ende Übergang in die Motion-Grafik
import json, subprocess, numpy as np
from scipy.signal import butter, lfilter
from scipy.io import wavfile
import os as _os_arbeit
# Privater Arbeitsordner im eigenen Home (nicht das gemeinsame /tmp, in das andere Nutzer schreiben könnten)
ARBEIT = _os_arbeit.path.join(_os_arbeit.path.expanduser('~'), '.navia-film')
_os_arbeit.makedirs(ARBEIT, mode=0o700, exist_ok=True)
SR = 48000
sz = json.load(open(f'{ARBEIT}/live/szenen.json'))
DAUER = sz[-1]['start'] + sz[-1]['dauer'] + 0.9; N = int(DAUER * SR)
rng = np.random.default_rng(31)
note = lambda m: 440.0 * 2 ** ((m - 69) / 12)
zeit = lambda d: np.arange(int(d * SR)) / SR
stimme = np.zeros(N); musik = np.zeros(N); sfx = np.zeros(N)
def lege(spur, start, sig, vol=1.0):
    i = int(start * SR); j = min(len(spur), i + len(sig))
    if 0 <= i < len(spur): spur[i:j] += sig[:j - i] * vol
def band(x, a, b): bb, aa = butter(2, [a / (SR / 2), b / (SR / 2)], 'band'); return lfilter(bb, aa, x)
def tief(x, f): bb, aa = butter(2, f / (SR / 2), 'low'); return lfilter(bb, aa, x)
def hoch(x, f): bb, aa = butter(2, f / (SR / 2), 'high'); return lfilter(bb, aa, x)

# ---------- Elinas Stimme ----------
for s in sz:
    k = s['k']
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', f'{ARBEIT}/live/k{k}.mp4', '-ac', '1', '-ar', str(SR),
                    '-af', 'highpass=f=100,afftdn=nf=-28,acompressor=threshold=-24dB:ratio=3:attack=5:release=120,loudnorm=I=-17:TP=-2',
                    f'{ARBEIT}/live/s{k}.wav'], check=True)
    if k == 4: continue                       # Sturz: Originalton weg, dafür Effekte
    # Stimme ohne Mikro gesäubert: WPE gegen Hall, DeepFilterNet3 gegen Rauschen, dann EQ (siehe stimme-kette.py)
    _, x = wavfile.read(f'{ARBEIT}/stimme/sauber{k}n.wav'); x = x.astype(float) / 32768   # schon auf -17 LUFS mit Limiter
    x = np.concatenate([x[234:], np.zeros(234)])          # 5 ms Versatz der Kette ausgleichen
    for a, b, r in s['stuecke']:
        if not r: continue
        st = x[int(a * SR):int(b * SR)].copy(); f = int(.02 * SR)
        st[:f] *= np.linspace(0, 1, f); st[-f:] *= np.linspace(1, 0, f)
        lege(stimme, s['start'], st, 1.0)
# Sprechzeiten im Film (für leiseres Klavier)
spricht = np.zeros(N)
for s in sz:
    if s['sprech']:
        a, b = s['sprech']; a0 = s['stuecke'][0][0]
        lege(spricht, s['start'] + max(0, a - a0) - .15, np.ones(int((b - a + .4) * SR)))
spricht = np.clip(spricht, 0, 1); k = int(.25 * SR); spricht = np.convolve(spricht, np.ones(k) / k, mode='same')

# ---------- Klavier ----------
def klavier(m, dauer=2.4, hart=1.0):
    t = zeit(dauer); f = note(m); s = np.zeros(len(t))
    for h, amp in enumerate([1, .55 * hart, .3 * hart, .18 * hart, .1, .06], start=1):
        s += amp * np.sin(2 * np.pi * f * h * (1 + .0004 * h * h) * t) * np.exp(-t * (1.1 + .9 * h))
    s *= np.minimum(1, t / .004); kk = int(.05 * SR); s[-kk:] *= np.linspace(1, 0, kk); return s
def flaeche(ms, dauer, zittern=0):
    t = zeit(dauer); s = np.zeros(len(t))
    for m in ms:
        for v in (-.05, .05): s += np.sin(2 * np.pi * note(m) * 2 ** (v / 12) * t) * .2
    if zittern: s *= .65 + .35 * np.sin(2 * np.pi * zittern * t)
    return tief(s, 1300) * np.minimum(1, t / .6) * np.minimum(1, (dauer - t) / .6)
def puls(f0=52):
    t = zeit(.25); f = f0 + 60 * np.exp(-t * 28); return np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t * 14)
HELL = [[38, 57, 62, 66], [37, 57, 61, 64], [35, 54, 59, 62], [31, 55, 59, 62]]
TRAURIG = [[35, 54, 59, 62], [31, 55, 59, 62], [35, 54, 59, 62], [30, 54, 58, 61]]
DRANG = [[35, 54, 59, 62], [31, 55, 59, 62], [28, 52, 55, 59], [30, 54, 58, 61]]
def spiel(von, bis, akkorde, laut, voll=True, bpm=90):
    beat = 60 / bpm; takt = 4 * beat; z = von; k = 0
    while z < bis - .05:
        ak = akkorde[k % 4]
        lege(musik, z, klavier(ak[0] + 12, 3.2) * .5, laut)
        if voll: lege(musik, z, flaeche(ak, min(takt + .5, bis - z + .3)), .5 * laut)
        figur = [1, 2, 3, 2, 1, 3, 2, 3] if voll else [1, 3]
        for i, w in enumerate(figur):
            s = z + i * takt / len(figur)
            if s < bis - .1: lege(musik, s, klavier(ak[w] + 12, 2.0), (.3 if i % 2 == 0 else .22) * laut)
        if voll:
            for b in range(4):
                if z + b * beat < bis - .1: lege(musik, z + b * beat, puls(), .28 * laut)
        z += takt; k += 1
def dringend(von, bis, laut):
    beat = .5; takt = 2.0; z = von; k = 0
    while z < bis - .05:
        ak = DRANG[k % 4]; r = ak[0] + 12
        lege(musik, z, flaeche(ak, min(takt + .3, bis - z + .2), zittern=8), .6 * laut)
        for i, d in enumerate([0, 0, 12, 0, 0, 7, 0, 12]):
            s = z + i * beat / 2
            if s < bis - .05: lege(musik, s, klavier(r + d, .5, 1.4), (.42 if i % 4 == 0 else .28) * laut)
        for b in range(4):
            if z + b * beat < bis - .05: lege(musik, z + b * beat, puls(46), (.5 if b % 2 == 0 else .35) * laut)
        z += takt; k += 1
st = {s['k']: s['start'] for s in sz}
ende_k4 = st[5]
spiel(0, st[3], TRAURIG, .6, voll=False)                 # 1 in 3, traurig und leise
spiel(st[3], st[4], HELL, .75)                          # "breaks this pattern": Dur, Puls setzt ein
sturz = st[4] + (3.85 - 1.2) / 1.6 + (4.05 - 3.85) / .55  # Moment, in dem er aufschlägt
spiel(st[4], sturz - .1, HELL, .6, voll=False)
for m in (23, 30, 35, 42): lege(musik, sturz, klavier(m + 12, 2.5, 1.6), .55)
dringend(sturz + .05, ende_k4, .8)
for m in (38, 50, 57, 62, 66): lege(musik, ende_k4, klavier(m + 12, 3.5), .35)
spiel(ende_k4, DAUER, HELL, .7)
musik *= 1 - .62 * spricht                               # unter Elinas Stimme leiser

# ---------- Effekte (wie in der Motion-Grafik, nicht von der Stange) ----------
def wolle(d=.45):
    t = zeit(d); b = np.cumsum(rng.standard_normal(len(t))); b = hoch(b - b.mean(), 120); b = tief(b, 2600) / (np.abs(b).max() + 1e-9)
    kn = band((rng.random(len(t)) > .996) * rng.standard_normal(len(t)), 2500, 7000) * 3
    return (b + kn) * np.sin(np.pi * t / d) ** 2
def rueckwaerts(ms, d=.9):
    s = sum(klavier(m + 12, 2.4) for m in ms)[::-1]; s = s[-int(d * SR):]; return s * np.linspace(0, 1, len(s)) ** 1.5
def schlag():
    t = zeit(.6); f = 38 + 50 * np.exp(-t * 12); return np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t * 6)
def metall():
    t = zeit(1.4); s = np.zeros(len(t))
    for p, a, d in ((1, 1, 4), (1.006, .8, 4), (2.76, .4, 7), (5.4, .2, 11)): s += a * np.sin(2 * np.pi * 1650 * p * t) * np.exp(-t * d)
    return s
def tasse(m):
    t = zeit(.9); f = note(m); s = np.zeros(len(t))
    for p, a, d in ((1, 1, 9), (2.32, .5, 14), (4.25, .3, 20), (6.63, .15, 28)): s += a * np.sin(2 * np.pi * f * p * t) * np.exp(-t * d)
    return s
for s in sz[1:]: lege(sfx, s['start'] - .12, wolle(.5), .3)                       # Schnitte
sw = rueckwaerts(HELL[0]); lege(sfx, st[3] + .05 - len(sw) / SR, sw, .25)         # Fahrstuhl öffnet: "breaks this pattern"
lege(sfx, 0.6, tasse(86), .12)                                                     # "1 in 3" erscheint
lege(sfx, sturz, schlag(), .9)                                                     # Aufprall
lege(sfx, st[4] + (3.85 - 1.2) / 1.6 + (4.7 - 3.85) / .55 + (5.25 - 4.7), wolle(.5), .45)  # Schwenk zu Navia
lege(sfx, st[4] + sz[4]['dauer'] - 1.3 - .55, metall(), .2)                       # 131 ms
sw = rueckwaerts(HELL[0], 1.2); lege(sfx, DAUER - .6 - len(sw) / SR + .3, sw, .3); lege(sfx, DAUER - .75, wolle(.8), .35)  # in die Motion-Grafik

mix = stimme * .9 + musik / np.abs(musik).max() * .32 + sfx / np.abs(sfx).max() * .4
mix = np.tanh(mix * 1.1) / np.tanh(1.1)
wavfile.write(f'{ARBEIT}/live/live-ton.wav', SR, (mix / np.abs(mix).max() * .89 * 32767).astype(np.int16))
print('ok', round(DAUER, 2), 'Sturz bei', round(sturz, 2))
