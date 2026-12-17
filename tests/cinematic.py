"""Serve the tree first. Test the real cinematic player, including optional full-length runs."""

import argparse
import math
import os
from pathlib import Path
import shutil

from playwright.sync_api import sync_playwright


def report(*args):
    print(*args, flush=True)


def launch(pw, name, headed=False):
    options = {"headless": not headed}
    path = os.environ.get(name.upper() + "_EXECUTABLE")
    if name == "chromium":
        path = path or shutil.which("chromium")
        options["args"] = [
            "--enable-unsafe-swiftshader",
            "--use-gl=angle",
            "--use-angle=swiftshader",
            "--disable-dev-shm-usage",
            "--disable-background-timer-throttling",
        ]
    if name == "firefox":
        options["firefox_user_prefs"] = {"webgl.force-enabled": True}
    if path:
        options["executable_path"] = path
    return getattr(pw, name).launch(**options)


class Viewer:
    def __init__(self, browser, base, phone=False, size=None, dpr=1, permission="denied", fast=False):
        w, h = size or ((844, 390) if phone else (990, 610))
        self.errors = []
        self.requests = set()
        mobile = phone and browser.browser_type.name != "firefox"
        p = self.page = browser.new_page(
            viewport={"width": w, "height": h},
            device_scale_factor=dpr,
            has_touch=phone,
            is_mobile=mobile,
            reduced_motion="no-preference",
        )
        p.on("pageerror", lambda err: self.errors.append(str(err)))
        p.on(
            "response",
            lambda r: self.errors.append(f"{r.status} {r.url}") if r.status >= 400 else None,
        )
        p.on(
            "requestfailed",
            lambda req: self.errors.append(f"{req.failure} {req.url}")
            if req.failure and "ABORTED" not in req.failure
            else None,
        )
        p.on("request", lambda req: self.requests.add(req.url))
        p.on(
            "console",
            lambda m: self.errors.append(m.text[:600])
            if m.type == "error"
            or any(s in m.text for s in ("Shader Error", "Film unavailable", "GL_INVALID"))
            else None,
        )
        if fast:
            p.add_init_script("""Object.defineProperty(navigator,'hardwareConcurrency',{value:8});
                                Object.defineProperty(navigator,'deviceMemory',{value:8});""")
        p.add_init_script(
            """
          window.permissionsAsked=0;
          Object.defineProperty(window,'DeviceOrientationEvent',{configurable:true,value:class extends Event{
            static requestPermission(){permissionsAsked++;return Promise.resolve('"""
            + permission
            + """')}
          }});
          window.counts=[];
          document.addEventListener('DOMContentLoaded',()=>{
             const timers=[...document.querySelectorAll('.count')];
             new MutationObserver(()=>{
               if(timers[0].textContent) counts.push(timers.map(el=>Number(el.textContent)));
             }).observe(timers[0],{childList:true});
          });"""
        )
        p.goto(base + "cinematic.html")
        p.evaluate("""async()=>{
          const {currentFilm}=await import('./src/cinema/main.js');
          const T=await import('./vendor/three.module.js');
          const story=await import('./src/cinema/story.js');
          Object.assign(window,{film:currentFilm,T,story});
          // Observe actual Web Audio scheduling, ignoring the silent unlock buffer.
          window.starts=[];
          const start=AudioBufferSourceNode.prototype.start;
          AudioBufferSourceNode.prototype.start=function(...args){
            if(this.buffer?.duration>119) starts.push([args[0],args[1],performance.now()-film().beginWait]);
            return start.apply(this,args);
          };
          await document.fonts.ready;
        }""")
        self.base = base

    def click(self, split):
        self.page.evaluate("()=>{counts.length=0;starts.length=0;permissionsAsked=0}")
        self.page.click("#begin" if split else "#preview")

    def countdown(self):
        p = self.page
        buttons = p.locator('[data-action="start"]')
        buttons.first.wait_for(state="visible", timeout=65000)
        assert buttons.all_inner_texts() == ["Start Film Now"] * 2
        assert buttons.evaluate_all("""els=>els.every(el=>{
          const r=el.getBoundingClientRect(),x=r.left+r.width/2,y=r.top+r.height/2;
          return !el.disabled&&r.height>=44&&document.elementFromPoint(x,y)?.closest('button')===el;
        })""")
        assert p.evaluate("""()=>{const c=film().clock;
          return !film().started&&!c.running&&c.time()===0&&!c.nodes.length&&c.stems.size===2
             &&counts[0].join()==='45,45'&&[...document.querySelectorAll('.count')].every(el=>el.offsetWidth>0);
        }""")
        return buttons

    def ready(self, split, early=False):
        p = self.page
        p.wait_for_function(
            "film()?.started||!document.querySelector('#problem').hidden",
            timeout=5000 if early else 110000 if split else 50000,
        )
        assert p.evaluate("!!film()?.started"), self.errors
        assert p.evaluate("permissionsAsked") == int(split)
        assert p.locator('[data-action="start"]:visible').count() == 0
        counts = p.evaluate("counts")
        if not split:
            assert not counts and p.evaluate("film().wait===0")
            return
        starts = p.evaluate("starts")
        anchor = p.evaluate("film().clock.anchor")
        assert len(starts) == 2 and all(s[:2] == [anchor, 0] for s in starts), starts
        assert p.evaluate(
            "film().clock.running&&film().clock.offset===0&&film().clock.nodes.length===2"
        )
        if early:
            assert counts[-1][0] > 1 and all(a == b for a, b in counts), counts
            assert starts[0][2] < 45000
        else:
            assert counts == [[i, i] for i in range(45, 0, -1)], counts
            assert 45000 <= starts[0][2] < 46500, starts
            report(
                "PASS matching stereo countdown and synchronized automatic start", starts[0][2], "ms"
            )

    def close(self):
        self.page.close()
        assert not self.errors, self.errors
        assert all(x.startswith(self.base) or x.startswith("data:") for x in self.requests), (
            self.requests
        )


