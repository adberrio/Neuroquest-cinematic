"""End-to-end tests against a served checkout. See README for invocation.
Use Chromium with a real WebGL 2 context (software rendering is fine).
"""

import argparse
import os
from urllib.parse import urlparse, parse_qs

from playwright.sync_api import sync_playwright

arg = argparse.ArgumentParser()
arg.add_argument("url", nargs="?", default="http://127.0.0.1:4111/")
arg.add_argument("--axe", help="Optional local path to axe.min.js")
arg.add_argument(
    "--only", choices=["desktop", "mobile", "documentary", "intro", "failure", "vr", "motion", "focus"]
)
args = arg.parse_args()
base = args.url.rstrip("/") + "/"
errors = []
checks = []


def ok(check, description):
    assert check, description
    print("PASS", description, flush=True)
    checks.append(description)


def watch(p):
    p.set_default_timeout(30000)
    p.on("pageerror", lambda error: errors.append(str(error)))
    p.on(
        "console",
        lambda m: errors.append(m.text[:600])
        if ("Shader Error" in m.text or "GL_INVALID" in m.text or "INVALID_OPERATION" in m.text)
        else None,
    )
    p.on(
        "request",
        lambda q: errors.append("Unexpected external fetch " + q.url)
        if q.url.startswith("http") and urlparse(q.url).netloc != urlparse(base).netloc
        else None,
    )
    return p


def setup(w=1060, h=720, phone=False, reduced=True):
    return watch(
        browser.new_page(
            viewport={"width": w, "height": h},
            has_touch=phone,
            is_mobile=phone,
            device_scale_factor=1,
            reduced_motion="reduce" if reduced else "no-preference",
        )
    )


def idle(p):
    p.wait_for_function(
        "document.getElementById('loading').hidden && document.getElementById('problem').hidden"
    )
    p.evaluate(
        "()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve(true))))"
    )


def click(p, selector):
    p.locator(selector).first.click()


def axe(p, name):
    if not args.axe:
        return
    if not p.evaluate("Boolean(window.axe)"):
        p.add_script_tag(path=args.axe)
    issues = p.evaluate("""async()=> (await axe.run(document)).violations.map(
       v=>[v.id,v.nodes.map(n=>n.target)])""")
    ok(not issues, "axe " + name + " " + str(issues))


def mode(p, key):
    click(p, 'button[data-mode="' + key + '"]')
    idle(p)
    assert p.locator("#app").get_attribute("data-mode") == key


def value(p, id, value):
    p.locator("#" + id).evaluate(
        """(el,v)=>{el.value=v;el.dispatchEvent(new Event('input',{bubbles:true}))}""", value
    )


def link_state(p, key, url="#vr-link"):
    q = parse_qs(urlparse(p.locator(url).get_attribute("href")).query)
    return q.get(key, [""])[0]


def check_guides(p):
    labels = p.locator("[data-roi]")
    assert labels.count() == 2
    for i, name in enumerate(["Right precuneus", "Right cerebral white matter"]):
        el = labels.nth(i)
        assert name in " ".join(el.inner_text().split()), el.inner_text()
        assert el.evaluate("""b => {
            const r=b.getBoundingClientRect();
            return b.clientHeight>=24 && b.scrollWidth<=b.clientWidth+1
                && b.clientHeight>=b.scrollHeight-1 && !b.closest('[inert]')
                && getComputedStyle(b.parentElement).opacity==='1'
                && b.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2));
        }"""), (name, p.viewport_size)


