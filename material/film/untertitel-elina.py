# Untertitel für Elinas Voice-Over (Karaoke wie im echten Teil: gesprochene Wörter hell, kommende gedimmt).
# Zeiten: Beginn, Ende und Atempausen jeder Zeile, gemessen im fertigen Ton (vo-zeiten-elina.json aus ton-v9.py).
# Stil, Positionen je Szene und Hilfsfunktionen kommen aus untertitel-v8.py (gleiche Optik wie bisher).
import json, os
ARBEIT = os.path.join(os.path.expanduser('~'), '.navia-film')
HIER = os.path.dirname(os.path.abspath(__file__))

# Gemeinsame Teile aus untertitel-v8.py übernehmen (alles vor dem eigentlichen Schreiben)
quelle = open(os.path.join(HIER, 'untertitel-v8.py')).read().split('zeilen_out = []')[0]
exec(quelle)

ZEITEN = {int(k): v for k, v in json.load(open(f'{ARBEIT}/v7/vo-zeiten-elina.json')).items()}
TEXTE = {z['nr']: z['text'] for z in json.load(open(f'{ARBEIT}/v7/plan-elina.json'))}
OHNE = {1, 11, 12}                  # Text oder Diagramm steht dort schon groß im Bild
OHNE_ANFANG = {11: "We tested it with the TV on."}   # Überschrift im Bild, Rest als Untertitel
MAX_WOERTER = 7


KLEIN = {'on', 'at', 'for', 'with', 'in', 'of', 'to', 'the', 'a', 'an', 'and', 'her', 'it', 'by'}


def bloecke_aus(woerter):
    # In Blöcke von höchstens 7 Wörtern teilen, bevorzugt an Satzzeichen; nie mit "on", "the" ... enden
    out, akt = [], []
    for w in woerter:
        akt.append(w)
        wort = w[0] if isinstance(w, tuple) else w
        if wort[-1] in '.,?!' and len(akt) >= 3:
            out.append(akt); akt = []
        elif len(akt) >= MAX_WOERTER:
            rest = []
            while len(akt) > 3 and (akt[-1][0] if isinstance(akt[-1], tuple) else akt[-1]).lower().strip('.,?!') in KLEIN:
                rest.insert(0, akt.pop())
            out.append(akt); akt = rest
    if akt:
        if out and len(akt) <= 2: out[-1] += akt
        else: out.append(akt)
    return out


zeilen_out = []
for n, text in TEXTE.items():
    if n in OHNE or n not in ZEITEN: continue
    z = ZEITEN[n]
    # Sprechzeit ohne Pausen: Wörter nach Gewicht darauf verteilen
    stuecke, t = [], z['start']
    for a, b in z['pausen']:
        stuecke.append((t, a)); t = b
    stuecke.append((t, z['ende']))
    gesamt = sum(b - a for a, b in stuecke)
    def zeit_bei(anteil):
        rest = anteil * gesamt
        for a, b in stuecke:
            if rest <= b - a: return a + rest
            rest -= b - a
        return stuecke[-1][1]
    alle = text.split(); g = [gewicht(w) for w in alle]; summe = sum(g)
    zeiten, kum = [], 0.0
    for gi in g:
        zeiten.append((zeit_bei(kum / summe), zeit_bei((kum + gi) / summe))); kum += gi
    mit_zeit = [(w, *zeiten[j]) for j, w in enumerate(alle)]
    if n in OHNE_ANFANG: mit_zeit = mit_zeit[len(OHNE_ANFANG[n].split()):]
    bl = bloecke_aus(mit_zeit)
    for bi, blk in enumerate(bl):
        anfang = blk[0][1] - .08
        ende = (bl[bi + 1][0][1] - .1) if bi + 1 < len(bl) else blk[-1][2] + .4
        szene = szene_bei(blk[0][1])
        if szene not in ORT: continue
        x, stil = ORT[szene]; x = SONDER.get((n, bi), x)
        folgende = sorted((st, nm) for nm, st in START.items() if st > blk[0][1] + .01)
        if folgende and ende > folgende[0][0]:
            nx, nstil = ORT.get(folgende[0][1], (None, None))
            if (nx, nstil) != (x, stil): ende = min(ende, folgende[0][0] - .02)
        rel = [round((w[1] - anfang) * 100) for w in blk]
        teile = [f'{{\\k{rel[0]}}}']
        for j, w in enumerate(blk):
            dauer = (rel[j + 1] - rel[j]) if j + 1 < len(blk) else max(10, round((w[2] - anfang) * 100) - rel[j])
            teile.append(f'{{\\k{dauer}}}{w[0]}' + (' ' if j + 1 < len(blk) else ''))
        effekt = f'{{\\pos({x},1028)\\fad(70,90)\\fscx94\\fscy94\\t(0,110,\\fscx100\\fscy100)}}'
        zeilen_out.append(f'Dialogue: 0,{ass_zeit(anfang)},{ass_zeit(ende)},{stil},,0,0,0,,{effekt}{"".join(teile)}')
        print(n, bi, ass_zeit(anfang), ass_zeit(ende), szene, ' '.join(w[0] for w in blk))

open(f'{ARBEIT}/v7/untertitel-elina.ass', 'w').write(kopf + '\n'.join(zeilen_out) + '\n')
