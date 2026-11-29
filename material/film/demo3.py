# Echte Produkt-Bildschirme (localhost:3333/demo) Schritt für Schritt aufnehmen, doppelt scharf (3840 x 2160)
import asyncio, json, subprocess, time, os
from playwright.async_api import async_playwright
import os as _os_arbeit
# Privater Arbeitsordner im eigenen Home (nicht das gemeinsame /tmp, in das andere Nutzer schreiben könnten)
ARBEIT = _os_arbeit.path.join(_os_arbeit.path.expanduser('~'), '.navia-film')
_os_arbeit.makedirs(ARBEIT, mode=0o700, exist_ok=True)
REPO = '/home/claude/navia-bigberlinhack'
exec(open(f'{ARBEIT}/screens/mach.py').read().split('async def bilder')[0])
profil['farbe'] = 'abendpflaume'; json.dump(profil, open(f'{REPO}/daten/profil.json', 'w'))
OUT = f'{ARBEIT}/film/d3'; os.makedirs(OUT, exist_ok=True)
async def main():
    subprocess.run("pkill -f 'node server.js'", shell=True)
    json.dump(status('gut'), open(f'{REPO}/daten/status.json', 'w'))
    # Server ohne Schlüssel starten: keine echten Dienste, keine echten Anrufe
    srv = subprocess.Popen(['node', 'server.js'], cwd=REPO, env={'PATH': os.environ.get('PATH', ''), 'HOME': os.environ.get('HOME', ''), 'LOKAL_OHNE_LOGIN': 'ja', 'OHNE_SCHLUESSEL': 'ja'}, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    time.sleep(4)
    punkte = {}
    try:
        async with async_playwright() as p:
            b = await p.chromium.launch(executable_path='/usr/bin/google-chrome')
            pg = await (await b.new_context(viewport={'width': 1920, 'height': 1080}, device_scale_factor=2)).new_page()
            await pg.goto('http://localhost:3333/demo'); await pg.wait_for_timeout(6500)
            g = next(f for f in pg.frames if '/navia' in f.url); h = next(f for f in pg.frames if '/app' in f.url)
            async def geraet(z, ingrid=None, navia=None, label='', zt=None):
                await g.evaluate("""([z, ingrid, navia, label, zt]) => {
                  document.body.dataset.zustand = z;
                  document.getElementById('zustandText').textContent = zt;
                  const i = document.getElementById('ingrid'); i.hidden = !ingrid; if (ingrid) document.getElementById('ingridText').textContent = ingrid;
                  if (navia !== null) document.getElementById('naviaText').textContent = navia;
                  document.getElementById('label').textContent = label; }""", [z, ingrid, navia, label, zt])
            async def foto(name, zweimal=True):
                await pg.wait_for_timeout(250); await pg.screenshot(path=f'{OUT}/{name}-a.jpg', quality=88)
                if zweimal: await pg.wait_for_timeout(650); await pg.screenshot(path=f'{OUT}/{name}-b.jpg', quality=88)
            ZT = {'ruhe': 'Tap to talk', 'hoert': 'Listening · tap to end', 'denkt': 'Thinking', 'spricht': 'Speaking', 'alarm': 'Emergency'}
            await geraet('ruhe', None, "Hello Ingrid, I'm Navia. Press the button and talk to me.", '', ZT['ruhe']); await foto('01-ruhe')
            await geraet('hoert', None, "Hello Ingrid, I'm Navia. Press the button and talk to me.", '', ZT['hoert']); await foto('02-hoert')
            await geraet('denkt', "What's the weather in Berlin tomorrow?", "I'm looking it up right now, just a second.", '', ZT['denkt']); await foto('03-denkt')
            await geraet('spricht', "What's the weather in Berlin tomorrow?", 'Tomorrow in Berlin it will stay cold and mostly cloudy with up to one degree, and drop to minus four at night.', '', ZT['spricht']); await foto('04-wetter')
            await geraet('ruhe', "What's the weather in Berlin tomorrow?", 'Tomorrow in Berlin it will stay cold and mostly cloudy with up to one degree, and drop to minus four at night.', '', ZT['ruhe']); await foto('05-ruhe')
            # Annas App: Nachricht schreiben (echte Klicks, echter Server)
            knopf = await h.locator('#aNachricht').bounding_box(); punkte['nachricht'] = knopf
            await h.click('#aNachricht'); await pg.wait_for_timeout(900); await foto('06-blatt', False)
            text = "I'll call you at seven tonight."
            for i, n in enumerate([6, 14, 23, len(text)]):
                await h.fill('#sheetInhalt textarea', text[:n]); await pg.wait_for_timeout(120); await pg.screenshot(path=f'{OUT}/07-tipp{i}.jpg', quality=88)
            punkte['senden'] = await h.locator('#sheetInhalt .haupt.breit').bounding_box()
            await h.click('#sheetInhalt .haupt.breit'); await pg.wait_for_timeout(700)
            await geraet('spricht', None, "Ingrid, a message from Anna: I'll call you at seven tonight.", '', ZT['spricht']); await foto('08-nachricht')
            # Sturz: Ingrid spricht, Gerät schlägt Alarm, Annas Handy klingelt (echter Server-Ablauf)
            await geraet('hoert', None, "Ingrid, a message from Anna: I'll call you at seven tonight.", '', ZT['hoert']); await foto('09-hoert')
            await pg.evaluate("fetch('/api/geraet/sagen',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({text:\"Help, I fell and I can't get up\",lang:'en'})})")
            await pg.wait_for_timeout(2200)
            await geraet('alarm', "Help, I fell and I can't get up.", "Ingrid, I'm calling Anna now. Stay calm, I'm here with you. Can you tell me where it hurts?", 'Emergency · on the device · 131 ms', ZT['alarm']); await foto('10-alarm-anruf')
            await h.click('.anruf-nein'); await pg.wait_for_timeout(1300)
            await geraet('alarm', "Help, I fell and I can't get up.", "Ingrid, I'm calling Anna now. Stay calm, I'm here with you. Can you tell me where it hurts?", 'Emergency · on the device · 131 ms', ZT['alarm']); await foto('11-alarm-app')
            punkte['callmum'] = await h.locator('#anrufen').bounding_box()
            punkte['handy'] = await pg.locator('.d-handy').bounding_box(); punkte['geraet'] = await pg.locator('.d-geraet').bounding_box()
            await b.close()
    finally:
        srv.terminate(); srv.wait()
    json.dump(punkte, open(f'{OUT}/punkte.json', 'w')); print(json.dumps(punkte))
asyncio.run(main())