def focus():
    p = setup(1121, 690)
    p.goto(base + "index.html?time=5&playing=false&focus=unknown")
    idle(p)
    assert link_state(p, "focus") == "study"
    p.mouse.move(752, 330)
    p.mouse.down()
    p.mouse.move(825, 355, steps=3)
    check_guides(p)
    p.mouse.up()
    click(p, "#label-toggle")
    for index in range(5):
        p.locator("#chapters button").nth(index).click()
        check_guides(p)
    ok(True, "both study names stay legible on orbit and across five stages with network labels off")
    click(p, "[data-roi=precuneus]")
    idle(p)
    check_guides(p)
    assert link_state(p, "view") == "medial" and link_state(p, "side") == "R"
    assert p.locator(".study[open]").is_visible()
    click(p, "[data-roi=white]")
    idle(p)
    check_guides(p)
    ok(
        link_state(p, "mode") == "interior"
        and link_state(p, "selection") == "white"
        and link_state(p, "side") == "R"
        and p.locator("#trace-location").inner_text() == "Network mean"
        and "structural" in p.locator("#article").text_content().lower(),
        "study names expose the medial and structural references without a synthetic peak trace",
    )
    click(p, "#read-close")
    click(p, "#browse")
    click(p, "[data-region=ifg]")
    idle(p)
    check_guides(p)
    assert "Controlled retrieval" in p.locator("#article").text_content()
    assert "frontal" in p.locator("#trace-location").inner_text().lower()
    click(p, "[data-focus=network]")
    assert p.locator("#reading").is_visible()
    click(p, "#read-close")
    mode(p, "section")
    value(p, "position", -17)
    before = {
        k: link_state(p, k) for k in ["selection", "side", "time", "playing", "position", "view", "mode"]
    }
    click(p, "[data-focus=study]")
    assert all(link_state(p, k) == v for k, v in before.items())
    ok(
        before["selection"] == "ifg" and before["position"] == "-17" and before["playing"] == "false",
        "independent region, notes, cortical trace, time, cut and pose survive focus changes",
    )
    p.close()


def documentary():
    p = setup(862, 564, phone=True, reduced=False)
    p.goto(base + "index.html")
    idle(p)
    ok(
        p.locator("#opening").is_hidden() and p.locator("#film").is_visible(),
        "default entry goes directly to the film",
    )
    ok(
        p.locator("#play").get_attribute("aria-label").startswith("Pause"),
        "automatic playback, no start or answers required",
    )
    p.wait_for_function(
        "document.querySelector('#phase').textContent==='Making a choice'", timeout=36000
    )
    ok(
        p.locator("#app.resting").count() == 1 and p.locator("#play").is_visible(),
        "watching dims the tools but leaves playback in reach",
    )
    click(p, "#play")
    idle(p)
    assert p.locator("#app.resting").count() == 0
    ok(
        "foot" in p.locator("#narration").inner_text() and link_state(p, "playing") == "false",
        "the participant answers the first trial without any input",
    )

    def canvas(id):
        return p.locator("#" + id).evaluate("c=>c.toDataURL()")

    a = canvas("film")
    graph = canvas("trace")
    film = p.locator("#film").bounding_box()
    for u in [0.40, 0.565, 0.73, 0.90]:
        p.touchscreen.tap(film["x"] + u * film["width"], film["y"] + 0.72 * film["height"])
    p.wait_for_timeout(400)
    ok(
        a == canvas("film") and graph == canvas("trace") and p.locator("#reading").is_hidden(),
        "paused film, chart and non-interactive pictures",
    )
    ok(
        p.locator("#film-frame :is(button,input,a,select,[tabindex])").count() == 0,
        "no response controls",
    )
    click(p, "#chapters button:nth-child(4)")
    click(p, "[data-step=next]")
    assert "delayed" in p.locator("#phase").inner_text().lower()
    click(p, "[data-step=next]")
    ok(
        p.locator("#trial-count").inner_text() == "02 / 04" and link_state(p, "playing") == "false",
        "stage stepping crosses trials without resuming",
    )
    click(p, "#chapters button:nth-child(3)")
    assert "book" in p.locator("#narration").inner_text()
    click(p, "#chapters button:nth-child(4)")
    assert "paper" in p.locator("#narration").inner_text()
    for answer in ["bottle", "account", "foot"]:
        click(p, "[data-step=next-trial]")
        click(p, "#chapters button:nth-child(4)")
        assert answer in p.locator("#narration").inner_text()
    ok(True, "all four scripted selections, next trial and wrap")
    click(p, "[data-step=back-trial]")
    click(p, "[data-step=previous]")
    assert p.locator("#trial-count").inner_text() == "03 / 04"
    click(p, "#model-info")
    ok(
        "scripted" in p.locator("#model").inner_text() and "fMRI" in p.locator("#model").inner_text(),
        "visible simulation method and limits",
    )
    ok(
        p.locator("#model-stage").inner_text() == p.locator("#phase").inner_text()
        and "Handwerker" in p.locator("#model-source").inner_text()
        and p.locator("#model-source").get_attribute("href").endswith("10.1016/j.neuroimage.2003.11.029")
        and "bottle" in p.locator("#model-example").inner_text(),
        "current trial, stage and hemodynamic evidence stay together",
    )
    axe(p, "simulation method")
    p.keyboard.press("Escape")
    click(p, "[data-step=replay]")
    p.wait_for_function("document.querySelector('#phase').textContent.includes('Seeing')")
    now = link_state(p, "time")
    p.wait_for_function(
        "prior=>new URL(document.querySelector('#vr-link').href).searchParams.get('time')!==prior",
        arg=now,
    )
    ok(
        link_state(p, "playing") == "true" and p.locator("#trial-count").inner_text() == "03 / 04",
        "replay restarts the same analogy",
    )
    p.locator("#brain").focus()
    p.keyboard.press("Space")
    p.keyboard.press(".")
    assert link_state(p, "playing") == "false"
    click(p, "#bold")
    click(p, "[data-focus=network]")
    t = link_state(p, "time")
    click(p, "#vr-link")
    p.locator("#touch:enabled").wait_for()
    click(p, "#touch")
    p.wait_for_function("document.querySelector('#description').textContent.length>0")
    assert "bottle" in p.locator("#description").text_content()
    assert link_state(p, "focus", "#back") == "network"
    click(p, ".exit")
    click(p, "#back")
    idle(p)
    ok(
        link_state(p, "time") == t
        and link_state(p, "playing") == "false"
        and link_state(p, "bold") == "false"
        and link_state(p, "focus") == "network",
        "web and phone handoff preserves focus, time, pause and layers",
    )
    p.close()


