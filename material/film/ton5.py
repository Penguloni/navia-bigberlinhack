# Musik und Effekte für die Motion-Grafik (84 s), zweite Fassung:
# - Wendepunkt Sturz: Klavier wird schneller und dringlicher (Ostinato, 120 BPM), löst sich bei "Call Mum" auf
# - Effekte bewusst nicht von der Stange: Teetassen-Klirren, Holzklopfen, Wollrascheln, rückwärts Klavier,
#   echte Uhr, Radio-Rauschen für ai-coustics, flatternde Nachricht, Kalimba-Töne in der Tonart der Musik
import json, numpy as np
from scipy.signal import butter, lfilter
from scipy.io import wavfile
import os as _os_arbeit
# Privater Arbeitsordner im eigenen Home (nicht das gemeinsame /tmp, in das andere Nutzer schreiben könnten)
ARBEIT = _os_arbeit.path.join(_os_arbeit.path.expanduser('~'), '.navia-film')
_os_arbeit.makedirs(ARBEIT, mode=0o700, exist_ok=True)
SR = 48000; DAUER = 84.0; N = int(SR * DAUER)
rng = np.random.default_rng(21)
note = lambda m: 440.0 * 2 ** ((m - 69) / 12)
musik = np.zeros(N); sfx = np.zeros(N)
def lege(spur, start, sig, vol=1.0):
    i = int(start * SR); j = min(len(spur), i + len(sig))
    if 0 <= i < len(spur): spur[i:j] += sig[:j - i] * vol
def band(x, a, b): bb, aa = butter(2, [a / (SR / 2), b / (SR / 2)], 'band'); return lfilter(bb, aa, x)
def tief(x, f): bb, aa = butter(2, f / (SR / 2), 'low'); return lfilter(bb, aa, x)
def hoch(x, f): bb, aa = butter(2, f / (SR / 2), 'high'); return lfilter(bb, aa, x)
zeit = lambda d: np.arange(int(d * SR)) / SR

# ---------- Instrumente ----------
def klavier(m, dauer=2.4, hart=1.0):
    t = zeit(dauer); f = note(m); s = np.zeros(len(t))
    for h, amp in enumerate([1, .55 * hart, .3 * hart, .18 * hart, .1, .06], start=1):
        s += amp * np.sin(2 * np.pi * f * h * (1 + .0004 * h * h) * t) * np.exp(-t * (1.1 + .9 * h))
    s *= np.minimum(1, t / .004); k = int(.05 * SR); s[-k:] *= np.linspace(1, 0, k); return s
def flaeche(ms, dauer, zittern=0):
    t = zeit(dauer); s = np.zeros(len(t))
    for m in ms:
        for v in (-.05, .05): s += np.sin(2 * np.pi * note(m) * 2 ** (v / 12) * t) * .2
    if zittern: s *= .65 + .35 * np.sin(2 * np.pi * zittern * t)
    return tief(s, 1300) * np.minimum(1, t / .6) * np.minimum(1, (dauer - t) / .6)
def puls(tief_=52):
    t = zeit(.25); f = tief_ + 60 * np.exp(-t * 28); return np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t * 14)

HELL = [[38, 57, 62, 66], [37, 57, 61, 64], [35, 54, 59, 62], [31, 55, 59, 62]]   # D, A/C#, Hm, G
DRANG = [[35, 54, 59, 62], [31, 55, 59, 62], [28, 52, 55, 59], [30, 54, 58, 61]]  # Hm, G, Em, F#
def ruhig(von, bis, laut, voll=True):
    beat = 60 / 90; takt = 4 * beat; z = von; k = 0
    while z < bis - .05:
        ak = HELL[k % 4]
        lege(musik, z, klavier(ak[0] + 12, 3.2) * .5, laut)
        if voll: lege(musik, z, flaeche(ak, min(takt + .5, bis - z + .3)), .55 * laut)
        figur = [1, 2, 3, 2, 1, 3, 2, 3] if voll else [1, 3]
        for i, w in enumerate(figur):
            s = z + i * takt / len(figur)
            if s < bis - .1: lege(musik, s, klavier(ak[w] + 12, 2.0), (.30 if i % 2 == 0 else .22) * laut)
        if voll:
            for b in range(4):
                if z + b * beat < bis - .1: lege(musik, z + b * beat, puls(), .3 * laut)
        z += takt; k += 1
