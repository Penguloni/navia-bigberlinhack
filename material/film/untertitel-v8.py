# Untertitel für den Sprecher (ASS, Karaoke wie im echten Teil: gesprochene Wörter hell, kommende gedimmt)
# Zeiten kommen aus vo-zeiten.json (Beginn, Ende und Atempausen jeder Zeile, gemessen im fertigen Ton)
import json

import os as _os_arbeit
# Privater Arbeitsordner im eigenen Home (nicht das gemeinsame /tmp, in das andere Nutzer schreiben könnten)
ARBEIT = _os_arbeit.path.join(_os_arbeit.path.expanduser('~'), '.navia-film')
_os_arbeit.makedirs(ARBEIT, mode=0o700, exist_ok=True)
ZEITEN = {int(k): v for k, v in json.load(open(f'{ARBEIT}/v5/vo-zeiten.json')).items()}

# Zeilen: "|" = Atempause (muss zur gemessenen Pause passen), "/" = neuer Untertitel-Block.
# Wort "131=a hundred and thirty-one" heißt: angezeigt wird 131, gesprochen (Gewicht) der lange Text.
# v01 und v11 bekommen keine Untertitel: dort steht der Text schon groß im Bild.
ZEILEN = {
    2: "It comes in six colours, / knitted for the living room.",
    3: "Anna sets it up in a minute, | and can even name it after / one of Ingrid's old friends.",
    4: "Ingrid just presses / the button and talks, | and even with the TV on, | Navia listens for her voice.",
    5: "Anna sees how her mum / is doing at a glance, | without ever reading / a single conversation.",
    6: "She sends a message, | and Navia reads it out loud.",
    7: "At six, / Navia reminds her of her pill.",
    8: "If she still hasn't / taken it by seven, | Anna gets a text.",
    9: "And if she falls, | Navia recognises her call / for help right on the device, | in 131=a_hundred_and_thirty-one milliseconds, | and calls Anna straight away.",
    10: "We tested it with / the TV running, | and=and Navia caught / 8=eight out of 8=eight emergencies.",
    12: "This is Navia, / so nobody has to / feel alone anymore.",
}

# Vollständiges Sprecherskript (Gradium, Stimme Garrett); v01 und v11 laufen ohne Untertitel
SKRIPT = {
    1: "Not another check-in call. Navia doesn't hang up.",
    2: "It comes in six colours, knitted for the living room.",
    3: "Anna sets it up in a minute, and can even name it after one of Ingrid's old friends.",
    4: "Ingrid just presses the button and talks, and even with the TV on, Navia listens for her voice.",
    5: "Anna sees how her mum is doing at a glance, without ever reading a single conversation.",
    6: "She sends a message, and Navia reads it out loud.",
    7: "At six, Navia reminds her of her pill.",
    8: "If she still hasn't taken it by seven, Anna gets a text.",
    9: "And if she falls, Navia recognises her call for help right on the device, in a hundred and thirty-one milliseconds, and calls Anna straight away.",
    10: "We tested it with the TV running, and Navia caught eight out of eight emergencies.",
    11: "Built this weekend with Gemini, Gradium, ai-coustics, Tavily, distil labs and Vonage.",
    12: "This is Navia, so nobody has to feel alone anymore.",
}

# Szenenstart (für die Position): links steht das Handy -> Text rechts, und umgekehrt
import subprocess
REIHE = ['l-echt', 'n02-reveal', 'n03-farben', 'n04-einrichten', 'n05-sprechen', 'n06-blick', 'n07-nachricht', 'n08-medizin', 'n09-pille',
         'n10-notfall', 'n11-alarm', 'n115-modell', 'n12-test', 'n13-technik', 'n14-outro', 'n15-ende']
def bilder(n):
    out = subprocess.run(['ffprobe', '-v', 'error', '-select_streams', 'v', '-count_packets', '-show_entries', 'stream=nb_read_packets',
                          '-of', 'csv=p=0', f'{ARBEIT}/v5/szenen/{n}.mp4'], capture_output=True, text=True).stdout
    return int(out.strip().split(',')[0])
START, _t = {}, 0.0
for _n in REIHE: START[_n] = _t; _t += bilder(_n) / 30
START.pop('l-echt'); START.pop('n02-reveal')
# (x-Mitte, Stil) je Szene; Stil "Hell" auf Braun, "Dunkel" auf Creme und Salbei
ORT = {'n03-farben': (1350, 'Hell'), 'n04-einrichten': (560, 'Hell'), 'n05-sprechen': (960, 'Hell'), 'n06-blick': (1340, 'Hell'),
       'n07-nachricht': (960, 'Dunkel'), 'n08-medizin': (555, 'Hell'), 'n09-pille': (960, 'Dunkel'), 'n10-notfall': (960, 'Hell'),
       'n11-alarm': (1360, 'Hell'), 'n115-modell': (960, 'Dunkel'), 'n12-test': (960, 'Dunkel'), 'n13-technik': (960, 'Hell'), 'n14-outro': (960, 'Hell')}
