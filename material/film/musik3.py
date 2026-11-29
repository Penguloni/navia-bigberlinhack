# Ruhige Musik unter der echten Demo (35 s): warme Flächen, leises Zupfen, kaum Geräusche
import numpy as np, wave
from scipy.signal import lfilter, butter
import os as _os_arbeit
# Privater Arbeitsordner im eigenen Home (nicht das gemeinsame /tmp, in das andere Nutzer schreiben könnten)
ARBEIT = _os_arbeit.path.join(_os_arbeit.path.expanduser('~'), '.navia-film')
_os_arbeit.makedirs(ARBEIT, mode=0o700, exist_ok=True)
SR = 48000; DAUER = 35.0; N = int(SR * DAUER)
rng = np.random.default_rng(5)
note = lambda m: 440.0 * 2 ** ((m - 69) / 12)
def huelle(n, a=.01, r=.3):
    e = np.ones(n); ka = max(1, int(a * SR)); kr = max(1, min(n, int(r * SR)))
    e[:ka] = np.linspace(0, 1, ka); e[-kr:] *= np.linspace(1, 0, kr); return e
def lege(spur, start, sig, vol=1.0):
    i = int(start * SR); j = min(len(spur), i + len(sig))
    if 0 <= i < len(spur): spur[i:j] += sig[:j - i] * vol
def tp(x, cut): a = np.exp(-2 * np.pi * cut / SR); return lfilter([1 - a], [1, -a], x)
def hp(x, f): b, a = butter(2, f / (SR / 2), 'high'); return lfilter(b, a, x)
BEAT = 60 / 92
HELL = [[50, 62, 66, 69], [45, 61, 64, 69], [47, 62, 66, 71], [43, 62, 67, 71]]
pad = np.zeros(N); zupf = np.zeros(N); takt = np.zeros(N); sfx = np.zeros(N)
ernst = lambda z: 23.6 <= z < 29.0
z = 0.0; k = 0
while z < DAUER:
    ak = [[47, 59, 62, 66], [43, 59, 62, 67]][k % 2] if ernst(z) else HELL[k % 4]
    d = 8 * BEAT; n = int(d * SR); tt = np.arange(n) / SR; sig = np.zeros(n)
    for m in ak:
        for v in (-.06, .06):
            ph = (tt * note(m) * 2 ** (v / 12)) % 1; sig += (2 * ph - 1) * .08
    lege(pad, z, tp(sig, 900 if ernst(z) else 1500) * huelle(n, .8, 1.0), .5)
    if not ernst(z):
        for s in range(16):
            m = ak[1:][[0, 1, 2, 1][s % 4]] + 12
            nz = int(.7 * SR); tz = np.arange(nz) / SR
            lege(zupf, z + s * BEAT / 2, np.sin(2 * np.pi * note(m) * tz) * np.exp(-tz * 5) * huelle(nz, .003, .2), .10 if s % 2 == 0 else .06)
    z += d; k += 1
# Ganz leiser Puls ab 4 s, im Notfall nur Herzschlag
def kick():
    n = int(.3 * SR); tt = np.arange(n) / SR; f = 48 + 70 * np.exp(-tt * 30)
    return np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-tt * 12)
K = kick()
s = 4.0
while s < 33.5:
    if ernst(s): lege(takt, s, K, .35); lege(takt, s + .24, K, .22)
    else: lege(takt, s, K, .30)
    s += BEAT if not ernst(s) else BEAT * 2
# Wenige, leise Geräusche: Tippen und ein weiches Klingeln
def klick(start, vol=.12):
    n = int(.03 * SR); tt = np.arange(n) / SR; lege(sfx, start, hp(rng.standard_normal(n), 2500) * np.exp(-tt * 250) * vol)
for a in (16.0, 19.0, 31.15): klick(a, .2)
for i in range(10): klick(16.9 + i * .1, .06)
def ton(f, d, vol, ab=10):
    n = int(d * SR); tt = np.arange(n) / SR; return np.sin(2 * np.pi * f * tt) * np.exp(-tt * ab) * huelle(n, .004, .05) * vol
for r in range(3):
    for i, m in enumerate([83, 79, 83, 86]): lege(sfx, 25.5 + r * 1.1 + i * .1, ton(note(m), .2, .12, 14))
mix = pad * .7 + zupf + takt * .5 + sfx
mix *= huelle(N, 1.0, 1.5)
mix /= np.max(np.abs(mix)) / .5          # bewusst leise: Platz für Sprache
pcm = (np.clip(mix, -1, 1) * 32767).astype(np.int16)
with wave.open(f'{ARBEIT}/ton/demo3-ton.wav', 'wb') as w:
    w.setnchannels(1); w.setsampwidth(2); w.setframerate(SR); w.writeframes(pcm.tobytes())
print('ok')
