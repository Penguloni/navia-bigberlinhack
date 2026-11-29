# Ton für das Navia-Video v5 (92 s): Stimmen, echtes Klavier (Salamander Grand Piano, CC-BY 3.0, Alexander Holm),
# Fläche, leise Rhythmik, Effekte. Alle Zeiten kommen aus den gerenderten Szenen (Bilder / 30).
import json, subprocess, glob, os, numpy as np
from scipy.signal import butter, lfilter, fftconvolve
from scipy.io import wavfile
import pyloudnorm as pyln

import os as _os_arbeit
# Privater Arbeitsordner im eigenen Home (nicht das gemeinsame /tmp, in das andere Nutzer schreiben könnten)
ARBEIT = _os_arbeit.path.join(_os_arbeit.path.expanduser('~'), '.navia-film')
_os_arbeit.makedirs(ARBEIT, mode=0o700, exist_ok=True)
SR = 48000
rng = np.random.default_rng(5)
REIHE = ['l01-kalt', 'l02-problem', 'm03-reveal', 'm04-fragt', 'm05-anna', 'l06-pille', 'm07-pille', 'l08-sturzA',
         'm09-hilfe', 'l10-sturzB', 'm11-anruf', 'm12-test', 'm13-technik', 'l14-montage', 'm15-ende']
def bilder(n):
    out = subprocess.run(['ffprobe', '-v', 'error', '-select_streams', 'v', '-count_packets', '-show_entries', 'stream=nb_read_packets',
                          '-of', 'csv=p=0', f'{ARBEIT}/v5/szenen/{n}.mp4'], capture_output=True, text=True).stdout
    return int(out.strip().split(',')[0])
START, t = {}, 0.0
for n in REIHE: START[n] = t; t += bilder(n) / 30
DAUER = t; N = int(DAUER * SR) + SR
print('Dauer', round(DAUER, 2), {k: round(v, 2) for k, v in START.items()})

# Zeitabbildung der Motion-Szenen (Quelle film4 -> Gesamtfilm)
MOTION = {'m03-reveal': [[7.45, 11.65, 1.0]], 'm04-fragt': [[11.65, 16.0, 1.0], [16.0, 23.0, 1.2]], 'm05-anna': [[23.0, 34.75, 1.3]],
          'm07-pille': [[35.1, 44.95, 1.1]], 'm09-hilfe': [[45.0, 47.1, 1.0]], 'm11-anruf': [[50.5, 55.9, 1.0]],
          'm12-test': [[55.9, 61.0, 1.0], [61.0, 67.6, 3.0]], 'm13-technik': [[67.6, 72.0, 1.0], [72.0, 80.0, 4.0]], 'm15-ende': [[79.8, 84.0, 1.0]]}
def abbild(s):
    for name, teile in MOTION.items():
        lokal = 0.0
        for a, b, r in teile:
            d = round((b - a) / r * 30) / 30
            if a <= s < b: return START[name] + lokal + (s - a) / r
            lokal += d
    return None

# ---------- Spuren (Stereo) ----------
stimme = np.zeros((N, 2)); navia = np.zeros((N, 2)); musik = np.zeros((N, 2)); hall_in = np.zeros((N, 2))
sfx = np.zeros((N, 2)); atmo = np.zeros((N, 2))
def lege(spur, start, sig, vol=1.0, pan=0.0):
    if start is None: return
    if sig.ndim == 1: sig = np.stack([sig * (1 - max(0, pan)), sig * (1 + min(0, pan))], 1)
    i = int(round(start * SR));
    if i < 0: sig = sig[-i:]; i = 0
    j = min(len(spur), i + len(sig))
    if j > i: spur[i:j] += sig[:j - i] * vol
