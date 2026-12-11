"""Exercita o carrossel público com dados fictícios, sem escrever no ambiente."""
import os
from urllib.parse import parse_qs, urlparse
from playwright.sync_api import expect, sync_playwright

BASE = os.getenv("TAY_TEST_BASE", "http://127.0.0.1:9462")
ROWS = [
    {"name": f"Profissional QA {i}", "specialty": "Coloração", "bio": "Perfil fictício do Coworking.",
     "phone": f"6990000000{i}", "instagram": f"tayqa{i}", "published": True}
    for i in range(1, 8)
] + [{"name": "Rascunho", "specialty": "Coloração", "bio": "Não publicar.",
      "phone": "69900000008", "published": False}]

def abrir(browser, width, rows, reduced="no-preference"):
    page = browser.new_page(viewport={"width": width, "height": 850}, reduced_motion=reduced,
                            service_workers="block", has_touch=width < 600)
    def responder(r):
        op = parse_qs(urlparse(r.request.url).query).get("op", [""])[0]
        return r.fulfill(json={"data": rows if op == "site-partners" else []})
    page.route("**/*", lambda r: r.continue_() if r.request.url.startswith(BASE + "/") else r.abort())
    page.route("**/api/tay-hml?*", responder)
    page.goto(BASE + "/#coworking", wait_until="domcontentloaded")
    return page

TRACK = "#parceiros-publicados"
COWORKING_WA = "Olá! Conheci seu trabalho pelo site da TAY Podologia & Estética, na seção Coworking de Beleza. Gostaria de saber mais sobre seus serviços e horários disponíveis."
with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.environ["CHROMIUM"], args=["--no-sandbox", "--disable-dev-shm-usage"])
    for width, cols in ((320, 1), (390, 1), (768, 2), (980, 3), (1440, 3)):
        vazia = abrir(browser, width, [])
        expect(vazia.locator("#coworking")).to_be_hidden()
        largura_base = vazia.evaluate("document.documentElement.scrollWidth")
        vazia.close()
        page = abrir(browser, width, ROWS)
        track = page.locator(TRACK)
        secao = page.locator("#coworking")
        expect(track.locator("article")).to_have_count(7)
        expect(secao.get_by_text("Rascunho")).to_have_count(0)
        expect(secao.locator(".coworking-controles")).to_be_visible()
        track.scroll_into_view_if_needed()
        m = track.evaluate("""el=>{
            const box=el.getBoundingClientRect();
            const showing=[...el.children].filter(c=>{const r=c.getBoundingClientRect();return r.left>=box.left-1&&r.right<=box.right+1});
            return {showing:showing.length, scroll:el.scrollWidth>el.clientWidth,
                    tops:[...el.children].map(c=>c.offsetTop), snap:getComputedStyle(el).scrollSnapType};
        }""")
        assert m["showing"] == cols and m["scroll"] and len(set(m["tops"])) == 1 and m["snap"] == "x mandatory", m
        assert page.evaluate("document.documentElement.scrollWidth") <= largura_base
        assert track.evaluate("el=>el.getBoundingClientRect().right") <= width
        first=track.locator("article").first
        links = track.locator('a.parceiro-whatsapp-link').evaluate_all("(items)=>items.map(a=>a.href)")
        assert len(links) == 7
        for i, href in enumerate(links, 1):
            parsed = urlparse(href)
            assert parsed.netloc == "wa.me" and parsed.path == f"/556990000000{i}", parsed
            assert parse_qs(parsed.query) == {"text": [COWORKING_WA]}, parsed
        assert page.locator("#faq [data-tay-duvidas]").get_attribute("href") == "https://wa.me/5569999993889"
        expect(first.get_by_role("link", name="Instagram de Profissional QA 1")).to_have_attribute("href", "https://www.instagram.com/tayqa1/")
        expect(first.locator(".people-photo span")).to_have_text("P1")
        if width == 390:
            page.mouse.move(2, 2)
            page.wait_for_function("(s)=>document.querySelector(s).scrollLeft>8", arg=TRACK, timeout=8500)
            secao.get_by_role("button", name="Pausar avanço automático").click()
            page.wait_for_timeout(700)
            stopped=track.evaluate("el=>el.scrollLeft")
            page.wait_for_timeout(5150)
            assert abs(track.evaluate("el=>el.scrollLeft")-stopped)<=2
            secao.get_by_role("button", name="Retomar avanço automático").click()
            page.mouse.move(2,2)
            page.wait_for_function("([s,n])=>Math.abs(document.querySelector(s).scrollLeft-n)>6", arg=[TRACK,stopped], timeout=8500)
        else:
            secao.get_by_role("button", name="Próximos perfis do Coworking").click()
            page.wait_for_function("(s)=>document.querySelector(s).scrollLeft>8", arg=TRACK)
            secao.get_by_role("button", name="Perfis anteriores do Coworking").click()
            page.wait_for_function("(s)=>document.querySelector(s).scrollLeft<2", arg=TRACK)
        page.close()
        print(f"{width}px: {cols} cards, rolagem, links e rascunhos OK")

    page = abrir(browser, 1440, ROWS[:3])
    expect(page.locator(TRACK).locator("article")).to_have_count(3)
    expect(page.locator(".coworking-controles")).to_be_hidden()
    assert not page.locator(TRACK).evaluate("el=>el.scrollWidth>el.clientWidth")
    page.close()

    page=abrir(browser,390,[])
    expect(page.locator("#coworking")).to_be_hidden()
    expect(page.locator('#main-nav [data-when-section="coworking"]')).to_be_hidden()
    page.close()

    page=abrir(browser,390,ROWS,reduced="reduce")
    track=page.locator(TRACK)
    track.scroll_into_view_if_needed()
    expect(page.get_by_role("button", name="Retomar avanço automático")).to_be_visible()
    assert track.evaluate("el=>el.scrollLeft") == 0
    page.get_by_role("button", name="Perfis anteriores do Coworking").click()
    assert track.evaluate("el=>el.scrollWidth-el.clientWidth-el.scrollLeft") <= 2
    page.get_by_role("button", name="Próximos perfis do Coworking").click()
    assert track.evaluate("el=>el.scrollLeft") <= 2
    print("Seção vazia, 3 perfis estáticos e preferência por movimento reduzido OK.")
    browser.close()
