"""Exercita a ordem, navegação e CTAs públicos em larguras reais (dados fictícios)."""
import os
import re
from urllib.parse import parse_qs,urlparse
from playwright.sync_api import expect,sync_playwright

BASE=os.getenv("TAY_BLOG_URL","http://127.0.0.1:9489")
ORDER="topo servicos sobre equipe diferenciais seguranca avaliacoes destaques coworking blog localizacao faq agendamento".split()
POST={"slug":"teste","title":"Artigo de teste","body":"Texto de teste.","excerpt":"Resumo fictício.","publishedAt":"2026-12-11T12:00:00Z"}
PARTNER={"name":"Especialista QA","specialty":"Estética","bio":"Perfil fictício de homologação","phone":"69900000000"}
with sync_playwright() as pw:
    b=pw.chromium.launch(executable_path=os.environ["CHROMIUM"],args=["--no-sandbox","--disable-dev-shm-usage"])
    for width,height in ((320,750),(390,844),(768,1024),(980,1390),(1440,900)):
        state={"public":False}
        ctx=b.new_context(viewport={"width":width,"height":height},reduced_motion="reduce",service_workers="block")
        def api(r):
            params=parse_qs(urlparse(r.request.url).query)
            op=params.get("op",[""])[0]
            rows={"site-team":[{"name":f"Pessoa QA {i}","services":["Podologia"]} for i in range(1,7)],"site-partners":[PARTNER],"site-blog":[POST]}.get(op,[])
            return r.fulfill(json={"data":rows if state["public"] else []})
        ctx.route("**/api/tay-hml?*",api)
        ctx.route("https://www.google.com/maps**",lambda r:r.fulfill(status=204))
        page=ctx.new_page()
        errors=[]
        page.on("pageerror",lambda e:errors.append(str(e)))
        page.goto(BASE+"/",wait_until="domcontentloaded")
        assert page.locator("main > section").evaluate_all("els=>els.map(x=>x.id)")==ORDER
        for id in ("equipe","coworking","blog"):
            expect(page.locator("#"+id)).to_be_hidden()
        expect(page.locator(".tay-beleza-grid article")).to_have_count(4)
        assert page.locator(".tay-pular").evaluate("el=>getComputedStyle(el).clipPath")=="inset(100%)"
        foto=page.locator(".tay-beleza-grid img[src*='maquiagem-ilustrativa']")
        foto.scroll_into_view_if_needed()
        expect(foto).to_have_js_property("complete",True)
        assert foto.evaluate("el=>el.naturalWidth")>0
        expect(page.locator(".tay-servicos-destaque article")).to_have_count(2)
        expect(page.locator("#topo h1")).to_have_text("Cuidado que começa pelos pés.")
        assert page.evaluate("document.documentElement.scrollWidth===innerWidth")
        state["public"]=True
        page.reload(wait_until="domcontentloaded")
        for id in ("equipe","coworking","blog"):
            expect(page.locator("#"+id)).to_be_visible()
        expect(page.locator('#equipe-publicada article:not([aria-hidden="true"])')).to_have_count(6)
        expect(page.locator("#blog-vitrine-artigos li")).to_have_count(1)
        assert page.locator("#blog").evaluate("el=>el.nextElementSibling.id")== "localizacao"
        if width>=801:
            assert page.locator("#main-nav").evaluate("el=>el.getBoundingClientRect().right<=document.querySelector('header .btn').getBoundingClientRect().left")
            assert page.locator("#topo .editorial").evaluate("el=>getComputedStyle(el).gridTemplateColumns.split(' ').length")==3
        for selector in ("#topo .btn","#servicos .tay-servico-principal .btn","#servicos .tay-servico-maos .btn","#localizacao .btn","#agendamento .btn-gold"):
            original=page.url
            page.locator(selector).click()
            modal=page.get_by_role("dialog",name="Pré-agendamento Tay Podologia")
            expect(modal.locator("#pedido")).to_be_visible()
            assert page.url==original
            expect(page.locator("#tay-contato-duvidas")).to_be_hidden()
            modal.get_by_role("button",name="Fechar pré-agendamento").click()
        page.locator("#servicos a[href='/estetica.html']").click()
        det=page.locator("#service-modal")
        expect(det).to_be_visible()
        det.get_by_role("link",name="Conhecer profissionais").click()
        expect(det).to_be_hidden()
        assert page.url.endswith("/#coworking")
        expect(page.locator("#coworking a[href^='https://wa.me/']")).to_have_count(1)
        expect(page.locator("#faq [data-tay-duvidas]")).to_have_attribute("href", re.compile(r"^https://wa.me/5569999993889"))
        slider=page.locator("#destaques")
        expect(slider.get_by_role("heading",name="Nossos ambientes")).to_have_count(1)
        expect(slider.locator(".slide")).to_have_count(6)
        expect(slider.get_by_role("button",name="Retomar fotos em destaque")).to_be_visible()
        slider.get_by_role("button",name="Próxima",exact=True).click()
        expect(slider.locator("#slide-title")).to_have_text("O cuidado começa pelos pés")
        slider.get_by_role("button",name="Foto 5: Conheça a recepção").click()
        expect(slider.locator("#slide-title")).to_have_text("Conheça a recepção")
        galeria=slider.locator("#ambientes")
        expect(galeria.locator(".amb-item")).to_have_count(17)
        assert galeria.locator(".amb-item").evaluate_all("els=>els.every(a=>a.target==='_blank'&&a.getAttribute('href')===a.querySelector('img').getAttribute('src'))")
        slider.get_by_role("link",name="Ver galeria completa").click()
        page.wait_for_url("**/#ambientes")
        expect(galeria.get_by_role("heading",name="Galeria de fotos")).to_be_in_viewport()
        for seletor in ("header .btn-whatsapp", "#topo .btn-whatsapp"):
            assert page.locator(seletor).evaluate("el=>getComputedStyle(el).backgroundColor")=="rgb(201, 168, 87)"
            assert page.locator(seletor).evaluate("el=>getComputedStyle(el).color")=="rgb(32, 25, 26)"
        assert not errors,errors
        if os.getenv("TAY_JORNADA_IMAGENS") and width in (390,980,1440):
            for el,name in [("#topo","hero"),("#servicos","servicos"),("#seguranca","seguranca"),("#destaques","espaco")]:
                page.locator(el).screenshot(path=f"/tmp/tay-jornada-{name}-{width}.png")
        if width in (390,1440):
            for file in ("podologia.html","maos-e-pes.html","estetica.html","cilios-e-sobrancelhas.html","cabelos.html","maquiagem.html"):
                page.goto(BASE+"/"+file,wait_until="domcontentloaded")
                expect(page.locator(".tay-especialidade-abertura h1")).to_be_visible()
                expect(page.locator(".tay-especialidade-outras a")).to_have_count(5)
                assert page.evaluate("document.documentElement.scrollWidth===innerWidth")
                if file.startswith(("podologia","maos-e-pes")):
                    page.locator(".tay-especialidade-agenda .cta").click()
                    expect(page.get_by_role("dialog",name="Pré-agendamento Tay Podologia").locator("#pedido")).to_be_visible()
                else:
                    expect(page.locator(".tay-especialidade-agenda .cta")).to_have_attribute("href","/#coworking")
        print(f"{width}×{height}: ordem, estados vazios, navegação, fotos e lightbox validados.")
        ctx.close()
