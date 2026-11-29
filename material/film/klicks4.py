# Tastaturklicks genau zu den Anschlägen im Film (sonst Stille)
import json, numpy as np
from scipy.signal import butter, lfilter
from scipy.io import wavfile
import os as _os_arbeit
# Privater Arbeitsordner im eigenen Home (nicht das gemeinsame /tmp, in das andere Nutzer schreiben könnten)
ARBEIT = _os_arbeit.path.join(_os_arbeit.path.expanduser('~'), '.navia-film')
_os_arbeit.makedirs(ARBEIT, mode=0o700, exist_ok=True)
SR, DAUER = 48000, 84.0
tipp = json.load(open(f'{ARBEIT}/film/tipp4.json'))
spur = np.zeros(int(SR * DAUER))
rng = np.random.default_rng(7)
b, a = butter(2, [2500 / (SR / 2), 7500 / (SR / 2)], btype='band')
def klick(z, laut, tief, frei=False):
    n = int(.06 * SR); t = np.arange(n) / SR
    rausch = lfilter(b, a, rng.standard_normal(n)) * np.exp(-t / (.004 if frei else .006))
    koerper = np.sin(2 * np.pi * tief * t) * np.exp(-t / (.008 if frei else .014))
    s = (rausch * .9 + koerper * .35) * laut
    i = int(z * SR); spur[i:i + n] += s[:len(spur) - i]
for k in tipp:
    leer = k['k'] == 'space'
    laut = (.5 if leer else .38) * rng.uniform(.85, 1.1)
    klick(k['z'], laut, 120 if leer else rng.uniform(190, 240))
    klick(k['z'] + rng.uniform(.055, .075), laut * .35, 300, frei=True)
spur = spur / np.abs(spur).max() * .5
wavfile.write(f'{ARBEIT}/ton/klicks4.wav', SR, (spur * 32767).astype(np.int16))
print('Anschläge', len(tipp), 'von', round(tipp[0]['z'], 2), 'bis', round(tipp[-1]['z'], 2))
