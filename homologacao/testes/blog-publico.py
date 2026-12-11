"""Vitrine, páginas e leitura em larguras reais usando dados fictícios."""
from html import escape
from urllib.parse import parse_qs, urlparse
import os
from playwright.sync_api import sync_playwright, expect

BASE = os.getenv("TAY_BLOG_URL", "http://127.0.0.1:9489")
CHROME = os.environ["CHROMIUM"]
rows = [{
    "title": f"Leitura de teste {n:02d}", "slug": f"leitura-{n}",
    "excerpt": "Publicação fictícia para validar o blog.", "body": "Um parágrafo fictício de teste.",
    "publishedAt": f"2026-12-{n:02d}T16:00:00Z",
} for n in range(1, 24)]
rows[22]["title"] = "Cuidados com os pés no dia a dia"
rows[16]["title"] = "Cuidados com os pés depois da caminhada"
rows[22]["photo"] = "/api/tay-hml?op=site-blog-photo&slot=cover"
rows[22]["alt"] = "Capa de teste"
rows[21]["thumbnail"] = {"src": "/api/tay-hml?op=site-blog-thumb&slug=leitura-22", "alt": "Imagem interna na vitrine", "kind": "body"}
rows[21]["bodyPhoto"] = "/api/tay-hml?op=site-blog-photo&slot=body"
rows[21]["bodyAlt"] = "Imagem dentro do artigo"
draft = {"slug":"rascunho", "title":"Rascunho invisível", "body":"SEGREDO DE TESTE", "published":False}

