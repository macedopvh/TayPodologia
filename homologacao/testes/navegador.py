"""Jornada fictícia no browser. Rode um servidor HTTP local na raiz e ajuste TAY_TEST_URL."""
import os
from datetime import datetime, timezone
from playwright.sync_api import sync_playwright, expect

BASE = os.environ.get("TAY_TEST_URL", "http://127.0.0.1:9450")
DIA = "2026-12-10"
NOME = "Cliente teste Miguel"
CONTATO = "Contato teste Ana"
FONE = "(00) 90000-0051"


def testa(browser, width):
    ctx = browser.new_context(locale="pt-BR", viewport={"width": width, "height": 850},
                              is_mobile=width < 600, has_touch=width < 600, service_workers="block")
    ctx.set_default_timeout(7000)
    erros, whatsapp = [], []

    def transporte(route):
        url = route.request.url
        if url.startswith(BASE + "/"):
            route.continue_()
        else:
            if "wa.me" in url or "api.whatsapp" in url:
                whatsapp.append(url)
            route.abort()

    ctx.route("**/*", transporte)

    def pagina(url):
        tab = ctx.new_page()
        tab.clock.install(time=datetime(2026, 12, 9, 13, 0, tzinfo=timezone.utc))
        tab.on("pageerror", lambda e: erros.append(str(e)))
        tab.goto(BASE + url, wait_until="domcontentloaded")
        return tab

    inicio = pagina("/homologacao/")
    inicio.get_by_role("link", name="Abrir site em modo teste").click()
    inicio.get_by_role("link", name="Pedir um horário", exact=True).click()
    modal = inicio.get_by_role("dialog", name="Pré-agendamento Tay Podologia")
    expect(modal).to_be_visible()
    expect(modal.get_by_text("Homologação.", exact=True)).to_be_visible()
    modal.get_by_text("Selecionar serviços", exact=True).click()
    miniaturas = modal.locator(".servico-com-foto img")
    expect(miniaturas).to_have_count(3)
    for foto in miniaturas.all():
        expect(foto).to_be_visible()
    inicio.wait_for_function("""() => [...document.querySelector('.tay-lightbox-conteudo').shadowRoot.querySelectorAll('.servico-com-foto img')].every(img => img.complete && img.naturalWidth > 0)""")
    miniaturas.first.click()
    expect(modal.get_by_role("checkbox", name="Podologia", exact=True)).to_be_checked()
    modal.get_by_label("Data desejada").fill(DIA)
    modal.get_by_label("Horário desejado").fill("10:30")
    modal.get_by_label("Nome de quem vai ser atendido").fill(NOME)
    modal.get_by_role("checkbox", name="Estou marcando para outra pessoa").check()
    modal.get_by_label("Seu nome (contato para confirmação)").fill(CONTATO)
    modal.get_by_label("WhatsApp para confirmação (com DDD)").fill("(69) 91234-5678")
    modal.get_by_role("button", name="Enviar pedido de teste").click()
    expect(modal.get_by_text("Use o WhatsApp fictício (00) 90000-0051.", exact=True)).to_be_visible()
    modal.get_by_label("WhatsApp para confirmação (com DDD)").fill(FONE)
    modal.get_by_role("button", name="Enviar pedido de teste").click()
    expect(modal.get_by_text("Pedido recebido na fila de teste.", exact=True)).to_be_visible()
    assert inicio.evaluate("!JSON.parse(localStorage.getItem('tay-recepcao-hml-v1')||'{}').agenda?.some(a=>a.cliente==='Cliente teste Miguel')")
    modal.get_by_role("link", name="Abrir a fila na recepção").click()
    inicio.wait_for_url("**/recepcao/?teste=1#pedidos")
    pedido = inicio.locator("#lista-pedidos li.pedido-item").filter(has_text=NOME)
    expect(pedido).to_have_count(1)
    expect(pedido).to_contain_text(CONTATO)
    expect(pedido).to_contain_text(FONE)
    expect(pedido).to_contain_text("Recebido pelo site")

    pedido.get_by_role("button", name="Buscar horários para este pedido "+NOME).click()
    vaga = inicio.locator(".vaga-opcao").filter(has_text="10:30").filter(has_text="Profissional teste A")
    expect(vaga.first).to_be_visible()
    vaga.first.get_by_role("button", name="Guardar proposta sem reservar").click()
    expect(pedido).to_contain_text("Proposta preparada")

    def escolher_pedido(tab):
        tab.locator("#lista-pedidos li.pedido-item").filter(has_text=NOME).get_by_role("button", name="Confirmar Podologia "+NOME).click()
        expect(tab.locator("#telefone")).to_have_value("+55 "+FONE)
        expect(tab.get_by_text("Confirmação com "+CONTATO, exact=True)).to_be_visible()

    segunda = pagina("/recepcao/?teste=1#pedidos")
    escolher_pedido(inicio)
    escolher_pedido(segunda)
    inicio.get_by_role("button", name="Confirmar na agenda").click()
    expect(inicio.locator("#feedback")).to_contain_text("Todos os serviços")
    segunda.get_by_role("button", name="Confirmar na agenda").click()
    expect(segunda.locator("#erro")).to_contain_text("O pedido mudou")
    assert inicio.evaluate("JSON.parse(localStorage.getItem('tay-recepcao-hml-v1')).agenda.filter(a=>a.cliente==='Cliente teste Miguel').length") == 1

    prof_a = pagina("/recepcao/agenda-profissional/?prof=a")
    prof_b = pagina("/recepcao/agenda-profissional/?prof=b")
    expect(prof_a.locator("#eventos")).to_contain_text("10:30 a 11:15")
    expect(prof_b.locator("#eventos")).not_to_contain_text("10:30 a 11:15")
    expect(prof_a.locator("#eventos")).not_to_contain_text(NOME)
    expect(prof_a.locator("#eventos")).not_to_contain_text(FONE)
    expect(prof_a.locator("#eventos")).not_to_contain_text("Podologia")
    assert prof_a.get_by_role("button", name="Remarcar atendimento").count() == 0

    def bloquear(de, ate):
        prof_a.get_by_label("Início", exact=True).fill(de)
        prof_a.get_by_label("Fim", exact=True).fill(ate)
        prof_a.get_by_role("button", name="Salvar bloqueio de teste").click()
        expect(prof_a.locator("#retorno")).to_contain_text("Bloqueio salvo")

    bloquear("13:00", "14:00")
    expect(prof_a.locator("#eventos")).to_contain_text("13:00 a 14:00")
    expect(prof_b.locator("#eventos")).not_to_contain_text("13:00 a 14:00")
    inicio.get_by_role("button", name="Agenda", exact=True).click()
    inicio.locator("#dia").fill(DIA)
    faixa_a = inicio.locator(".mapa-profissional").filter(has_text="Profissional teste A")
    expect(faixa_a).to_contain_text("11:15 – 13:00")
    expect(faixa_a).to_contain_text("14:00 – 18:00")
    bloquear("10:35", "10:45")
    expect(inicio.locator("#conflito-bloqueio")).to_be_visible()
    expect(prof_a.locator("#eventos")).to_contain_text("10:30 a 11:15")
    prof_a.locator(".lab-evento").filter(has_text="10:35 a 10:45").get_by_role("button", name="Remover bloqueio").click()
    expect(inicio.locator("#conflito-bloqueio")).to_be_hidden()

    inicio.get_by_role("button", name="Atendimentos", exact=True).click()
    card = inicio.locator("#lista .item").filter(has_text=NOME)
    card.locator("summary").click()
    card.get_by_role("button", name="Remarcar "+NOME).click()
    inicio.locator("#hora").fill("14:30")
    inicio.get_by_role("button", name="Salvar remarcação").click()
    expect(inicio.locator("#feedback")).to_contain_text("Atendimento remarcado")
    expect(prof_a.locator("#eventos")).to_contain_text("14:30 a 15:15")
    expect(prof_a.locator("#eventos")).not_to_contain_text("10:30 a 11:15")
    assert inicio.evaluate("JSON.parse(localStorage.getItem('tay-recepcao-hml-v1')).agenda.find(a=>a.cliente==='Cliente teste Miguel').telefone") == "5500900000051"

    inicio.clock.set_fixed_time(datetime(2026, 12, 10, 19, 0, tzinfo=timezone.utc))
    inicio.reload()
    inicio.get_by_role("button", name="Agenda", exact=True).click()
    inicio.get_by_role("button", name="Atendimentos", exact=True).click()
    card = inicio.locator("#lista .item").filter(has_text=NOME)
    card.get_by_role("button", name="Registrar chegada "+NOME).click()
    card.locator("summary").click()
    card.get_by_role("button", name="Ver opções de WhatsApp "+NOME).click()
    expect(inicio.locator("#acao-whatsapp")).to_have_value("atraso")
    expect(inicio.locator("#abrir-whatsapp")).to_be_hidden()
    inicio.get_by_role("button", name="Fechar WhatsApp").click()
    card.get_by_role("button", name="Iniciar atendimento "+NOME).click()
    card.locator("summary").click()
    card.get_by_role("button", name="Ver opções de WhatsApp "+NOME).click()
    expect(inicio.locator("#acao-whatsapp")).to_have_value("conversar")
    expect(inicio.locator("#texto-whatsapp")).to_have_value("")
    expect(inicio.locator("#abrir-whatsapp")).to_be_hidden()
    inicio.get_by_role("button", name="Fechar WhatsApp").click()
    card.get_by_role("button", name="Concluir atendimento "+NOME).click()
    inicio.get_by_role("button", name="Relatórios", exact=True).click()
    expect(inicio.locator("#rel-total")).to_contain_text("1 atendimento")
    expect(inicio.locator("#rel-lista")).not_to_contain_text(NOME)
    assert inicio.evaluate("document.documentElement.scrollWidth<=innerWidth")
    assert not erros, erros
    assert not whatsapp, whatsapp
    ctx.close()
    print(f"{width}px: site → fila → proposta → confirmação dupla recusada → bloqueio → remarcação → chegada → atendimento → relatório. Zero WhatsApp.", flush=True)


