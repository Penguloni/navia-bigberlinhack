# Echte Klicks durch Elinas Familien-App aufnehmen (lokaler Navia-Server im Ersatzmodus, keine echten SMS oder Anrufe).
# Ein sichtbarer Finger zeigt jede Berührung. Aufnahme per CDP-Screencast mit Zeitstempeln, danach feste 30 Bilder pro Sekunde.
import asyncio, base64, json, os, subprocess, sys, time
import os as _os_arbeit
# Privater Arbeitsordner im eigenen Home (nicht das gemeinsame /tmp, in das andere Nutzer schreiben könnten)
ARBEIT = _os_arbeit.path.join(_os_arbeit.path.expanduser('~'), '.navia-film')
_os_arbeit.makedirs(ARBEIT, mode=0o700, exist_ok=True)
TIPPS = []
from playwright.async_api import async_playwright

BASIS = 'http://localhost:3333'
AUSGABE = f'{ARBEIT}/app'  # alle Dateien landen nur hier

def sicherer_name(name):
    # Nur bekannte Abläufe aus kleinen Buchstaben: so kann kein Pfad aus der Kommandozeile woanders hinzeigen
    if name not in ABLAEUFE or not name.isalpha() or not name.islower():
        raise ValueError(f'Unbekannter Ablauf: {name}')
    return name
FINGER_JS = r"""
(() => {
  if (window.__finger) return;
  const f = document.createElement('div'); f.id = '__finger';
  f.style.cssText = 'position:fixed;left:0;top:0;width:46px;height:46px;margin:-23px 0 0 -23px;border-radius:50%;background:rgba(255,255,255,.78);box-shadow:0 6px 18px rgba(40,20,5,.35),inset 0 0 0 2px rgba(67,39,18,.18);z-index:2147483647;pointer-events:none;transition:transform .45s cubic-bezier(.2,.8,.2,1),opacity .2s;opacity:0';
  document.body.appendChild(f);
  window.__finger = f; window.__fx = 195; window.__fy = 700;
  window.__zeige = (x, y) => { window.__fx = x; window.__fy = y; f.style.opacity = 1; f.style.transform = `translate(${x}px,${y}px)`; };
  window.__weg = () => { f.style.opacity = 0; };
  window.__tipp = () => {
    f.animate([{ transform: `translate(${window.__fx}px,${window.__fy}px) scale(1)` }, { transform: `translate(${window.__fx}px,${window.__fy}px) scale(.72)` }, { transform: `translate(${window.__fx}px,${window.__fy}px) scale(1)` }], { duration: 260 });
    const r = document.createElement('div');
    r.style.cssText = `position:fixed;left:${window.__fx}px;top:${window.__fy}px;width:46px;height:46px;margin:-23px 0 0 -23px;border-radius:50%;border:3px solid rgba(255,255,255,.95);z-index:2147483646;pointer-events:none`;
    document.body.appendChild(r);
    r.animate([{ transform: 'scale(.6)', opacity: 1 }, { transform: 'scale(2.1)', opacity: 0 }], { duration: 520, easing: 'ease-out' }).onfinish = () => r.remove();
  };
})();
"""

async def mitte(pg, sel):
    print('  tippe', sel, flush=True)
    b = await pg.locator(sel).first.bounding_box(timeout=8000)
    return b['x'] + b['width'] / 2, b['y'] + b['height'] / 2

async def tippe(pg, sel, warte=.55, klick=True):
    x, y = await mitte(pg, sel)
    await pg.evaluate(f'__zeige({x},{y})'); await pg.wait_for_timeout(480)
    await pg.evaluate('__tipp()'); TIPPS.append(time.time()); await pg.wait_for_timeout(90)
    if klick: await pg.locator(sel).first.click(force=True)
    await pg.wait_for_timeout(int(warte * 1000))