def desktop():
    p = setup()
    p.goto(base + "index.html?playing=false&time=4")
    idle(p)
    ok(p.locator("#opening").is_hidden(), "the scripted task is immediately accessible")
    ok(
        link_state(p, "focus") == "study"
        and p.locator("[data-focus=study]").get_attribute("aria-pressed") == "true"
        and p.locator("#labels button").count() == 0,
        "Study ROIs is the default and suppresses automatic network labels",
    )
    check_guides(p)
    axe(p, "study focus")
    click(p, "[data-focus=network]")
    ok(link_state(p, "focus") == "network", "Full Network is a separate focus, independent of Anatomy")
    p.locator("#labels button").first.wait_for()
    ok(p.locator("#labels button").count() >= 2, "projected atlas labels appear")
    axe(p, "anatomy")
    click(p, "#labels button")
    ok(p.locator("#reading").is_visible(), "anatomical label opens notes")
    click(p, "#read-close")
    click(p, "#restore")
    p.mouse.move(485, 345)
    p.mouse.down()
    p.mouse.move(567, 373, steps=4)
    p.mouse.up()
    p.mouse.wheel(0, -100)
    ok(p.locator("#view-title").inner_text() == "Custom view", "mouse orbit and wheel input")
    p.keyboard.press("r")
    for view in ["left", "right", "anterior", "posterior", "inferior", "superior", "medial", "home"]:
        click(p, "#view")
        click(p, 'button[data-view="' + view + '"]')
        assert link_state(p, "view") == view
    ok(True, "seven standard views and home")
    p.locator("#brain").focus()
    p.keyboard.press("s")
    axe(p, "index")
    ok(p.locator("[data-region]").count() == 8, "six literature landmarks and two replication labels")
    p.locator("#find").fill("precun")
    p.keyboard.press("Enter")
    p.locator("#article .study").wait_for()
    ok(
        link_state(p, "selection") == "precuneus"
        and link_state(p, "side") == "R"
        and link_state(p, "view") == "medial",
        "keyboard index locates the right medial precuneus",
    )
    assert p.locator(".study[open]").count() == 1
    axe(p, "study")
    study = p.locator(".study").inner_text()
    ok(
        all(x in study for x in ["7.47", "6.86", ".003", ".017", "5 voxels", "1 voxel", "−66"]),
        "exact fMRI statistics",
    )
    click(p, "[data-action=figure]")
    p.wait_for_function("document.querySelector('#figure img').naturalWidth>0")
    ok(p.locator("#figure").is_visible(), "original Mango figure")
    p.keyboard.press("Escape")
    click(p, ".bibliography summary")
    ok(p.locator(".bibliography li a").count() >= 2, "expandable scientific references")
    click(p, "#read-close")
    for m in ["interior", "section", "networks", "anatomy"]:
        mode(p, m)
        assert link_state(p, "selection") == "precuneus" and link_state(p, "side") == "R"
    ok(True, "selection and side persist through all modes")
    click(p, "#restore")
    mode(p, "interior")
    axe(p, "interior")
    value(p, "opacity", 48)
    ok(p.locator("#percent").inner_text() == "48%", "continuous cortical opacity")
    click(p, "#shell")
    assert p.locator("#percent").inner_text() == "0%"
    click(p, "#shell")
    click(p, "#browse")
    click(p, "[data-region=white]")
    click(p, "[data-action=isolate]")
    ok("Show surrounds" in p.locator("#article").inner_text(), "isolation with focus")
    click(p, "[data-action=isolate]")
    click(p, "[data-action=focus]")
    click(p, "[data-action=focus]")
    click(p, "#read-close")
    mode(p, "section")
    axe(p, "section")
    for name in ["coronal", "axial", "sagittal"]:
        click(p, 'button[data-plane="' + name + '"]')
        value(p, "position", 15)
        assert link_state(p, "position") == "15"
        click(p, "#reverse")
        assert link_state(p, "flip") == "true"
        click(p, "#slice")
        click(p, "#mri")
        ok(
            p.locator("#mri").get_attribute("aria-pressed") == "true",
            name + " reversal, isolated slice, grayscale T1",
        )
        click(p, "#mri")
        click(p, "#slice")
        click(p, "#reverse")
    click(p, "#browse")
    click(p, "[data-region=precuneus]")
    ok(int(link_state(p, "position")) > 0, "section index locates the right precuneus")
    click(p, "#read-close")
    mode(p, "networks")
    axe(p, "networks")
    p.locator("#tract").select_option("SLF")
    click(p, "#one-tract")
    assert p.locator("#one-tract").get_attribute("aria-pressed") == "true"
    click(p, "#signals")
    assert link_state(p, "playing") == "false" and link_state(p, "signals") == "false"
    click(p, "#play")
    assert link_state(p, "playing") == "true"
    click(p, "#bold")
    assert link_state(p, "bold") == "false" and p.locator("#layers-off").is_visible()
    click(p, "#play")
    click(p, "#signals")
    click(p, "#bold")
    ok(
        link_state(p, "playing") == "false" and link_state(p, "signals") == "true",
        "independent display layers and playback",
    )
    click(p, "#tract-info")
    ok(
        "Functional connectivity" in p.locator("#article").inner_text(),
        "explanations separate structure, function and simulation",
    )
    click(p, "#read-close")
    click(p, "#restore")
    p.locator("#brain").focus()
    p.keyboard.press("ArrowLeft")
    p.keyboard.press("r")
    p.keyboard.press("l")
    ok(
        p.locator("#label-toggle").get_attribute("aria-pressed") == "false",
        "keyboard rotate, reset and label toggle",
    )
    p.keyboard.press("l")
    click(p, "#help")
    click(p, "#study-link")
    ok(
        p.locator(".study[open]").count() == 1 and link_state(p, "side") == "R",
        "study shortcut opens right-sided evidence",
    )
    click(p, "#read-close")
    p.goto(base + "index.html#interior")
    idle(p)
    p.goto(base + "index.html#study")
    p.locator(".study[open]").wait_for()
    p.wait_for_function("document.querySelector('.study img')?.naturalWidth>0")
    ok(
        link_state(p, "selection") == "precuneus" and link_state(p, "side") == "R",
        "in-page study link restores the right-sided evidence and image",
    )
    click(p, "#read-close")
    click(p, "#vr-link")
    p.locator("#enter:enabled").wait_for()
    ok(link_state(p, "selection", "#back") == "precuneus", "web to VR selection handoff")
    p.close()


