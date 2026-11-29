# Rendert film4.html mit 60 Bildern pro Sekunde, speichert vorher die Tipp-Zeitpunkte für die Klickgeräusche
import asyncio, subprocess, sys, json
from playwright.async_api import async_playwright
import os as _os_arbeit
# Privater Arbeitsordner im eigenen Home (nicht das gemeinsame /tmp, in das andere Nutzer schreiben könnten)
ARBEIT = _os_arbeit.path.join(_os_arbeit.path.expanduser('~'), '.navia-film')
_os_arbeit.makedirs(ARBEIT, mode=0o700, exist_ok=True)
FPS = 60
async def main(html, ziel):
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--allow-file-access-from-files'])
        pg = await (await b.new_context(viewport={'width': 1920, 'height': 1080})).new_page()
        await pg.goto(f'file://{html}'); await pg.wait_for_timeout(2500)
        json.dump(await pg.evaluate('window.SZENEN'), open(f'{ARBEIT}/live/szenen.json', 'w'))
        n = int(await pg.evaluate('window.DAUER') * FPS)
        ff = subprocess.Popen(['ffmpeg', '-v', 'error', '-y', '-f', 'image2pipe', '-framerate', str(FPS), '-c:v', 'mjpeg', '-i', '-',
                               '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '17', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', ziel], stdin=subprocess.PIPE)
        for i in range(n):
            await pg.evaluate(f'render({i / FPS})')
            ff.stdin.write(await pg.screenshot(type='jpeg', quality=93))
            if i % 600 == 0: print('bild', i, flush=True)
        ff.stdin.close(); ff.wait(); await b.close()
        print('fertig', n, 'Bilder', flush=True)
asyncio.run(main(sys.argv[1], sys.argv[2]))