def full_length(browser, base, split):
    v = Viewer(browser, base, split, size=(696, 348) if split else (856, 528))
    p = v.page
    p.on("console", lambda m: report(m.text) if m.text.startswith("Observed") else None)
    p.click("#subtitles")
    v.click(split)
    # Observe the elapsed time without seeking or changing any player state.
    p.evaluate("""()=>{
      window.run={scenes:new Set(), captions:new Set(), choices:new Set(), issues:[],
                  gaps:[],last:-1,note:false,title:false,seen:false,started:0,done:false};
      const {clock}=film();
      window.audio=clock;
      window.output=clock.audio;
      function read(){
        const s=film(),r=run;
        if(!s){r.ended=performance.now();r.done=true;return}
        if(s.started&&s.time!==undefined&&s.time!==r.last){
          const t=s.time,c=story.sceneAt(t);
          if(!r.seen){r.started=performance.now();r.seen=true;
             r.lengths=[...clock.stems].map(([name,b])=>[name,b.duration,b.numberOfChannels]);
          }else r.gaps.push(t-r.last);
          if(t<r.last||!clock.running||clock.audio.state!=='running'||clock.nodes.length!==2)r.issues.push('clock '+t);
          if(!r.scenes.has(c)) console.info("Observed",c,t,(performance.now()-r.started)/1000);
          r.last=t;r.scenes.add(c);
          const lines=document.querySelectorAll('.subtitle');
          if(lines[0].textContent!==story.captionAt(t)||lines[0].textContent!==lines[1].textContent)r.issues.push('text '+t);
          if(lines[0].textContent)r.captions.add(lines[0].textContent);
          if(t>=16&&t<39){
            const f=s.gallery.left.frame;
            if(f.chosen)r.choices.add(f.trialIndex);
            if(f.pose!==story.participant(t).pose || t-s.gallery.right.sampleTime>.28)r.issues.push('trial '+t);
            const u=s.gallery.brain.parts.find(p=>p.isCortex).uniforms;
            if(t>17&&Math.abs(u.activity.value[3]-story.physiology(t,true)*.31)>.001)r.issues.push('blood '+t);
          }
          if(s.micro.cortex.root.visible!==(c===3)||s.micro.myelin.root.visible!==(c===4))r.issues.push('tissue '+t);
          if(t>60&&t<62&&document.querySelector('.disclaimer').textContent===story.simulationNote)r.note=true;
          if(t>117&&Number(document.querySelector('.finale').style.opacity)>.95)r.title=true;
        }
        requestAnimationFrame(read);
      }
      requestAnimationFrame(read);
    }""")
    v.ready(split)
    report("Monitoring two minutes of automatic playback", "stereo" if split else "desktop")
    try:
        p.wait_for_function("run.done", timeout=165000)
    except Exception:
        report(
            "Clock on timeout",
            p.evaluate(
                "()=>[run.last,run.issues.slice(-3),audio.audio.state,audio.audio.currentTime,performance.now()-run.started,film()?.time]"
            ),
            v.errors,
        )
        raise
    p.wait_for_function("output.state==='closed'&&!document.fullscreenElement")
    out = p.evaluate("""()=>{
        const r=run;
        return {wall:(r.ended-r.started)/1000,last:r.last,scenes:[...r.scenes],
                frames:r.gaps.length+1, longest:Math.max(...r.gaps),issues:r.issues.slice(0,5),
                missed:story.captions.map(x=>x[2]).filter(c=>!r.captions.has(c)),
                choices:[...r.choices],note:r.note,title:r.title,lengths:r.lengths}
    }""")
    report("Automatic run", out)
    assert not out["issues"] and not out["missed"] and out["scenes"] == list(range(6)), out
    assert 117 < out["wall"] < 124 and out["last"] > 119 and out["choices"] == [1, 2]
    assert out["note"] and out["title"]
    assert [x[0] for x in out["lengths"]] == ["voice", "score"]
    assert all(abs(b[1] - 120) < 0.15 for b in out["lengths"])
    assert p.locator("#home").is_visible() and p.locator("#theater").is_hidden()
    v.close()