def band(x, a, b): bb, aa = butter(2, [a / (SR / 2), b / (SR / 2)], 'band'); return lfilter(bb, aa, x, axis=0)
def tief(x, f): bb, aa = butter(2, f / (SR / 2), 'low'); return lfilter(bb, aa, x, axis=0)
def hoch(x, f): bb, aa = butter(2, f / (SR / 2), 'high'); return lfilter(bb, aa, x, axis=0)
zeit = lambda d: np.arange(int(d * SR)) / SR
note = lambda m: 440.0 * 2 ** ((m - 69) / 12)
def lies(p):
    sr, x = wavfile.read(p); x = x.astype(float) / (32768 if x.dtype == np.int16 else 1)
    if sr != SR: raise ValueError(f'{p}: Abtastrate {sr} statt {SR}')
    return x
def rampe(x, a=.02, b=.02):
    x = x.copy(); n1, n2 = int(a * SR), int(b * SR)
    if n1: x[:n1] *= np.linspace(0, 1, n1)[:, None] if x.ndim == 2 else np.linspace(0, 1, n1)
    if n2: x[-n2:] *= np.linspace(1, 0, n2)[:, None] if x.ndim == 2 else np.linspace(1, 0, n2)
    return x

# ---------- 1. Elinas Stimme (ohne Mikro aufgenommen, gesäubert) ----------
TEILE = [
    {'k': 1, 'von': 0.3, 'bis': 5.5}, {'k': 2, 'von': 0.75, 'bis': 3.06}, {'k': 3, 'von': 2.75, 'bis': 6.27}, {'k': 6, 'von': 0.2, 'bis': 3.97}]
lokal = 0.0
for teil in TEILE:
    x = lies(f"{ARBEIT}/stimme/sauber{teil['k']}n.wav"); x = np.concatenate([x[234:], np.zeros(234)])
    st = rampe(x[int(teil['von'] * SR):int(teil['bis'] * SR)])
    lege(stimme, START['l02-problem'] + lokal, st); lokal += teil['bis'] - teil['von']
x = lies(f'{ARBEIT}/stimme/sauber5n.wav'); x = np.concatenate([x[234:], np.zeros(234)])
lege(stimme, START['l06-pille'], rampe(x[int(2.0 * SR):int(5.55 * SR)]))

# ---------- 2. Navias echte Stimme (Gradium, aus dem Tonvorrat) ----------
messer = pyln.Meter(SR)
def navia_satz(name, bis):
    x = lies(f'{ARBEIT}/v5/navia/{name}.wav')[:int(bis * SR)]
    x = pyln.normalize.loudness(x, messer.integrated_loudness(x), -18.5)
    return rampe(x, .005, .06)
NAV = [('hallo', 1.85, START['m03-reveal'] + 0.5),
       ('moment', 1.95, START['m04-fragt'] + 5.6),
       ('erinnerung', 3.6, START['m07-pille'] + 0.8),
       ('notruf', 3.3, START['l10-sturzB'] + 1.44)]
for name, bis, t0 in NAV: lege(navia, t0, navia_satz(name, bis), .95)

# ---------- 3. Echtes Klavier aus Samples ----------
SAMP = {}
for p in glob.glob(f'{ARBEIT}/klang/npy/*.npy'):
    if os.path.getsize(p) > 50 * 1024 * 1024: continue  # Schutz: keine riesigen Dateien laden
    m, v = os.path.basename(p)[:-4].split('_'); SAMP[(int(m), int(v))] = np.load(p, allow_pickle=False)
TOENE = sorted(set(m for m, v in SAMP))
def klavier(m, vel=.5, dauer=2.0, los=.45):
    s = min(TOENE, key=lambda x: abs(x - m)); d = m - s
    lage = 6 if vel < .42 else 10 if vel < .78 else 14
    if (s, lage) not in SAMP: lage = 10
    x = SAMP[(s, lage)]
    L = int((dauer + los) * SR)
    if d:
        r = 2 ** (d / 12); idx = np.arange(min(L, int(len(x) / r) - 1)) * r
        x = np.stack([np.interp(idx, np.arange(len(x)), x[:, c]) for c in (0, 1)], 1)
    x = x[:L].copy(); n = len(x)
    huelle = np.ones(n); a = int(dauer * SR)
    if a < n: huelle[a:] = np.exp(-np.arange(n - a) / SR / (los / 4))
    gain = {6: 1.9, 10: 1.0, 14: .62}[lage] * (.55 + .7 * vel)
    return x * huelle[:, None] * gain
