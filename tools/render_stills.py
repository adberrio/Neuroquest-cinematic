"""Capture two actual renderer frames for the fallback and title film.
Run over a local HTTP origin from the project root. Needs Playwright + Chromium.
"""

import base64
import os
import sys
from pathlib import Path

from playwright.sync_api import sync_playwright

with sync_playwright() as engine:
    browser = engine.chromium.launch(
        executable_path=os.environ.get("CHROMIUM", "/usr/bin/chromium"),
        args=["--enable-unsafe-swiftshader", "--use-angle=swiftshader"],
    )
    page = browser.new_page(viewport={"width": 1500, "height": 1120})
    page.goto(sys.argv[1].rstrip("/") + "/assets/mark.svg")
    frame = page.evaluate(
        """async (url) => {
        const T=await import(url+'/vendor/three.module.js');
        const {Anatomy}=await import(url+'/src/core/anatomy.js');
        const r=new T.WebGLRenderer({antialias:true,alpha:false});
        const c=new T.PerspectiveCamera(26,1500/1120,1,1200);
        const scene=new T.Scene(), a=new Anatomy({reduced:true});
        r.setSize(1500,1120);r.setClearColor(0x0c0b0a);
        scene.add(a.root);
        await a.load('detail');
        c.position.z=394;
        a.change({view:'left',signals:false,bold:false,playing:false});
        const get=()=>{
          a.snap();a.tick(.05);r.render(scene,c);
          return r.domElement.toDataURL('image/webp',.95);
        };
        const tissue=get();
        await a.load('networks');
        a.change({mode:'networks',tract:'all',view:'home',bundleOnly:true});
        a.focusGoal.set(0,11,20);
        r.setClearColor(0x0c0b0a);c.position.z=343;
        return [tissue,get()];
    }""",
        sys.argv[1].rstrip("/"),
    )
    for target, raw in zip(("assets/anatomy/reference.webp", "assets/opening/pathways.webp"), frame):
        assert raw.startswith("data:image/webp")
        Path(target).write_bytes(base64.b64decode(raw.split(",")[1]))
    browser.close()
