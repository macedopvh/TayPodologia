"""Exercise admin + site partners with a mocked API; does not write to Google."""
import base64
from io import BytesIO
import os
from PIL import Image
import re
from urllib.parse import parse_qs, urlparse
from playwright.sync_api import sync_playwright, expect

BASE = os.getenv("TAY_TEST_BASE", "http://127.0.0.1:9462")
CHROMIUM = os.getenv("CHROMIUM", "/usr/bin/chromium")
FIRST_ID = "12345678-90ab-4cde-9012-1234567890ab"
SECOND_ID = "22345678-90ab-4cde-9012-1234567890ab"
photo = BytesIO()
Image.new("RGB", (1200, 600), (158, 69, 84)).save(photo, "PNG")
photo_bytes = photo.getvalue()

with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=CHROMIUM, args=["--no-sandbox"])
    for width in [390, 1440]:
        rows, saved, fetched = [], [], []
        role = ["admin"]
        photos_ready = [True]
        page = browser.new_page(viewport={"width": width, "height": 850}, service_workers="block", reduced_motion="reduce")

        def api(route):
            req = route.request
            if "op=site-partner-photo" in req.url:
                found = next((r for r in rows if r["id"] in req.url), None)
                if found and found.get("photo") and found.get("published"):
                    route.fulfill(status=200, body=base64.b64decode(found["photo"]), content_type="image/jpeg")
                else:
                    route.fulfill(status=404, body="")
                return
            if "op=site-partners" in req.url:
                fetched.append(req.method)
                data = []
                for row in rows:
                    if not row["published"]:
                        continue
                    item = {k: row[k] for k in ("name", "specialty", "bio", "phone", "instagram")}
                    if row.get("untrusted"):
                        item["photo"] = "https://untrusted.invalid/unsafe.jpg"
                    elif row.get("photo"):
                        item["photo"] = f"/api/tay-hml?op=site-partner-photo&id={row['id']}&v={row['rev']}"
                    data.append(item)
                route.fulfill(json={"data": data})
                return
            if "op=site-blog" in req.url or "op=site-team" in req.url:
                return route.fulfill(json={"data": []})
            req = req.post_data_json
            action = req.get("action")
            if action == "profile":
                data = {"role": role[0]}
            elif action == "site-partner-list":
                data = {
                    "photosEnabled": photos_ready[0],
                    "rows": [{**{k: v for k, v in r.items() if k != "photo"}, "hasPhoto": bool(r.get("photo"))} for r in rows],
                }
            elif action == "site-partner-save":
                saved.append(req)
                row = next((r for r in rows if r["id"] == req.get("id")), None)
                if row is None:
                    row = {"id": FIRST_ID, "rev": 0}
                    rows.append(row)
                row.update({k: v for k, v in req.items() if k not in ("rev", "action")})
                row["rev"] += 1
                data = {"id": row["id"], "rev": row["rev"]}
            elif action == "site-partner-photo-preview":
                data = {"jpeg": next((r.get("photo") for r in rows if r["id"] == req["id"]), None)}
            else:
                return route.fulfill(status=400, json={"error": "Unexpected API call"})
            route.fulfill(json={"data": data})

        page.route("**/*", lambda route: route.continue_() if route.request.url.startswith(BASE + "/") else route.abort())
        page.route("**/api/tay-hml*", api)
        admin_url = BASE + "/gestao/parceiros/"
        site_url = BASE + "/?teste=conectado#coworking"
        page.goto(BASE + "/gestao/", wait_until="domcontentloaded")
        page.get_by_role("link", name=re.compile("Abrir Coworking")).click()
        expect(page.get_by_role("heading", name="Coworking", exact=True)).to_be_visible()
        expect(page.get_by_role("link", name="Ver seção no site")).to_have_attribute("href", "/?teste=conectado#coworking")
        expect(page.get_by_text("Nenhum perfil no Coworking ainda.")).to_be_visible()
        page.get_by_role("button", name="Cadastro", exact=True).click()
        expect(page.locator("#parceiro-amostra")).to_be_visible()
        page.locator("#parceiro-nome").fill("Rita Teste Cardoso")
        page.locator("#parceiro-especialidade").fill("Estética")
        page.locator("#parceiro-descricao").fill("Descrição de homologação.")
        page.locator("#parceiro-whatsapp").fill("+44 20 7946 0958")
        page.get_by_role("button", name="Salvar perfil").click()
        expect(page.get_by_text("Informe um WhatsApp válido com DDD.")).to_be_visible()
        assert not saved
        page.locator("#parceiro-whatsapp").fill("+55 (69) 90000-0000")
        page.locator("#parceiro-instagram").fill("@perfil_teste")
        if width == 390:
            assert page.evaluate("document.documentElement.scrollWidth <= window.innerWidth")
        page.locator("#parceiro-foto").set_input_files({"name": "foto-ficticia.png", "mimeType": "image/png", "buffer": photo_bytes})
        expect(page.locator("#parceiro-foto-status")).to_contain_text("Recorte pronto")
        expect(page.get_by_role("slider", name="Posição horizontal")).to_be_visible()
        page.locator("#parceiro-foto-x").press("End")
        page.get_by_role("button", name="Salvar perfil").click()
        expect(page.get_by_text("Perfil salvo como rascunho.")).to_be_visible()
        assert saved[-1]["phone"] == "69900000000" and not saved[-1]["published"]
        jpg = base64.b64decode(saved[-1]["photo"])
        assert len(jpg) <= 210 * 1024
        with Image.open(BytesIO(jpg)) as picture:
            assert picture.format == "JPEG" and picture.size == (720, 540)

        page.goto(BASE + "/", wait_until="domcontentloaded")
        expect(page.locator('#coworking')).to_be_hidden()
        expect(page.locator('#main-nav [data-when-section="coworking"]')).to_be_hidden()
        expect(page.locator("#parceiros-publicados article")).to_have_count(0)
        page.goto(BASE + "/cabelos.html", wait_until="domcontentloaded")
        expect(page.locator('[data-when-section="coworking"]')).to_be_hidden()
        page.goto(site_url, wait_until="domcontentloaded")
        expect(page.locator("#coworking")).to_be_hidden()
        expect(page.locator("#parceiros-publicados").get_by_text("Rita Teste Cardoso")).to_have_count(0)

        page.goto(admin_url, wait_until="domcontentloaded")
        page.get_by_role("button", name="Editar Rita Teste Cardoso").click()
        expect(page.locator("#parceiro-amostra img")).to_be_visible()
        page.locator("#parceiro-publicar").check()
        page.get_by_role("button", name="Salvar perfil").click()
        expect(page.get_by_text("Perfil salvo e visível no site de teste.")).to_be_visible()
        assert "photo" not in saved[-1]

        page.goto(site_url, wait_until="domcontentloaded")
        cards = page.locator("#parceiros-publicados article")
        expect(cards).to_have_count(1)
        card = cards.filter(has_text="Rita Teste Cardoso")
        wa=card.get_by_role("link", name="Agendar pelo WhatsApp de Rita Teste Cardoso")
        href=urlparse(wa.get_attribute("href"))
        assert (href.scheme,href.netloc,href.path)==("https","wa.me","/5569900000000")
        assert parse_qs(href.query)=={"text": ["Olá! Conheci seu trabalho pelo site da TAY Podologia & Estética, na seção Coworking de Beleza. Gostaria de saber mais sobre seus serviços e horários disponíveis."]}
        # Verifica a nova aba e a mensagem sem abrir o WhatsApp real.
        page.context.route("https://wa.me/**",lambda r:r.fulfill(status=200,body="Destino de teste"))
        with page.expect_popup() as popup:
            wa.click()
        preview=popup.value
        expect(preview.locator("body")).to_have_text("Destino de teste")
        assert urlparse(preview.url)==href
        preview.close()
        expect(card.get_by_role("link", name="Instagram de Rita Teste Cardoso")).to_have_attribute("href", "https://www.instagram.com/perfil_teste/")
        expect(card).to_contain_text("Descrição de homologação.")
        expect(card.locator('a[href*="pre-agendamento"]')).to_have_count(0)
        card.scroll_into_view_if_needed()
        expect(card.locator("img[data-pronta]")).to_be_visible()

        page.goto(admin_url, wait_until="domcontentloaded")
        page.get_by_role("button", name="Editar Rita Teste Cardoso").click()
        expect(page.locator("#parceiro-amostra img")).to_be_visible()
        page.get_by_role("button", name="Remover foto").click()
        page.get_by_role("button", name="Salvar perfil").click()
        expect(page.get_by_text("Perfil salvo e visível no site de teste.")).to_be_visible()
        assert saved[-1]["photo"] is None

        rows.append({"id": SECOND_ID, "rev": 1, "name": "Calebe Cabeleireiro", "specialty": "Cabelos", "bio": "Texto fictício de teste.", "phone": "+55 (69) 90000-0001", "instagram": "", "published": True, "untrusted": True})
        page.goto(site_url, wait_until="domcontentloaded")
        expect(cards).to_have_count(2)
        expect(card.locator(".people-photo span")).to_have_text("RC")
        expect(cards.filter(has_text="Calebe Cabeleireiro").get_by_role("link", name=re.compile("WhatsApp"))).to_be_visible()
        expect(cards.filter(has_text="Calebe Cabeleireiro").locator("img")).to_have_count(0)
        expect(cards.filter(has_text="Joyce Esteticista")).to_have_count(0)
        expect(page.locator("#coworking .section-head p")).to_have_text("Conheça as especialistas em beleza do nosso coworking e reserve um momento só seu.")
        page.goto(BASE + "/cabelos.html", wait_until="domcontentloaded")
        expect(page.get_by_role("link", name="Conhecer profissionais do Coworking")).to_have_attribute("href", "/#coworking")
        page.goto(BASE + "/#parceiros")
        expect(page.get_by_role("heading", name="Coworking de Beleza")).to_be_visible()
        page.goto(BASE + "/", wait_until="domcontentloaded")
        if width == 390:
            page.get_by_role("button", name="Abrir menu").click()
        page.locator("#main-nav").get_by_role("link", name="Coworking", exact=True).click()
        assert page.url.endswith("#coworking")
        expect(page.get_by_role("heading", name="Coworking de Beleza")).to_be_visible()
        assert all(method == "GET" for method in fetched)

        role[0] = "recepcao"
        page.goto(admin_url, wait_until="domcontentloaded")
        expect(page.get_by_role("heading", name="Área administrativa")).to_be_visible()
        expect(page.locator("#gestao-workspace")).not_to_be_visible()
        role[0] = "admin"
        photos_ready[0] = False
        page.goto(admin_url, wait_until="domcontentloaded")
        page.get_by_role("button", name="Cadastro", exact=True).click()
        expect(page.get_by_text("O envio de fotos ainda não está ativo", exact=False)).to_be_visible()
        expect(page.locator("#parceiro-foto")).not_to_be_visible()
        page.close()
        print(f"{width}px: cadastro, foto, recorte, rascunho, publicação, remoção, fallback, contato e permissões OK")
    browser.close()