def spiel(t0, m, vel=.5, dauer=2.0, los=.45, vol=1.0):
    lege(musik, t0, klavier(m, vel, dauer, los), vol)

# Fläche (weich, breit)
def flaeche(ms, dauer, vol=1.0, auf=1.2, ab=1.4, hell=900):
    t = zeit(dauer); out = np.zeros((len(t), 2))
    for m in ms:
        for c, verstimmt in enumerate(((-.07, .03, .11), (-.11, -.02, .08))):
            for v in verstimmt:
                f = note(m) * 2 ** (v / 12); ph = rng.random()
                out[:, c] += (2 * ((f * t + ph) % 1) - 1) * .12
    out = tief(tief(out, hell), hell * 1.3)
    h = np.minimum(1, t / auf) * np.minimum(1, (dauer - t) / ab); return out * h[:, None] * vol
def kick(vol=1.0):
    t = zeit(.4); f = 44 + 55 * np.exp(-t * 30); s = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t * 9)
    return s * vol
def shaker(vol=1.0):
    t = zeit(.07); s = hoch(rng.standard_normal(len(t)), 6500) * np.exp(-t * 70) * np.minimum(1, t / .008); return s * vol * .5

# --- A: kalter Einstieg (0 bis 5.9): fast nichts, zwei leise Töne zur Frage
k0 = START['l01-kalt']
spiel(k0 + 2.85, 26, .35, 3.2, 1.5, .6); spiel(k0 + 2.85, 38, .3, 3.2, 1.5, .45)
spiel(k0 + 3.55, 77, .25, 1.6, 1.2, .4); spiel(k0 + 3.55, 81, .22, 1.6, 1.2, .32)

# --- B: Problem in d-Moll, 76 BPM, endet auf A (Dominante) und löst bei der Enthüllung nach D-Dur
p0 = START['l02-problem']; BEAT = 60 / 76; TAKT = 4 * BEAT
MOLL = [([38, 50], [57, 62, 65, 69]), ([34, 46], [58, 62, 65, 70]), ([41, 53], [57, 60, 65, 69]), ([36, 48], [55, 60, 64, 67])]
MUSTER = [0, 1, 2, 3, 2, 1, 2, 1]
for takt in range(5):
    z = p0 + takt * TAKT
    if takt < 4: bass, arp = MOLL[takt]; akk = [(z, bass, arp, 8)]
    else: akk = [(z, [34, 46], [58, 62, 65, 70], 4), (z + 2 * BEAT, [33, 45], [57, 62, 64, 69], 2), (z + 3 * BEAT, [33, 45], [57, 61, 64, 69], 2)]
    for (za, bass, arp, achtel) in akk:
        for b in bass: spiel(za, b, .38, min(TAKT, 2 * BEAT * achtel / 4) + .2, .8, .8)
        for i in range(achtel):
            s = za + i * BEAT / 2
            if s < START['m03-reveal'] - .05: spiel(s, arp[MUSTER[i % 8]], .3 if i % 2 else .36, .9, .6, .55)
    if takt in (0, 2):   # Motiv: A D E F (Moll)
        for d, m, dd in ((0, 69, 1.2), (1.5, 74, .5), (2, 76, .8), (3, 77, 2.4)): spiel(z + d * BEAT, m, .3, dd, .9, .5)
    lege(musik, z, flaeche([m for m in (MOLL[takt][1] if takt < 4 else [58, 62, 65, 69])], TAKT + .6, .16, 1.0, 1.0))

