"""Covers the admin and site entry points with a mock of the already tested HTTP bridge."""
import json
import os
import re
from playwright.sync_api import sync_playwright, expect

BASE=os.environ.get('TAY_TEST_URL','http://127.0.0.1:9462')
SHOTS=os.environ.get('TAY_SCREENSHOT_DIR')
SERVICES=['Podologia','Manicure','Pedicure','Spa dos pés','Esmaltação simples','Esmaltação em gel nas mãos','Esmaltação em gel nos pés','Blindagem em gel','Alongamento de unhas','Manutenção de alongamento','Remoção de gel']

with sync_playwright() as p:
 browser=p.chromium.launch(executable_path=os.environ.get('CHROMIUM') or None,args=['--no-sandbox','--disable-dev-shm-usage','--no-zygote','--disable-gpu','--no-proxy-server'])
 for width in [390,1440]:
  records=[]
  role="recepcao"
  ctx=browser.new_context(viewport={'width':width,'height':940},locale='pt-BR',reduced_motion='reduce',service_workers='block')
  def route(r):
   url=r.request.url
   if '/api/tay-hml' not in url:
    return r.continue_() if url.startswith(BASE+'/') else r.abort()
   action=(json.loads(r.request.post_data or '{}')).get('action')
   payload=json.loads(r.request.post_data or '{}')
   if '?op=site-team' in url:
    return r.fulfill(json={'data':[{key:p[key] for key in ['name','services','instagram']} for p in records if p['published']]})
   if action=='profile':
    return r.fulfill(json={'data':{'role':role,'services':SERVICES,'people':[]}})
   if action=='day':
    return r.fulfill(json={'data':{'rows':[],'lanes':[],'pending':False,'divergence':False}})
   if action=='site-team-list':
    return r.fulfill(json={'data':{'services':SERVICES,'rows':records}})
   if action=='site-team-save':
    draft={**payload,'id':'equipe-teste','rev':len(records)+1}
    records[:]=[draft]
    return r.fulfill(json={'data':draft})
   return r.fulfill(status=403,json={'error':'Não autorizado'})
  ctx.route('**/*',route)
  panel=ctx.new_page()
  panel.goto(BASE+'/recepcao/conectada/')
  expect(panel.get_by_role('button',name='Buscar por serviço')).to_be_visible()
  expect(panel.get_by_role('link',name='Módulos')).not_to_be_visible()
  panel.goto(BASE+'/gestao/equipe/')
  expect(panel.get_by_role('heading',name='Área administrativa')).to_be_visible()
  expect(panel.locator('#equipe-form')).not_to_be_visible()
  role='admin'
  panel.goto(BASE+'/recepcao/conectada/')
  expect(panel.get_by_role('button',name='Buscar por serviço')).to_be_visible()
  assert panel.locator('[data-tab]').all_text_contents()==['Agenda','Pedidos','Relatórios']
  assert panel.locator('#equipe-form').count()==0
  panel.get_by_role('link',name='Módulos').click()
  expect(panel.get_by_role('heading',name='Gestão da TAY')).to_be_visible()
  assert [x for x in panel.get_by_role('navigation',name='Módulos da TAY').get_by_role('heading').all_text_contents()]==['Agenda','Equipe','Blog','Parceiros']
  expect(panel.get_by_text('Planejado')).to_have_count(2)
  assert panel.evaluate('innerWidth===document.documentElement.scrollWidth')
  if SHOTS: panel.screenshot(path=f'{SHOTS}/gestao-{width}.png',full_page=True)
  panel.get_by_role('link',name=re.compile('Abrir equipe')).click()
  expect(panel.get_by_role('heading',name='Equipe',exact=True)).to_be_visible()
  expect(panel.locator('#equipe-tela-lista')).to_be_visible()
  expect(panel.locator('#equipe-form')).not_to_be_visible()
  panel.get_by_role('button',name='Cadastro',exact=True).click()
  expect(panel.locator('#equipe-tela-lista')).not_to_be_visible()
  expect(panel.locator('#equipe-servicos input')).to_have_count(11)
  panel.get_by_label('Nome da profissional').fill('Marina Duarte')
  expect(panel.locator('#equipe-amostra span')).to_have_text('MD')
  panel.get_by_role('button',name='Salvar perfil').click()
  expect(panel.locator('#equipe-msg')).to_have_text('Selecione pelo menos um serviço.')
  panel.get_by_label('Podologia',exact=True).check()
  panel.get_by_label('Pedicure',exact=True).check()
  panel.get_by_role('button',name='Salvar perfil').click()
  expect(panel.locator('#equipe-lista')).to_contain_text('Rascunho')
  expect(panel.locator('#equipe-form')).not_to_be_visible()
  site=ctx.new_page()
  site.goto(BASE+'/?teste=conectado#equipe')
  expect(site.locator('#equipe-publicada')).not_to_be_visible()
  panel.get_by_role('button',name='Editar Marina Duarte').click()
  panel.get_by_label('Instagram profissional (opcional)').fill('@hml_equipe_teste')
  panel.get_by_label('Exibir no site de homologação').check()
  if SHOTS: panel.screenshot(path=f'{SHOTS}/painel-equipe-{width}.png',full_page=True)
  panel.get_by_role('button',name='Salvar perfil').click()
  expect(panel.locator('#equipe-lista')).to_contain_text('Visível no site de teste')
  site.reload()
  team=site.locator('#equipe-publicada')
  expect(team.locator('.equipe-thumb span')).to_have_text('MD')
  expect(team.get_by_role('heading',name='Marina Duarte')).to_be_visible()
  expect(team).to_contain_text('Podologia · Pedicure')
  expect(team.get_by_role('link',name='Instagram profissional de Marina Duarte')).to_have_attribute('href','https://www.instagram.com/hml_equipe_teste/')
  thumb=team.locator('.equipe-thumb').bounding_box()
  assert .73<thumb['height']/thumb['width']<.78
  assert site.evaluate('innerWidth===document.documentElement.scrollWidth')
  if SHOTS: site.locator('#equipe').screenshot(path=f'{SHOTS}/site-equipe-{width}.png')
  panel.get_by_role('button',name='Editar Marina Duarte').click()
  panel.get_by_label('Exibir no site de homologação').uncheck()
  panel.get_by_role('button',name='Salvar perfil').click()
  expect(panel.locator('#equipe-lista')).to_contain_text('Rascunho')
  site.reload()
  expect(team).not_to_be_visible()
  print(width, 'px: Agenda independente → Módulos → Equipe → lista/cadastro → publicar e ocultar; recepção negada.')
  ctx.close()
 browser.close()