def pose(p, t, yaw=0, pitch=0):
    return p.evaluate(
        """async([time,yaw,pitch])=>{
        const s=film(),r=Math.PI/180;
        s.clock.seek(time);
        s.head.reset();
        s.head.look(-yaw*r,pitch*r);
        await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve(1))));
        const g=s.gallery;
        const stage=[g.left.stage,g.brain.root,g.right.stage];
        const visible=stage.map(ob=>ob.visible);
        const shot=stage.map(ob=>ob.getWorldPosition(new T.Vector3()).toArray());
        const cells=[s.micro.cortex,s.micro.myelin].map(obj=>obj.root.visible&&obj.root.children.filter(x=>x.visible).length);
        const pos=s.rig.camera.getWorldDirection(new T.Vector3());
        const yawNow=Math.atan2(pos.x,-pos.z)/r;
        const traces=g.right.plots.map(({trace})=>trace.material.map.version);
        return {visible,shot,cell:cells,yaw:yawNow,triangles:s.rig.display.renderer.info.render.triangles,
           guides:g.brain.guides.filter(x=>x.label.visible).map(x=>x.id),
           title:document.querySelector('.finale').style.opacity,
           caption:document.querySelector('.subtitle').textContent,
           phase:g.left.frame?.stageIndex, chosen:g.left.frame?.chosen, traces,
           note:document.querySelector('.disclaimer').textContent, hint:document.querySelector('.hint').textContent};
    }""",
        [t, yaw, pitch],
    )


