"""Capture real browser views of the served site, without modifying the DOM."""

import os
import sys
from pathlib import Path

from playwright.sync_api import sync_playwright

base = (sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:4111").rstrip("/") + "/"
out = Path("docs/screenshots")
out.mkdir(parents=True, exist_ok=True)


def wait(page):
    page.wait_for_function("""document.querySelector('#loading').hidden &&
      document.querySelector('#problem').hidden && document.querySelector('#fallback').hidden""")
    page.evaluate("() => document.fonts.ready.then(() => true)")
    page.evaluate(
        "() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(() => r(true))))"
    )


def save(page, name, vr=False):
    if not vr:
        wait(page)
        page.mouse.move(6, 5)
        page.mouse.move(5, 5)
        # Wait for the camera to settle and label transitions to finish.
        page.wait_for_function(
            """() => {
          const el = document.querySelector('#labels');
          return !el.inert && Number(getComputedStyle(el).opacity) === 1;
        }""",
            timeout=60000,
        )
    else:
        page.wait_for_function(
            "document.querySelector('#setup').hidden && document.querySelector('.toast').hidden"
        )
        page.wait_for_timeout(900)
    page.screenshot(
        path=out / (name + ".jpg"), type="jpeg", quality=95, animations="disabled", timeout=90000
    )
    print(name, flush=True)


def desktop(browser):
    page = browser.new_page(viewport={"width": 1440, "height": 900})

    def frame(name, t, query=""):
        page.goto(base + f"index.html?time={t}&playing=false" + query)
        wait(page)
        page.wait_for_function(
            "performance.getEntriesByType('resource').some(r=>r.name.endsWith('detail.glb'))"
        )
        page.wait_for_timeout(950)
        if name == "study":
            page.wait_for_function("document.querySelector('.study img')?.naturalWidth>0")
        save(page, name)

    frame("observe", 1.7)
    frame("anatomy", 5.4)
    frame("full-network", 5.4, "&focus=network")
    frame("comparison", 9.6, "&focus=network")
    frame("selection", 12.15, "&focus=network")
    frame("delayed", 16.75, "&view=right&focus=network")
    frame("interior", 26.4, "&mode=interior&opacity=.23")
    frame("white-matter", 26.4, "&mode=interior&selection=white&view=right")
    frame("sagittal", 31, "&mode=section&plane=sagittal&position=8")
    frame("section", 33.3, "&mode=section&plane=coronal&position=-15")
    frame("axial", 37.45, "&mode=section&plane=axial&position=20")
    page.locator("#slice").click()
    page.locator("#mri").click()
    save(page, "t1")
    frame("networks", 51.7, "&mode=networks&focus=network")
    page.locator("#tract").select_option("SLF")
    save(page, "slf")
    frame("study", 75.1, "#study")
    page.locator("#read-close").click()
    page.locator("#restore").click()
    page.locator("#browse").click()
    page.locator("[data-region=ifg]").click()
    page.wait_for_timeout(1700)
    save(page, "literature")
    page.close()


def phone(browser):
    page = browser.new_page(
        viewport={"width": 390, "height": 844},
        has_touch=True,
        is_mobile=True,
        device_scale_factor=2,
        reduced_motion="no-preference",
    )
    page.goto(base + "index.html?playing=false&time=5.4")
    save(page, "mobile")
    page.goto(base + "index.html?playing=false&mode=interior&time=12.1")
    page.wait_for_timeout(1600)
    save(page, "mobile-interior")
    page.locator("#help").tap()
    page.locator("#study-link").tap()
    page.wait_for_function("document.querySelector('.study img')?.naturalWidth>0")
    page.wait_for_timeout(2100)
    save(page, "mobile-study")
    page.close()


def stereo(browser):
    page = browser.new_page(
        viewport={"width": 844, "height": 390},
        has_touch=True,
        is_mobile=True,
        device_scale_factor=2,
        reduced_motion="no-preference",
    )
    # Use the genuine, stationary, no-sensors fallback on the test machine.
    page.add_init_script("""Object.defineProperty(window, 'DeviceOrientationEvent', {
      configurable:true, value:class {static requestPermission(){return Promise.resolve('denied')}}})""")
    page.goto(base + "cardboard.html?time=12.1&playing=false")
    page.locator("#enter:enabled").tap()
    page.locator("#vr.split").wait_for()
    save(page, "vr", True)
    for i, name in enumerate(["interior", "section", "networks"], start=2):
        page.keyboard.press(str(i))
        page.keyboard.press(",")
        page.wait_for_function("m=>document.querySelector('#back').href.includes('mode='+m)", arg=name)
        save(page, "vr-" + name, True)
    page.close()


with sync_playwright() as engine:
    browser = engine.chromium.launch(
        executable_path=os.environ.get("CHROMIUM", "/usr/bin/chromium"),
        args=["--enable-unsafe-swiftshader", "--use-angle=swiftshader", "--disable-dev-shm-usage"],
    )
    for capture in [desktop, phone, stereo]:
        if len(sys.argv) > 2 and capture.__name__ not in sys.argv[2:]:
            continue
        capture(browser)
    browser.close()
