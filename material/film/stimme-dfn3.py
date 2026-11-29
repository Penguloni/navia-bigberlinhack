# DeepFilterNet3 (ONNX) ohne torch: Rauschen und Raum aus Sprache entfernen, 48 kHz.
# Nachgebaut nach DeepFilterNet/df/deepfilternet3.py (DfNet.forward) und df/enhance.py.
import numpy as np, onnxruntime as ort
from libdf import DF, erb, erb_norm, unit_norm

import os as _os_arbeit
# Privater Arbeitsordner im eigenen Home (nicht das gemeinsame /tmp, in das andere Nutzer schreiben könnten)
ARBEIT = _os_arbeit.path.join(_os_arbeit.path.expanduser('~'), '.navia-film')
_os_arbeit.makedirs(ARBEIT, mode=0o700, exist_ok=True)
ORDNER = f'{ARBEIT}/stimme/dfn3/tmp/export/'
FFT, HOP, NB_ERB, NB_DF, ORDER, LOOK = 960, 480, 32, 96, 5, 2
ALPHA = 0.99
_s = {n: ort.InferenceSession(ORDNER + n + '.onnx', providers=['CPUExecutionProvider']) for n in ('enc', 'erb_dec', 'df_dec')}


def entrauschen(x, grenze_db=None, feat_schieben=True):
    """x: float32 mono 48 kHz. grenze_db: höchstens so viel dB leiser machen (natürlicher)."""
    df = DF(sr=48000, fft_size=FFT, hop_size=HOP, nb_bands=NB_ERB, min_nb_erb_freqs=2)
    n = len(x)
    a = np.concatenate([x, np.zeros(FFT, np.float32)]).astype(np.float32)[None, :]
    spec = df.analysis(a)                                   # [1, T, 481] komplex
    f_erb = erb_norm(erb(spec, df.erb_widths()), ALPHA)     # [1, T, 32]
    f_spec = unit_norm(spec[..., :NB_DF].copy(), ALPHA)      # [1, T, 96] komplex
    f_erb = f_erb[:, None].astype(np.float32)               # [1,1,T,32]
    f_spec = np.stack([f_spec.real, f_spec.imag], 1).astype(np.float32)  # [1,2,T,96]
    if feat_schieben:                                       # pad_feat: 2 Bilder Vorschau
        f_erb = np.concatenate([f_erb[:, :, LOOK:], np.zeros_like(f_erb[:, :, :LOOK])], 2)
        f_spec = np.concatenate([f_spec[:, :, LOOK:], np.zeros_like(f_spec[:, :, :LOOK])], 2)
    e0, e1, e2, e3, emb, c0, lsnr = _s['enc'].run(None, {'feat_erb': f_erb, 'feat_spec': f_spec})
    m = _s['erb_dec'].run(None, {'emb': emb, 'e3': e3, 'e2': e2, 'e1': e1, 'e0': e0})[0]  # [1,1,T,32]
    coefs = _s['df_dec'].run(None, {'emb': emb, 'c0': c0})[0]                            # [1,T,96,10]
    S = spec[0]                                             # [T, 481]
    T = S.shape[0]
    # ERB-Maske auf alle Frequenzen ausbreiten
    breiten = np.asarray(df.erb_widths()).astype(np.int64)
    gain = np.repeat(m[0, 0], breiten, axis=1)              # [T, 481]
    spec_m = S * gain
    # Deep Filtering für die unteren 96 Bins: 5 Bilder (t-2 .. t+2)
    c = coefs[0].reshape(T, NB_DF, ORDER, 2)
    c = c[..., 0] + 1j * c[..., 1]                          # [T, 96, 5]
    pad = np.concatenate([np.zeros((ORDER - 1 - LOOK, NB_DF), complex), S[:, :NB_DF], np.zeros((LOOK, NB_DF), complex)], 0)
    fenster = np.stack([pad[i:i + T] for i in range(ORDER)], -1)   # [T, 96, 5]
    spec_e = spec_m.copy()
    spec_e[:, :NB_DF] = (fenster * c).sum(-1)
    if grenze_db:
        lim = 10 ** (-abs(grenze_db) / 20)
        spec_e = S * lim + spec_e * (1 - lim)
    y = df.synthesis(spec_e[None].astype(np.complex64))[0]
    d = FFT - HOP
    return y[d:n + d].astype(np.float32), lsnr[0, :, 0]
