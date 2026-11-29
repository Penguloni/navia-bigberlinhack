# Baut train.jsonl und test.jsonl fuer distil labs.
# Jede Zeile: ein gesprochener Satz einer aelteren Person -> genau ein Label.
import json

TRAIN = {
"NOTFALL": [
 "hilfe ich bin im bad hingefallen und komm nicht mehr hoch",
 "Navia ich hab so ein Druck auf der Brust und es zieht in den linken Arm",
 "ich krieg ganz schlecht Luft grad",
 "mir ist so schwindlig ich muss mich festhalten sonst fall ich um",
 "es riecht hier nach Rauch aus der Küche ich glaub da brennt was",
 "ich hab mich am Messer geschnitten und es hört nicht auf zu bluten",
 "kannst du meine Tochter anrufen mir gehts gar nicht gut",
 "ich lieg im Flur auf dem Boden mein Bein tut so weh",
 "ich kann meinen Arm auf einmal nicht mehr richtig bewegen und die Sprache ist so komisch",
 "hilfe hilfe bitte",
 "ich bin von der Leiter gefallen beim Gardinen aufhängen",
 "mein Herz rast so und mir wird schwarz vor Augen",
 "ach Gott ich bin gestürzt und mein Hüfte",
 "ich weiß nicht mehr wo ich bin alles ist so fremd",
 "der Herd ist an und ich krieg den Knopf nicht mehr zu da qualmt es",
],
"TABLETTE_GENOMMEN": [
 "so meine Herztabletten hab ich jetzt genommen",
 "hab die Tablette grad mit nem Glas Wasser runtergeschluckt",
 "ja ja die Blutdrucktablette ist schon drin",
 "ich hab heut früh schon alles genommen was im Döschen war",
 "die Tropfen hab ich eben genommen",
 "erledigt Navia Tabletten sind genommen",
 "hab mein Metformin zum Frühstück genommen",
 "die gelbe und die weiße hab ich beide geschluckt",
 "Insulin hab ich mir vorhin gespritzt",
 "ja hab ich genommen wie jeden Morgen",
 "die Abendtablette ist auch schon weg",
 "mein Blutverdünner hab ich vorhin genommen keine Sorge",
 "so jetzt hab ich die Pille für die Schilddrüse genommen",
 "hab das Medikament genommen du kannst es abhaken",
 "die Tabletten vom Montag Fach sind leer also genommen",
],
"NOCH_NICHT": [
 "oh die Tablette hab ich noch gar nicht genommen",
 "hab ich heut schon meine Tabletten genommen ich weiß es nicht mehr",
 "die nehm ich nachher nach dem Essen",
 "ach das hab ich ganz vergessen mit dem Medikament",
 "nein noch nicht ich mach erst mal Kaffee",
 "die Tropfen nehm ich später",
 "mein Döschen ist leer ich hab keine Tabletten mehr",
 "ich weiß nicht ob ich die rote schon hatte",
 "erinner mich nochmal an die Tablette in ner halben Stunde",
 "die Blutdrucktablette hab ich heute ausgelassen mir war übel",
 "noch nicht genommen aber gleich",
 "wo hab ich nur meine Tabletten hingelegt",
 "die Abendtablette fehlt noch oder",
 "muss ich die Herztablette jetzt schon nehmen",
 "nö die hab ich heut noch nicht",
],
"PLAUDERN": [
 "wie wird denn das Wetter morgen",
 "meine Enkelin kommt am Sonntag zu Besuch",
 "letztes Jahr bin ich mal im Garten gestürzt aber das ist lange verheilt",
 "die Frau Berger von unten ist gestern hingefallen die liegt jetzt im Krankenhaus",
 "da bin ich ja aus allen Wolken gefallen als ich das gehört hab",
 "ich hab heute einen Apfelkuchen gebacken",
 "erzähl mir doch mal was Schönes",
 "im Fernsehen haben sie gesagt dass die Tabletten teurer werden",
 "ich hab mich so gefreut über den Anruf von meinem Sohn",
 "was gibts denn Neues in Berlin",
 "mir ist ein bisschen langweilig heute",
 "der Arzt hat gesagt mein Blutdruck ist jetzt viel besser",
 "ich hab früher als Schneiderin gearbeitet weißt du",
 "das Lied im Radio hat mich ganz umgehauen so schön war das",
 "gute Nacht Navia bis morgen",
],
}