# --- C: Enthüllung in D-Dur, Navia sagt Hallo
r0 = START['m03-reveal']
for m in (26, 38, 50): spiel(r0, m, .5, 3.5, 1.4, .6)
for m in (57, 62, 66, 69): spiel(r0, m, .45, 3.0, 1.2, .42)
for d, m, dd in ((.35, 69, .6), (.75, 74, .4), (1.0, 76, .4), (1.25, 78, 2.2)): spiel(r0 + d, m, .3, dd, 1.0, .32)
lege(musik, r0, flaeche([50, 57, 62, 66], 4.4, .2, .5, 1.2, 1200))
for m in (43, 55, 59, 62, 66): spiel(r0 + 2.4, m, .36, 1.8, .9, .45)     # G
for m in (45, 57, 61, 64, 69): spiel(r0 + 3.3, m, .34, 1.2, .7, .4)      # A, führt in die Demo

# --- D: Demo, 75 BPM, Klavier in Sechzehnteln (D, A/C#, Hm, G)
HELL = [([26, 38], [62, 66, 69, 74]), ([25, 37], [61, 64, 69, 73]), ([23, 35], [62, 66, 71, 74]), ([31, 43], [62, 67, 71, 74])]
OST = [0, 1, 2, 3, 2, 1, 2, 3, 0, 1, 2, 3, 3, 2, 1, 2]
def ostinato(von, bis, laut, sechzehntel=True, schlag=True, oben=False, takt0=0):
    beat = .8; takt = 4 * beat; i = 0
    while von + i * takt < bis - .05:
        z = von + i * takt; bass, arp = HELL[(i + takt0) % 4]
        for b in bass: spiel(z, b, .42 * laut + .1, 1.7, .6, .75 * laut)
        if z + 2.5 * beat < bis: spiel(z + 2.5 * beat, bass[1], .35, .8, .5, .5 * laut)
        schritt = beat / 4 if sechzehntel else beat / 2
        for k in range(16 if sechzehntel else 8):
            s = z + k * schritt
            if s >= bis - .03: break
            m = arp[OST[k % 16]]
            spiel(s, m, (.36 if k % 4 == 0 else .27) * (.8 + .3 * laut), .32, .35, .5 * laut)
            if oben and k % 2 == 0: spiel(s, m + 12, .25, .25, .3, .22 * laut)
        if schlag:
            for b in (0, 2):
                if z + b * beat < bis: lege(musik, z + b * beat, kick(.55 * laut))
            for k in range(8):
                if z + k * beat / 2 < bis: lege(musik, z + k * beat / 2, shaker(.12 * laut * (1.3 if k % 2 else .8)), 1, (.3 if k % 2 else -.3))
        lege(musik, z, flaeche(arp[:3], min(takt + .5, bis - z + .4), .13 * laut, .6, .6, 1100))
        i += 1
d0 = START['m04-fragt']; stopp = START['l08-sturzA']
ostinato(d0, d0 + 2 * 3.2, .72, sechzehntel=False, schlag=False)
ostinato(d0 + 2 * 3.2, stopp, .75, takt0=2)

# --- E: Sturz: Musik bricht ab, tiefer Ton, Cluster bei "Help", warmes D-Dur wenn Navia sie hört
t_stille = stopp
lang = START['l10-sturzB'] + 1.19 - t_stille
t = zeit(lang); brumm = (np.sin(2 * np.pi * 36.7 * t) * .6 + np.sin(2 * np.pi * 73.4 * t) * .25) * np.minimum(1, t / 1.2) * (.5 + .5 * t / lang)
spaet = np.zeros((N, 2))
lege(spaet, t_stille + .1, rampe(brumm, .5, .15), .35)
for m in (25, 26, 32, 37): lege(spaet, START['m09-hilfe'] + .05, klavier(m, .75, 1.6, 1.0), .38)
frei = START['l10-sturzB'] + 1.19
for m in (26, 38, 45, 54, 57, 62, 66): spiel(frei, m, .52, 3.6, 1.6, .62)
lege(musik, frei, flaeche([50, 57, 62, 66], 4.2, .26, .25, 1.6, 1300))
for d, m in ((1.6, 78), (2.4, 76), (3.2, 74)): spiel(frei + d, m, .25, 1.2, 1.0, .35)