def mobile():
    p = setup(390, 844, True)
    p.goto(base + "index.html?playing=false&time=5")
    idle(p)
    check_guides(p)
    p.locator("[data-focus=network]").tap()
    p.locator("#labels circle").first.wait_for()
    x, y = p.locator("#labels circle").first.evaluate("c=>[+c.getAttribute('cx'),+c.getAttribute('cy')]")
    p.touchscreen.tap(x, y)
    p.locator("#reading").wait_for()
    ok("undefined" not in p.locator("#article").inner_text(), "phone surface tap opens a reading sheet")
    clip = p.locator("#film").bounding_box()
    drawer = p.locator("#reading").bounding_box()
    ok(
        clip
        and clip["height"] >= 48
        and clip["y"] + clip["height"] <= drawer["y"] + 1
        and p.locator("#transport").is_visible()
        and p.locator("#phase").is_visible(),
        "the compact participant and stage remain visible above the reading sheet",
    )
    click(p, "#read-close")
    click(p, "#restore")
    cdp = p.context.new_cdp_session(p)

    def touch(event, coords):
        cdp.send(
            "Input.dispatchTouchEvent",
            dict(type=event, touchPoints=[dict(x=x, y=y, id=i) for i, (x, y) in enumerate(coords)]),
        )

    touch("touchStart", [(155, 212)])
    touch("touchMove", [(193, 235)])
    touch("touchMove", [(214, 254)])
    touch("touchEnd", [])
    p.wait_for_function("document.getElementById('view-title').textContent==='Custom view'")
    touch("touchStart", [(150, 210), (230, 210)])
    touch("touchMove", [(108, 210), (270, 210)])
    touch("touchEnd", [])
    # Wait for the post-gesture label pass even under slow software WebGL.
    p.wait_for_function("""() => {
        const labels = document.querySelector('#labels');
        return !labels.inert && !labels.querySelector('button');
    }""")
    ok(p.locator("#labels button").count() == 0, "real touch orbit and pinch zoom")
    check_guides(p)
    p.locator("[data-focus=study]").tap()
    click(p, "#reset")
    axe(p, "phone anatomy")
    for width, height in [(320, 568), (320, 640), (393, 852), (844, 390), (768, 1024)]:
        p.set_viewport_size({"width": width, "height": height})
        for m in ["interior", "section", "networks", "anatomy"]:
            mode(p, m)
            outside = p.evaluate("""()=>[...document.querySelectorAll(
                '.topbar button, .topbar a, .lower button, .lower select, .lower input, #study-band button, #transport button, #story button, #film, #trace'
              )].filter(x=>x.offsetWidth).filter(x=>{
                const r=x.getBoundingClientRect();
                return r.x<-.01||r.right>innerWidth+.01||r.y<0||r.bottom>innerHeight+.01
              }).map(x=>x.id||x.innerText)""")
            assert not outside, (width, height, m, outside)
            check_guides(p)
            assert p.locator("#trace").is_visible() and p.locator("#film").is_visible(), (
                width,
                height,
                m,
            )
        ok(True, "in-bounds controls in all modes at " + str(width) + "×" + str(height))
        if width == 320 and height == 640:
            axe(p, "compact phone")
        if width == 844:
            axe(p, "landscape phone")
    p.close()


