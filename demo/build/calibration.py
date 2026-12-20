"""Capture the calibration sheet with two different healthy clips, without saving."""

import sys
from pathlib import Path

sys.path.insert(0, str(Path("../../backend").resolve()))
sys.dont_write_bytecode = True
from generate_synthetic_demo import synthesize_fan, SR, sf
from playwright.sync_api import sync_playwright
from PIL import Image

C = Path("cache").resolve()
for i in [1, 2]:
    sf.write(C / f"Fan-024-{i}.wav", synthesize_fan(seed=26 + i), SR)
dist = Path("../../frontend/dist").resolve()
with sync_playwright() as pw:
    browser = pw.chromium.launch()
    p = browser.new_page(
        viewport={"width": 400, "height": 840},
        device_scale_factor=3,
        service_workers="block",
        is_mobile=True,
        has_touch=True,
    )

    def route(r):
        path = dist / (r.request.url.split(".test/")[-1].split("?")[0] or "index.html")
        if path.is_file():
            r.fulfill(path=path)
        else:
            r.fulfill(status=404, body="")

    p.route("**/*", route)
    p.set_default_timeout(5000)
    p.goto("https://stetho.test/")
    p.add_script_tag(path="screen_copy.js")
    p.get_by_text("Skip", exact=True).click()
    p.get_by_text("Saved", exact=True).last.click()
    p.get_by_text("Learn My Machine", exact=False).last.click()
    p.get_by_placeholder("e.g. Shop Exhaust Fan #2").fill("FAN-024")
    for i in range(3):
        if i:
            p.locator("input[type=file]").last.set_input_files(C / f"Fan-024-{i}.wav")
        p.wait_for_timeout(420)
        assert "/" not in p.locator("body").inner_text()
        p.screenshot(path=C / f"cal{i}.png")
        Image.open(C / f"cal{i}.png").resize((400, 840)).save(C / f"cal{i}_sm.png")
    browser.close()
