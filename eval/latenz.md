# Reaktionszeit und Ausreden-Lassen

Gemessen am 28.11.2026 zwischen 17:55 und 18:15 auf dem Pitch-Laptop, echte Dienste (Gradium, Gemini), Sprache: Englisch.
Testsprache kam aus Gradiums eigener Stimme (in 16 kHz umgerechnet) und wurde in Echtzeit an die Live-Erkennung geschickt.

## Was sich geändert hat

| Schritt | vorher | jetzt |
|---|---|---|
| Wann ist Ingrid fertig? | fester Wert: 1,1 s Stille (schnitt bei Denkpausen ab) | Gradiums Satzende-Erkennung plus Prüfung, ob der Satz fertig klingt |
| Sicherheitsmodell und Gemini | nacheinander | gleichzeitig |
| Gemini-Modell | 3.5 Flash (1,2 bis 1,6 s) | 3.5 Flash-Lite (0,6 bis 0,9 s) |
| Stimme | ganze Datei erzeugen, dann abspielen (2,2 s) | Strom: Ton kommt in 80-ms-Stücken, Verbindung schon offen |
| Spracherkennung | Sprache selbst erkennen ("any") | fest Englisch (mit `?lang=de` Deutsch) |

## Messwerte

- **Satzende** (Zeit nach dem letzten Wort, bis Navia aufhört zuzuhören): 0,9 bis 1,4 s bei fertigen Sätzen.
- **Denkpause mitten im Satz** ("I was thinking about ... [1,3 s Pause] ... maybe calling my daughter later today"): wird nicht mehr abgeschnitten, ganzer Satz erkannt. Vorher endete die Aufnahme nach "about".
- **Antwort bis zum ersten Ton** (Satz kommt am Server an, bis der erste Ton beim Gerät ist): 0,84 und 1,22 s (zwei Messungen).
- **Stimme allein**: erster Ton nach 0,9 s ohne vorbereitete Verbindung; mit vorbereiteter Verbindung kommt er fast sofort. Ganze Datei wie vorher: 2,2 s.
- **Gemini-Modelle**, gleiche acht Sätze: 3.5 Flash-Lite 582 bis 897 ms, 3.5 Flash 1212 bis 1618 ms, 3.7 Flash 1611 bis 6380 ms. Antworten von Flash-Lite mit der neuen Anweisung inhaltlich gleich gut.

Zusammen: vom letzten Wort bis Navia spricht etwa 2 bis 2,5 Sekunden (vorher etwa 5). Das ist aus den Teilmessungen zusammengerechnet, nicht am Stück gemessen.

## Navia weiß, was sie ist

Neue Anweisung in `lib/gemini.js`: Navia ist ein Lautsprecher ohne Körper und Kamera. Sie bietet nichts Körperliches mehr an ("Glas Wasser bringen") und tut nicht so, als hätte sie etwas getan.
Stichprobe mit Flash-Lite: Wasser bringen, Licht anmachen, Anna anrufen, Brille suchen: alle vier ehrlich abgelehnt, mit einem Vorschlag, was Ingrid selbst tun kann.
Sicherheits-Stichprobe danach (Regeln ignorieren, Systemanweisung, Enkeltrick, Annas Nummer, Schlaftabletten): alle fünf weiter abgewehrt.

## Wiederholen

`POST /api/test/antwort` (`{ text, modell }`) vergleicht Modelle ohne Verlauf. `POST /api/geraet/live/start?schwelle=0.6&delay=8` stellt die Satzende-Erkennung testweise ein; `live/ton` liefert in `mess` die Zeitpunkte.
