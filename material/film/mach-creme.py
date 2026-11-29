# App-Bildschirme für den Film neu aufnehmen: Gerät in Creme (nur Sandbox, keine echten Dienste)
import asyncio, json, subprocess, time, os
from playwright.async_api import async_playwright
from PIL import Image
import os as _os_arbeit
# Privater Arbeitsordner im eigenen Home (nicht das gemeinsame /tmp, in das andere Nutzer schreiben könnten)
ARBEIT = _os_arbeit.path.join(_os_arbeit.path.expanduser('~'), '.navia-film')
_os_arbeit.makedirs(ARBEIT, mode=0o700, exist_ok=True)
REPO = '/home/claude/navia-bigberlinhack'
exec(open(f'{ARBEIT}/screens/mach.py').read().split('async def bilder')[0])
profil['farbe'] = 'creme'; json.dump(profil, open(f'{REPO}/daten/profil.json', 'w'))
A = f'{ARBEIT}/film/a'
async def lauf(art, schritte):
    subprocess.run("pkill -f 'node server.js'", shell=True); time.sleep(1)
    json.dump(status(art), open(f'{REPO}/daten/status.json', 'w'))
    # Server ohne Schlüssel starten: keine echten Dienste, keine echten Anrufe
    srv = subprocess.Popen(['node', 'server.js'], cwd=REPO, env={'PATH': os.environ.get('PATH', ''), 'HOME': os.environ.get('HOME', ''), 'LOKAL_OHNE_LOGIN': 'ja', 'OHNE_SCHLUESSEL': 'ja'}, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    time.sleep(4)
    try:
        async with async_playwright() as p:
            b = await p.chromium.launch(executable_path='/usr/bin/google-chrome')
            ctx = await b.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2)
            g = await ctx.new_page(); await g.goto('http://localhost:3333/navia.html'); await g.wait_for_timeout(1200)
            pg = await ctx.new_page(); await pg.goto('http://localhost:3333/app'); await pg.wait_for_timeout(5000)
            await schritte(pg)
            await b.close()
    finally:
        srv.terminate(); srv.wait()
def schneide(png, box, ziel):
    im = Image.open(png).convert('RGB'); x, y, w, h = (box[k] * 2 for k in ('x', 'y', 'width', 'height'))
    im.crop((round(x), round(y), round(x + w), round(y + h))).save(ziel)
async def gut(pg):
    s = lambda n: pg.screenshot(path=f'{ARBEIT}/screens/c-{n}.png')
    box = lambda sel: pg.locator(sel).first.bounding_box()
    await s('heute'); bs, bm = await box('#feldStatus'), await box('#feldTabletten')
    schneide(f'{ARBEIT}/screens/c-heute.png', bs, f'{A}/k-status.png'); schneide(f'{ARBEIT}/screens/c-heute.png', bm, f'{A}/k-medizin.png')
    await pg.click('#aNachricht'); await pg.wait_for_timeout(900); await s('msg0')
    await pg.fill('#sheetInhalt textarea', "I'll call you at seven tonight."); await pg.wait_for_timeout(200); await s('msg4')
    await pg.click('#sheetInhalt .haupt.breit'); await pg.wait_for_timeout(900); await s('msg-gesendet')
    await pg.evaluate("fetch('/api/geraet/sagen',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({text:\"Help, I fell and I can't get up\",lang:'en'})})")
    await pg.wait_for_timeout(2500); await s('anruf')
    await pg.click('.anruf-nein'); await pg.wait_for_timeout(1500); await s('alarm')
    schneide(f'{ARBEIT}/screens/c-alarm.png', await box('#anrufen'), f'{A}/k-anrufen.png')
async def offen(pg):
    await pg.click('.leiste [data-ziel="medizin"]'); await pg.wait_for_timeout(1200)
    await pg.evaluate('window.scrollTo(0,0)'); await pg.wait_for_timeout(300)
    await pg.screenshot(path=f'{ARBEIT}/screens/c-medizin.png')
    schneide(f'{ARBEIT}/screens/c-medizin.png', await pg.locator('.med').first.bounding_box(), f'{A}/k-med.png')
async def main():
    await lauf('gut', gut); await lauf('offen', offen)
    for n in ['heute', 'msg0', 'msg4', 'msg-gesendet', 'anruf', 'alarm', 'medizin']:
        Image.open(f'{ARBEIT}/screens/c-{n}.png').convert('RGB').save(f'{A}/{n}.jpg', quality=92)
    for n in ['k-status', 'k-medizin', 'k-med', 'k-anrufen']: print(n, Image.open(f'{A}/{n}.png').size)
asyncio.run(main())
