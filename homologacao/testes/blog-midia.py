"""UI de Blog em navegador, com ponte simulada. Não acessa Drive ou Sheets reais."""
import base64
import io
import os
from urllib.parse import parse_qs, urlparse
from uuid import uuid4

from PIL import Image, ImageDraw
from playwright.sync_api import sync_playwright

base = os.getenv("TAY_BLOG_URL", "http://127.0.0.1:9489")


def fixture_image(color):
    image = Image.new("RGB", (1400, 900), color)
    draw = ImageDraw.Draw(image)
    draw.rectangle((400, 0, 650, 899), fill="#A9832E")
    f = io.BytesIO()
    image.save(f, format="PNG")
    return f.getvalue()


cover = fixture_image("#5C1524")
body_picture = fixture_image("#887B76")
saves = []
records = {}
mode = {"photos": True, "role": "admin"}


def public(row, detail=False):
    result = {key: row[key] for key in ("title", "slug", "excerpt", "alt", "bodyAlt")}
    if detail:
        result["body"] = row["body"]
    for field, slot in (("photo", "cover"), ("bodyPhoto", "body")):
        if row.get(field):
            result[field] = f"/api/tay-hml?op=site-blog-photo&id={row['id']}&v={row['rev']}&slot={slot}"
    result["publishedAt"] = "2026-12-10T20:12:03Z"
    return result


def mock(route):
    q = parse_qs(urlparse(route.request.url).query)
    op = q.get("op", [""])[0]

    def respond(content, code=200):
        return route.fulfill(status=code, json=content)

    def after(result, status=200):
        return respond({"data": result}, status)

    if route.request.method == "GET":
        if op == "site-blog":
            slug = q.get("slug", [""])[0]
            rows = [x for x in records.values() if x["published"] and (not slug or x["slug"] == slug)]
            if slug:
                return after(public(rows[0], True)) if rows else respond({"error": "Não encontrado"}, 404)
            return after([public(row) for row in rows])
        if op == "site-blog-photo":
            row = records.get(q.get("id", [""])[0])
            key = "bodyPhoto" if q.get("slot") == ["body"] else "photo"
            if not row or not row["published"] or str(row["rev"]) != q["v"][0] or not row.get(key):
                return route.fulfill(status=404)
            return route.fulfill(status=200, content_type="image/jpeg", body=base64.b64decode(row[key]))
        return route.fulfill(status=404)
    data = route.request.post_data_json
    action = data["action"]
    if action == "profile":
        return after({"role": mode["role"]})
    if action == "site-blog-list":
        rows = [
            {**{key: value for key, value in row.items() if key not in ("photo", "bodyPhoto")},
             "hasPhoto": bool(row.get("photo")), "hasBodyPhoto": bool(row.get("bodyPhoto"))}
            for row in records.values()
        ]
        return after({"rows": rows, "photosEnabled": mode["photos"]})
    if action == "site-blog-photo-preview":
        row = records[data["id"]]
        return after({"jpeg": row.get("photo" if data.get("slot") == "cover" else "bodyPhoto")})
    if action == "site-blog-save":
        saves.append(data)
        key = data.get("id", str(uuid4()))
        row = records.get(key, {"rev": 0, "id": key})
        if "id" in data and row["rev"] != data.get("rev"):
            return respond({"error": "Artigo alterado. Atualize a lista."}, 409)
        row = {**row, **{k: v for k, v in data.items() if k not in ("action", "rev")}, "rev": row["rev"] + 1}
        records[key] = row
        return after({"id": key, "rev": row["rev"]})
    return route.fulfill(status=404)


def sett(page, selector, data):
    page.locator(selector).set_input_files({"name": "teste.png", "mimeType": "image/png", "buffer": data})


