"""Verifica a composição do retrato, inclusive os pixels sobre a faixa Marsala."""
import io
import os
import re
from PIL import Image,ImageChops
from playwright.sync_api import sync_playwright,expect

BASE=os.getenv("TAY_BLOG_URL","http://127.0.0.1:9489")
def pixels_de_foto_na_faixa(page):
    foto=page.locator("#topo .founder-photo img")
    corte=page.evaluate("""() => {
      const menu=document.querySelector('header'),foto=document.querySelector('#topo .founder-photo img');
      const xa=foto.getBoundingClientRect(), yb=menu.getBoundingClientRect().bottom;
      const x=Math.max(0,Math.floor(xa.x)), width=Math.min(document.documentElement.clientWidth-x,Math.floor(xa.width));
      return {x,y:Math.floor(yb)-27,width,height:25};
    }""")
    com=Image.open(io.BytesIO(page.screenshot(clip=corte))).convert("RGB")
    foto.evaluate("el=>el.style.visibility='hidden'")
    sem=Image.open(io.BytesIO(page.screenshot(clip=corte))).convert("RGB")
    foto.evaluate("el=>el.style.removeProperty('visibility')")
    delta=ImageChops.difference(com,sem)
    pixels=delta.get_flattened_data() if hasattr(delta,'get_flattened_data') else delta.getdata()
    return sum(max(px)>14 for px in pixels)

with sync_playwright() as p:
    b=p.chromium.launch(executable_path=os.environ["CHROMIUM"],args=["--no-sandbox","--disable-dev-shm-usage"])
    for width,height in ((390,844),(801,760),(980,1390),(1280,720),(1440,900),(1920,1080)):
        ctx=b.new_context(viewport={"width":width,"height":height},reduced_motion="reduce",service_workers="block")
        ctx.route("**/api/tay-hml?*",lambda r:r.fulfill(json={"data":[]}))
        page=ctx.new_page()
        page.goto(BASE+"/",wait_until="load")
        foto=page.locator("#topo .founder-photo img")
        expect(foto).to_have_js_property("naturalWidth",1122)
        assert page.evaluate("document.documentElement.scrollWidth===document.documentElement.clientWidth")
        if width>=801:
            assert page.locator("#topo .editorial").evaluate("el=>getComputedStyle(el).gridTemplateColumns.split(' ').length")==3
            overlap=pixels_de_foto_na_faixa(page)
            assert overlap>40,(width,overlap)
            if os.getenv("TAY_RETRATO_SCREENSHOTS"):page.screenshot(path=f"/tmp/tay-retrato-{width}.png")
            menu=page.locator("header #main-nav")
            clicks=menu.locator("a:not([hidden])").evaluate_all("""links=>links.every(a=>{
              const r=a.getBoundingClientRect();
              return a.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2));
            })""")
            assert clicks,width
            page.evaluate("window.scrollTo({top:72,behavior:'instant'})")
            expect(page.locator("html")).to_have_class(re.compile("tay-scrolled"))
            assert pixels_de_foto_na_faixa(page)==0,width
            print(f"{width}×{height}: retrato cruza o menu ({overlap} pixels); links livres e faixa limpa ao rolar.")
        else:
            assert pixels_de_foto_na_faixa(page)==0
            expect(page.get_by_role("button",name="Abrir menu")).to_be_visible()
            print(f"{width}×{height}: versão mobile preservada.")
        ctx.close()
