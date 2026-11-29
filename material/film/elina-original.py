# Elinas Voice-Over so, wie sie es aufgenommen hat: kein Tempo, kein Filter, keine Klangänderung.
# Es wird nur geschnitten: Stille vor und nach jeder Zeile weg, und nur in den Zeilen 1 bis 4
# werden lange Pausen zwischen den Wörtern gekürzt (sonst spricht sie in Navias "Moment" hinein).
# Ergebnis: v7/elina-original/v01.wav ... v13.wav und plan-elina.json für ton-v10.py und untertitel-elina.py
import json, os
import numpy as np
from scipy.io import wavfile

HIER = os.path.dirname(os.path.abspath(__file__))
vorlage = open(os.path.join(HIER, 'elina-schnitt.py')).read().split('plan, ende_vorher')[0]
exec(vorlage)   # ZEILEN, lies, inseln, ROH, SR, ARBEIT aus dem Schnitt-Skript

ZIEL = f'{ARBEIT}/v7/elina-original'
# Aufnahmen direkt aus den Original-m4a, je der klarere der zwei Handy-Kanäle (beim Mischen auf Mono löschen sich die Höhen aus)
ROH = f'{ARBEIT}/v7/elina-roh-kanal'
# Zeile 11 ganz, wie Elina sie gesprochen hat (auf Leans Wunsch, 29.11. 13:09): mit dem Satz über ai-coustics.
# Die Zahl stimmt mit unserem Lärmtest überein: bei TV so laut wie ihre Stimme 1 von 8 ohne, 3 von 8 mit ai-coustics.
ZEILEN[10] = ('11', None, None, ZEILEN[10][3], ZEILEN[10][4], "We tested it with the TV on. Eight out of eight. And at full TV volume, ai-coustics catches three times more.")
os.makedirs(ZIEL, mode=0o700, exist_ok=True)
# Pausen zwischen Wörtern kürzen: Zeile -> längste Pause in Sekunden.
# 1 bis 4: sonst spricht sie in Navias "Moment" hinein. 9 bis 11: damit Zeile 11 (mit dem Satz über ai-coustics)
# noch auf der Lärmtest-Grafik endet und nicht in die nächste Szene läuft.
PAUSE = {1: .2, 2: .2, 3: .2, 4: .2, 9: .25, 10: .2, 11: .2}
ENG = set(PAUSE)
NAVIA = [(40.67, 42.62), (56.90, 60.50)]   # Navia spricht selbst: hier darf Elina nicht reden

SCHNITT = float(os.environ.get('SCHNITT', '1.0'))   # Sekunden, die im echten Teil herausgeschnitten sind
ZEILEN = [(d, v, b, f - SCHNITT, s - SCHNITT, t) for d, v, b, f, s, t in ZEILEN]
NAVIA = [(a - SCHNITT, b - SCHNITT) for a, b in NAVIA]

# Szenenanfänge aus den fertigen Szenendateien (wie im Ton-Skript), damit die Zeilen an der richtigen Grafik hängen
import subprocess
REIHE = ['l-echt', 'n02-reveal', 'n03-farben', 'n04-einrichten', 'n05-sprechen', 'n06-blick', 'n07-nachricht', 'n08-medizin', 'n09-pille',
         'n10-notfall', 'n11-alarm', 'n115-modell', 'n12-test', 'n13-technik', 'n14-outro', 'n15-ende']
def bilder(n):
    out = subprocess.run(['ffprobe', '-v', 'error', '-select_streams', 'v', '-count_packets', '-show_entries', 'stream=nb_read_packets',
                          '-of', 'csv=p=0', f'{ARBEIT}/v5/szenen/{n}.mp4'], capture_output=True, text=True).stdout
    return int(out.strip().split(',')[0])
SZENE, _t = {}, 0.0
for _n in REIHE: SZENE[_n] = _t; _t += bilder(_n) / 30
# Zeile 10 beginnt kurz vor der Modell-Grafik, Zeile 11 genau mit der Lärmtest-Grafik, Zeile 13 wie bisher 2,05 s nach Beginn des Outros
FRUEH = {10: SZENE['n115-modell'] - .85, 11: SZENE['n12-test'], 13: SZENE['n14-outro'] + 2.05}
ZEILEN = [(d, v, b, FRUEH.get(i + 1, f), s, t) for i, (d, v, b, f, s, t) in enumerate(ZEILEN)]

plan, ende_vorher = [], 0.0
for nr, (datei, von, bis, frueh, spaet, text) in enumerate(ZEILEN, 1):
    x = lies(f'{ROH}/roh-{datei}.wav')
    if von is not None: x = x[int(von * SR):int(bis * SR)]
    st = inseln(x)
    if nr in ENG:
        teile = []
        for k, (a, b) in enumerate(st):
            a2 = max(0, a - (.06 if k == 0 else 0)); b2 = min(len(x) / SR, b + (.12 if k == len(st) - 1 else 0))
            teile.append(x[int(a2 * SR):int(b2 * SR)])
            if k + 1 < len(st): teile.append(x[int(b * SR):int((b + min(st[k + 1][0] - b, PAUSE[nr])) * SR)])
        y = np.concatenate(teile)
    else:
        a, b = max(0, st[0][0] - .06), min(len(x) / SR, st[-1][1] + .14)
        y = x[int(a * SR):int(b * SR)].copy()
    luecke = .1 if nr in ENG else .25
    start = max(frueh, ende_vorher + luecke)
    ende = start + len(y) / SR
    # nur ganz weiche Ränder gegen Knackser
    n1, n2 = int(.01 * SR), int(.04 * SR)
    y[:n1] *= np.linspace(0, 1, n1); y[-n2:] *= np.linspace(1, 0, n2)
    konflikt = [f'{a}-{b}' for a, b in NAVIA if start < b and ende > a]
    print(f'{nr:2d} {start:6.2f} bis {ende:6.2f} (geplant bis {spaet:6.2f})' + ('  KONFLIKT mit Navia ' + ','.join(konflikt) if konflikt else ''))
    wavfile.write(f'{ZIEL}/v{nr:02d}.wav', SR, (np.clip(y, -1, 1) * 32767).astype(np.int16))
    plan.append({'nr': nr, 'start': round(start, 3), 'ende': round(ende, 3), 'text': text})
    ende_vorher = ende
json.dump(plan, open(f'{ARBEIT}/v7/plan-elina.json', 'w'), indent=1)
print('Zeilen:', len(plan))