def intro():
    p = setup(860, 540, reduced=False)
    p.goto(base + "index.html?intro=1")
    p.locator("#skip").wait_for()
    p.wait_for_function(
        """[...document.querySelectorAll('#sequence img')].every(im=>im.naturalWidth>0)"""
    )
    ok(
        p.locator("#sequence img").count() == 4 and p.locator("audio,video").count() == 0,
        "four silent scenes with loaded images",
    )
    click(p, "#skip")
    idle(p)
    ok(p.locator("#opening").is_hidden(), "skip introduction")
    click(p, "#help")
    click(p, "#replay")
    p.locator("#opening").wait_for()
    p.locator("#opening").wait_for(state="hidden", timeout=24000)
    ok(not p.locator("#app").evaluate("x=>x.inert"), "timed film hands control to the brain")
    ok(
        p.locator("#play").is_visible() and p.locator("#film").is_visible(),
        "film and playback continue after the optional opening",
    )
    p.close()


def failure():
    p = setup(820, 580)
    p.route("**/vendor/three.module.js", lambda r: r.abort())
    p.goto(base + "index.html")
    p.locator("#fallback").wait_for()
    ok(
        "could not download" in p.locator("#fallback").inner_text(),
        "missing engine modules have a retry path",
    )
    p.unroute_all()
    p.route("**/assets/anatomy/*.glb", lambda r: r.abort())
    p.goto(base + "index.html")
    p.locator("#fallback").wait_for()
    p.wait_for_function("document.querySelector('#fallback img').naturalWidth>0")
    ok(
        "Static anatomical reference" in p.locator("#fallback").text_content(),
        "failed geometry uses the labeled atlas still",
    )
    p.unroute_all()
    click(p, "#fallback button")
    idle(p)
    p.route("**/assets/sections/*.gz", lambda r: r.abort())
    click(p, "button[data-mode=section]")
    p.locator("#problem").wait_for()
    p.unroute_all()
    click(p, "#problem button")
    idle(p)
    ok(p.locator("#problem").is_hidden(), "MRI load failure and retry")
    p.route("**/assets/pathways/*.gz", lambda r: r.abort())
    p.goto(base + "index.html?mode=networks")
    p.locator("#problem").wait_for()
    p.unroute_all()
    click(p, "#problem button")
    idle(p)
    ok(p.locator("#problem").is_hidden(), "tractography load failure and retry")
    p.close()
    p = setup(800, 520)
    p.add_init_script(
        """const get=HTMLCanvasElement.prototype.getContext;HTMLCanvasElement.prototype.getContext=function(k,...args){return k==='webgl2'?null:get.call(this,k,...args)}"""
    )
    p.goto(base + "cardboard.html")
    p.locator("#fallback").wait_for()
    ok(p.locator("#fallback img").is_visible(), "no WebGL in VR shows a labeled static image")
    p.close()