# --- F/G: Anruf, Messwert, Technik: Raster so, dass Technik und Montage auf einem Takt beginnen
m0 = START['l14-montage']; raster = m0 - 6 * 3.2
ostinato(START['m11-anruf'], raster + 2 * 3.2, .72, sechzehntel=False, schlag=False)   # beginnt kurz vor dem Raster
ostinato(raster + 2 * 3.2, raster + 4 * 3.2, .8, takt0=2)
ostinato(raster + 4 * 3.2, m0, 1.0, oben=True, takt0=0)

# --- H: Montage: sechs Schläge im Achtel, Melodie steigt
STAB = [[38, 50, 62, 66, 69], [37, 49, 61, 64, 69], [35, 47, 62, 66, 71], [31, 43, 62, 67, 71], [33, 45, 61, 64, 69], [33, 45, 62, 64, 69]]
MEL = [74, 76, 78, 81, 83, 85]
for i in range(6):
    z = m0 + i * .4
    for m in STAB[i]: spiel(z, m, .7, .34, .3, .3)
    spiel(z, MEL[i] + 12, .55, .34, .3, .3)
    lege(musik, z, kick(.45))

# --- I: Schluss: großes D-Dur (add9), Motiv löst sich nach oben auf
e0 = START['m15-ende']
for m in (26, 38, 45, 54, 57, 62, 64, 66, 69, 86): spiel(e0, m, .62, 4.6, 2.0, .75)
lege(musik, e0, flaeche([50, 57, 62, 64, 66], DAUER - e0 + .2, .24, .3, 2.2, 1500))
for d, m in ((.6, 81), (1.0, 86), (1.4, 88), (1.8, 90), (2.6, 93)): spiel(e0 + d, m, .3, 1.6, 1.4, .4)

# ---------- 4. Hall für das Klavier (synthetischer Saal) ----------
def saal(sek=2.3, vor=.025):
    n = int(sek * SR); t = np.arange(n) / SR
    ir = rng.standard_normal((n, 2)) * np.exp(-t * 6.91 / sek)[:, None]
    ir = tief(ir, 5200); ir[:int(vor * SR)] = 0; return ir / np.sqrt((ir ** 2).sum(0))
ir = saal()
nass = np.stack([fftconvolve(musik[:, c], ir[:, c])[:N] for c in (0, 1)], 1)
musik = musik * .8 + nass * .55
# Harter Abbruch beim Sturz: auch der Hall verstummt, dann nur noch Brummen und der Cluster
tor = np.ones(N); a_, b_ = int(t_stille * SR), int((START['m09-hilfe'] + .0) * SR); r_ = int(.03 * SR)
tor[a_:b_] = 0; tor[a_ - r_:a_] = np.linspace(1, 0, r_); tor[b_:b_ + r_] = np.linspace(0, 1, r_)
musik *= tor[:, None]
klein2 = saal(1.4)
musik += spaet * .8 + np.stack([fftconvolve(spaet[:, c], klein2[:, c])[:N] for c in (0, 1)], 1) * .45

# ---------- 5. Effekte (aus der Motion-Grafik übernommen, Zeiten umgerechnet) plus neue ----------
exec(open(_os_arbeit.path.join(_os_arbeit.path.dirname(_os_arbeit.path.abspath(__file__)), 'ton5.py')).read().split('# Wischer')[0].split('# ---------- Effekte, bewusst nicht von der Stange ----------')[1]
     , {**globals(), 'klavier': lambda m, dauer=2.4, hart=1.0: klavier(m - 12, .4, dauer * .4, dauer * .6).mean(1), 'note': note}, globals())
