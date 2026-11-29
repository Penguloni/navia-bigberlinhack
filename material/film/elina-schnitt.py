# Elinas Voice-Over: Aufnahmen schneiden, Pausen kürzen, wenn nötig leicht schneller, an die Szenen legen.
# Ergebnis: v01.wav ... v13.wav und plan-elina.json (Startzeit und Text je Zeile) für ton-v9.py (SPRECHER=elina)
import json, os, subprocess, tempfile
import numpy as np
from scipy.io import wavfile
from scipy.signal import butter, lfilter

ARBEIT = os.path.join(os.path.expanduser('~'), '.navia-film')
ROH = f'{ARBEIT}/v7/elina-roh'
ZIEL = f'{ARBEIT}/v7/elina'
os.makedirs(ZIEL, mode=0o700, exist_ok=True)
SR = 48000

# Zeile: (Datei, von, bis in der Aufnahme oder None = ganze Sprache, früheste Startzeit, spätestes Ende, Text wie gesprochen)
# Texte: abgetippt mit Gradium-Erkennung, Schreibfehler der Erkennung von Hand korrigiert
ZEILEN = [
    ('123', 1.10, 4.40, 24.75, 27.60, "It's not just another check-in call. Navia doesn't hang up."),
    ('123', 4.75, 8.45, 27.35, 31.00, "And it comes in six different colours, like Deep Sea or Midnight."),
    ('123', 8.85, 14.60, 30.90, 35.90, "It's easily set up in a minute, and you can name her after, for example, an old friend."),
    ('4', None, None, 35.60, 40.62, "No screen, no app. Ingrid just talks to Navia, even with the TV on."),
    ('5', None, None, 42.75, 47.60, "Anna sees how her mom is doing, but her words stay private."),
    ('6', None, None, 47.80, 52.40, "A message from Anna? Navia reads it out loud."),
    ('7', None, None, 52.60, 56.80, "At six, Navia reminds her of her pill."),
    ('8', None, None, 60.55, 64.30, "Still not taken by seven? Anna gets the text."),
    ('9', None, None, 65.00, 74.00, "And if she falls, Navia hears her call for help on the device itself, in a short time, and calls Anna right away."),
    ('10', None, None, 74.35, 79.95, "Trained with distil labs, it catches 96 percent. And when it's unsure, it asks first."),
    ('11', None, None, 80.05, 87.40, "We tested it with the TV on. Eight out of eight. And at full TV volume, ai-coustics catches three times more."),
    ('12', None, None, 87.50, 95.00, "We built this weekend with Gemini, Gradium, ai-coustics, Tavily, distil labs and Vonage."),
    ('13', None, None, 97.05, 103.50, "This is our Navia, so nobody has to feel alone anymore."),
]
MAX_TEMPO = 1.15     # schneller als das klingt gehetzt
PAUSE_MAX = 0.28     # längere Pausen innerhalb einer Zeile werden auf diese Länge gekürzt


def lies(p):
    sr, x = wavfile.read(p)
    x = x.astype(float) / 32768
    if x.ndim == 2: x = x.mean(1)
    if sr != SR: raise ValueError(f'{p}: {sr} Hz statt {SR}')
    return x


def hochpass(x, f=80):
    b, a = butter(2, f / (SR / 2), 'high')
    return lfilter(b, a, x)


def inseln(x, mindest=0.25):
    # Sprachstücke finden (20-ms-Fenster), kleine Knackser am Rand verwerfen
    h = int(.02 * SR)
    e = np.array([np.sqrt(np.mean(x[i:i + h] ** 2)) for i in range(0, len(x) - h, h)])
    db = 20 * np.log10(e + 1e-9)
    an = db > max(db.max() - 35, np.percentile(db, 20) + 8)
    stuecke, i = [], 0
    while i < len(an):
        if an[i]:
            j = i
            while j < len(an) and an[j]: j += 1
            stuecke.append([i * .02, j * .02]); i = j
        else: i += 1
    # Lücken unter 0,12 s schließen
    zus = []
    for a, b in stuecke:
        if zus and a - zus[-1][1] < .12: zus[-1][1] = b
        else: zus.append([a, b])
    while zus and zus[0][1] - zus[0][0] < mindest: zus.pop(0)
    while zus and zus[-1][1] - zus[-1][0] < mindest: zus.pop()
    return zus


def schneller(x, tempo):
    # Tonhöhe bleibt, nur das Sprechtempo steigt (ffmpeg atempo)
    with tempfile.TemporaryDirectory() as d:
        wavfile.write(f'{d}/a.wav', SR, (np.clip(x, -1, 1) * 32767).astype(np.int16))
        subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', f'{d}/a.wav', '-af', f'atempo={tempo:.4f}', f'{d}/b.wav'], check=True)
        return lies(f'{d}/b.wav')


plan, ende_vorher = [], 0.0
for nr, (datei, von, bis, frueh, spaet, text) in enumerate(ZEILEN, 1):
    pfad = f'{ROH}/roh-{datei}.wav'
    if not os.path.exists(pfad):
        print(f'{nr:2d} fehlt ({datei}), Zeile bleibt leer'); continue
    x = hochpass(lies(pfad))
    if von is not None: x = x[int(von * SR):int(bis * SR)]
    st = inseln(x)
    if not st: print(nr, 'keine Sprache gefunden'); continue
    # Nur Sprache, mit kleinem Rand; Pausen dazwischen kürzen
    teile = []
    for k, (a, b) in enumerate(st):
        a2 = max(0, a - (.06 if k == 0 else 0)); b2 = min(len(x) / SR, b + (.14 if k == len(st) - 1 else 0))
        teile.append(x[int(a2 * SR):int(b2 * SR)])
        if k + 1 < len(st):
            luecke = st[k + 1][0] - b
            teile.append(x[int(b * SR):int((b + min(luecke, PAUSE_MAX)) * SR)])
    y = np.concatenate(teile)
    start = max(frueh, ende_vorher + .25)
    platz = spaet - start
    tempo = min(MAX_TEMPO, max(1.0, len(y) / SR / platz))
    if tempo > 1.001: y = schneller(y, tempo)
    # weiche Ränder
    n1, n2 = int(.01 * SR), int(.05 * SR)
    y[:n1] *= np.linspace(0, 1, n1); y[-n2:] *= np.linspace(1, 0, n2)
    ende = start + len(y) / SR
    warnung = '  ZU LANG' if ende > spaet + .05 else ''
    print(f'{nr:2d} {start:6.2f} bis {ende:6.2f} (Platz bis {spaet:6.2f}) Tempo {tempo:.2f}{warnung}  {text[:50]}')
    wavfile.write(f'{ZIEL}/v{nr:02d}.wav', SR, (np.clip(y, -1, 1) * 32767).astype(np.int16))
    plan.append({'nr': nr, 'start': round(start, 3), 'ende': round(ende, 3), 'text': text})
    ende_vorher = ende
json.dump(plan, open(f'{ARBEIT}/v7/plan-elina.json', 'w'), indent=1)
print('Zeilen:', len(plan))