def testa_tela_conectada(browser):
    ctx = browser.new_context(locale="pt-BR",service_workers="block")
    tab = ctx.new_page()
    tab.route("**/*",lambda r:r.continue_() if r.request.url.startswith(BASE+"/") else r.abort())
    tab.clock.install(time=datetime(2026, 12, 9, 13, 0, tzinfo=timezone.utc))
    entradas=[]
    def capturar(r):
        entradas.append(r.request.post_data_json)
        r.fulfill(json={"data":{"id":entradas[-1]["op"]}})
    tab.route("**/api/tay-hml?op=intake", capturar)
    tab.goto(BASE+"/pre-agendamento/?teste=conectado&servico=podologia")
    if tab.locator("#seletor-servicos").get_attribute("open") is None:
        tab.locator("#seletor-servicos summary").click()
    catalogo = ["Podologia", "Manicure", "Pedicure", "Spa dos pés", "Esmaltação simples",
                "Esmaltação em gel nas mãos", "Esmaltação em gel nos pés", "Blindagem em gel",
                "Alongamento de unhas", "Manutenção de alongamento", "Remoção de gel"]
    for nome in catalogo:
        tab.get_by_role("checkbox", name=nome, exact=True).check()
    expect(tab.get_by_role("checkbox", name="Manicure e pedicure", exact=True)).to_have_count(0)
    expect(tab.locator("#seletor-servicos img:visible")).to_have_count(5)
    tab.get_by_label("Nome de quem vai ser atendido").fill(NOME)
    tab.get_by_role("checkbox",name="Estou marcando para outra pessoa").check()
    tab.get_by_label("Seu nome (contato para confirmação)").fill(CONTATO)
    whats = tab.get_by_label("WhatsApp para confirmação (com DDD)")
    whats.fill("00900000051")
    expect(whats).to_have_value(FONE)
    enviar = tab.get_by_role("button", name="Enviar pedido de teste")
    enviar.click()
    expect(tab.get_by_role("alert")).to_contain_text("Informe a data desejada.")
    assert not entradas
    tab.get_by_label("Data desejada").fill(DIA)
    enviar.click()
    expect(tab.get_by_role("alert")).to_contain_text("Informe o horário desejado.")
    assert not entradas
    tab.get_by_label("Horário desejado").fill("13:30")
    tab.get_by_label("Seu nome (contato para confirmação)").fill("")
    enviar.click()
    expect(tab.get_by_role("alert")).to_contain_text("Informe o seu nome")
    assert not entradas
    tab.get_by_label("Seu nome (contato para confirmação)").fill(CONTATO)
    enviar.click()
    expect(tab.get_by_text("Pedido recebido na fila de teste.",exact=True)).to_be_visible()
    expect(tab.get_by_role("link",name="Abrir a fila na recepção")).to_have_attribute("href","/recepcao/conectada/")
    assert len(entradas)==1
    assert entradas[0]["services"] == catalogo
    assert [entradas[0][k] for k in ("day","time","thirdParty")] == [DIA,"13:30",True]
    assert [entradas[0][k] for k in ("customer","contactName","phone")] == [NOME,CONTATO,"5500900000051"]
    assert tab.evaluate("localStorage.getItem('tay-hml-pedidos-site-v1')===null")
    ctx.close()
    print("Tela do site conectado: encaminha o contato fictício para a API; não cai na fila local e não abre o WhatsApp.",flush=True)


with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=os.environ.get("CHROMIUM") or None,
                                args=["--no-sandbox", "--disable-dev-shm-usage", "--disable-gpu"])
    for largura in (390, 1440):
        testa(browser, largura)
    testa_tela_conectada(browser)
    browser.close()
