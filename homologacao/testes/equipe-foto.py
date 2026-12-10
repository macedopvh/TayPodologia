"""Browser UI test: simulate the bridge while exercising the actual crop on the browser."""
import base64, io, json, os
from PIL import Image, ImageDraw
from playwright.sync_api import sync_playwright, expect

BASE=os.environ.get('TAY_TEST_URL','http://127.0.0.1:9462')
ID='a9a0fc90-aaaa-bbbb-cccc-0123456789ab'
SHOTS=os.environ.get('TAY_SCREENSHOT_DIR')
def picture(color):
 art=Image.new('RGB',(1600,1000),color)
 sketch=ImageDraw.Draw(art)
 sketch.ellipse((430,40,1130,740),fill='#d7ae71')
 buf=io.BytesIO();art.save(buf,'PNG');return buf.getvalue()

with sync_playwright() as p:
 browser=p.chromium.launch(executable_path=os.environ.get('CHROMIUM') or None,args=['--no-sandbox','--disable-dev-shm-usage','--no-zygote','--disable-gpu','--no-proxy-server'])
 for width in [390,1440]:
  db={}
  ctx=browser.new_context(viewport={'width':width,'height':960},reduced_motion='reduce',service_workers='block')
  def api(r):
   url=r.request.url
   if r.request.method=='GET' and 'op=site-team-photo' in url:
    if not (db.get('published') and db.get('photo')):return r.fulfill(status=404)
    return r.fulfill(content_type='image/jpeg',body=base64.b64decode(db['photo']))
   if '/api/tay-hml' not in url:return r.continue_() if url.startswith(BASE+'/') else r.abort()
   data=json.loads(r.request.post_data or '{}')
   action=data.get('action')
   result=None
   if action=='profile':result={'role':'admin','services':['Podologia','Pedicure'],'people':[]}
   if action=='site-team-list':
    result={'photosEnabled':True,'services':['Podologia','Pedicure'],'rows':[{**db,'hasPhoto':bool(db.get('photo'))}] if db else []}
   if action=='site-team-save':
    rev=db.get('rev',0)+1;db.update({**data,'id':ID,'rev':rev});result=db
   if action=='site-team-photo-preview':result={'jpeg':db.get('photo')}
   if '?op=site-team' in url:
    result=[{k:db.get(k) for k in ['name','services','instagram']}] if db.get('published') else []
    if result and db.get('photo'):result[0]['photo']=f'/api/tay-hml?op=site-team-photo&id={ID}&v={db["rev"]}'
   r.fulfill(json={'data':result})
  ctx.route('**/*',api)
  panel=ctx.new_page();panel.goto(BASE+'/gestao/equipe/')
  panel.get_by_role('button',name='Cadastro',exact=True).click()
  panel.get_by_label('Nome da profissional').fill('Laura Teste Moraes')
  panel.get_by_label('Podologia',exact=True).check()
  expect(panel.locator('#equipe-amostra span')).to_have_text('LM')
  panel.locator('#equipe-foto').set_input_files({'name':'teste.png','mimeType':'image/png','buffer':picture('#712d44')})
  expect(panel.locator('#equipe-amostra img')).to_be_visible()
  expect(panel.locator('#equipe-foto-status')).to_contain_text('Recorte pronto')
  if SHOTS:panel.locator('#equipe-form').screenshot(path=f'{SHOTS}/equipe-foto-{width}.png')
  panel.get_by_role('button',name='Salvar perfil').click()
  expect(panel.locator('#equipe-lista')).to_contain_text('Rascunho')
  jpeg=base64.b64decode(db['photo'])
  assert len(jpeg)<=210*1024
  assert Image.open(io.BytesIO(jpeg)).size==(720,540)
  site=ctx.new_page();site.goto(BASE+'/?teste=conectado#equipe')
  expect(site.locator('#equipe-publicada')).not_to_be_visible()
  panel.get_by_role('button',name='Editar Laura Teste Moraes').click()
  expect(panel.locator('#equipe-amostra img')).to_be_visible()
  panel.locator('#equipe-foto').set_input_files({'name':'nova.png','mimeType':'image/png','buffer':picture('#225550')})
  expect(panel.locator('#equipe-foto-status')).to_contain_text('Recorte pronto')
  panel.get_by_label('Exibir no site de homologação').check()
  panel.get_by_role('button',name='Salvar perfil').click()
  expect(panel.locator('#equipe-lista')).to_contain_text('Visível no site de teste')
  assert base64.b64decode(db['photo'])!=jpeg
  site.reload();expect(site.locator('#equipe-publicada .equipe-thumb img')).to_be_visible()
  panel.get_by_role('button',name='Editar Laura Teste Moraes').click()
  panel.get_by_role('button',name='Remover foto').click()
  expect(panel.locator('#equipe-amostra span')).to_have_text('LM')
  panel.get_by_role('button',name='Salvar perfil').click()
  expect(panel.locator('#equipe-lista')).to_contain_text('Visível no site de teste')
  site.reload();expect(site.locator('#equipe-publicada .equipe-thumb span')).to_have_text('LM')
  print(f'{width}px: PNG → JPG 720×540 ({len(jpeg)} B), prévia, rascunho, troca, publicação e iniciais após remoção.')
  ctx.close()
 browser.close()