def dringend(von, bis, laut):
    beat = 60 / 120; takt = 4 * beat; z = von; k = 0
    while z < bis - .05:
        ak = DRANG[k % 4]; r = ak[0] + 12
        lege(musik, z, flaeche(ak, min(takt + .3, bis - z + .2), zittern=8), .6 * laut)   # zitternde Fläche
        for i, d in enumerate([0, 0, 12, 0, 0, 7, 0, 12]):                                 # Ostinato in Achteln
            s = z + i * beat / 2
            if s < bis - .05: lege(musik, s, klavier(r + d, .5, 1.4), (.42 if i % 4 == 0 else .28) * laut)
        for b in range(4):
            if z + b * beat < bis - .05: lege(musik, z + b * beat, puls(46), (.5 if b % 2 == 0 else .35) * laut)
        lege(musik, z + 2 * beat, klavier(ak[3] + 12, 1.2, 1.3), .25 * laut)              # hoher Ruf
        z += takt; k += 1

ruhig(0, 7, .6, voll=False)
ruhig(7, 12, .6, voll=False)
ruhig(12, 44.98, .75)
for m in (23, 30, 35, 42): lege(musik, 44.98, klavier(m + 12, 2.5, 1.6), .55)      # Schlag beim Schnitt
dringend(45.0, 53.9, .8)
for m in (38, 50, 57, 62, 66): lege(musik, 53.95, klavier(m + 12, 3.5), .35)       # Auflösung bei "Call Mum"
lege(musik, 53.95, flaeche([38, 57, 62, 66], 1.8), .45)
ruhig(55.6, 80.0, .75)
for m in (38, 50, 57, 62, 66, 69): lege(musik, 80.0, klavier(m + 12, 4.0), .28)

# ---------- Effekte, bewusst nicht von der Stange ----------
TASSE = [86, 88, 90, 93, 95]                                   # D6 E6 F#6 A6 H6, passt zur Musik
def tasse(m):
    t = zeit(.9); f = note(m); s = np.zeros(len(t))
    for p, a, d in ((1, 1, 9), (2.32, .5, 14), (4.25, .3, 20), (6.63, .15, 28)): s += a * np.sin(2 * np.pi * f * p * t) * np.exp(-t * d)
    s += hoch(rng.standard_normal(len(t)), 4000) * np.exp(-t * 900) * .4; return s
def kalimba(m, d=1.6):
    t = zeit(d); f = note(m)
    return (np.sin(2 * np.pi * f * t) * np.exp(-t * 3) + .25 * np.sin(2 * np.pi * f * 5.9 * t) * np.exp(-t * 18)) * np.minimum(1, t / .002)
def holz():
    t = zeit(.25); x = rng.standard_normal(len(t)) * np.exp(-t * 90); s = np.zeros(len(t))
    for f, a in ((420, 1), (1150, .6), (2300, .35)): s += band(x, f * .9, f * 1.1) * a * 6
    return s + np.sin(2 * np.pi * 420 * t) * np.exp(-t * 45) * .6
def wolle(d=.45):
    t = zeit(d); braun = np.cumsum(rng.standard_normal(len(t))); braun = hoch(braun - braun.mean(), 120)
    braun = tief(braun, 2600) / (np.abs(braun).max() + 1e-9)
    knistern = band((rng.random(len(t)) > .996) * rng.standard_normal(len(t)), 2500, 7000) * 3
    return (braun + knistern) * np.sin(np.pi * t / d) ** 2
def rueckwaerts(ms, d=.9):
    s = sum(klavier(m + 12, 2.4) for m in ms)[::-1]; s = s[-int(d * SR):]
    return s * np.linspace(0, 1, len(s)) ** 1.5
def uhr():
    t = zeit(.06); tick = band(rng.standard_normal(len(t)), 2600, 5200) * np.exp(-t * 300)
    t2 = zeit(.09); tock = band(rng.standard_normal(len(t2)), 1100, 1800) * np.exp(-t2 * 160)
    s = np.zeros(int(.3 * SR)); s[:len(tick)] += tick; s[int(.17 * SR):int(.17 * SR) + len(tock)] += tock * .8; return s * 4
def radio(d):
    t = zeit(d); x = rng.standard_normal(len(t)); out = np.zeros(len(t)); blk = 2400
    for i in range(0, len(t), blk):
        f = 1150 + 500 * np.sin(t[i] * 5.3) + 300 * np.sin(t[i] * 13.1)
        out[i:i + blk] = band(x[max(0, i - 600):i + blk], f * .8, f * 1.25)[-len(x[i:i + blk]):]
    return out * (.55 + .45 * np.sin(2 * np.pi * 6.5 * t)) * np.minimum(1, t / .4)
def flattern(d=1.0):
    t = zeit(d); rate = 18 + 22 * t / d
    am = .5 + .5 * np.sign(np.sin(2 * np.pi * np.cumsum(rate) / SR))
    return band(rng.standard_normal(len(t)), 1500, 5000) * am * np.sin(np.pi * t / d) ** 1.5
