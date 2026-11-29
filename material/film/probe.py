# Probebilder: python3 probe.py html "szene:t" ... -> /tmp/v5/probe.jpg
import asyncio, sys
from playwright.async_api import async_playwright
from PIL import Image, ImageDraw
async def main(html, punkte):
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--allow-file-access-from-files'])
        pg = await (await b.new_context(viewport={'width': 1920, 'height': 1080})).new_page()
        await pg.goto(f'file://{html}'); await pg.wait_for_timeout(2000)
        bilder = []
        for pkt in punkte:
            sz, t = pkt.split(':')
            if sz != '-': await pg.evaluate(f"setzeSzene('{sz}')")
            await pg.evaluate(f'render({float(t)})'); await pg.wait_for_timeout(50)
            await pg.screenshot(path='/tmp/v5/_p.jpg', type='jpeg', quality=85)
            bilder.append((pkt, Image.open('/tmp/v5/_p.jpg').resize((640, 360))))
        await b.close()
    sp = 3; zeilen = (len(bilder) + sp - 1) // sp
    bl = Image.new('RGB', (640 * sp, 376 * zeilen), 'white'); d = ImageDraw.Draw(bl)
    for i, (n, im) in enumerate(bilder):
        x, y = (i % sp) * 640, (i // sp) * 376; bl.paste(im, (x, y + 16)); d.text((x + 4, y + 2), n, fill='black')
    bl.save('/tmp/v5/probe.jpg', quality=85)
asyncio.run(main(sys.argv[1], sys.argv[2:]))
