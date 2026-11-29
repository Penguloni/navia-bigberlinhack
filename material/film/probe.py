# Probebilder: python3 probe.py html "szene:t" ... -> /tmp/v5/probe.jpg
import asyncio, sys
from playwright.async_api import async_playwright
from PIL import Image, ImageDraw
import os as _os_arbeit
# Privater Arbeitsordner im eigenen Home (nicht das gemeinsame /tmp, in das andere Nutzer schreiben könnten)
ARBEIT = _os_arbeit.path.join(_os_arbeit.path.expanduser('~'), '.navia-film')
_os_arbeit.makedirs(ARBEIT, mode=0o700, exist_ok=True)
async def main(html, punkte):
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--allow-file-access-from-files'])
        import os
        B, H = int(os.environ.get('B', 1920)), int(os.environ.get('H', 1080))
        pg = await (await b.new_context(viewport={'width': B, 'height': H})).new_page()
        await pg.goto(f'file://{html}'); await pg.wait_for_timeout(2000)
        bilder = []
        for pkt in punkte:
            sz, t = pkt.split(':')
            if sz != '-': await pg.evaluate(f"setzeSzene('{sz}')")
            await pg.evaluate(f'render({float(t)})'); await pg.wait_for_timeout(50)
            await pg.screenshot(path=f'{ARBEIT}/v5/_p.jpg', type='jpeg', quality=85)
            bilder.append((pkt, Image.open(f'{ARBEIT}/v5/_p.jpg').resize((640, 360) if B > H else (270, 480))))
        await b.close()
    w0, h0 = bilder[0][1].size; sp = 3 if B > H else 6; zeilen = (len(bilder) + sp - 1) // sp
    bl = Image.new('RGB', (w0 * sp, (h0 + 16) * zeilen), 'white'); d = ImageDraw.Draw(bl)
    for i, (n, im) in enumerate(bilder):
        x, y = (i % sp) * w0, (i // sp) * (h0 + 16); bl.paste(im, (x, y + 16)); d.text((x + 4, y + 2), n, fill='black')
    bl.save(f'{ARBEIT}/v5/probe.jpg', quality=85)
asyncio.run(main(sys.argv[1], sys.argv[2:]))
