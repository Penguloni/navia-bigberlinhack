# Elinas Stimme säubern: Hall weg (WPE), Rauschen weg (DeepFilterNet3), dann EQ, De-Esser, Kompressor, Lautheit
import sys, subprocess, numpy as np
import os as _os_arbeit
# Privater Arbeitsordner im eigenen Home (nicht das gemeinsame /tmp, in das andere Nutzer schreiben könnten)
ARBEIT = _os_arbeit.path.join(_os_arbeit.path.expanduser('~'), '.navia-film')
_os_arbeit.makedirs(ARBEIT, mode=0o700, exist_ok=True)
sys.path.insert(0, f'{ARBEIT}/stimme')
from scipy.io import wavfile
from nara_wpe.wpe import wpe
from nara_wpe.utils import stft, istft
from dfn3 import entrauschen  # material/film/stimme-dfn3.py, Modell DeepFilterNet3 (ONNX, MIT/Apache-2.0)

def lies(p):
    sr, x = wavfile.read(p); return x.astype(np.float32) / 32768

def schreib(p, y): wavfile.write(p, 48000, (np.clip(y, -1, 1) * 32767).astype(np.int16))

def enthallen(x, taps=30, delay=3, iters=3, groesse=1024, schritt=256):
    Y = stft(x[None], size=groesse, shift=schritt)            # (1, T, F)
    Y = Y.transpose(2, 0, 1)                                   # (F, 1, T)
    Z = wpe(Y, taps=taps, delay=delay, iterations=iters, statistics_mode='full')
    z = istft(Z.transpose(1, 2, 0), size=groesse, shift=schritt)[0]
    return z[:len(x)].astype(np.float32)

EQ = ','.join([
    'highpass=f=80:poles=2', 'highpass=f=80:poles=2',            # Trittschall und Brummen weg
    'equalizer=f=170:t=q:w=1.0:g=1.5',                         # etwas Wärme
    'equalizer=f=320:t=q:w=1.1:g=-3.5',                        # Raum-Mulm (Treppenhaus) raus
    'equalizer=f=650:t=q:w=1.4:g=-1.5',                        # Kastenklang raus
    'equalizer=f=3200:t=q:w=1.2:g=3',                          # Präsenz, Verständlichkeit
    'highshelf=f=9000:g=2',                                    # Luft
    'deesser=i=0.5:m=0.5:f=0.5',
    'acompressor=threshold=-22dB:ratio=3:attack=6:release=140:makeup=3',
    'agate=threshold=0.012:ratio=1.8:range=0.3:attack=5:release=180',  # Resthall zwischen Wörtern sanft leiser
    'alimiter=limit=0.89:level=false',
])

def saeubern(x, wpe_an=True, grenze_db=None, eq=True):
    if wpe_an: x = enthallen(x)
    y, _ = entrauschen(x, grenze_db=grenze_db)
    if not eq: return y
    schreib(f'{ARBEIT}/stimme/_z.wav', y)
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', f'{ARBEIT}/stimme/_z.wav', '-af', EQ, '-ar', '48000', f'{ARBEIT}/stimme/_e.wav'], check=True)
    return lies(f'{ARBEIT}/stimme/_e.wav')

if __name__ == '__main__':
    for k in sys.argv[1:]:
        schreib(f'{ARBEIT}/stimme/sauber{k}.wav', saeubern(lies(f'{ARBEIT}/stimme/roh{k}.wav')))
        print('fertig', k)
