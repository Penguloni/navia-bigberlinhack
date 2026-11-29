# Sprechhilfe für Elinas Voice-Over: Video ohne Sprecher, der neue Text läuft als Karaoke im Bild mit.
# Elina schaut das Video mit Kopfhörern und spricht jede Zeile, sobald die Wörter hell werden.
import json

# Neuer Sprechertext (Englisch, für die Jury). Startzeit in Sekunden im fertigen Film.
import os as _os_arbeit
# Privater Arbeitsordner im eigenen Home (nicht das gemeinsame /tmp, in das andere Nutzer schreiben könnten)
ARBEIT = _os_arbeit.path.join(_os_arbeit.path.expanduser('~'), '.navia-film')
_os_arbeit.makedirs(ARBEIT, mode=0o700, exist_ok=True)
TEXT = [
    (24.70, "Not another check-in call. Navia doesn't hang up."),
    (27.53, "Six colours, knitted to feel at home in any living room."),
    (31.02, "Set up in a minute, and named after one of Ingrid's old friends."),
    (35.57, "No screen, no app. Ingrid just presses and talks, and even with the TV on, Navia hears her."),
    (42.92, "Anna sees how her mum is doing at a glance. Her words stay private."),
    (47.87, "A message from Anna? Navia reads it out loud."),
    (52.60, "At six, Navia reminds her of her pill."),
    (60.50, "Still not taken by seven? Anna gets a text."),
    (65.03, "And if she falls, Navia hears her call for help on the device itself, in 131=a_hundred_and_thirty-one milliseconds, and calls Anna right away."),
    (74.60, "Trained with distil labs, it catches 96=ninety-six percent. And when it's unsure, it asks first."),
    (80.00, "We tested it with the TV on. 8=Eight out of 8=eight. And at full TV volume, ai-coustics catches three times more."),
    (87.40, "Built this weekend with Gemini, Gradium, ai-coustics, Tavily, distil labs and Vonage."),
    (97.05, "This is Navia. So nobody has to feel alone anymore."),
]
TEMPO = 3.0   # Wörter pro Sekunde, ruhig aber wach

def gewicht(w):
    # Sprechdauer grob nach Buchstaben, kleine Grundzeit pro Wort
    return len(w.replace('_', ' ').replace('-', '')) + 1.6

def ass_zeit(t):
    t = max(0, t); h = int(t // 3600); m = int(t % 3600 // 60); s = t % 60
    return f'{h}:{m:02d}:{s:05.2f}'

kopf = """[Script Info]
ScriptType: v4.00+
PlayResX: 1920
PlayResY: 1080
WrapStyle: 0
ScaledBorderAndShadow: yes

[V4+ Styles]
Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding
Style: Zeile,Navia Neu,52,&H00FFFFFF,&H00808080,&H50101010,&H50101010,-1,0,0,0,100,100,0,0,3,14,0,2,160,160,46,1
Style: Info,Navia Neu,34,&H00FFFFFF,&H00FFFFFF,&H50101010,&H50101010,-1,0,0,0,100,100,0,0,3,12,0,8,120,120,40,1

[Events]
Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text
"""
zeilen, plan, ende_vorher = [], [], 0.0
for nr, (start, text) in enumerate(TEXT, 1):
    woerter = text.split()
    gesprochen = [w.split('=')[-1] for w in woerter]
    anzahl = sum(len(w.split('_')) for w in gesprochen)
    start = max(start, ende_vorher + .35)          # nie in die vorige Zeile hinein
    dauer = anzahl / TEMPO; ende = start + dauer; ende_vorher = ende
    plan.append({'nr': nr, 'start': round(start, 2), 'ende': round(ende, 2), 'text': text.replace('_', ' ')})
    g = [gewicht(w) for w in gesprochen]; summe = sum(g)
    vorlauf = 1.0                                   # Text steht 1 Sekunde vorher gedimmt da
    teile = [f'{{\\k{round(vorlauf * 100)}}}']
    for w, gi in zip(woerter, g):
        teile.append(f'{{\\k{round(dauer * gi / summe * 100)}}}{w.split("=")[0]} ')
    zeilen.append(f'Dialogue: 0,{ass_zeit(start - vorlauf)},{ass_zeit(ende + .5)},Zeile,,0,0,0,,{{\\fad(120,150)}}{nr}  ' + ''.join(teile).rstrip())
    print(nr, ass_zeit(start), ass_zeit(ende), text)
zeilen.append(f'Dialogue: 0,{ass_zeit(.3)},{ass_zeit(22.0)},Info,,0,0,0,,{{\\fad(200,300)}}Sprechhilfe für Elina: Kopfhörer auf, Sprachmemo starten, Video starten.\\NSprich jede Zeile, sobald die Wörter hell werden. Ab 0:24 geht es los.')
open(f'{ARBEIT}/v7/sprechhilfe.ass', 'w').write(kopf + '\n'.join(zeilen) + '\n')
json.dump(plan, open(f'{ARBEIT}/v7/plan-elina.json', 'w'), indent=1)
