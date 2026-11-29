# Elinas Stimme säubern: Hall weg (WPE), Rauschen weg (DeepFilterNet3), dann EQ, De-Esser, Kompressor, Lautheit
import sys, subprocess, numpy as np
sys.path.insert(0, '/tmp/stimme')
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
    schreib('/tmp/stimme/_z.wav', y)
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', '/tmp/stimme/_z.wav', '-af', EQ, '-ar', '48000', '/tmp/stimme/_e.wav'], check=True)
    return lies('/tmp/stimme/_e.wav')

if __name__ == '__main__':
    for k in sys.argv[1:]:
        schreib(f'/tmp/stimme/sauber{k}.wav', saeubern(lies(f'/tmp/stimme/roh{k}.wav')))
        print('fertig', k)
