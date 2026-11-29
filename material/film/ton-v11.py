# Ton für das Navia-Video v7 (Grundlage ton-v8). SPRECHER=garrett, elina oder ohne (feste Liste, keine Pfade von außen).
# Ton für das Navia-Video v6: Elina (erster Clip schneller, ohne Tabletten-Clip), Sprecher, Navias Stimme, Flügel, Effekte
import json, subprocess, glob, os, numpy as np
import os as _os0
# Feste Auswahl: Ordner der Sprecher-Dateien, Zeitplan und Ausgabe je Sprecher
import os as _os_arbeit
# Privater Arbeitsordner im eigenen Home (nicht das gemeinsame /tmp, in das andere Nutzer schreiben könnten)
ARBEIT = _os_arbeit.path.join(_os_arbeit.path.expanduser('~'), '.navia-film')
_os_arbeit.makedirs(ARBEIT, mode=0o700, exist_ok=True)
WAHL = {'garrett': (f'{ARBEIT}/v5/vo', f'{ARBEIT}/v7/vo-zeiten-garrett.json', f'{ARBEIT}/v7/ton-garrett.wav'),
        'elina': (f'{ARBEIT}/v7/elina-original', f'{ARBEIT}/v7/vo-zeiten-elina.json', f'{ARBEIT}/v7/ton-elina-v11.wav'),
        'ohne': (f'{ARBEIT}/v5/vo', f'{ARBEIT}/v7/vo-zeiten.json', f'{ARBEIT}/v7/ton-ohne-sprecher.wav')}
SPRECHER = _os0.environ.get('SPRECHER', 'garrett')
if SPRECHER not in WAHL: raise ValueError('SPRECHER muss garrett, elina oder ohne sein')
VO_ORDNER, ZEITEN_DATEI, TON_DATEI = WAHL[SPRECHER]
from scipy.signal import butter, lfilter, fftconvolve
from scipy.io import wavfile
import pyloudnorm as pyln

SR = 48000
rng = np.random.default_rng(5)
REIHE = ['l-echt', 'n02-reveal', 'n03-farben', 'n04-einrichten', 'n05-sprechen', 'n06-blick', 'n07-nachricht', 'n08-medizin', 'n09-pille', 'n10-notfall', 'n11-alarm', 'n115-modell', 'n12-test', 'n13-technik', 'n14-outro', 'n15-ende']
def bilder(n):
    out = subprocess.run(['ffprobe', '-v', 'error', '-select_streams', 'v', '-count_packets', '-show_entries', 'stream=nb_read_packets',
                          '-of', 'csv=p=0', f'{ARBEIT}/v5/szenen/{n}.mp4'], capture_output=True, text=True).stdout
    return int(out.strip().split(',')[0])
START, t = {}, 0.0
for n in REIHE: START[n] = t; t += bilder(n) / 30
DAUER = t; N = int(DAUER * SR) + SR
print('Dauer', round(DAUER, 2), {k: round(v, 2) for k, v in START.items()})

# Zeitabbildung der Motion-Szenen (Quelle film4 -> Gesamtfilm)
MOTION = {'n02-reveal': [[7.45, 9.75, 1.0], [9.75, 11.65, 0.8]], 'n05-sprechen': [[11.65, 16.0, 1.0], [16.0, 19.5, 1.4]],
          'n07-nachricht': [[27.0, 34.75, 1.6]], 'n09-pille': [[35.1, 41.0, 1.35], [41.0, 44.95, 1.15]], 'n10-notfall': [[44.95, 50.45, 1.0]],
          'n12-test': [[55.9, 63.2, 1.0]], 'n13-technik': [[67.6, 75.5, 1.0]], 'n15-ende': [[79.8, 84.0, 1.0]]}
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




