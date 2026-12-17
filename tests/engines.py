"""Optional cross-engine smoke checks for a served, WebGL-enabled build."""

import argparse
import os

from playwright.sync_api import sync_playwright


def smoke(browser, name, base):
    errors = []
    page = browser.new_page(viewport={"width": 960, "height": 610}, reduced_motion="reduce")
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.on(
        "console",
        lambda msg: errors.append(msg.text[:400])
        if "Shader Error" in msg.text or "GL_INVALID" in msg.text
        else None,
    )
    print(f"{name} {browser.version}", flush=True)
    page.goto(base + "index.html#anatomy")
    page.wait_for_function("""() => document.querySelector("#loading").hidden ||
                             !document.querySelector("#fallback").hidden""")
    assert page.locator("#fallback").is_hidden(), "Enable WebGL 2 in this engine"
    page.wait_for_selector("#chapters button")
    assert page.locator("[data-roi]:visible").count() == 2
    assert page.locator("[data-focus=study]").get_attribute("aria-pressed") == "true"
    page.locator("[data-focus=network]").click()
    assert "focus=network" in page.locator("#vr-link").get_attribute("href")
    page.locator("[data-focus=study]").click()
    print(f"PASS {name} two study labels and both visualization modes", flush=True)
    page.locator("#play").click()
    page.locator("#chapters button").nth(3).click()
    assert "She selects" in page.locator("#narration").inner_text()
    assert page.locator("#trace").evaluate("c=>c.width>0 && c.height>0")
    page.locator("#bold").click()
    assert page.locator("#bold").get_attribute("aria-pressed") == "false"
    page.locator("#bold").click()
    print(f"PASS {name} automatic choice, stage seek and layers", flush=True)
    for mode in ["anatomy", "interior", "section", "networks"]:
        page.mouse.move(18, 12)
        page.locator(f"button[data-mode={mode}]").click()
        page.wait_for_function("""() => document.querySelector("#loading").hidden""")
        assert page.locator("#app").get_attribute("data-mode") == mode
        assert page.locator("#problem").is_hidden()
        assert page.locator("#fallback").is_hidden()
        # Force a composite, including a frame after the asset becomes available.
        page.locator("#brain").screenshot()
        print(f"PASS {name} {mode}", flush=True)
    page.goto(base + "index.html#study")
    page.wait_for_function("document.querySelector('.study img')?.naturalWidth > 0")
    assert "7.47" in page.locator(".study").inner_text()
    print(f"PASS {name} study", flush=True)
    page.goto(base + "cardboard.html")
    page.locator("#enter:enabled").click()
    page.locator("#vr.split").wait_for()
    assert page.locator(".reticle:visible").count() == 2
    assert page.locator("#fallback").is_hidden()
    page.wait_for_function("document.querySelector('#description').textContent.includes('Simulation')")
    page.locator("#space").screenshot()
    # WebKit may consume Escape to leave native full screen. Test the in-view Exit button.
    page.locator(".exit:visible").first.click()
    page.locator("#setup").wait_for()
    print(f"PASS {name} split screen and exit", flush=True)
    assert not errors, errors
    page.close()


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("url", nargs="?", default="http://127.0.0.1:4111/")
    parser.add_argument("--engine", action="append", choices=["firefox", "webkit"])
    parser.add_argument(
        "--headed-firefox", action="store_true", help="Run Firefox in a display session for WebGL"
    )
    args = parser.parse_args()
    with sync_playwright() as pw:
        for name in args.engine or ["webkit", "firefox"]:
            options = {}
            if name == "firefox" and args.headed_firefox:
                options.update(headless=False, firefox_user_prefs={"webgl.force-enabled": True})
            path = os.environ.get(name.upper() + "_EXECUTABLE")
            if path:
                options["executable_path"] = path
            browser = getattr(pw, name).launch(**options)
            try:
                smoke(browser, name, args.url.rstrip("/") + "/")
            finally:
                browser.close()


if __name__ == "__main__":
    main()