with sync_playwright() as playwright:
    browser=playwright.chromium.launch(executable_path=CHROME,args=["--no-sandbox","--disable-dev-shm-usage"])
    for width, columns in ((320,1), (390,2), (834,3), (1440,5)):
        state={"published":[],"team":[],"cowork":[],"fail_suggestions":False}
        ctx=browser.new_context(viewport={"width":width,"height":900}, reduced_motion="reduce", service_workers="block")
        errors=[]
        def mock(r):
            params=parse_qs(urlparse(r.request.url).query)
            op=params.get("op",[""])[0]
            if op=="site-team": return r.fulfill(json={"data":state["team"]})
            if op=="site-partners": return r.fulfill(json={"data":state["cowork"]})
            if op=="site-blog-thumb":
                return r.fulfill(path="integracoes/tay-hml/fixture-editorial.jpg", content_type="image/jpeg")
            if op=="site-blog-photo":
                return r.fulfill(path="integracoes/tay-hml/fixture-editorial.jpg", content_type="image/jpeg")
            if op!="site-blog": return r.fulfill(status=404)
            data=state["published"]
            if "slug" in params:
                match=next((a for a in data if a["slug"]==params["slug"][0]), None)
                return r.fulfill(status=200 if match else 404,json={"data":match})
            if "sugestoes" in params:
                if state["fail_suggestions"]: return r.fulfill(status=503)
                collection=[x for x in list(data[16:17])+list(reversed(data)) if x["slug"]!=params["sugestoes"][0]]
                uniques={}; [uniques.setdefault(x["slug"],x) for x in collection]
                return r.fulfill(json={"data":list(uniques.values())[:3]})
            total=len(data)
            maximum=max(1,(total+9)//10)
            page=min(maximum,int(params.get("pagina",["1"])[0]))
            listed=list(reversed(data))[(page-1)*10:page*10]
            return r.fulfill(json={"data":listed,"pagination":{"page":page,"total":total,"totalPages":maximum}})
        ctx.route("**/api/tay-hml?*", mock)
        ctx.route("https://www.google.com/maps**", lambda r:r.fulfill(status=204))
        page=ctx.new_page()
        page.on("pageerror",lambda e:errors.append(str(e)))
        page.goto(BASE+"/")
        for key in ("equipe","coworking","blog"):
            expect(page.locator("#"+key)).to_be_hidden()
        expect(page.locator('#main-nav [data-when-section="blog"]')).to_be_hidden()
        expect(page.locator("footer [data-when-section='blog']")).to_be_hidden()
        expect(page.get_by_role("link",name="Pré-agendar").first).to_be_visible()
        state["published"]=rows[-1:]
        page.reload()
        expect(page.locator("#blog-vitrine-artigos > li")).to_have_count(1)
        assert page.locator("#blog-vitrine-artigos").evaluate("el=>getComputedStyle(el).gridTemplateColumns.split(' ').length") == 1
        state["published"]=rows
        state["team"]=[{"name":"Bruna Teste","services":["Podologia"]}]
        state["cowork"]=[{"name":"Ana Teste","specialty":"Maquiagem","bio":"Descrição fictícia.","phone":"69900000000"}]
        page.reload()
        expect(page.locator("#blog-vitrine-artigos > li")).to_have_count(5)
        assert page.locator("#blog-vitrine-artigos").evaluate("el=>getComputedStyle(el).gridTemplateColumns.split(' ').length") == columns
        assert page.locator("#blog-vitrine-artigos a").all_text_contents()==[p["title"] for p in reversed(rows[-5:])]
        expect(page.locator("#blog-vitrine-artigos .blog-corpo, #blog-vitrine-artigos time")).to_have_count(0)
        assert "Um parágrafo fictício de teste" not in page.locator("#blog-vitrine-artigos").inner_text()
        expect(page.locator("#blog-vitrine-artigos .blog-card-capa")).to_have_count(2)
        expect(page.locator("#blog-vitrine-artigos .blog-card-img-interna")).to_have_attribute("alt","Imagem interna na vitrine")
        thumb=page.locator("#blog-vitrine-artigos .blog-card-img-interna")
        thumb.scroll_into_view_if_needed()
        page.wait_for_function("() => { const img=document.querySelector('#blog-vitrine-artigos .blog-card-img-interna'); return img?.complete && img.naturalWidth > 0; }")
        assert thumb.evaluate("el=>getComputedStyle(el).objectFit")=="cover"
        assert abs(thumb.bounding_box()["width"] / thumb.bounding_box()["height"] - 16/9) < .06
        expect(page.locator("#blog-vitrine-artigos li").nth(2).locator(".blog-card-arte span")).to_have_text("TAY")
        if os.getenv('TAY_BLOG_SCREENSHOTS'):
            page.locator("#blog").screenshot(path=f"/tmp/tay-blog-vitrine-{width}.png")
        expect(page.locator("#blog-vitrine-artigos a").first).to_have_text(rows[22]["title"])
        expect(page.get_by_role("heading",name="Bruna Teste")).to_be_visible()
        expect(page.get_by_role("heading",name="Ana Teste")).to_be_visible()
        assert page.locator("#blog").evaluate("el=>el.nextElementSibling.id")=="localizacao"
        if width<801: page.get_by_role("button",name="Abrir menu").click()
        page.locator("#main-nav").get_by_role("link",name="Blog",exact=True).click()
        expect(page.locator("#blog-artigos > li")).to_have_count(10)
        expect(page.locator("#blog-agendamento")).to_be_hidden()
        expect(page.locator("#blog-artigos .blog-corpo, #blog-artigos time")).to_have_count(0)
        expect(page.locator("#blog-artigos .blog-card-img-interna")).to_have_attribute("alt","Imagem interna na vitrine")
        page.locator("#blog-artigos a").nth(1).click()
        expect(page.locator("#blog-artigo .blog-leitura-capa")).to_have_count(0)
        expect(page.locator("#blog-artigo .blog-leitura-editorial")).to_have_attribute("alt","Imagem dentro do artigo")
        page.go_back()
        expect(page.locator("#blog-artigos > li")).to_have_count(10)

        assert "Um parágrafo fictício de teste" not in page.locator("#blog-artigos").inner_text()
        expect(page.locator("#blog-artigos a").first).to_have_text(rows[22]["title"])
        expect(page.get_by_role("navigation",name="Navegação principal",include_hidden=True)).to_have_count(1)
        expect(page.locator("footer").get_by_role("heading",name="Contato")).to_be_visible()
        expect(page.locator("footer").get_by_role("heading",name="Redes sociais")).to_be_visible()
        page.get_by_role("link",name="Página 2",exact=True).click()
        expect(page.locator("#blog-artigos > li")).to_have_count(10)
        expect(page.locator("#blog-artigos a").first).to_have_text(rows[12]["title"])
        assert page.url.endswith("/blog/?pagina=2")
        page.get_by_role("link",name="Próxima página").click()
        expect(page.locator("#blog-artigos > li")).to_have_count(3)
        expect(page.locator("#blog-artigos a").last).to_have_text(rows[0]["title"])
        assert page.url.endswith("/blog/?pagina=3")
        page.get_by_role("link",name="Página anterior").click()
        expect(page.locator("#blog-artigos > li")).to_have_count(10)
        page.get_by_role("link",name="Página 1",exact=True).click()
        page.locator("#blog-artigos a").first.click()
        expect(page.get_by_role("heading",name=rows[22]["title"])).to_be_visible()
        expect(page.get_by_alt_text("Capa de teste")).to_be_visible()
        expect(page.locator("#blog-artigo .blog-corpo")).to_contain_text("Um parágrafo fictício de teste")
        expect(page.locator("#blog-artigo time")).to_be_visible()
        cta=page.locator("#blog-agendamento")
        expect(cta.get_by_role("link",name="Pré-agendar")).to_have_attribute("href","/pre-agendamento/")
        expect(cta).to_be_visible()
        assert cta.evaluate("el=>el.previousElementSibling.id==='blog-artigo'&&el.nextElementSibling.id==='blog-continue'")
        current_url=page.url
        cta.get_by_role("link",name="Pré-agendar").click()
        lightbox=page.get_by_role("dialog",name="Pré-agendamento Tay Podologia")
        expect(lightbox.locator("#pedido")).to_be_visible()
        assert page.url==current_url
        expect(page.locator("#tay-contato-duvidas")).to_be_hidden()
        lightbox.get_by_role("button",name="Fechar pré-agendamento").click()
        expect(page.locator("#blog-agendamento")).to_be_visible()
        expect(page.locator("#blog-outros > li")).to_have_count(3)
        expect(page.locator("#blog-outros a").first).to_have_text(rows[16]["title"])
        assert page.locator("#blog-outros").get_by_text(rows[22]["title"],exact=True).count()==0
        assert page.evaluate("innerWidth === document.documentElement.scrollWidth")
        if width>=801:
            assert page.locator("header nav").bounding_box()["width"]+page.locator("header .brand").bounding_box()["width"]+page.locator("header .btn").bounding_box()["width"] < width
        if os.getenv('TAY_BLOG_SCREENSHOTS'):
            page.screenshot(path=f"/tmp/tay-blog-artigo-{width}.png",full_page=True)
        if width<801: page.get_by_role("button",name="Abrir menu").click()
        page.get_by_role("link",name="Serviços",exact=True).click()
        assert page.url.endswith("/#servicos")
        expect(page.get_by_role("heading",name="Nossos serviços")).to_be_visible()
        state["published"]=[]
        page.goto(BASE+"/blog/?artigo="+draft["slug"])
        expect(page.get_by_role("heading",name="Artigo não encontrado")).to_be_visible()
        expect(page.locator("#blog-continue")).to_be_hidden()
        expect(page.locator("#blog-artigo")).to_be_hidden()
        expect(page.locator("#blog-agendamento")).to_be_hidden()
        assert not errors, errors
        ctx.close()
        print(f"{width}px: vitrine 5, cards com resumo, paginação 10/10/3 e leitura integral separada")
    browser.close()
