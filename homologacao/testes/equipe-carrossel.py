"""Valida a vitrine de profissionais com perfis fictícios, sem alterar homologação."""
import os
from urllib.parse import parse_qs,urlparse
from playwright.sync_api import expect,sync_playwright

BASE=os.getenv("TAY_BLOG_URL","http://127.0.0.1:9489")
ROWS=[{"name":f"Profissional QA {i}","services":["Podologia","Pedicure"],"instagram":f"tayqa{i}"} for i in range(1,9)]
with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=os.environ["CHROMIUM"],args=["--no-sandbox","--disable-dev-shm-usage"])
    for width,cols in ((320,2),(390,2),(834,3),(980,3),(1440,4)):
        ctx=browser.new_context(viewport={"width":width,"height":900},has_touch=width<=390,service_workers="block")
        state={"rows":[]}
        def route(r):
            op=parse_qs(urlparse(r.request.url).query).get("op",[""])[0]
            if op=="site-team":
                return r.fulfill(json={"data":state["rows"]})
            return r.fulfill(json={"data":[]})
        ctx.route("**/api/tay-hml?*",route)
        ctx.route("https://www.google.com/maps**",lambda r:r.fulfill(status=204))
        page=ctx.new_page()
        errors=[]
        page.on("pageerror",lambda e:errors.append(str(e)))
        section=page.locator("#equipe")
        track=page.locator("#equipe-publicada")
        controls=section.locator(".equipe-controles")
        page.goto(BASE+"/",wait_until="domcontentloaded")
        expect(section).to_be_hidden()
        state["rows"]=ROWS[:cols]
        page.reload(wait_until="domcontentloaded")
        expect(track.locator("article")).to_have_count(cols)
        expect(controls).to_be_hidden()
        position=track.evaluate("(el) => [...el.children].map(c=>({x:c.offsetLeft,y:c.offsetTop,w:c.offsetWidth}))")
        assert len({p["y"] for p in position})==1,position
        assert all(p["w"]<=284 for p in position),position
        state["rows"]=ROWS
        page.reload(wait_until="domcontentloaded")
        expect(track.locator("article")).to_have_count(len(ROWS))
        expect(controls).to_be_visible()
        track.scroll_into_view_if_needed()
        metrics=track.evaluate("""el=>{
          const box=el.getBoundingClientRect();
          const showing=[...el.children].filter(c=>{const r=c.getBoundingClientRect();return r.left>=box.left-1&&r.right<=box.right+1;});
          return {showing:showing.length,width:el.clientWidth,scroll:el.scrollWidth,snap:getComputedStyle(el).scrollSnapType,ys:[...el.children].map(c=>c.offsetTop)};
        }""")
        assert metrics["showing"]==cols, metrics
        assert metrics["scroll"]>metrics["width"] and metrics["snap"]=="x mandatory" and len(set(metrics["ys"]))==1,metrics
        assert page.evaluate("innerWidth===document.documentElement.scrollWidth")
        sel="#equipe-publicada"
        if width == 390:
            page.mouse.move(2,2)
            page.wait_for_function("(s)=>{const el=document.querySelector(s);return el.scrollLeft>2&&Math.abs(el.scrollLeft-el.children[1].offsetLeft)<=2;}",arg=sel,timeout=8500)
            controle=section.get_by_role("button",name="Pausar avanço automático")
            controle.click()
            at=track.evaluate("el=>el.scrollLeft")
            page.wait_for_timeout(5300)
            assert abs(track.evaluate("el=>el.scrollLeft")-at)<=2
            section.get_by_role("button",name="Retomar avanço automático").click()
            page.mouse.move(2,2)
            page.wait_for_function("([s,at])=>Math.abs(document.querySelector(s).scrollLeft-at)>2",arg=[sel,at],timeout=8500)
        else:
            section.get_by_role("button",name="Próximos perfis").click()
            page.wait_for_function("(s)=>document.querySelector(s).scrollLeft>2",arg=sel)
            section.get_by_role("button",name="Perfis anteriores").click()
            page.wait_for_function("(s)=>document.querySelector(s).scrollLeft<2",arg=sel)
        assert not errors,errors
        print(f"{width}px: {cols} colunas, uma faixa horizontal, navegação funcional.")
        ctx.close()
    ctx=browser.new_context(viewport={"width":390,"height":900},reduced_motion="reduce")
    ctx.route("**/api/tay-hml?*",route)
    page=ctx.new_page()
    page.clock.install()
    page.goto(BASE+"/",wait_until="domcontentloaded")
    track=page.locator("#equipe-publicada")
    track.scroll_into_view_if_needed()
    expect(page.get_by_role("button",name="Retomar avanço automático")).to_be_visible()
    page.clock.run_for(6500)
    assert track.evaluate("el=>el.scrollLeft")==0
    page.get_by_role("button",name="Perfis anteriores").click()
    assert track.evaluate("el=>el.scrollWidth-el.clientWidth-el.scrollLeft")<=2
    page.get_by_role("button",name="Próximos perfis").click()
    assert track.evaluate("el=>el.scrollLeft")<=2
    print("Movimento reduzido: avanço automático desativado e navegação circular manual.")