# ---------- Echter Teil: Einstellungen wie in live5.html (Szene "echt") ----------
E = START['l-echt']
# SCHNITT: so viele Sekunden sind am Ende von Clip 6 herausgeschnitten (Elina lehnt sich zurück), alles danach rückt nach vorn
SCHNITT = float(_os_arbeit.environ.get('SCHNITT', '1.0'))
CLIPS = [(1, .42, 5.5, 0.0, 1.25), (2, .75, 3.06, 4.064, 1), (3, 2.75, 6.27, 6.374, 1), (6, .2, 3.97 - SCHNITT, 9.894, 1)]
FRAGE, STURZ, HOERT, FREI = E + 13.664 - SCHNITT, E + 15.564 - SCHNITT, E + 17.764 - SCHNITT, E + 17.764 + 1.99 - SCHNITT
def schneller(x, tempo):
    # Tonhöhe bleibt, nur das Sprechtempo steigt (ffmpeg atempo)
    import tempfile
    with tempfile.TemporaryDirectory() as d:
        wavfile.write(f'{d}/a.wav', SR, (np.clip(x, -1, 1) * 32767).astype(np.int16))
        subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', f'{d}/a.wav', '-af', f'atempo={tempo}', f'{d}/b.wav'], check=True)
        return lies(f'{d}/b.wav')
for k, a, b, s0, tempo in CLIPS:
    x = lies(f'{ARBEIT}/stimme/sauber{k}n.wav'); x = np.concatenate([x[234:], np.zeros(234)])
    x = x[int(a * SR):int(b * SR)]
    if tempo != 1: x = schneller(x, tempo)
    lege(stimme, E + s0, rampe(x))


# ---------- Navias echte Stimme ----------
messer = pyln.Meter(SR)
def navia_satz(name, bis):
    x = lies(f'{ARBEIT}/v5/navia/{name}.wav')[:int(bis * SR)]
    x = pyln.normalize.loudness(x, messer.integrated_loudness(x), -18.5)
    return rampe(x, .005, .06)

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





# ---------- Sprecher (Gradium, Stimme Garrett) und Navias echte Stimme ----------
VO = {}
for n in range(1, 13):
    x = lies(f'{ARBEIT}/v5/vo/v{n:02d}.wav')
    if n == 1: x = np.concatenate([x[:int(1.32 * SR)], x[int(1.56 * SR):]])   # Pause zwischen den Sätzen kürzer
    x = pyln.normalize.loudness(x, messer.integrated_loudness(x), -17.5); VO[n] = rampe(x, .005, .06)
VO_ZEIT = {1: START['n02-reveal'] + 2.35, 2: START['n03-farben'] + .5, 3: START['n04-einrichten'] + .25, 4: START['n05-sprechen'] + .2,
           5: START['n06-blick'] + .25, 6: START['n07-nachricht'] + .4, 7: START['n08-medizin'] + .3, 8: abbild(36.0) + 3.6,
           9: START['n10-notfall'] + 1.0, 10: START['n12-test'] + .2, 11: START['n13-technik'] + .05, 12: START['n14-outro'] + 2.05}
OHNE_SPRECHER = SPRECHER == 'ohne'
if SPRECHER == 'elina':
    # Elinas Aufnahme: 13 Zeilen, Startzeiten aus dem Plan der Sprechhilfe
    VO, VO_ZEIT = {}, {}
    for z in json.load(open(f'{ARBEIT}/v7/plan-elina.json')):
        x = lies(f"{VO_ORDNER}/v{z['nr']:02d}.wav")
        x = pyln.normalize.loudness(x, messer.integrated_loudness(x), -17.5); VO[z['nr']] = rampe(x, .005, .06); VO_ZEIT[z['nr']] = z['start']
for n, t0 in VO_ZEIT.items():
    if not OHNE_SPRECHER: lege(stimme, t0, VO[n], 1.0)
# Für die Untertitel: Beginn, Ende der Sprache und Atempausen jeder Zeile (absolute Zeiten)
def sprachplan(x, t0):
    h = int(.01 * SR); e = np.array([np.sqrt(np.mean(x[i:i + h] ** 2)) for i in range(0, len(x) - h, h)])
    db = 20 * np.log10(e + 1e-9); still = db < db.max() - 38; an = np.where(~still)[0]; p = []; j = an[0]
    while j < an[-1]:
        if still[j]:
            k = j
            while k < an[-1] and still[k]: k += 1
            if (k - j) * .01 >= .1: p.append([round(t0 + j * .01, 3), round(t0 + k * .01, 3)])
            j = k
        else: j += 1
    return {'start': round(t0 + an[0] * .01, 3), 'ende': round(t0 + an[-1] * .01 + .01, 3), 'pausen': p}