def headset(permission):
    p = setup(844, 390, True)
    p.add_init_script(
        """Object.defineProperty(window,'DeviceOrientationEvent',{
       configurable:true, value:class {
        static requestPermission(){window.requested=(window.requested||0)+1;return Promise.resolve('"""
        + permission
        + """');}
       }});
       Object.defineProperty(screen.orientation,'angle',{get:()=>90});
       window.orient=(a,g)=>{const e=new Event('deviceorientation');
         Object.assign(e,{alpha:a,beta:0,gamma:g});dispatchEvent(e)};
       """
    )
    p.goto(base + "cardboard.html")
    p.locator("#enter:enabled").wait_for()
    value(p, "dwell", 0.8)
    return p


def vr():
    p = headset("denied")
    axe(p, "VR setup")
    click(p, "#enter")
    p.locator("#vr.split").wait_for()
    ok(
        p.evaluate("window.requested") == 1
        and "Motion unavailable" in p.locator("#spoken").inner_text(),
        "denied motion permission leaves split touch input",
    )
    ok(p.locator(".eye:visible").count() == 2, "split screen and two reticles")
    p.wait_for_timeout(1100)
    assert not link_state(p, "selection", "#back")
    assert link_state(p, "focus", "#back") == "study"
    p.touchscreen.tap(793, 256)
    assert link_state(p, "focus", "#back") == "network"
    p.touchscreen.tap(51, 256)
    ok(link_state(p, "focus", "#back") == "study", "stereo focus buttons work in both eyes")
    # A tap on the interior target in the right eye.
    p.touchscreen.tap(587, 298)
    p.wait_for_function("document.querySelector('#back').href.includes('playing=false')")
    p.touchscreen.tap(258, 298)
    t = link_state(p, "time", "#back")
    p.touchscreen.tap(146, 81)
    ok(
        link_state(p, "time", "#back") == t and not link_state(p, "selection", "#back"),
        "stereo film pictures are inert",
    )
    p.touchscreen.tap(375, 219)
    ok(
        link_state(p, "signals", "#back") == "true" and link_state(p, "bold", "#back") == "false",
        "VR layer control",
    )
    p.touchscreen.tap(50, 219)
    ok("132%" in p.locator("#spoken").text_content(), "stereo zoom")
    p.touchscreen.tap(587, 330)
    p.wait_for_function("""document.querySelector('#back').href.includes('mode=interior')""")
    ok(True, "stereo touch pick from right eye")
    p.touchscreen.tap(74, 364)
    ok(link_state(p, "opacity", "#back") == "0", "VR opacity preset")
    click(p, ".recenter")
    ok(p.locator("#spoken").inner_text() == "Centered", "recenter")
    # A viewer's capacitive button can also send a touch at the midpoint.
    cdp = p.context.new_cdp_session(p)
    cdp.send("Input.dispatchTouchEvent", {"type": "touchStart", "touchPoints": [{"x": 211, "y": 195}]})
    p.wait_for_timeout(850)
    cdp.send("Input.dispatchTouchEvent", {"type": "touchEnd", "touchPoints": []})
    ok(
        p.locator(".eye .toast").first.is_visible() and not link_state(p, "selection", "#back"),
        "long press recenters without selecting the brain",
    )
    p.touchscreen.tap(258, 331)
    p.wait_for_function("""document.querySelector('#back').href.includes('mode=section')""")
    p.touchscreen.tap(258, 364)
    ok(link_state(p, "position", "#back") == "5", "incremental VR section")
    p.touchscreen.tap(346, 331)
    p.wait_for_function("""document.querySelector('#back').href.includes('mode=networks')""")
    p.touchscreen.tap(74, 364)
    p.touchscreen.tap(343, 298)
    ok(
        link_state(p, "tract", "#back") == "ILF" and link_state(p, "playing", "#back") == "true",
        "VR pathway and play controls",
    )
    p.touchscreen.tap(77, 331)
    p.touchscreen.tap(473, 159)
    assert link_state(p, "selection", "#back") == "precuneus"
    assert link_state(p, "view", "#back") == "medial"
    p.touchscreen.tap(371, 159)
    ok(
        link_state(p, "selection", "#back") == "white"
        and link_state(p, "mode", "#back") == "interior"
        and "Structural guide" in p.locator("#spoken").inner_text(),
        "both persistent VR names select their right-sided reference",
    )
    click(p, ".exit")
    p.locator("#setup").wait_for()
    click(p, "#touch")
    ok(
        p.locator(".eye:visible").count() == 1 and p.evaluate("window.requested") == 1,
        "single view needs no further permission",
    )
    axe(p, "touch viewer")
    p.set_viewport_size({"width": 390, "height": 844})
    p.keyboard.press("Escape")
    p.locator("#setup").wait_for()
    click(p, "#enter")
    ok("sideways" in p.locator("#status").inner_text(), "portrait VR orientation guidance")
    p.close()


