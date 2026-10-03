import os
from playwright.sync_api import sync_playwright
F='file://'+os.path.abspath('earnduel-paper-lab.html')
with sync_playwright() as p:
    b=p.chromium.launch(); pg=b.new_page(viewport={'width':1360,'height':900}); pg.goto(F); pg.wait_for_timeout(40000)
    pg.locator('.pp-chart').screenshot(path='lab_chart.png')
    print(pg.evaluate("PAPERLAB.E.markets.SOL.candles.length"))
