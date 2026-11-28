# Rendert den Film Bild für Bild (60 Bilder pro Sekunde) und gibt sie direkt an ffmpeg
import asyncio, subprocess, sys
from playwright.async_api import async_playwright
FPS = 60
async def main(html, ziel):
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--allow-file-access-from-files'])
        pg = await (await b.new_context(viewport={'width': 1920, 'height': 1080})).new_page()
        await pg.goto(f'file://{html}'); await pg.wait_for_timeout(2000)
        dauer = await pg.evaluate('window.DAUER')
        n = int(dauer * FPS)
        ff = subprocess.Popen(['ffmpeg', '-v', 'error', '-y', '-f', 'image2pipe', '-framerate', str(FPS), '-c:v', 'mjpeg', '-i', '-',
                               '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '17', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', ziel], stdin=subprocess.PIPE)
        for i in range(n):
            await pg.evaluate(f'render({i / FPS})')
            ff.stdin.write(await pg.screenshot(type='jpeg', quality=93))
        ff.stdin.close(); ff.wait(); await b.close()
        print('fertig', n, 'Bilder')
asyncio.run(main(sys.argv[1], sys.argv[2]))