def motion():
    p = headset("granted")
    click(p, "#enter")
    p.locator("#vr.split").wait_for()
    p.wait_for_function(
        """document.querySelector('#spoken').textContent.includes('No motion data')""", timeout=8500
    )
    ok(True, "granted permission without samples switches to drag")
    click(p, ".exit")
    click(p, "#enter")
    p.locator("#vr.split").wait_for()
    p.evaluate("orient(0,-90)")
    p.wait_for_function("""document.querySelector('#spoken').textContent.includes('tracking on')""")
    p.wait_for_timeout(520)
    p.evaluate("orient(10,-63.4)")
    p.wait_for_function(
        """document.querySelector('#back').href.includes('mode=interior')""", timeout=14000
    )
    ok(True, "simulated yaw and pitch dwell on Interior")
    p.evaluate("orient(-10,-63.4)")
    p.wait_for_function(
        """document.querySelector('#back').href.includes('mode=section')""", timeout=14000
    )
    p.evaluate("orient(-10,-58.2)")
    p.wait_for_function("""document.querySelector('#back').href.includes('position=5')""", timeout=14000)
    p.wait_for_timeout(1300)
    ok(link_state(p, "position", "#back") == "5", "holding gaze triggers one section step")
    p.evaluate("orient(10,-69.3)")
    p.wait_for_function("document.querySelector('#back').href.includes('playing=false')", timeout=14000)
    ok(True, "gaze pauses the automatic film")
    p.evaluate("orient(26,-65.6)")
    p.wait_for_function("document.querySelector('#back').href.includes('mode=anatomy')", timeout=14000)
    p.evaluate("orient(8,-87)")
    p.wait_for_function("document.querySelector('#back').href.includes('selection=ifg')", timeout=14000)
    ok(link_state(p, "side", "#back") == "L", "gaze selects the left inferior frontal gyrus")
    for alpha, focus in [(-31, "network"), (31, "study")]:
        p.evaluate(f"orient({alpha},-79)")
        p.wait_for_function(
            "v=>document.querySelector('#back').href.includes('focus='+v)", arg=focus, timeout=14000
        )
        assert link_state(p, "selection", "#back") == "ifg"
    ok(True, "gaze switches focus without clearing an independent literature selection")
    p.keyboard.press("Escape")
    p.locator("#setup").wait_for()
    ok(p.locator("#session").is_hidden(), "VR exit returns to setup")
    p.close()


if __name__ == "__main__":
    with sync_playwright() as pw:
        browser = pw.chromium.launch(
            executable_path=os.environ.get("CHROMIUM", "/usr/bin/chromium"),
            args=["--enable-unsafe-swiftshader", "--use-angle=swiftshader", "--disable-dev-shm-usage"],
        )
        for case in [documentary, desktop, mobile, intro, failure, vr, motion, focus]:
            if args.only and args.only != case.__name__:
                continue
            case()
        browser.close()
    ok(not errors, "no uncaught page or WebGL errors, or remote fetches " + str(errors))
    print(len(checks), "end-to-end checks passed")