def verify_views(p):
    p.evaluate("film().clock.pause()")
    center = pose(p, 23.4)
    assert center["visible"] == [False, True, False]
    assert center["caption"].startswith("Using functional")
    left = pose(p, 23.4, -55)
    assert left["phase"] == 2 and not left["chosen"] and left["visible"] == [True, True, False]
    answer = pose(p, 24.6, -55)
    assert answer["phase"] == 3 and answer["chosen"]
    right = pose(p, 24.6, 55)
    assert right["visible"] == [False, True, True]
    assert center["shot"] == left["shot"] == right["shot"]
    for (x, y, z), yaw, distance in zip(center["shot"], [-55, 0, 55], [3.72, 2.77, 3.72], strict=True):
        assert (
            abs(math.degrees(math.atan2(x, -z)) - yaw) < 0.001
            and abs(math.hypot(x, y, z) - distance) < 0.001
        )
    assert all(a < b for a, b in zip(right["traces"], pose(p, 26, 55)["traces"], strict=True))
    assert pose(p, 44, 55)["hint"].startswith("‹")
    assert pose(p, 54)["guides"] == ["precuneus", "white"]
    assert p.evaluate(
        "film().gallery.brain.inner.every(p=>p.mesh.visible&&p.uniforms.activity.value.every(v=>v===0))"
    )
    assert "not recorded" in pose(p, 60.8)["note"]
    for i, t in enumerate((70, 93)):
        for yaw, pitch in [(0, 0), (90, 0), (-90, 0), (180, 0), (0, 89), (0, -89)]:
            result = pose(p, t, yaw, pitch)
            assert result["triangles"] > 8000 and result["cell"][i] and not result["cell"][1 - i], (
                result
            )
            assert not result["hint"]
    assert pose(p, 109)["visible"] == [False, True, False]
    assert float(pose(p, 117.9)["title"]) == 1
    report(
        "PASS fixed world anchors, moving plots and participant, two points, both poles and all headings"
    )


def controls(browser, base):
    v = Viewer(browser, base, fast=True)
    p = v.page
    for w, h in [
        (1440, 900),
        (980, 590),
        (320, 568),
        (390, 844),
        (768, 1024),
        (844, 390),
        (667, 375),
        (570, 320),
        (990, 610),
    ]:
        p.set_viewport_size(dict(width=w, height=h))
        assert p.evaluate("""()=>document.documentElement.scrollWidth<=innerWidth &&
                document.querySelector('.options').getBoundingClientRect().bottom<=innerHeight+1 &&
                [...document.querySelectorAll('#home button')].every(el=>el.clientWidth>=44&&el.clientHeight>=40)"""), (
            w,
            h,
        )
    p.click("#subtitles")
    v.click(False)
    v.ready(False)
    assert p.evaluate("film().clock.nodes.length===2&&film().clock.audio.state==='running'")
    p.keyboard.press("Space")
    assert p.evaluate("film().paused&&!film().clock.running&&film().clock.nodes.length===0")
    t = p.evaluate("film().clock.time()")
    p.mouse.move(510, 211)
    p.mouse.down()
    p.mouse.move(195, 230, steps=4)
    p.mouse.up()
    assert p.evaluate("Math.abs(film().head.yaw)>.2")
    assert t == p.evaluate("film().clock.time()")
    p.locator(".desk [data-action=center]").first.click()
    assert p.evaluate("film().head.goal.angleTo(new T.Quaternion())<.001")
    p.keyboard.press("Shift+ArrowRight")
    assert abs(p.evaluate("film().clock.time()") - t - 5) < 0.01
    p.locator(".desk [data-action=pause]").first.click()
    p.wait_for_function("film().clock.running&&film().clock.nodes.length===2")
    verify_views(p)
    p.keyboard.press("r")
    p.wait_for_function("film().clock.running&&film().time<2")
    p.keyboard.press("Escape")
    assert p.locator("#home").is_visible()
    report("PASS launch sizes, audio pause, drag, recenter, resume, keyboard seek, restart and exit")
    # Reuse the same page. A museum installation must survive repeated starts.
    for toggle, expected in [("voice", ["score"]), ("score", []), ("voice", ["voice"])]:
        p.click("#" + toggle)
        v.click(False)
        v.ready(False)
        assert p.evaluate("[...film().clock.stems.keys()]") == expected
        assert p.evaluate("film().clock.nodes.length") == len(expected)
        p.locator("#view").click()
        p.locator(".desk [data-action=exit]").first.click()
        p.locator("#home").wait_for()
    report("PASS voice only, score only, silent and repeated entry")
    v.close()