HELLm = [[38, 57, 62, 66], [37, 57, 61, 64], [35, 54, 59, 62], [31, 55, 59, 62]]
for z, ak in ((11.55, HELLm[3]), (22.75, HELLm[1]), (55.6, HELLm[0]), (67.55, HELLm[3])):
    zz = abbild(z)
    if zz is not None:
        sw = rueckwaerts(ak); lege(sfx, zz + .05 - len(sw) / SR, sw, .16); lege(sfx, zz - .1, wolle(.6), .25)
for z in (22.45, 22.9, 24.45, 26.65, 31.15, 39.95, 55.3): lege(sfx, abbild(z), wolle(.45), .22)
for i, z in enumerate((13.2, 13.5, 14.6, 17.4, 21.75, 23.55, 25.0, 25.15, 36.0, 36.4, 37.9, 39.05, 60.3, 72.9)):
    lege(sfx, abbild(z), tasse(TASSE[i % 5]), .12, (i % 3 - 1) * .3)
for i in range(3): lege(sfx, abbild(59.4 + i * .2), tasse(TASSE[2 + i]), .12)
for z in (41.4, 52.15): lege(sfx, abbild(z), kalimba(81), .16); lege(sfx, abbild(z + .14), kalimba(86), .16)
for i, x in enumerate([190, 500, 810, 1120, 1430, 1740]): lege(sfx, abbild(68.3 + (6.2 * (x - 190) / 1550) * .9), kalimba([74, 76, 78, 81, 83, 86][i]), .15)
for g in range(4):
    for d, m in ((0, 62 + g * 2), (.12, 66 + g * 2)): lege(sfx, abbild(57.3 + g * .35 + d), kalimba(m, 1.0), .11)
senden = json.load(open(f'{ARBEIT}/film/tipp4.json'))[-1]['z'] + .3
for z in (senden - .1, 53.9): lege(sfx, abbild(z), holz(), .3)
lege(sfx, abbild(senden + .05), flattern(1.05), .14)
for z in (35.2, 37.85, 39.05): lege(sfx, abbild(z), uhr(), .2)
rr = radio(2.9); rr *= np.clip((2.8 - np.arange(len(rr)) / SR) / .9, 0, 1); lege(sfx, abbild(13.0), rr, .1)
lege(sfx, abbild(15.75), kalimba(81, 1.2), .1)
lege(sfx, abbild(51.15), vibrieren(1.95, 51.15), .16)
lege(sfx, abbild(7.5), kalimba(86), .1)
for i, m in enumerate((74, 78, 81, 86)): lege(sfx, abbild(80.05 + i * .12), kalimba(m, 2.2), .12)
# Tippgeräusche der App (klicks4) Stück für Stück umgerechnet
_, kl = wavfile.read(f'{ARBEIT}/ton/klicks4.wav'); kl = kl.astype(float) / 32767
if kl.ndim == 2: kl = kl.mean(1)
for name, teile in MOTION.items():
    lokal = 0.0
    for a, b, r in teile:
        d = round((b - a) / r * 30) / 30; stueck = kl[int(a * SR):int(b * SR)]
        if len(stueck) and r <= 1.35:
            neu = np.interp(np.arange(int(d * SR)) * r, np.arange(len(stueck)), stueck)
            lege(sfx, START[name] + lokal, neu, .5)
        lokal += d