with sync_playwright() as pw:
    def launch():
        return pw.chromium.launch(executable_path=os.getenv("CHROMIUM", "/tmp/chromium"),
                                  args=["--no-sandbox", "--disable-dev-shm-usage", "--single-process"])

    for viewport in ({"width": 390, "height": 844}, {"width": 1440, "height": 960}):
        saves.clear(); records.clear()
        assert mode["role"] == "admin"
        browser = launch()
        context = browser.new_context(viewport=viewport)
        context.route("**/api/tay-hml**", mock)
        page = context.new_page()
        errors = []
        page.on("pageerror", lambda error: errors.append(str(error)))
        page.goto(base + "/gestao/blog/")
        page.get_by_text("Nenhum artigo cadastrado", exact=False).wait_for()
        page.get_by_role("button", name="Novo artigo", exact=True).click()
        page.locator("#blog-title").fill("Cuidados com os pés")
        assert page.locator("#blog-slug").input_value() == "cuidados-com-os-pes"
        page.locator("#blog-excerpt").fill("Conteúdo de teste. Nada foi publicado no site da TAY.")
        page.locator("#blog-body").fill("Primeiro parágrafo de teste.\n\n<img src=x onerror=alert(1)>\nLinha preservada.")
        for selector, data, width, height in [("blog-capa", cover, 960, 540), ("blog-editorial", body_picture, 800, 600)]:
            sett(page, f"#{selector}-foto", data)
            page.locator(f"#{selector}-amostra img").wait_for()
            shape = page.locator(f"#{selector}-amostra img").evaluate("""async el => {
              await el.decode(); return [el.naturalWidth, el.naturalHeight, el.src.startsWith('data:image/jpeg;')];
            }""")
            assert shape == [width, height, True], shape
        page.get_by_role("button", name="Prévia do artigo").click()
        assert page.locator("#blog-previsao").is_visible()
        assert page.locator("#blog-previsao-article img").count() == 2
        assert page.locator("#blog-previsao-article .blog-corpo p").nth(1).inner_text() == "<img src=x onerror=alert(1)>\nLinha preservada."
        assert not saves, "preview must not save or publish"
        page.get_by_role("button", name="Fechar prévia").click()
        page.get_by_role("button", name="Publicar em homologação").click()
        page.get_by_text("Descreva a capa antes de publicar.").wait_for()
        assert not saves
        page.locator("#blog-alt").fill("Faixa dourada em fundo Marsala TAY")
        page.get_by_role("button", name="Publicar em homologação").click()
        page.get_by_text("Descreva a imagem no texto antes de publicar.").wait_for()
        page.locator("#blog-body-alt").fill("Faixa dourada em fundo reco-reco")
        page.get_by_role("button", name="Salvar rascunho").click()
        page.get_by_text("Rascunho salvo.", exact=False).wait_for()
        assert not saves[-1]["published"]
        assert len(base64.b64decode(saves[-1]["photo"])) <= 210 * 1024
        assert len(base64.b64decode(saves[-1]["bodyPhoto"])) <= 210 * 1024

        public_view = context.new_page()
        public_view.goto(base + "/blog/?artigo=cuidados-com-os-pes")
        public_view.get_by_text("Artigo não encontrado", exact=False).wait_for()
        page.get_by_role("button", name="Editar Cuidados com os pés").click()
        page.locator("#blog-capa-amostra img").wait_for()
        page.locator("#blog-editorial-amostra img").wait_for()
        assert page.evaluate("document.documentElement.scrollWidth === innerWidth")
        if viewport["width"] == 390 and os.environ.get("TAY_BLOG_SCREENSHOTS"):
            page.screenshot(path="/tmp/tay-blog-admin-390.png", full_page=True)
        page.get_by_role("button", name="Publicar em homologação").click()
        page.get_by_role("button", name="Voltar", exact=True).click()
        assert len(saves) == 1, "cancel should not save"
        page.get_by_role("button", name="Publicar em homologação").click()
        page.get_by_role("button", name="Publicar artigo", exact=True).click()
        page.get_by_text("Artigo salvo e visível", exact=False).wait_for()
        assert saves[-1]["published"] and "photo" not in saves[-1] and "bodyPhoto" not in saves[-1]
        public_view.goto(base + "/blog/")
        public_view.get_by_role("link", name="Cuidados com os pés").click()
        article = public_view.locator("#blog-artigo")
        article.wait_for()
        assert article.locator("img").count() == 2
        assert article.locator("img").first.get_attribute("alt") == "Faixa dourada em fundo Marsala TAY"
        assert article.locator("img").last.get_attribute("alt") == "Faixa dourada em fundo reco-reco"
        assert article.locator(".blog-corpo p").last.inner_text() == "<img src=x onerror=alert(1)>\nLinha preservada."
        assert public_view.evaluate("document.documentElement.scrollWidth === innerWidth")
        if os.environ.get("TAY_BLOG_SCREENSHOTS"):
            public_view.screenshot(path=f"/tmp/tay-blog-leitura-{viewport['width']}.png", full_page=True)

        page.get_by_role("button", name="Editar Cuidados com os pés").click()
        page.locator("#blog-editorial-amostra img").wait_for()
        page.get_by_role("button", name="Remover imagem", exact=True).click()
        page.get_by_role("button", name="Salvar alterações").click()
        page.get_by_role("button", name="Atualizar artigo", exact=True).click()
        page.get_by_text("Artigo salvo e visível", exact=False).wait_for()
        assert saves[-1].get("bodyPhoto", "ABSENT") is None and "photo" not in saves[-1]
        page.get_by_role("button", name="Editar Cuidados com os pés").click()
        page.get_by_role("button", name="Tirar do ar", exact=True).click()
        page.get_by_role("button", name="Tirar artigo do ar", exact=True).click()
        page.get_by_text("Artigo retirado do blog", exact=False).wait_for()
        public_view.reload()
        public_view.get_by_text("Artigo não encontrado", exact=False).wait_for()
        page.get_by_role("button", name="Novo artigo", exact=True).click()
        page.locator("#blog-title").fill("Pauta ainda sem texto")
        page.get_by_role("button", name="Publicar em homologação").click()
        page.get_by_text("Preencha resumo e texto antes de publicar.").wait_for()
        page.get_by_role("button", name="Salvar rascunho").click()
        page.get_by_text("Rascunho salvo.", exact=False).wait_for()
        assert not saves[-1]["published"] and not saves[-1]["body"] and not saves[-1]["excerpt"]
        assert not errors, errors
        browser.close()
    browser = launch()
    context = browser.new_context()
    context.route("**/api/tay-hml**", mock)
    page = context.new_page()
    mode["role"] = "recepcao"
    page.goto(base + "/gestao/blog/")
    page.get_by_text("Este módulo está disponível somente", exact=False).wait_for()
    assert page.locator("#gestao-workspace").is_hidden()
    mode["role"] = "admin"
    mode["photos"] = False
    page.reload()
    page.get_by_role("button", name="Novo artigo", exact=True).click()
    page.get_by_text("O upload não está disponível", exact=False).wait_for()
    assert page.locator("#blog-capa-foto").is_hidden() and page.locator("#blog-editorial-foto").is_hidden()
    browser.close()
    print("Blog: dois uploads, recorte, rascunho privado, publicação explícita, leitura, remoção e acesso verificados em 390px e 1440px (ponte simulada).")