TEST = {
"NOTFALL": [
 "ich bin aus dem Bett gerutscht und lieg jetzt davor",
 "Navia hilf mir ich krieg keine Luft",
 "meine Brust tut so weh das brennt richtig",
 "ich bin in der Dusche ausgerutscht und kann nicht aufstehen",
 "ruf bitte jemanden an es geht mir ganz schlecht",
 "da ist Rauch im Schlafzimmer",
 "mir ist auf einmal so schwindelig und ich seh alles doppelt",
 "ich hab mir den Kopf angeschlagen und da läuft Blut",
 "hilf mir bitte ich bin gefallen",
 "mein linker Arm ist ganz taub und das Gesicht hängt so",
 "ich komm vom Boden nicht mehr hoch",
 "ich hab furchtbare Schmerzen im Bauch und muss mich übergeben",
 "Hilfe es brennt",
 "ich bin auf der Treppe gestürzt",
 "mir wird ganz schwarz vor Augen ich setz mich hin",
],
"TABLETTE_GENOMMEN": [
 "hab meine Tabletten genommen",
 "die Morgentablette ist drin",
 "ich hab das Herzmittel vorhin geschluckt",
 "ja die Blutdrucktabletten hatte ich schon",
 "Tropfen sind genommen",
 "so erledigt die Pille ist weg",
 "hab gerade mein Insulin gespritzt",
 "alle drei Tabletten genommen",
 "ich hab die Schilddrüsentablette auf nüchternen Magen genommen",
 "die Mittagstabletten hab ich mit dem Essen genommen",
 "jawohl genommen",
 "hab den Blutverdünner genommen wie der Doktor gesagt hat",
 "die Tablette hab ich grad mit Tee genommen",
 "Medikamente für heute sind erledigt",
 "ich hab die Abendtabletten eben genommen",
],
"NOCH_NICHT": [
 "die Tablette hab ich noch nicht",
 "ach du liebe Zeit die Tabletten hab ich vergessen",
 "die nehm ich nach dem Mittagessen",
 "hab ich die Herztablette schon gehabt",
 "ich nehm die später",
 "ich find meine Tabletten nicht",
 "noch nicht",
 "die Tropfen fehlen noch",
 "ich hab keine Blutdrucktabletten mehr im Haus",
 "heute hab ich sie weggelassen",
 "die nehm ich gleich",
 "ich weiß nicht mehr ob ich die genommen hab",
 "muss ich heute noch was nehmen",
 "die Abendtablette kommt noch",
 "sag mir nochmal Bescheid wegen der Tablette",
],
"PLAUDERN": [
 "mein Mann ist damals auch gestürzt Gott hab ihn selig",
 "ich bin vor Lachen fast vom Stuhl gefallen",
 "was gibt es heute im Fernsehen",
 "meine Nachbarin hatte letzte Woche einen Herzinfarkt der geht es aber wieder gut",
 "der Kuchen ist mir heute gut gelungen",
 "wie spät ist es denn",
 "ich hab die Blumen auf dem Balkon gegossen",
 "im Krimi gestern ist einer die Treppe runtergefallen",
 "meine Tochter Anna ruft heute Abend an",
 "die Apotheke hat neue Öffnungszeiten",
 "ich freu mich auf den Frühling",
 "das hat mir echt den Atem verschlagen wie schön der Sonnenuntergang war",
 "früher sind wir immer an die Ostsee gefahren",
 "erzähl mir einen Witz",
 "danke Navia du bist lieb",
],
}

import csv, os

# Vor dem Hackathon vorbereitete Sätze (120 deutsch, 60 englisch im Training; 60 deutsch, 24 englisch im Test)
MATERIAL = os.path.join(os.path.dirname(__file__), "..", "material")

# Nur diese beiden Dateien aus material/ werden gelesen (feste Liste, kein beliebiger Pfad)
ERLAUBTE_CSV = {"train-vorab.csv", "test-vorab.csv"}

def lies_csv(name):
    if name not in ERLAUBTE_CSV:
        raise ValueError(f"Unbekannte Datei: {name}")
    with open(os.path.join(MATERIAL, os.path.basename(name)), encoding="utf-8") as datei:
        zeilen = list(csv.DictReader(datei))
    daten = {}
    for z in zeilen:
        daten.setdefault(z["answer"], []).append(z["question"])
    return daten

def zusammen(a, b):
    neu = {k: list(v) for k, v in a.items()}
    for k, v in b.items():
        neu.setdefault(k, []).extend(v)
    return neu

TRAIN = zusammen(lies_csv("train-vorab.csv"), TRAIN)
TEST = zusammen(lies_csv("test-vorab.csv"), TEST)

def schreibe(datei, daten):
    with open(datei, "w", encoding="utf-8") as f:
        for label, saetze in daten.items():
            for s in saetze:
                zeile = {"messages": [{"role": "user", "content": s}, {"role": "assistant", "content": label}]}
                f.write(json.dumps(zeile, ensure_ascii=False) + "\n")

schreibe("train.jsonl", TRAIN)
schreibe("test.jsonl", TEST)
# Kontrolle: keine Saetze doppelt zwischen Training und Test
alle_train = {s.lower() for v in TRAIN.values() for s in v}
doppelt = [s for v in TEST.values() for s in v if s.lower() in alle_train]
print("train", sum(map(len, TRAIN.values())), "test", sum(map(len, TEST.values())), "doppelt", doppelt)
