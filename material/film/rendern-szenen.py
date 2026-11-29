# Rendert einzelne Szenen aus einer HTML-Seite mit render(t): jede Szene = Zeitabbildung (Quelle von, bis, Tempo) + Standbild am Ende
# Aufruf: python3 rendern-szenen.py plan.json   (Liste von {name, html, stuecke: [[a,b,tempo],...], halten, vorher})
import asyncio, subprocess, sys, json, os
from playwright.async_api import async_playwright
import os as _os_arbeit
# Privater Arbeitsordner im eigenen Home (nicht das gemeinsame /tmp, in das andere Nutzer schreiben könnten)
ARBEIT = _os_arbeit.path.join(_os_arbeit.path.expanduser('~'), '.navia-film')
_os_arbeit.makedirs(ARBEIT, mode=0o700, exist_ok=True)
FPS = 30
async def szene(pg, s):
    if s.get('vorher'): await pg.evaluate(s['vorher'])
    if 'stuecke' not in s: s['stuecke'] = [[0, await pg.evaluate('window.DAUER'), 1]]
    zeiten = []
    for a, b, r in s['stuecke']:
        d = (b - a) / r; n = int(round(d * FPS))
        zeiten += [a + (i / FPS) * r for i in range(n)]
    zeiten += [zeiten[-1]] * int(round(s.get('halten', 0) * FPS))
    ziel = f"{ARBEIT}/v5/szenen/{s['name']}.mp4"; tmp = ziel.replace('.mp4', '.tmp.mp4')
    ff = subprocess.Popen(['ffmpeg', '-v', 'error', '-y', '-f', 'image2pipe', '-framerate', str(FPS), '-c:v', 'mjpeg', '-i', '-',
                           '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '18', '-pix_fmt', 'yuv420p', '-r', str(FPS), tmp], stdin=subprocess.PIPE)
    for i, t in enumerate(zeiten):
        await pg.evaluate(f'render({t:.5f})')
        ff.stdin.write(await pg.screenshot(type='jpeg', quality=92))
    ff.stdin.close(); ff.wait()
    if ff.returncode == 0: os.replace(tmp, ziel)
    print('fertig', s['name'], len(zeiten), 'Bilder', round(len(zeiten) / FPS, 2), 's', flush=True)
async def main(plan):
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--allow-file-access-from-files'])
        seiten = {}
        for s in plan:
            if s['html'] not in seiten:
                pg = await (await b.new_context(viewport={'width': s.get('breite', 1920), 'height': s.get('hoehe', 1080)})).new_page()
                await pg.goto(f"file://{s['html']}"); await pg.wait_for_timeout(2500)
                seiten[s['html']] = pg
            await szene(seiten[s['html']], s)
        await b.close()
asyncio.run(main(json.load(open(sys.argv[1]))))