async def aufnehmen(name, ablauf, breite=390, hoehe=844):
    name = sicherer_name(name)
    ordner = os.path.join(AUSGABE, 'roh-' + name)
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--use-gl=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist'])
        ctx = await b.new_context(viewport={'width': breite, 'height': hoehe}, device_scale_factor=2, is_mobile=True, has_touch=True)
        pg = await ctx.new_page()
        await pg.goto(BASIS + '/app?lang=en', wait_until='networkidle'); await pg.wait_for_timeout(4200)
        await pg.evaluate(FINGER_JS)
        cdp = await ctx.new_cdp_session(pg)
        bilder = []
        async def bild(ev):
            bilder.append((ev['metadata']['timestamp'], ev['data']))
            try: await cdp.send('Page.screencastFrameAck', {'sessionId': ev['sessionId']})
            except Exception: pass
        cdp.on('Page.screencastFrame', lambda ev: asyncio.ensure_future(bild(ev)))
        await ablauf(pg, vorbereiten=True)
        await cdp.send('Page.startScreencast', {'format': 'jpeg', 'quality': 90, 'everyNthFrame': 1})
        await pg.wait_for_timeout(400)
        await ablauf(pg, vorbereiten=False)
        await pg.wait_for_timeout(600)
        await cdp.send('Page.stopScreencast')
        await b.close()
    # Feste 30 fps: für jede Bildzeit das letzte Bild davor
    os.makedirs(ordner, exist_ok=True)
    t0 = bilder[0][0]; dauer = bilder[-1][0] - t0 + .3; n = int(dauer * 30)
    pfade = []
    for i, (ts, data) in enumerate(bilder):
        p_ = os.path.join(ordner, f'{i:05d}.jpg')
        with open(p_, 'wb') as datei: datei.write(base64.b64decode(data))
        pfade.append((ts - t0, p_))
    liste = os.path.join(ordner, 'liste.txt')
    with open(liste, 'w') as f:
        for i, (t, p_) in enumerate(pfade):
            naechste = pfade[i + 1][0] if i + 1 < len(pfade) else dauer
            f.write(f"file '{p_}'\nduration {max(1/60, naechste - t):.4f}\n")
        f.write(f"file '{pfade[-1][1]}'\n")
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'concat', '-safe', '0', '-i', liste, '-vf', 'fps=30,scale=780:1688:flags=lanczos,format=yuv420p',
                    '-c:v', 'libx264', '-crf', '16', '-preset', 'veryfast', os.path.join(AUSGABE, name + '.mp4')], check=True)
    with open(os.path.join(AUSGABE, name + '.json'), 'w') as datei:
        json.dump({'tipps': [round(t - t0, 3) for t in TIPPS], 'dauer': dauer}, datei)
    TIPPS.clear()
    print(name, len(bilder), 'Bilder', round(dauer, 2), 's')

# ---------- Abläufe ----------
async def farben(pg, vorbereiten):
    if vorbereiten:
        await pg.evaluate("document.querySelector('#farbHinweis').click()"); await pg.wait_for_timeout(2500); return
    chips = await pg.locator('#farben button').count()
    await pg.evaluate('__zeige(195, 760)'); await pg.wait_for_timeout(300)
    for i in list(range(chips)):
        await tippe(pg, f'#farben button >> nth={i}', .75)
    await pg.evaluate('__weg()')

async def einrichten(pg, vorbereiten):
    if vorbereiten: return
    await tippe(pg, 'nav.leiste button[data-ziel="einrichten"]', .9)
    await tippe(pg, '#naviaName', .25)
    await pg.locator('#naviaName').fill('')
    await pg.locator('#naviaName').type('Lotte', delay=120); await pg.wait_for_timeout(400)
    await pg.evaluate("document.querySelector('#stimmen').scrollIntoView({block:'center', behavior:'smooth'})"); await pg.wait_for_timeout(700)
    await tippe(pg, '.stimme-wahl >> nth=1', .8)
    await pg.evaluate('__weg()')

async def heute(pg, vorbereiten):
    if vorbereiten: return
    await pg.wait_for_timeout(700)
    await tippe(pg, '#feldTabletten', 1.6)
    await pg.evaluate('__weg()')

async def entdecken(pg, vorbereiten):
    if vorbereiten: return
    await tippe(pg, 'nav.leiste button[data-ziel="entdecken"]', 1.0)
    await pg.evaluate("window.scrollBy({top: 260, behavior: 'smooth'})"); await pg.wait_for_timeout(900)
    await pg.evaluate("document.querySelector('#anleitungen, #einblicke')?.scrollIntoView({block:'center', behavior:'smooth'})"); await pg.wait_for_timeout(900)
    await pg.evaluate('__weg()')

async def alarm(pg, vorbereiten):
    if vorbereiten: return
    await pg.wait_for_timeout(600)
    await pg.evaluate("fetch('/api/geraet/sagen',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({text:'Help, I fell and I cannot get up',lang:'en'})})")
    await pg.wait_for_timeout(2600)
    await tippe(pg, '.anruf-ja', 2.4)
    if await pg.locator('.anruf-nein').count() and await pg.locator('.anruf-nein').first.is_visible():
        await tippe(pg, '.anruf-nein', 1.4)
    await pg.wait_for_timeout(800)
    if await pg.locator('#erledigt').is_visible():
        await tippe(pg, '#erledigt', 1.0)
    await pg.evaluate('__weg()')

async def medizin(pg, vorbereiten):
    if vorbereiten: return
    await tippe(pg, 'nav.leiste button[data-ziel="medizin"]', 1.3)
    await tippe(pg, '#medizinNeu', 1.0)
    feld = pg.locator('#sheetInhalt input').first
    if await feld.count():
        x, y = await mitte(pg, '#sheetInhalt input >> nth=0')
        await pg.evaluate(f'__zeige({x},{y})'); await pg.wait_for_timeout(450); await pg.evaluate('__tipp()'); TIPPS.append(time.time())
        await feld.click(force=True); await feld.type('Vitamin D', delay=110); await pg.wait_for_timeout(700)
    await pg.evaluate('__weg()')

ABLAEUFE = {'medizin': medizin, 'farben': farben, 'einrichten': einrichten, 'heute': heute, 'alarm': alarm, 'entdecken': entdecken}
for n in sys.argv[1:]:
    n = sicherer_name(n)
    asyncio.run(aufnehmen(n, ABLAEUFE[n]))