json.dump({n: sprachplan(VO[n], t0) for n, t0 in VO_ZEIT.items()}, open(ZEITEN_DATEI, 'w'))
NAV = [('notruf', 1.45, FREI + .25), ('hallo', 1.85, START['n02-reveal'] + 0.5), ('moment', 1.95, abbild(17.45) - .07), ('erinnerung', 3.6, abbild(36.0))]
for name, bis, t0 in NAV:
    x = navia_satz(name, bis)
    if name == 'erinnerung': x = np.concatenate([x[:int(2.3 * SR)], x[int(2.48 * SR):]])   # Atempause vor der Frage etwas kürzer
    lege(navia, t0, x, .95)

# --- Neue Musik (v10): Spannung statt Traurigkeit, ein Wendepunkt pro Szene ---
# Bogen: treibender Anfang (etwas liegt in der Luft) -> Stille bei der Frage -> Sturz und Herzschlag
# -> Navia hört sie: es geht los -> großer Einschlag bei der Enthüllung -> jede Szene beginnt mit einem Schlag
# -> Notfall: Stille, Herzschlag, dann Action bis zum Anruf -> Befreiung beim Modell -> warmes, kräftiges Ende.
def klatsch(vol=1.0):
    # Händeklatschen: zwei sehr kurze Rauschstöße und ein etwas längerer
    out = np.zeros(int(.25 * SR))
    for k, d in enumerate((0, .009, .019)):
        t = zeit(.03 if k < 2 else .2)
        s = band(rng.standard_normal(len(t)), 900, 5200) * np.exp(-t * (160 if k < 2 else 26))
        i = int(d * SR); out[i:i + len(s)] += s[:len(out) - i] * (.55 if k < 2 else 1.0)
    return out * vol * .45
def herz(vol=1.0):
    # Herzschlag: zwei dumpfe Schläge (lub-dub)
    out = np.zeros(int(.6 * SR))
    for d, a in ((0, 1.0), (.18, .65)):
        tt = zeit(.32); f = 40 + 28 * np.exp(-tt * 25)
        s = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-tt * 13) * np.minimum(1, tt / .004)
        i = int(d * SR); out[i:i + len(s)] += s[:len(out) - i] * a
    return tief(out, 180) * vol
def schlag(vol=1.0):
    # Einschlag zum Szenenwechsel: tiefer Kick mit langem Sub-Ausklang
    t = zeit(1.3); f = 33 + 75 * np.exp(-t * 20)
    return np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t * 4.2) * np.minimum(1, t / .003) * vol

# 1. Anfang: d-Moll, 104 BPM, Klavier in Sechzehnteln, Bass synkopiert. Es baut sich mit jedem Schnitt auf.
BEAT_A = 60 / 104
ABSCHNITT = [(E + 0.0, E + 4.064, [38, 50], [57, 62, 65, 69]), (E + 4.064, E + 6.374, [34, 46], [58, 62, 65, 70]),
             (E + 6.374, E + 8.134, [41, 53], [57, 60, 65, 69]), (E + 8.134, E + 9.894, [36, 48], [55, 60, 64, 67]),
             (E + 9.894, E + 11.764, [34, 46], [58, 62, 65, 70]), (E + 11.764, E + 12.714 - SCHNITT / 2, [33, 45], [57, 62, 64, 69]),
             (E + 12.714 - SCHNITT / 2, FRAGE, [33, 45], [57, 61, 64, 69])]
OST = [0, 1, 2, 3, 2, 1, 2, 3, 0, 1, 2, 3, 3, 2, 1, 2]
def akkord_bei(z):
    for von, bis, bass, arp in ABSCHNITT:
        if von <= z < bis: return bass, arp
    return ABSCHNITT[-1][2], ABSCHNITT[-1][3]