def audio_fallback(browser, base):
    v = Viewer(browser, base)
    p = v.page
    # Reproduce a missing sound device without modifying the application clock.
    p.evaluate("()=>{AudioContext.prototype.resume=()=>new Promise(()=>{})}")
    v.click(False)
    v.ready(False)
    p.wait_for_function("film().time>.53")
    assert p.evaluate("!film().clock.audio&&film().settings.subtitles&&film().clock.running")
    assert p.locator(".subtitle").first.inner_text()
    assert "Subtitles on" in p.locator(".hint").first.inner_text()
    p.keyboard.press("Escape")
    v.close()
    report("PASS suspended audio output gives a captioned showing")


def stereo(p):
    result = p.evaluate("""()=>{
      const s=film(),{cameraL:l,cameraR:r}=s.rig.pair;
      const pos=c=>new T.Vector3().setFromMatrixPosition(c.matrixWorld);
      const lateral=(x,eye)=>new T.Vector3(0,0,-x).project(eye).x;
      return [pos(l).distanceTo(pos(r)),...[1.6,2.75,3.72].map(d=>lateral(d,l)-lateral(d,r)),
        ...[...document.querySelectorAll('.eye')].map(e=>e.getBoundingClientRect().width/innerWidth)]
    }""")
    sep, near, focus, far, *eyes = result
    assert (
        abs(sep - 0.062) < 0.00001 and near > 0 > far and abs(focus) < 0.00001 and eyes == [0.5, 0.5]
    ), result
    report("PASS opposite disparities before and behind the focal plane, 62 mm eye separation")


def fallback(browser, base):
    v = Viewer(browser, base, phone=True)
    p = v.page
    p.tap("#subtitles")
    v.click(True)
    buttons = v.countdown()
    # A second finger on the other eye must not restart the new showing.
    buttons.last.evaluate("""el=>el.addEventListener('click',()=>{
        document.querySelector('[data-action=start]').click();
    },{once:true})""")
    buttons.last.tap()
    v.ready(True, early=True)
    report("PASS early touch start and simultaneous taps produce one pair of audio sources")
    assert not p.evaluate("!!film().head.active")
    stereo(p)
    p.evaluate("film().clock.pause()")
    pose(p, 52.6)
    # Firefox desktop cannot resize its native fullscreen window to
    # simulate portrait. Verify entry and then release the window first.
    if browser.browser_type.name == "firefox":
        p.evaluate("async()=>{if(document.fullscreenElement)await document.exitFullscreen()}")
    report("Checking portrait hold")
    p.set_viewport_size({"width": 390, "height": 844})
    p.wait_for_function("film().portrait")
    assert p.locator("#turn").is_visible() and not p.evaluate("film().clock.running")
    p.set_viewport_size({"width": 844, "height": 390})
    p.wait_for_function("!film().held&&film().clock.running")

    def tap(action, index):
        button = p.locator(".desk [data-action=" + action + "]").nth(index)
        x, y = button.evaluate("""el=>{
          const r=el.getBoundingClientRect(),x=r.left+r.width/2,y=r.top+r.height/2;
          if(document.elementFromPoint(x,y)?.closest('button')!==el)throw Error('Occluded touch target');
          return [x,y];
        }""")
        p.touchscreen.tap(x, y)

    report("Checking touch commands")
    p.touchscreen.tap(416, 182)
    p.wait_for_function("document.querySelector('#theater.manual')")
    tap("pause", 1)
    p.wait_for_function("film().paused", timeout=5000)
    if browser.browser_type.name == "chromium":
        touch = p.context.new_cdp_session(p)
        for kind, x in [
            ("touchStart", 532),
            ("touchMove", 345),
            ("touchMove", 118),
            ("touchEnd", None),
        ]:
            touch.send(
                "Input.dispatchTouchEvent",
                {"type": kind, "touchPoints": [{"x": x, "y": 198}] if x else []},
            )
        assert p.evaluate("Math.abs(film().head.yaw)>1")
        touch.detach()
    tap("center", 1)
    p.wait_for_function("film().head.yaw===0")
    tap("restart", 0)
    p.wait_for_function("film().time<3&&!film().paused")
    tap("exit", 1)
    p.locator("#home").wait_for()
    v.close()
    report("PASS denied sensor permission, landscape gate, panoramic fallback, both control strips")