def metall():
    t = zeit(1.4); s = np.zeros(len(t))
    for p, a, d in ((1, 1, 4), (1.006, .8, 4), (2.76, .4, 7), (5.4, .2, 11)): s += a * np.sin(2 * np.pi * 1650 * p * t) * np.exp(-t * d)
    return s * np.minimum(1, t / .001)
def herz():
    t = zeit(.2); f = 50 + 40 * np.exp(-t * 25); b = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t * 18)
    s = np.zeros(int(.5 * SR)); s[:len(b)] += b; s[int(.22 * SR):int(.22 * SR) + len(b)] += b * .6; return s
def vibrieren(d, start):
    t = zeit(d); an = (np.sin((t + start) * 9) > -.2).astype(float)
    brumm = np.sign(np.sin(2 * np.pi * 170 * t)) * .5; klappern = band(rng.standard_normal(len(t)), 2200, 4500) * (np.sin(2 * np.pi * 170 * t) > .7)
    return (tief(brumm, 700) + klappern * .35) * an

# Wischer: rückwärts gespieltes Klavier saugt ins Bild, dazu Wolle
for z, ak in ((7.0, HELL[0]), (11.55, HELL[3]), (22.75, HELL[1]), (34.75, HELL[2]), (55.6, HELL[0]), (67.55, HELL[3])):
    sw = rueckwaerts(ak); lege(sfx, z + .05 - len(sw) / SR, sw, .16); lege(sfx, z - .1, wolle(.6), .25)
# Handy und Gerät bewegen sich: weiches Wollrascheln
for z in (22.45, 22.9, 24.45, 26.65, 31.15, 35.0, 39.95, 50.4, 55.3): lege(sfx, z, wolle(.45), .22)
# Karten springen auf: Teetassen-Klirren in der Tonart
for i, z in enumerate((13.2, 13.5, 14.6, 17.4, 21.75, 23.55, 25.0, 25.15, 36.0, 36.4, 37.9, 39.05, 48.6, 60.3, 72.9)):
    lege(sfx, z, tasse(TASSE[i % 5]), .12)
for i in range(3): lege(sfx, 59.4 + i * .2, tasse(TASSE[2 + i]), .12)
# Nachrichten (SMS) als zwei Kalimba-Töne
for z in (41.4, 52.15): lege(sfx, z, kalimba(81), .16); lege(sfx, z + .14, kalimba(86), .16)
# Technik-Bausteine: Kalimba die Tonleiter hoch, Balken im Messwert von tief nach hoch
for i, x in enumerate([190, 500, 810, 1120, 1430, 1740]): lege(sfx, 68.3 + (6.2 * (x - 190) / 1550) * .9, kalimba([74, 76, 78, 81, 83, 86][i]), .15)
for g in range(4):
    for d, m in ((0, 62 + g * 2), (.12, 66 + g * 2)): lege(sfx, 57.3 + g * .35 + d, kalimba(m, 1.0), .11)
# Tippen auf echte Knöpfe: Holz
senden = json.load(open(f'{ARBEIT}/film/tipp4.json'))[-1]['z'] + .3
for z in (senden - .1, 53.9): lege(sfx, z, holz(), .3)
lege(sfx, senden + .05, flattern(1.05), .14)                       # Nachricht flattert zum Gerät
for z in (35.2, 37.85, 39.05): lege(sfx, z, uhr(), .2)               # echte Uhr beim Umspringen
# ai-coustics: Radiorauschen von Fernseher und Kessel, beim Strich klingt es klar
r = radio(2.9); r *= np.clip((2.8 - zeit(2.9)) / .9, 0, 1); lege(sfx, 13.0, r, .1)
lege(sfx, 15.75, kalimba(81, 1.2), .1)
# Notfall: Metall-Ping bei 131 ms, Herzschlag, Handy vibriert auf dem Tisch
lege(sfx, 47.9, metall(), .13)
for z in (47.3, 48.3, 49.3): lege(sfx, z, herz(), .35)
lege(sfx, 51.15, vibrieren(1.95, 51.15), .16)
# Anfang und Schluss
lege(sfx, 7.35, kalimba(86), .1)
for i, m in enumerate((74, 78, 81, 86)): lege(sfx, 80.05 + i * .12, kalimba(m, 2.2), .12)

# ---------- Mischen ----------
_, klicks = wavfile.read(f'{ARBEIT}/ton/klicks4.wav'); klicks = klicks.astype(float) / 32767
mix = musik / np.abs(musik).max() * .45 + sfx / np.abs(sfx).max() * .42 + klicks[:N] * .5
mix = np.tanh(mix * 1.1) / np.tanh(1.1)
wavfile.write(f'{ARBEIT}/ton/ton5.wav', SR, (mix / np.abs(mix).max() * .89 * 32767).astype(np.int16))
print('ok')