k = 0
while E + k * BEAT_A < FRAGE - .05:
    z = E + k * BEAT_A; bass, arp = akkord_bei(z)
    stark = min(1.0, .5 + .5 * (z - E) / (FRAGE - E))          # wird zur Frage hin lauter
    for j in range(4):
        s = z + j * BEAT_A / 4
        if s >= FRAGE - .04: break
        m = arp[OST[(4 * k + j) % 16]]
        spiel(s, m, (.4 if j == 0 else .28) * (.75 + .3 * stark), .22, .25, .42 * stark)
        if z - E > 9.894 and j % 2 == 0: spiel(s, m + 12, .24, .18, .2, .2 * stark)
    if k % 4 == 0:
        for b in bass: spiel(z, b, .45, 1.2, .4, .7 * stark)
    if k % 4 == 1: spiel(z + BEAT_A / 2, bass[1], .4, .5, .3, .5 * stark)
    if k % 2 == 0: lege(musik, z, kick(.55 * stark))
    if z - E > 4.064 and k % 2 == 1: lege(musik, z, klatsch(.5 * stark), 1, .1)
    if z - E > 8.134:
        for h in (0, .5): lege(musik, z + h * BEAT_A, shaker(.14 * stark), 1, -.25 if h else .25)
    k += 1
# Wirbel in den letzten zwei Schlägen vor der Frage, dann bricht alles ab
for i in range(8): lege(musik, FRAGE - 2 * BEAT_A + i * BEAT_A / 4, klatsch(.18 + .05 * i), 1, (i % 2 - .5) * .4)
lege(musik, FRAGE - 2 * BEAT_A, flaeche([57, 61, 64, 69], 2 * BEAT_A + .1, .14, .8, .05, 1600))

# 2. Sturz: Stille, dann Brummen und ein Herzschlag, der schneller wird, bis Navia sie hört
spaet = np.zeros((N, 2))
lang = FREI - STURZ; t_ = zeit(lang)
brumm = (np.sin(2 * np.pi * 36.7 * t_) * .6 + np.sin(2 * np.pi * 73.4 * t_) * .25) * np.minimum(1, t_ / 1.2) * (.5 + .5 * t_ / lang)
lege(spaet, STURZ + .1, rampe(brumm, .5, .15), .14)
hz, abst = STURZ + 2.1, .82
while hz < FREI - .25: lege(spaet, hz, herz(.55)); hz += abst; abst = max(.5, abst * .9)

# 3. Navia hört sie: es geht los. Treibender Puls in D-Dur bis zur Enthüllung
r0 = START['n02-reveal']
LOS = [62, 66, 69, 74]
k = 0
while FREI + k * BEAT_A < r0 - .04:
    z = FREI + k * BEAT_A; stark = .55 + .45 * (z - FREI) / (r0 - FREI)
    for j in range(4):
        s = z + j * BEAT_A / 4
        if s >= r0 - .03: break
        spiel(s, LOS[(4 * k + j) % 4] + (12 if k >= 2 else 0), .32, .2, .2, .38 * stark)
    if k % 2 == 0: spiel(z, 38, .45, .9, .3, .6 * stark); spiel(z, 26, .45, .9, .3, .5 * stark)
    lege(musik, z, kick(.5 * stark))
    if k % 2 == 1: lege(musik, z, klatsch(.45 * stark))
    for h in (0, .25, .5, .75): lege(musik, z + h * BEAT_A, shaker(.1 * stark), 1, .3 if h in (.25, .75) else -.3)
    k += 1
for i in range(4): lege(musik, r0 - BEAT_A + i * BEAT_A / 4, klatsch(.25 + .08 * i))

# 4. Enthüllung: großer Einschlag, Akkord, Motiv, Puls läuft leise weiter
lege(musik, r0, schlag(.6)); lege(musik, r0, klatsch(.5))
for m in (26, 38, 50): spiel(r0, m, .55, 3.5, 1.4, .62)
for m in (57, 62, 66, 69): spiel(r0, m, .5, 3.0, 1.2, .45)
for d, m, dd in ((.35, 69, .6), (.75, 74, .4), (1.0, 76, .4), (1.25, 78, 2.2)): spiel(r0 + d, m, .32, dd, 1.0, .34)
lege(musik, r0, flaeche([50, 57, 62, 66], 4.8, .2, .3, 1.2, 1300))
z = r0 + 2 * BEAT_A
while z < START['n03-farben'] - .05: lege(musik, z, kick(.3)); lege(musik, z + BEAT_A / 2, shaker(.08)); z += BEAT_A