# Neue Effekte für die echten Szenen
def holzfall(n=6, start_f=780):
    # Gehstock fällt und klappert auf Stein: Holzschläge mit kürzer werdenden Abständen
    out = np.zeros(int(1.4 * SR)); z = 0.0; a = 1.0
    for k in range(n):
        t = zeit(.3); f = start_f * (1 + .08 * rng.standard_normal())
        s = sum(amp * np.sin(2 * np.pi * f * p * t) * np.exp(-t * d) for p, amp, d in ((1, 1, 38), (2.61, .5, 60), (4.3, .3, 90)))
        s = s + hoch(rng.standard_normal(len(t)), 2500) * np.exp(-t * 400) * .5
        i = int(z * SR); out[i:i + len(s)] += s[:len(out) - i] * a
        z += .28 * (.72 ** k); a *= .7
    return out
def bumm():
    t = zeit(1.6); f = 30 + 50 * np.exp(-t * 9); return np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t * 3.2) * np.minimum(1, t / .004)
def band_rueck(d=.98):
    # Tonband spult zurück: steigendes Pfeifen, Flattern, Rauschen
    t = zeit(d); f = 260 + 2400 * (t / d) ** 1.6
    pfeif = np.sin(2 * np.pi * np.cumsum(f) / SR) * (.6 + .4 * np.sin(2 * np.pi * 31 * t))
    rausch = band(rng.standard_normal(len(t)), 900, 6500) * (.4 + .6 * t / d)
    return (pfeif * .35 + rausch * .5) * np.minimum(1, t / .05) * np.minimum(1, (d - t) / .04)
def stoppuhr():
    def klick():
        t = zeit(.03); return band(rng.standard_normal(len(t)), 2200, 7000) * np.exp(-t * 500) * 3 + np.sin(2 * np.pi * 3100 * t) * np.exp(-t * 300)
    s = np.zeros(int(.4 * SR)); c = klick(); s[:len(c)] += c; i = int(.131 * SR); s[i:i + len(c)] += c * .8; return s

# Kalter Einstieg: echter Ton aus dem Clip (Schritte, Sturz), die Zeitlupe tief und langsam
roh = lies(f'{ARBEIT}/v5/k4roh.wav'); roh = hoch(roh, 70)
teil1 = roh[int(2.9 * SR):int(3.85 * SR)]
teil2 = roh[int(3.85 * SR):int(4.35 * SR)]; teil2 = np.interp(np.arange(int(len(teil2) / .4)) * .4, np.arange(len(teil2)), teil2)
lege(sfx, k0 + .3, rampe(teil1, .2, .01), 1.4); lege(sfx, k0 + 1.25, rampe(tief(teil2, 3000), .01, .05), 1.8)
lege(sfx, k0 + 2.5, bumm(), .55); lege(sfx, k0 + 2.52, holzfall(), .22, .25)
lege(sfx, k0 + 4.8, band_rueck(.98), .3)
lege(sfx, k0 + 4.82, rueckwaerts([62, 65, 69, 74], .95), .25)
# Problem: Karten fliegen herein (Wolle), Creme-Welle saugt ins Logo
lokal = 0.0
for teil in TEILE:
    lege(sfx, START['l02-problem'] + lokal - .05, wolle(.45), .2, (.4 if teil['k'] in (2, 6) else -.4)); lokal += teil['bis'] - teil['von']
sw = rueckwaerts([62, 66, 69, 74], 1.0); lege(sfx, START['m03-reveal'] + .05 - len(sw) / SR, sw, .18); lege(sfx, START['m03-reveal'] - .5, wolle(.7), .25)
lege(sfx, START['l06-pille'] - .04, wolle(.45), .22, -.4); lege(sfx, START['m07-pille'] - .04, wolle(.4), .18, .3)
# Sturz: Reißschwenk, Stoppuhr mit genau 131 ms Abstand
lege(sfx, START['l08-sturzA'], bumm(), .2)
lege(sfx, START['l10-sturzB'] + .4, wolle(.6), .5)
sw = rueckwaerts([50, 57, 62, 66], .8); lege(sfx, frei + .02 - len(sw) / SR, sw, .2)
lege(sfx, START['l10-sturzB'] + 1.74, stoppuhr(), .35, .2)
# Montage: kleine Holzklicks auf jedem Schnitt
for i in range(6): lege(sfx, m0 + i * .4, holz(), .14, (i % 2 - .5) * .6)

