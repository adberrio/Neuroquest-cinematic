"""Observe an entire loop at normal speed, without supplying a single answer.

Each viewer needs about 84 seconds. Record only the public descriptions of
the pictures. Do not seek, accelerate clocks or modify application state.
"""

import argparse
import os

from playwright.sync_api import sync_playwright

# Each trial has three distinct reasoning captions, one answer and one
# post-choice interval. A fifth appearance of the first stimulus closes
# the loop. These checks are independent of the app's event generator.
TRIALS = [
    ("helmet, head, shoe", "foot"),
    ("chalk, blackboard, pencil", "paper"),
    ("lid, jar, cap", "bottle"),
    ("key, padlock, password", "account"),
]


def observe(browser, base, stereo):
    label = "stereo" if stereo else "web"
    page = browser.new_page(
        viewport={"width": 812, "height": 375} if stereo else {"width": 390, "height": 844},
        is_mobile=True,
        has_touch=True,
        device_scale_factor=1,
        reduced_motion="no-preference",
    )
    errors = []
    page.on("pageerror", lambda error: errors.append(str(error)))
    if stereo:
        # Stationary touch fallback leaves the reticle parked without dwells.
        page.add_init_script("""Object.defineProperty(window, 'DeviceOrientationEvent', {
            configurable:true,
            value:class { static requestPermission() {return Promise.resolve('denied')} }
        })""")
    page.add_init_script("""
        window.playbackLog = [];
        const changes = new MutationObserver(()=>{
            const message = document.querySelector('#film')?.getAttribute('aria-label')
                || document.querySelector('#description')?.textContent || '';
            if(!message.startsWith('A virtual participant sees ')) return;
            if(playbackLog.at(-1)?.message === message) return;
            playbackLog.push({message, at:performance.now()});
            if(playbackLog.length === 21) changes.disconnect();
        });
        changes.observe(document, {subtree:true, attributeFilter:['aria-label'], childList:true});
    """)
    page.goto(base + ("cardboard.html" if stereo else "index.html"))
    if stereo:
        page.locator("#enter:enabled").tap()
        page.locator("#vr.split").wait_for()
    page.wait_for_function("window.playbackLog.length >= 1")
    print(f"Watching {label} in real time", flush=True)
    page.wait_for_function("window.playbackLog.length === 21", polling=250, timeout=116000)
    records = page.evaluate("window.playbackLog")
    assert not errors, errors
    assert page.locator("#fallback").is_hidden()
    assert page.locator("#space" if stereo else "#brain").is_visible()
    for i, (pictures, answer) in enumerate(TRIALS):
        rows = [r["message"] for r in records[5 * i : 5 * i + 5]]
        assert len(set(rows)) == 5 and all(pictures in row for row in rows), rows
        assert all("She selects" not in row and "She chose" not in row for row in rows[:3]), rows
        obj = answer if answer == "paper" else "the " + answer
        assert "She selects " + obj + "." in rows[3], rows
        assert "She chose " + obj + ". Simulated BOLD lingers" in rows[4], rows
        print(f"PASS {label}  {pictures}  →  {answer}  →  delayed response", flush=True)
    assert records[-1]["message"] == records[0]["message"]
    duration = (records[-1]["at"] - records[0]["at"]) / 1000
    assert 81 < duration < 90, duration
    print(f"PASS {label}  all 20 stages, automatic restart after {duration:.2f} s", flush=True)
    page.close()
    return records


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("url", nargs="?", default="http://127.0.0.1:4111/")
    parser.add_argument("--viewer", choices=["web", "stereo"])
    args = parser.parse_args()
    base = args.url.rstrip("/") + "/"
    with sync_playwright() as engine:
        browser = engine.chromium.launch(
            executable_path=os.environ.get("CHROMIUM", "/usr/bin/chromium"),
            args=["--enable-unsafe-swiftshader", "--use-angle=swiftshader", "--disable-dev-shm-usage"],
        )
        try:
            if args.viewer != "stereo":
                web = observe(browser, base, False)
            if args.viewer != "web":
                stereo = observe(browser, base, True)
            if not args.viewer:
                for w, v in zip(web, stereo, strict=True):
                    assert v["message"].startswith(w["message"]), (w, v)
                print("PASS web and stereo display matching trial captions")
        finally:
            browser.close()


if __name__ == "__main__":
    main()