def begin_with_motion(v, pitch=0):
    p = v.page
    p.evaluate(
        """pitch=>{
      window.sendPose=(yaw,pitch=0)=>{
        // Invert the phone-space rotations. Send only browser sensor events,
        // without ever writing a camera, gaze target or command.
        const r=Math.PI/180, angle=screen.orientation?.angle??window.orientation??0;
        const q=new T.Quaternion().setFromEuler(new T.Euler(pitch*r,-yaw*r,0,'YXZ'))
          .multiply(new T.Quaternion().setFromAxisAngle(new T.Vector3(0,0,1),angle*r))
          .multiply(new T.Quaternion().setFromAxisAngle(new T.Vector3(1,0,0),Math.PI/2));
        const e=new T.Euler().setFromQuaternion(q,'YXZ');
        window.dispatchEvent(Object.assign(new Event('deviceorientation'),{alpha:e.y/r,beta:e.x/r,gamma:-e.z/r}));
      };
      window.face=(name)=>{
         const tile=film().row.tiles.find(x=>x.name===name);
         const v=tile.getWorldPosition(new T.Vector3()).normalize();
         sendPose(Math.atan2(v.x,-v.z)*180/Math.PI,Math.asin(v.y)*180/Math.PI);
      };
      // Send live samples through launch, including while the browser prepares WebGL.
      const stream=setInterval(()=>{
        sendPose(0,pitch);
        if(film()?.head.active) clearInterval(stream);
      },32);
    }""",
        pitch,
    )
    v.click(True)
    p.wait_for_function("film()?.head.active", timeout=10000)


def countdown(browser, base):
    v = Viewer(browser, base, phone=True, permission="granted")
    p = v.page
    # Keep the real decoder pending while attempting a premature start.
    p.evaluate("""()=>{
      const decode=AudioContext.prototype.decodeAudioData;
      const gate=new Promise(resolve=>window.releaseAudio=resolve);
      AudioContext.prototype.decodeAudioData=async function(...args){
        const data=await decode.apply(this,args);
        window.decoding=true;
        await gate;
        return data;
      };
    }""")
    begin_with_motion(v)

    def blocked():
        assert p.evaluate("""()=>{
          const buttons=[...document.querySelectorAll('[data-action=start]')];
          // Bypass native disabled handling to check the session guard as well.
          buttons[0].dispatchEvent(new MouseEvent('click',{bubbles:true}));
          const s=film();
          return buttons.every(el=>el.disabled&&!el.offsetWidth)&&!s.started&&!s.startRequested
            &&!s.clock.running&&s.clock.time()===0&&!starts.length;
        }""")

    p.wait_for_function("window.decoding&&film().micro.myelin&&film().gallery.intro")
    blocked()
    assert p.evaluate("counts.length===0")
    p.evaluate("releaseAudio()")
    v.countdown()
    if browser.browser_type.name == "firefox":
        p.evaluate("async()=>{if(document.fullscreenElement)await document.exitFullscreen()}")
    p.wait_for_function("counts.at(-1)[0]<45")
    p.set_viewport_size({"width": 390, "height": 844})
    p.wait_for_function("film().portrait")
    blocked()
    p.evaluate("counts.length=0")
    p.set_viewport_size({"width": 844, "height": 390})
    v.countdown()
    p.wait_for_function("counts.at(-1)[0]<45")
    p.evaluate("""()=>{
      Object.defineProperty(document,'hidden',{value:true,configurable:true});
      document.dispatchEvent(new Event('visibilitychange'));
    }""")
    blocked()
    p.evaluate("""()=>{
      counts.length=0;
      delete document.hidden;
      document.dispatchEvent(new Event('visibilitychange'));
      sendPose(35);
    }""")
    v.countdown()
    assert p.evaluate("Math.abs(film().head.goal.y)>.2")
    report("PASS preparation gate, portrait and hidden holds. Waiting for automatic start.")
    v.ready(True)
    assert p.evaluate("film().head.goal.angleTo(new T.Quaternion())<.001")
    p.keyboard.press("Escape")
    v.close()