# 5. Demo: jede Szene beginnt auf der Eins mit einem Schlag, davor ein kurzer Wirbel
HELL = [([26, 38], [62, 66, 69, 74]), ([25, 37], [61, 64, 69, 73]), ([23, 35], [62, 66, 71, 74]), ([31, 43], [62, 67, 71, 74])]
BEAT = .6   # 100 BPM
def ostinato(von, bis, laut, sechzehntel=True, schlag_an=True, oben=False, takt0=0, klatschen=False):
    takt = 4 * BEAT; i = 0
    while von + i * takt < bis - .05:
        z = von + i * takt; bass, arp = HELL[(i + takt0) % 4]
        for b in bass: spiel(z, b, .42 * laut + .1, 1.4, .5, .75 * laut)
        if z + 2.5 * BEAT < bis: spiel(z + 2.5 * BEAT, bass[1], .35, .6, .4, .5 * laut)
        schritt = BEAT / 4 if sechzehntel else BEAT / 2
        for k2 in range(16 if sechzehntel else 8):
            s = z + k2 * schritt
            if s >= bis - .03: break
            m = arp[OST[k2 % 16]]
            spiel(s, m, (.36 if k2 % 4 == 0 else .27) * (.8 + .3 * laut), .26, .3, .5 * laut)
            if oben and k2 % 2 == 0: spiel(s, m + 12, .25, .2, .25, .22 * laut)
        if schlag_an:
            for b in (0, 1, 2, 3):
                if z + b * BEAT < bis - .02: lege(musik, z + b * BEAT, kick(.5 * laut * (1 if b % 2 == 0 else .6)))
                if klatschen and b % 2 == 1 and z + b * BEAT < bis - .02: lege(musik, z + b * BEAT, klatsch(.32 * laut), 1, .15)
            for k2 in range(8):
                if z + k2 * BEAT / 2 < bis - .02: lege(musik, z + k2 * BEAT / 2, shaker(.12 * laut * (1.3 if k2 % 2 else .8)), 1, (.3 if k2 % 2 else -.3))
        lege(musik, z, flaeche(arp[:3], min(takt + .5, bis - z + .4), .13 * laut, .5, .5, 1100))
        i += 1
def wendepunkt(z, laut=1.0):
    lege(musik, z, schlag(.42 * laut)); lege(musik, z, klatsch(.38 * laut))
    for i in range(3): lege(musik, z - (3 - i) * BEAT / 4, klatsch((.12 + .06 * i) * laut), 1, (i - 1) * .3)
hilfe = abbild(45.05); ping = abbild(47.9)
DEMO = ['n03-farben', 'n04-einrichten', 'n05-sprechen', 'n06-blick', 'n07-nachricht', 'n08-medizin', 'n09-pille']
for i, s in enumerate(DEMO):
    bis = START[DEMO[i + 1]] if i + 1 < len(DEMO) else hilfe
    ostinato(START[s], bis, .72 + .03 * i, sechzehntel=i >= 1, takt0=i, klatschen=i >= 2)
    wendepunkt(START[s], .8 + .03 * i)
wendepunkt(START['n10-notfall'], .7)

