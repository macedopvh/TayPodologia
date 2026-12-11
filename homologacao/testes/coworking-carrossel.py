"""Valida o carrossel público no celular e desktop, sem gravar dados."""
import os
from urllib.parse import parse_qs, urlparse
from playwright.sync_api import expect, sync_playwright

BASE = os.getenv("TAY_TEST_BASE", "http://127.0.0.1:9462")
TRACK = "#parceiros-publicados"
CONTROLS = ".coworking-controles"
MESSAGE = "Olá, conheci seu trabalho através do site da TAY Podologia & Estética e gostaria de saber mais sobre seus serviços e horários disponíveis."
ROWS = [
    {"name": f"Profissional QA {i}", "specialty": "Coloração e tratamentos capilares",
     "bio": "Retrato e descrição de um perfil fictício. Cada profissional tem seus próprios contatos.",
     "phone": f"6990000000{i}", "instagram": f"profissional.nome.extenso.qa{i}", "published": True}
    for i in range(1, 8)
]
DRAFT = dict(ROWS[0], name="Rascunho", published=False)

def abrir(browser, width, rows, reduced="reduce"):
    page = browser.new_page(viewport={"width": width, "height": 850}, reduced_motion=reduced,
                            service_workers="block", has_touch=width < 600)
    def responder(route):
        op = parse_qs(urlparse(route.request.url).query).get("op", [""])[0]
        route.fulfill(json={"data": rows if op == "site-partners" else []})
    page.route("**/*", lambda r: r.continue_() if r.request.url.startswith(BASE + "/") else r.abort())
    page.route("**/api/tay-hml?*", responder)
    page.goto(BASE + "/#coworking", wait_until="domcontentloaded")
    return page

def esperar_quadro(page, *numbers):
    expected = [f"Profissional QA {n}" for n in numbers]
    page.wait_for_function("""([selector, names]) => {
        const track = document.querySelector(selector), box = track.getBoundingClientRect();
        const visible = [...track.children].filter(card => {
            const r = card.getBoundingClientRect();
            return r.width > 0 && r.left >= box.left - 2 && r.right <= box.right + 2;
        });
        return visible.length === names.length && visible.every((card,i) =>
            !card.inert && card.querySelector('h3').textContent === names[i]);
    }""", arg=[TRACK, expected], timeout=8500)

with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.environ["CHROMIUM"], args=["--no-sandbox", "--disable-dev-shm-usage"])
    for width, cols in ((320, 2), (360, 2), (390, 2), (430, 2), (599, 2), (600, 2), (768, 2), (899, 2), (900, 3), (1440, 3)):
        empty = abrir(browser, width, [])
        expect(empty.locator("#coworking")).to_be_hidden()
        base_width = empty.evaluate("document.documentElement.scrollWidth")
        empty.close()
        page = abrir(browser, width, ROWS + [DRAFT])
        secao = page.locator("#coworking")
        track = page.locator(TRACK)
        expect(track.locator("article:not([data-carrossel-copia])")).to_have_count(7)
        expect(track.get_by_text("Rascunho")).to_have_count(0)
        expect(secao.locator(CONTROLS)).to_be_visible()
        esperar_quadro(page, *range(1, cols + 1))
        info = track.evaluate("""el=>({
            width:document.documentElement.scrollWidth,
            right:el.getBoundingClientRect().right,
            tops:new Set([...el.children].map(c=>c.offsetTop)).size,
            overflow:el.scrollWidth>el.clientWidth,
            snap:getComputedStyle(el).scrollSnapType
        })""")
        assert info["width"] <= base_width and info["right"] <= width, (width, base_width, info)
        assert info["tops"] == 1 and info["overflow"] and info["snap"] == "x mandatory"
        first = track.get_by_role("article").filter(has_text="Profissional QA 1")
        wa = first.get_by_role("link", name="Agendar pelo WhatsApp de Profissional QA 1")
        ig = first.get_by_role("link", name="Instagram de Profissional QA 1")
        parsed = urlparse(wa.get_attribute("href"))
        assert (parsed.netloc, parsed.path) == ("wa.me", "/5569900000001")
        assert parse_qs(parsed.query) == {"text": [MESSAGE]}
        expect(ig).to_have_attribute("href", "https://www.instagram.com/profissional.nome.extenso.qa1/")
        assert first.locator(".people-copy p").last.inner_text().endswith("próprios contatos.")
        if width < 600:
            assert wa.bounding_box()["height"] >= 44 and ig.bounding_box()["height"] >= 44
        assert page.locator("#faq [data-tay-duvidas]").get_attribute("href") == "https://wa.me/5569999993889"
        secao.get_by_role("button", name="Perfis anteriores do Coworking").click()
        esperar_quadro(page, 7, *range(1, cols))
        secao.get_by_role("button", name="Próximos perfis do Coworking").click()
        esperar_quadro(page, *range(1, cols + 1))
        print(f"{width}px: {cols} cards completos, emenda circular e links OK")
        page.close()

    for width, count in ((320, 1), (390, 2), (1440, 3)):
        page = abrir(browser, width, ROWS[:count])
        esperar_quadro(page, *range(1, count + 1))
        expect(page.locator(CONTROLS)).to_be_hidden()
        track = page.locator(TRACK)
        assert track.evaluate("el => el.scrollWidth <= el.clientWidth")
        if count == 1:
            assert track.evaluate("""el=>{
                const card=el.firstElementChild.getBoundingClientRect(), box=el.getBoundingClientRect();
                return Math.abs((card.left+card.right)-(box.left+box.right))<2;
            }""")
        page.close()

    page = abrir(browser, 390, [])
    expect(page.locator("#coworking")).to_be_hidden()
    expect(page.locator('#main-nav [data-when-section="coworking"]')).to_be_hidden()
    page.close()

    page = abrir(browser, 390, ROWS[:3], reduced="no-preference")
    page.locator(TRACK).scroll_into_view_if_needed()
    page.mouse.move(2, 2)
    esperar_quadro(page, 1, 2)
    esperar_quadro(page, 2, 3)
    esperar_quadro(page, 3, 1)
    esperar_quadro(page, 1, 2)
    page.get_by_role("button", name="Pausar avanço automático").click()
    page.evaluate("document.activeElement.blur()")
    page.wait_for_timeout(5200)
    esperar_quadro(page, 1, 2)
    page.close()
    print("Seção vazia, poucos perfis, movimento reduzido e avanço circular automático OK.")
    browser.close()