def sensor(v):
    p = v.page
    # The next visitor must not inherit a partially completed selection.
    begin_with_motion(v)
    v.countdown()
    p.wait_for_selector("#theater.aiming")
    p.evaluate("sendPose(0,-13)")
    p.wait_for_selector("#theater.on-target")
    p.locator(".cancel").first.tap()
    p.wait_for_function("!film()&&!document.fullscreenElement")
    assert p.evaluate("!starts.length")

    begin_with_motion(v, -13)
    v.countdown()
    # Putting a tilted phone into the viewer must not count as a deliberate dwell.
    p.wait_for_function("performance.now()-film().beginWait>1750")
    assert p.evaluate("!film().started&&!film().clock.running&&!starts.length")
    p.evaluate("sendPose(0)")
    p.wait_for_selector("#theater.aiming")
    p.evaluate("sendPose(0,-13)")
    p.wait_for_function(
        "parseFloat(document.querySelector('#eyes').style.getPropertyValue('--dwell'))>.2"
    )
    p.evaluate("sendPose(0)")
    p.wait_for_function("!film().row.dwell.id")
    assert p.evaluate("!film().started&&!starts.length")
    p.evaluate("sendPose(32,-13)")
    p.wait_for_selector("#theater.on-target")
    since = p.evaluate("film().row.dwell.since-film().beginWait")
    v.ready(True, early=True)
    assert p.evaluate("starts[0][2]") - since >= 1550
    assert p.evaluate("Math.abs(film().head.goal.y)<.001")
    p.evaluate("""()=>{
      const send=sendPose;
      window.sendPose=(yaw,pitch)=>send(yaw+32,pitch);
      sendPose(0);
    }""")
    p.wait_for_function("film().rig.camera.quaternion.angleTo(new T.Quaternion())<.001")
    report("PASS visitor change, fitting, interrupted dwell and hands-free early start")
    stereo(p)
    for target in [-55, 0, 55, 175, -174, 0]:
        p.evaluate("yaw=>sendPose(yaw)", target)
        p.wait_for_function(
            """angle=>{
             const v=film().rig.camera.getWorldDirection(new T.Vector3());
             return Math.abs(Math.atan2(v.x,-v.z)*180/Math.PI-angle)<.5
        }""",
            arg=target,
            timeout=4000,
        )
    p.evaluate("sendPose(0,-87)")
    p.wait_for_function("film().rig.camera.getWorldDirection(new T.Vector3()).y<-.95")
    assert p.evaluate("!film().row.root.visible")
    p.evaluate("sendPose(0,-28)")
    p.wait_for_function("film().row.root.visible")

    def dwell(name, condition):
        p.evaluate("name=>face(name)", name)
        p.wait_for_function(condition, timeout=9500)
        report("Gaze", name, condition)

    dwell("pause", "film().paused")
    p.evaluate("sendPose(0,0)")
    p.wait_for_function("!film().row.root.visible")
    p.evaluate("sendPose(0,-28)")
    p.wait_for_function("film().row.root.visible")
    dwell("pause", "!film().paused&&film().clock.running")
    dwell("restart", "film().time<1.55")
    dwell("center", "film().row.dwell.latched==='center'")
    p.evaluate("sendPose(0,0)")
    p.wait_for_function("!film().row.root.visible")
    assert p.evaluate("Math.abs(film().rig.camera.getWorldDirection(new T.Vector3()).x)>.06")
    # With a new reference yaw the physical gaze now has an offset.
    p.evaluate("""()=>{
      const dir=film().rig.camera.getWorldDirection(new T.Vector3());
      const offset=Math.atan2(dir.x,-dir.z)*180/Math.PI;
      const send=sendPose;
      window.sendPose=(yaw,pitch)=>send(yaw-offset,pitch);
      sendPose(0,-28);
    }""")
    p.wait_for_function("film().row.root.visible")
    dwell("exit", "!film()")
    assert p.locator("#home").is_visible()
    v.close()
    report("PASS full yaw, downward exploration and all four gaze controls")