# 6. Notfall: harter Abbruch bei "Hilfe", Herzschlag, dann Action bis zum Modell
spaet2 = np.zeros((N, 2))
lege(spaet2, hilfe, schlag(.5))
for m in (25, 26, 32, 37): lege(spaet2, hilfe, klavier(m, .7, 1.4, 1.0), .22)
hz, abst = hilfe + .55, .72
while hz < ping - .25: lege(spaet2, hz, herz(.6)); hz += abst; abst = max(.48, abst * .88)
NOT = [([26, 38], [62, 65, 69, 74]), ([22, 34], [62, 65, 70, 74]), ([24, 36], [60, 64, 67, 72]), ([21, 33], [61, 64, 69, 73])]
z, k = ping, 0
while z < START['n115-modell'] - .05:
    stark = .6 + .4 * (z - ping) / (START['n115-modell'] - ping)
    bass, arp = NOT[(k // 4) % 4]
    if k % 4 == 0:
        for b in bass: spiel(z, b, .5, 1.3, .4, .7 * stark)
    for j in range(4):
        s = z + j * BEAT / 4
        if s >= START['n115-modell'] - .03: break
        spiel(s, arp[OST[(4 * k + j) % 16]], .34, .2, .2, .44 * stark)
    lege(musik, z, kick(.55 * stark))
    if k % 2 == 1: lege(musik, z, klatsch(.4 * stark), 1, .1)
    for h in (0, .25, .5, .75): lege(musik, z + h * BEAT, shaker(.11 * stark), 1, .3 if h in (.25, .75) else -.3)
    z += BEAT; k += 1
wendepunkt(START['n11-alarm'], .9)

# 7. Befreiung: das Modell hält, Technik mit vollem Schlagzeug
for s, nxt, oben, t0 in (('n115-modell', 'n12-test', False, 0), ('n12-test', 'n13-technik', False, 2), ('n13-technik', 'n14-outro', True, 1)):
    ostinato(START[s], START[nxt], .9, oben=oben, takt0=t0, klatschen=True)
    wendepunkt(START[s], 1.0)

# 8. Schluss: kurz Klavier allein, dann warm mit leisem Puls, am Ende ein großer Akkord mit Einschlag
o0 = START['n14-outro']; froh = o0 + 2.05
for d, m in ((0, 62), (.5, 65), (1.0, 69), (1.5, 74)): spiel(o0 + d, m, .3, 1.2, 1.0, .45)
spiel(o0, 38, .3, 2.0, 1.0, .5)
for m in (26, 38, 45, 54, 57, 62, 66): spiel(froh, m, .5, 3.4, 1.6, .55)
lege(musik, froh, flaeche([50, 57, 62, 66], DAUER - froh + .2, .2, .6, 2.0, 1400))
for d, m in ((.4, 69), (.8, 74), (1.2, 76), (1.6, 78)): spiel(froh + d, m, .32, 1.0, 1.0, .4)
e0 = START['n15-ende']
z = froh
while z < e0 - .05: lege(musik, z, kick(.28)); lege(musik, z + BEAT / 2, shaker(.07)); z += BEAT
lege(musik, e0, schlag(.55)); lege(musik, e0, klatsch(.4))
for m in (26, 38, 45, 54, 57, 62, 64, 66, 69, 86): spiel(e0, m, .62, 4.4, 2.0, .7)
for d, m in ((.6, 81), (1.0, 86), (1.4, 88), (1.8, 90), (2.6, 93)): spiel(e0 + d, m, .3, 1.6, 1.4, .4)
def saal(sek=2.3, vor=.025):
    n = int(sek * SR); t = np.arange(n) / SR
    ir = rng.standard_normal((n, 2)) * np.exp(-t * 6.91 / sek)[:, None]
    ir = tief(ir, 5200); ir[:int(vor * SR)] = 0; return ir / np.sqrt((ir ** 2).sum(0))
ir = saal()
nass = np.stack([fftconvolve(musik[:, c], ir[:, c])[:N] for c in (0, 1)], 1)
musik = musik * .8 + nass * .55
tor = np.ones(N); r_ = int(.03 * SR)
for a, b in ((FRAGE, FREI - .02), (hilfe, ping - .02)):
    a_, b_ = int(a * SR), int(b * SR); tor[a_:b_] = 0; tor[a_ - r_:a_] = np.linspace(1, 0, r_); tor[b_:b_ + r_] = np.linspace(0, 1, r_)
musik *= tor[:, None]
for sp in (spaet, spaet2): musik += sp * .8 + np.stack([fftconvolve(sp[:, c], saal(1.4)[:, c])[:N] for c in (0, 1)], 1) * .45

exec(open(_os_arbeit.path.join(_os_arbeit.path.dirname(_os_arbeit.path.abspath(__file__)), 'ton5.py')).read().split('# Wischer')[0].split('# ---------- Effekte, bewusst nicht von der Stange ----------')[1]
     , {**globals(), 'klavier': lambda m, dauer=2.4, hart=1.0: klavier(m - 12, .4, dauer * .4, dauer * .6).mean(1), 'note': note}, globals())


# Nur Klänge, die etwas bedeuten: keine Wischer, kein Woosh, kein rückwärts gespieltes Klavier
for i, z in enumerate((13.2, 13.5, 14.6, 17.4, 21.75, 23.55, 25.0, 25.15, 36.0, 36.4, 37.9, 39.05, 60.3, 72.9)):
    lege(sfx, abbild(z), tasse(TASSE[i % 5]), .12, (i % 3 - 1) * .3)
for i in range(3): lege(sfx, abbild(59.4 + i * .2), tasse(TASSE[2 + i]), .12)
for z in (41.4, 52.15): lege(sfx, abbild(z), kalimba(81), .16); lege(sfx, abbild(z + .14), kalimba(86), .16)
for i, x in enumerate([190, 500, 810, 1120, 1430, 1740]): lege(sfx, abbild(68.3 + (6.2 * (x - 190) / 1550) * .9), kalimba([74, 76, 78, 81, 83, 86][i]), .15)
for g in range(4):
    for d, m in ((0, 62 + g * 2), (.12, 66 + g * 2)): lege(sfx, abbild(57.3 + g * .35 + d), kalimba(m, 1.0), .11)
senden = json.load(open(f'{ARBEIT}/film/tipp4.json'))[-1]['z'] + .3
for z in (senden - .1, 53.9): lege(sfx, abbild(z), holz(), .3)
for z in (35.2, 37.85, 39.05): lege(sfx, abbild(z), uhr(), .2)
rr = radio(2.9); rr *= np.clip((2.8 - np.arange(len(rr)) / SR) / .9, 0, 1); lege(sfx, abbild(13.0), rr, .1)
lege(sfx, abbild(15.75), kalimba(81, 1.2), .1)
lege(sfx, abbild(47.9), metall(), .2)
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



# Sturz: echter Ton aus dem Clip (Schritte, Stolpern), die Zeitlupe tief, Aufprall, Gehstock klappert
roh = lies(f'{ARBEIT}/v5/k4roh.wav'); roh = hoch(roh, 70)
teil1 = roh[int(2.9 * SR):int(3.85 * SR)]
teil2 = roh[int(3.85 * SR):int(4.35 * SR)]; teil2 = np.interp(np.arange(int(len(teil2) / .4)) * .4, np.arange(len(teil2)), teil2)
lege(sfx, STURZ, rampe(teil1, .05, .01), 1.4); lege(sfx, STURZ + .95, rampe(tief(teil2, 3000), .01, .05), 1.8)
lege(sfx, STURZ + 1.95, bumm(), .55); lege(sfx, STURZ + 1.97, holzfall(), .22, .25)
# 131 ms: Stoppuhr, zwei Klicks im Abstand von genau 131 ms
lege(sfx, FREI + .55, stoppuhr(), .35, .2)



# Echte Berührungen in der App: kurzes Holz-Tock (Zeiten aus der Aufnahme, umgerechnet auf das Tempo der Szene)
APP = {'n03-farben': ('farben', .3, 2.5), 'n04-einrichten': ('einrichten', .4, 1.35), 'n08-medizin': ('medizin', .9, 1.5), 'n11-alarm': ('alarm', 1.1, 1.4)}
for szene, (aufn, a0, tempo) in APP.items():
    for tp in json.load(open(f'{ARBEIT}/app/{aufn}.json'))['tipps']:
        lok = (tp - a0) / tempo
        if 0 <= lok < bilder(szene) / 30: lege(sfx, START[szene] + lok, holz(), .22, .2)
# Tippen von "Lotte": fünf leise Anschläge
for i in range(5): lege(sfx, START['n04-einrichten'] + (2.52 - .4) / 1.35 + i * .12 / 1.35, tasse(96 + i % 2), .05)
# Tippen von "Vitamin D" (110 ms je Zeichen in der Aufnahme)
for i in range(9): lege(sfx, START['n08-medizin'] + (4.48 - .9) / 1.5 + i * .11 / 1.5, tasse(96 + i % 2), .05)
# Modell-Karte: leises Holz beim Titel, ein Kalimba-Ton pro fertigem Balken (der letzte höher)
lege(sfx, START['n115-modell'] + .05, holz(), .2)
for z, m in ((1.35, 74), (1.6, 76), (2.55, 81)): lege(sfx, START['n115-modell'] + z, kalimba(m), .14)
# Annas Handy klingelt (Anrufbildschirm bis zum Annehmen)
lege(sfx, START['n11-alarm'] + .08, vibrieren(2.1, 51.15), .16)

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
# Kein Fernseh-Gemurmel mehr vor dem Sturz (wirkte wie störende Gespräche); der echte Ton des Sturzes bleibt
# lege(atmo, FRAGE, tv_stueck(3.0, FREI - FRAGE + .2), .07)
# Statt dessen nur leise Raumluft (keine Stimmen), damit die Stille nicht wie ein Tonausfall wirkt
raum = tief(tief(np.cumsum(rng.standard_normal(int((FREI - FRAGE + .4) * SR))) * .02, 500), 500)
raum = raum - np.convolve(raum, np.ones(4800) / 4800, 'same')
raum = raum / (np.abs(raum).max() + 1e-9)
lege(atmo, FRAGE, rampe(np.stack([raum, raum[::-1]], 1), .4, .3), .05)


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
# Sprecher immer gut verständlich: in jedem Satzfenster liegt die Musik mindestens 11 dB unter der Stimme
def rms_db(x): return 20 * np.log10(np.sqrt(np.mean(x ** 2)) + 1e-9)
plan = json.load(open(ZEITEN_DATEI))
fenster = sorted((v['start'], v['ende']) for v in plan.values())
for nm, bis, t0 in NAV:
    if t0 >= START['n02-reveal']: fenster.append((t0, t0 + bis))
fenster.sort(); zus = []
for a_, b_ in fenster:
    if zus and a_ - zus[-1][1] < 1.0: zus[-1][1] = max(zus[-1][1], b_)
    else: zus.append([a_, b_])
# Hülle der Sprecherstimme (nur Demo-Teil): schnell auf, langsam zu
sp_akt = (np.abs(spuren['stimme']).max(1) > .01).astype(float); sp_akt[:int(START['n02-reveal'] * SR)] = 0
sp_akt = np.convolve(sp_akt, np.ones(int(.03 * SR)) / int(.03 * SR), 'same')
vo_h = np.zeros(N); v_ = 0.0; a1, r1 = np.exp(-1 / (.04 * SR)), np.exp(-1 / (.3 * SR))
for i in range(0, N, 480):
    ziel = sp_akt[i:i + 480].max(); v_ = ziel + (v_ - ziel) * (a1 ** 480 if ziel > v_ else r1 ** 480); vo_h[i:i + 480] = v_
# Präsenzbereich der Musik (1,5 bis 4,5 kHz) unter der Stimme etwas leiser: Platz für die Konsonanten
mu = spuren['musik']; spuren['musik'] = mu - .45 * band(mu, 1500, 4500) * vo_h[:, None]
extra = np.ones(N)
for a_, b_ in zus:
    i, j = int(a_ * SR), int(b_ * SR); m_ = sp_akt[i:j] > .5
    if m_.sum() < SR * .3: continue
    r = rms_db(spuren['stimme'][i:j][m_]) - rms_db(spuren['musik'][i:j][m_])
    if r >= 10: continue
    g = 10 ** (-(10 - r) / 20); hin, weg = int(.12 * SR), int(.45 * SR)
    huelle2 = np.ones(N); huelle2[i:j] = g
    huelle2[max(0, i - hin):i] = np.linspace(1, g, i - max(0, i - hin))
    huelle2[j:j + weg] = np.linspace(g, 1, len(huelle2[j:j + weg]))
    extra = np.minimum(extra, huelle2)
    print('Sprecher-Fenster', round(a_, 2), round(b_, 2), 'Abstand vorher', round(r, 1), 'dB')
spuren['musik'] = spuren['musik'] * extra[:, None]
if _os.environ.get('STEMS'): np.savez(f'{ARBEIT}/v5/stems.npz', **{k: v[:int(DAUER * SR)].astype(np.float32) for k, v in spuren.items()})
mix = sum(spuren.values())
mix = mix[:int(DAUER * SR)]
# Ausblenden am Ende
n = int(1.2 * SR); mix[-n:] *= np.linspace(1, 0, n)[:, None] ** 1.5
mix = np.tanh(mix * 1.05) / np.tanh(1.05)


wavfile.write(TON_DATEI, SR, (mix / np.abs(mix).max() * .9 * 32767).astype(np.int16))
print('ok', round(len(mix) / SR, 2))
