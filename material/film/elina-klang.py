# Elinas dumpfe Aufnahmen (Zeilen 1 bis 4) an den Klang der guten Aufnahmen angleichen.
# 1. Rauschen leise abziehen (Schätzung aus den stillsten Stellen)
# 2. Klangfarbe angleichen: mittleres Spektrum der guten Aufnahmen geteilt durch das der dumpfen (geglättet, begrenzt)
# Ergebnis: v7/elina-klar/v01.wav ... v13.wav: die fertig geschnittenen Zeilen, Zeilen 1 bis 4 angeglichen,
# Schnitt und Zeiten bleiben genau wie in elina-schnitt.py (passend zu den eingebrannten Untertiteln).
import glob, os
import numpy as np
from scipy.io import wavfile
from scipy.signal import stft, istft

ARBEIT = os.path.join(os.path.expanduser('~'), '.navia-film')
ROH = f'{ARBEIT}/v7/elina-roh'
ZIEL = f'{ARBEIT}/v7/elina-klar'
GESCHNITTEN = f'{ARBEIT}/v7/elina'
ZEILEN_VON = {'123': [1, 2, 3], '4': [4]}
os.makedirs(ZIEL, mode=0o700, exist_ok=True)
SR = 48000
DUMPF = ['123', '4']
GUT = ['5', '6', '7', '8', '9', '10', '11', '12', '13']
NFFT, HOP = 2048, 512


def lies(p):
    sr, x = wavfile.read(p)
    x = x.astype(float) / 32768
    if x.ndim == 2: x = x.mean(1)
    if sr != SR: raise ValueError(f'{p}: {sr} Hz statt {SR}')
    return x


def spektrum(x):
    f, t, X = stft(x, SR, nperseg=NFFT, noverlap=NFFT - HOP)
    return f, X


def sprach_mittel(X):
    # Mittleres Leistungsspektrum nur über laute Fenster (Sprache), nicht über Pausen
    e = (np.abs(X) ** 2).sum(0)
    laut = e > np.percentile(e, 60)
    return (np.abs(X[:, laut]) ** 2).mean(1)


def glaetten(f, werte, oktave=1 / 3):
    # In jedem Frequenzband über eine Drittel-Oktave mitteln
    aus = np.empty_like(werte)
    for i, fi in enumerate(f):
        if fi < 20: aus[i] = werte[i]; continue
        unten, oben = fi * 2 ** (-oktave / 2), fi * 2 ** (oktave / 2)
        m = (f >= unten) & (f <= oben)
        aus[i] = werte[m].mean()
    return aus


# Zielklang: Mittel über alle guten Aufnahmen
ziel = None
for name in GUT:
    f, X = spektrum(lies(f'{ROH}/roh-{name}.wav'))
    s = sprach_mittel(X); s /= s[(f > 900) & (f < 1100)].mean()
    ziel = s if ziel is None else ziel + s
ziel = glaetten(f, ziel / len(GUT))

def verbessern(x, rausch, verstaerkung):
    f, X = spektrum(x)
    leistung = np.abs(X) ** 2
    g = np.maximum(1 - 1.3 * rausch[:, None] / (leistung + 1e-12), 0.12)
    g = np.apply_along_axis(lambda r: np.convolve(r, np.ones(3) / 3, 'same'), 1, g)   # über die Zeit glätten
    X = X * np.sqrt(g) * verstaerkung[:, None]
    _, y = istft(X, SR, nperseg=NFFT, noverlap=NFFT - HOP)
    y = y[:len(x)]
    y *= np.sqrt(np.mean(x ** 2)) / (np.sqrt(np.mean(y ** 2)) + 1e-12)     # gleiche Lautheit wie vorher
    if np.abs(y).max() > .97: y *= .97 / np.abs(y).max()
    return y


# Alle Zeilen erst unverändert übernehmen, dann die dumpfen ersetzen
for p in sorted(glob.glob(f'{GESCHNITTEN}/v*.wav')):
    wavfile.write(f'{ZIEL}/{os.path.basename(p)}', SR, (np.clip(lies(p), -1, 1) * 32767).astype(np.int16))

for name in DUMPF:
    x = lies(f'{ROH}/roh-{name}.wav')
    f, X = spektrum(x)
    # 1. Rauschen abziehen: Rauschspektrum aus den 15 % leisesten Fenstern, sanft (kein Blubbern)
    e = (np.abs(X) ** 2).sum(0)
    still = e <= np.percentile(e, 15)
    rausch = (np.abs(X[:, still]) ** 2).mean(1)
    leistung = np.abs(X) ** 2
    g = np.maximum(1 - 1.3 * rausch[:, None] / (leistung + 1e-12), 0.12)
    g = np.apply_along_axis(lambda r: np.convolve(r, np.ones(3) / 3, 'same'), 1, g)   # über die Zeit glätten
    X = X * np.sqrt(g)
    # 2. Klangfarbe angleichen
    quelle = sprach_mittel(X); quelle /= quelle[(f > 900) & (f < 1100)].mean()
    quelle = glaetten(f, quelle)
    verstaerkung = np.sqrt(ziel / (quelle + 1e-12))
    verstaerkung = np.clip(verstaerkung, 10 ** (-6 / 20), 10 ** (12 / 20))    # höchstens -6 bis +12 dB
    verstaerkung[f < 120] = np.minimum(verstaerkung[f < 120], 1.0)            # Bass nicht anheben
    oben = f > 12000
    verstaerkung[oben] = np.minimum(verstaerkung[oben], verstaerkung[np.argmin(np.abs(f - 12000))])
    # Gleiche Rauschschätzung und gleiche Klangkurve auf die fertig geschnittenen Zeilen anwenden
    for nr in ZEILEN_VON[name]:
        y = verbessern(lies(f'{GESCHNITTEN}/v{nr:02d}.wav'), rausch, verstaerkung)
        wavfile.write(f'{ZIEL}/v{nr:02d}.wav', SR, (y * 32767).astype(np.int16))
    print(name, 'fertig, Anhebung bei 3, 5 und 8 kHz:',
          [round(20 * np.log10(verstaerkung[np.argmin(np.abs(f - k))]), 1) for k in (3000, 5000, 8000)], 'dB')
