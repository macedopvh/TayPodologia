"""Exercita a consulta no formulário e no lightbox. Nunca acessa Calendários ou WhatsApp."""
from datetime import datetime,timedelta
from pathlib import Path
from zoneinfo import ZoneInfo
from urllib.parse import parse_qs,urlparse
import os
from playwright.sync_api import sync_playwright,expect,Error

url=os.environ.get('TAY_TEST_URL','http://127.0.0.1:9477')
start=datetime.now(ZoneInfo("America/Porto_Velho")).date()+timedelta(days=1)
dates=[str(start+timedelta(days=i)) for i in range(3)]
article={'slug':'consulta-na-tay','title':'Consulta na Tay','body':'Texto de teste.','excerpt':'Resumo fictício.'}
with sync_playwright() as pw:
    b=pw.chromium.launch(executable_path=os.environ.get('CHROMIUM','/tmp/chromium'),args=['--no-sandbox','--disable-dev-shm-usage'])
    for width in (390,1440):
        errors=[]; calls=[]; whats=[]
        ctx=b.new_context(viewport={'width':width,'height':844},reduced_motion='reduce',service_workers='block')
        def api(r):
            q=parse_qs(urlparse(r.request.url).query)
            op=q.get('op',[''])[0]
            if op=='site-availability':
                body=r.request.post_data_json
                calls.append(body)
                assert list(body.keys())==['dia','servicos']
                if body['dia']==dates[2]: return r.fulfill(status=503,json={})
                if body['dia']==dates[1]: return r.fulfill(json={'data':{'dia':body['dia'],'estado':'sem-configuracao','horarios':[]}})
                mode='servico' if body['servicos']==['Podologia'] else 'simultaneo'
                return r.fulfill(json={'data':{'dia':body['dia'],'estado':'consultado',
                  'horarios':[{'hora':f'{i:02}:00','formato':mode} for i in range(8,16)]}})
            if op=='site-blog' and 'slug' in q:return r.fulfill(json={'data':article})
            return r.fulfill(json={'data':[]})
        ctx.route('**/api/tay-hml?*',api)
        ctx.route('https://www.google.com/maps**',lambda r:r.fulfill(status=204))
        def stop_whatsapp(route):
            whats.append(route.request.url)
            return route.fulfill(status=200,content_type='text/plain',body='Envio interceptado localmente')
        ctx.route('https://wa.me/**',stop_whatsapp)
        page=ctx.new_page()
        page.on('pageerror',lambda e:errors.append(str(e)))
        page.goto(url+'/',wait_until='domcontentloaded')
        page.get_by_role('link',name='Pré-agendar podologia').click()
        modal=page.get_by_role('dialog',name='Pré-agendamento Tay Podologia')
        form=modal.locator('#pedido')
        expect(form.locator('#resumo-servicos')).to_have_text('Podologia')
        assert not calls
        expect(form.locator('input[name="servico"]')).to_have_count(11)
        form.locator('#data').fill(dates[0])
        expect(form.locator('#opcoes-horario button')).to_have_count(6)
        form.get_by_role('button',name='Ver mais horários').click()
        expect(form.locator('#opcoes-horario button')).to_have_count(8)
        form.get_by_role('button',name='09:00',exact=True).click()
        expect(form.locator('#hora')).to_have_value('09:00')
        expect(form.locator('#horario-escolhido')).to_contain_text('recepção ainda vai confirmar')
        expect(form.locator('#aviso')).to_contain_text('não reserva horário')
        form.locator('#data').fill(dates[1])
        expect(form.locator('#consulta-status')).to_contain_text('Ainda não conseguimos mostrar')
        expect(form.locator('#opcoes-horario')).to_be_hidden()
        assert form.locator('#hora').is_enabled()
        form.locator('#data').fill(dates[2])
        expect(form.locator('#consulta-status')).to_contain_text('Não foi possível consultar')
        expect(form.locator('#opcoes-horario')).to_be_hidden()
        assert form.locator('#hora').is_enabled()
        modal.get_by_role('button',name='Fechar pré-agendamento').click()
        expect(modal).to_be_hidden()
        site_url=page.url
        page.goto(url+'/pre-agendamento/?teste=1')
        check=page.locator('#pedido')
        cx=len(calls)
        check.locator('#seletor-servicos summary').click()
        check.locator('input[value="Podologia"]').check()
        check.locator('#data').fill(dates[0])
        expect(check.locator('#consulta-horarios')).to_be_hidden()
        assert len(calls)==cx and not whats
        page.goto(url+'/pre-agendamento/')
        check=page.locator('#pedido')
        check.locator('#seletor-servicos summary').click()
        check.locator('input[value="Manicure"]').check()
        check.locator('input[value="Pedicure"]').check()
        check.locator('#fechar-servicos').click()
        check.locator('#data').fill(dates[0])
        expect(check.locator('#opcoes-horario button')).to_have_count(6)
        check.get_by_role('button',name='09:00 Ao mesmo tempo').click()
        check.locator('#nome-atendido').fill('Pessoa de teste')
        check.locator('#para-outra-pessoa').check()
        check.locator('#nome-contato').fill('Contato de teste')
        check.locator('#whatsapp-contato').fill('69900004321')
        expect(check.locator('#whatsapp-contato')).to_have_value('(69) 90000-4321')
        check.get_by_role('button',name='Continuar no WhatsApp').click()
        page.wait_for_url('https://wa.me/**')
        assert len(whats)==1
        text=parse_qs(urlparse(whats[0]).query)['text'][0]
        assert 'ao mesmo tempo, se possível' in text and 'não reserva horário' in text and 'Contato de teste' in text
        assert all(set(x)=={'dia','servicos'} for x in calls)
        assert not errors,errors
        print(f'{width}px: lightbox, 11 serviços, opções, nenhuma configuração, falha, dados de terceiros e WhatsApp interceptado.',flush=True)
        ctx.close()
    b.close()