def gallery(browser, base, path):
    path.mkdir(parents=True, exist_ok=True)
    for phone in (False, True):
        v = Viewer(
            browser,
            base,
            phone,
            size=(844, 390) if phone else (1440, 900),
            dpr=2 if phone else 1,
            fast=not phone,
        )
        p = v.page

        def save(name):
            p.screenshot(path=path / (name + ".jpg"), quality=92)
            report(name)

        if phone:
            save("phone")
            p.tap("#subtitles")
        else:
            save("start")
        v.click(phone)
        v.ready(phone)
        p.evaluate("film().clock.pause()")
        views = (
            [
                ("01-question", 3.86, 0),
                ("01-analogy", 11.38, 0),
                ("02-experiment", 24.96, -55),
                ("02-center", 23, 0),
                ("02-signals", 36.43, 55),
                ("03-findings", 54.3, 0),
                ("03-transition", 60.15, 0),
                ("04-precuneus", 69.3, 0),
                ("04-reverse", 71.5, 180),
                ("05-white-matter", 95.8, 0),
                ("05-reverse", 92, 180),
                ("06-conclusion", 110.5, 0),
                ("06-title", 117.6, 0),
            ]
            if not phone
            else [
                ("vr-experiment", 24.96, -55),
                ("vr-findings", 54.4, 0),
                ("vr-cortex", 69.7, 0),
                ("vr-myelin", 92.9, 0),
            ]
        )
        for name, t, yaw in views:
            pose(p, t, yaw)
            save(name)
        p.evaluate("film().command('exit')")
        v.close()


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("url", nargs="?", default="http://127.0.0.1:4123/")
    parser.add_argument("--engine", choices=["chromium", "webkit", "firefox"], default="chromium")
    parser.add_argument("--headed", action="store_true")
    parser.add_argument(
        "--check",
        action="append",
        choices=[
            "controls",
            "countdown",
            "fallback",
            "sensor",
            "audio-fallback",
            "preview-loop",
            "vr-loop",
        ],
    )
    parser.add_argument(
        "--gallery", type=Path, help="Save unedited browser screenshots to this directory"
    )
    args = parser.parse_args()
    base = args.url.rstrip("/") + "/"
    with sync_playwright() as pw:
        b = launch(pw, args.engine, args.headed)
        try:
            report(args.engine, b.version)
            for test in args.check or (
                [] if args.gallery else ["controls", "countdown", "fallback", "sensor"]
            ):
                if test == "controls":
                    controls(b, base)
                elif test == "countdown":
                    countdown(b, base)
                elif test == "fallback":
                    fallback(b, base)
                elif test == "audio-fallback":
                    audio_fallback(b, base)
                elif test == "sensor":
                    sensor(Viewer(b, base, phone=True, permission="granted"))
                else:
                    full_length(b, base, test == "vr-loop")
            if args.gallery:
                gallery(b, base, args.gallery)
        finally:
            b.close()


if __name__ == "__main__":
    main()