# Ausnahme: ab "in 131 milliseconds" steht der Text rechts, damit er beim Schnitt auf Annas Handy nicht springt
SONDER = {(9, 3): 1360, (9, 4): 1360}
AUSLASSEN = {(10, 0), (10, 1)}
VERSTECKT = {10: ('and',)}

def szene_bei(t):
    name = None
    for n, s in sorted(START.items(), key=lambda x: x[1]):
        if t >= s - .01: name = n
    return name

def ass_zeit(t):
    t = max(0, t); h = int(t // 3600); m = int(t % 3600 // 60); s = t % 60
    return f'{h}:{m:02d}:{s:05.2f}'

def gewicht(w):
    # Sprechdauer grob nach Buchstaben, kleine Grundzeit pro Wort
    return len(w.replace('_', ' ').replace('-', '')) + 1.6

kopf = """[Script Info]
ScriptType: v4.00+
PlayResX: 1920
PlayResY: 1080
WrapStyle: 2
ScaledBorderAndShadow: yes

[V4+ Styles]
Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding
Style: Hell,Navia Neu,58,&H00EFF6FB,&H9CEFF6FB,&H00000000,&H00000000,-1,0,0,0,100,100,0,0,1,0,0,2,40,40,52,1
Style: Dunkel,Navia Neu,58,&H00061631,&H9C061631,&H00000000,&H00000000,-1,0,0,0,100,100,0,0,1,0,0,2,40,40,52,1

[Events]
Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text
"""
zeilen_out = []
for n, text in ZEILEN.items():
    z = ZEITEN[n]; pausen = z['pausen']
    abschnitte = [a.strip() for a in text.split('|')]
    if len(abschnitte) != len(pausen) + 1:
        raise ValueError(f'Zeile {n}: {len(abschnitte)} Abschnitte, aber {len(pausen)} Pausen gemessen')
    grenzen = [z['start']] + [x for p in pausen for x in p] + [z['ende']]
    bloecke = []   # Liste von Blöcken, jeder Block = Liste (anzeige, start, ende)
    for i, ab in enumerate(abschnitte):
        a, b = grenzen[2 * i], grenzen[2 * i + 1]
        teile = [[w for w in blk.split()] for blk in ab.split('/')]
        woerter = [w for blk in teile for w in blk]
        g = [gewicht(w.split('=')[-1]) for w in woerter]; summe = sum(g); t = a; zeiten = []
        for gi in g: zeiten.append((t, t + (b - a) * gi / summe)); t += (b - a) * gi / summe
        k = 0
        for blk in teile:
            bloecke.append([(w.split('=')[0], *zeiten[k + j]) for j, w in enumerate(blk)]); k += len(blk)
    for bi, blk in enumerate(bloecke):
        anfang = blk[0][1] - .08
        if bi + 1 < len(bloecke):
            naechster = bloecke[bi + 1][0][1] - .08
            ende = naechster - .02 if naechster - blk[-1][2] < .7 else blk[-1][2] + .35
        else:
            ende = blk[-1][2] + .4
        szene = szene_bei(blk[0][1]); x, stil = ORT[szene]; x = SONDER.get((n, bi), x)
        # Nie in eine Szene mit anderem Hintergrund oder anderer Position hinein stehen bleiben
        folgende = sorted((st, nm) for nm, st in START.items() if st > blk[0][1] + .01)
        if folgende and ende > folgende[0][0]:
            nx, nstil = ORT.get(folgende[0][1], (None, None))
            if (nx, nstil) != (x, stil): ende = min(ende, folgende[0][0] - .02)
        if (n, bi) in AUSLASSEN: continue
        blk = [w for w in blk if w[0] not in VERSTECKT.get(n, ())]
        # Karaoke: erst unsichtbare Vorlaufsilbe, dann jedes Wort ab seinem Startzeitpunkt hell
        rel = [round((w[1] - anfang) * 100) for w in blk]
        teile = [f'{{\\k{rel[0]}}}']
        for j, w in enumerate(blk):
            dauer = (rel[j + 1] - rel[j]) if j + 1 < len(blk) else max(10, round((w[2] - anfang) * 100) - rel[j])
            teile.append(f'{{\\k{dauer}}}{w[0]}' + (' ' if j + 1 < len(blk) else ''))
        effekt = f'{{\\pos({x},1028)\\fad(70,90)\\fscx94\\fscy94\\t(0,110,\\fscx100\\fscy100)}}'
        zeilen_out.append(f'Dialogue: 0,{ass_zeit(anfang)},{ass_zeit(ende)},{stil},,0,0,0,,{effekt}{"".join(teile)}')
        print(n, bi, ass_zeit(anfang), ass_zeit(ende), szene, x, ' '.join(w[0] for w in blk))

open(f'{ARBEIT}/v5/untertitel-v8.ass', 'w').write(kopf + '\n'.join(zeilen_out) + '\n')