# ---------- 6. Fernseher im Nebenraum (aus rückwärts gespielter Sprache) ----------
quellen = [lies(f'{ARBEIT}/stimme/roh{k}.wav') for k in (2, 3, 5)] + [lies(f'{ARBEIT}/v5/navia/{n}.wav') for n in ('notruf', 'erinnerung')]
tv = np.concatenate([q[::-1] for q in quellen] * 2)
tv = band(tv, 280, 3400); tv = tv / (np.abs(tv).max() + 1e-9)
klein = saal(.6, .01); tv = np.stack([fftconvolve(tv, klein[:, c])[:len(tv)] for c in (0, 1)], 1) * .7 + np.stack([tv, tv], 1) * .3
def tv_stueck(von, dauer, ende_band=False):
    x = tv[int(von * SR):int((von + dauer) * SR)].copy()
    if ende_band:  # Band stoppt: Tonhöhe fällt
        n = int(.3 * SR); rest = x[-n:]; idx = np.cumsum(np.linspace(1, .2, n)); idx = idx[idx < n - 1]
        x = np.concatenate([x[:-n], np.stack([np.interp(idx, np.arange(n), rest[:, c]) for c in (0, 1)], 1)])
    return rampe(x, .4, .05)
lege(atmo, k0, tv_stueck(3.0, 4.8, True), .07)
lege(atmo, START['l08-sturzA'], tv_stueck(12.0, frei - START['l08-sturzA'] + .3), .06)

# ---------- 7. Mischen: Musik weicht den Stimmen aus ----------
gesprochen = np.abs(stimme).max(1) + np.abs(navia).max(1)
huelle = np.convolve((gesprochen > .02).astype(float), np.ones(int(.05 * SR)) / int(.05 * SR), 'same')
# Ausweichen: schnell runter, langsam wieder hoch
duck = np.zeros(N); a, r = np.exp(-1 / (.04 * SR)), np.exp(-1 / (.35 * SR)); v = 0.0
for i in range(0, N, 480):
    ziel = huelle[i:i + 480].max(); v = ziel + (v - ziel) * (a ** 480 if ziel > v else r ** 480); duck[i:i + 480] = v
musik_n = musik / (np.abs(musik).max() + 1e-9); sfx_n = sfx / (np.abs(sfx).max() + 1e-9)
import os as _os
G = dict(stimme=float(_os.environ.get('G_STIMME', .6)), navia=float(_os.environ.get('G_NAVIA', .72)), musik=float(_os.environ.get('G_MUSIK', .8)), sfx=float(_os.environ.get('G_SFX', .75)), atmo=float(_os.environ.get('G_ATMO', 1.4)))
spuren = dict(stimme=stimme * G['stimme'] + navia * G['navia'], musik=musik_n * G['musik'] * (1 - .7 * duck)[:, None], sfx=sfx_n * G['sfx'] * (1 - .25 * duck)[:, None], atmo=atmo * G['atmo'])
if _os.environ.get('STEMS'): np.savez(f'{ARBEIT}/v5/stems.npz', **{k: v[:int(DAUER * SR)].astype(np.float32) for k, v in spuren.items()})
mix = sum(spuren.values())
mix = mix[:int(DAUER * SR)]
# Ausblenden am Ende
n = int(1.2 * SR); mix[-n:] *= np.linspace(1, 0, n)[:, None] ** 1.5
mix = np.tanh(mix * 1.05) / np.tanh(1.05)
wavfile.write(f'{ARBEIT}/v5/ton-v5.wav', SR, (mix / np.abs(mix).max() * .9 * 32767).astype(np.int16))
print('ok', round(len(mix) / SR, 2))
