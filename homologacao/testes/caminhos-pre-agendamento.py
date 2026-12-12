"""Audita os links do site e o lightbox sem enviar pedidos nem abrir WhatsApp."""
import os
from urllib.parse import urlparse,parse_qs
from playwright.sync_api import sync_playwright,expect

base=os.getenv("TAY_TEST_URL","http://127.0.0.1:9477")
chrome=os.getenv("CHROMIUM","/tmp/chromium")
rota_artigo="/blog/?artigo=artigo-teste"
row={"slug":"artigo-teste","title":"Artigo teste","excerpt":"Resumo de teste","body":"Texto de homologação."}
public_routes=("/", "/blog/", rota_artigo, "/podologia.html","/maos-e-pes.html",
               "/cabelos.html","/cilios-e-sobrancelhas.html","/estetica.html","/maquiagem.html","/pre-agendamento/")
sock="/pre-agendamento/"
valid_whats="https://wa.me/5569999993889"

def mock(r):
    q=parse_qs(urlparse(r.request.url).query)
    op=q.get("op",[""])[0]
    if op=="site-blog":
        return r.fulfill(json={"data":row if "slug" in q else [] if "sugestoes" in q else [row],
            "pagination":{"page":1,"totalPages":1,"total":1}})
    if op=="site-partners":
        return r.fulfill(json={"data":[{"name":"Ana Teste","specialty":"Estética","bio":"Perfil de teste.","phone":"69900000000"}]})
    return r.fulfill(json={"data":[]})

with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=chrome,args=["--no-sandbox","--disable-dev-shm-usage"])
    for width in (390,1440):
        ctx=browser.new_context(viewport={"width":width,"height":844},reduced_motion="reduce",service_workers="block")
        ctx.route("**/api/tay-hml?*",mock)
        ctx.route("https://www.google.com/maps**",lambda r:r.fulfill(status=204))
        hits=[]
        ctx.route("https://wa.me/**",lambda r:(hits.append(r.request.url),r.abort()))
        page=ctx.new_page()
        tested=0
        def check(a):
            global tested
            before=page.url
            a.click()
            box=page.get_by_role("dialog",name="Pré-agendamento Tay Podologia")
            expect(box).to_be_visible()
            expect(box.locator("#pedido")).to_be_visible()
            assert page.url==before
            expect(page.locator("#tay-contato-duvidas")).to_be_hidden()
            box.get_by_role("button",name="Fechar pré-agendamento").click()
            expect(box).to_be_hidden()
            expect(page.locator("#tay-contato-duvidas")).to_be_visible()
            tested+=1
        for path in public_routes:
            page.goto(base+path,wait_until="domcontentloaded")
            float_link=page.locator("#tay-contato-duvidas")
            expect(float_link).to_be_visible()
            assert float_link.get_attribute("href").split("?")[0]==valid_whats
            assert float_link.get_attribute("aria-label")=="Tire suas dúvidas pelo WhatsApp da TAY"
            expected_whats=2 if path=="/" else 1
            expect(page.locator(f'a[href^="{valid_whats}"]')).to_have_count(expected_whats)
            if path=="/":
                expect(page.locator("#faq .faq-duvidas-botao")).to_have_attribute("href",float_link.get_attribute("href"))
                expect(page.get_by_role("link",name="Conhecer o espaço")).to_have_attribute("href","#ambientes")
                link = page.locator("#coworking a.parceiro-whatsapp-link")
                expect(link).to_be_visible()
                partner_url = urlparse(link.get_attribute("href"))
                assert (partner_url.scheme,partner_url.netloc,partner_url.path)==("https","wa.me","/5569900000000")
                assert parse_qs(partner_url.query).get("text")==["Olá, conheci seu trabalho através do site da TAY Podologia & Estética e gostaria de saber mais sobre seus serviços e horários disponíveis."]
                page.get_by_text("Como agendar uma avaliação podológica?",exact=True).click()
                check(page.locator("#faq .faq-pre-agendar"))
            if path==rota_artigo:
                expect(page.locator("#blog-agendamento")).to_be_visible()
            if path==sock:
                continue
            links=page.locator('a[aria-haspopup="dialog"][href*="pre-agendamento/"]')
            for a in links.all():
                if a.is_visible() and not a.evaluate("el=>Boolean(el.closest('#faq'))"):
                    check(a)
            if path=="/":
                for service in ("podologia","maos-e-pes"):
                    page.locator(f'footer a[href="/{service}.html"]').click()
                    expect(page.locator("#service-modal")).to_be_visible()
                    check(page.locator(f'#service-modal [data-service="{service}"] a[href*="pre-agendamento"]'))
                    page.locator("#service-modal .service-modal-close").click()
        page.goto(base+rota_artigo,wait_until="domcontentloaded")
        blocked=[True]
        page.route("**/pre-agendamento/",lambda r:r.fulfill(status=503) if blocked[0] else r.continue_())
        url_before=page.url
        page.locator("#blog-agendamento a").click()
        expect(page.get_by_text("Não foi possível carregar o formulário agora.")).to_be_visible()
        assert page.url==url_before
        blocked[0]=False
        page.get_by_role("button",name="Tentar novamente").click()
        expect(page.get_by_role("dialog",name="Pré-agendamento Tay Podologia").locator("#pedido")).to_be_visible()
        assert page.url==url_before
        assert hits==[],hits
        print(f"{width}px: {tested} botões testados, {len(public_routes)} endereços conferidos; sem redirecionamento no erro.",flush=True)
        ctx.close()
    browser.close()
