from urllib.parse import urlparse,parse_qs
import os,json
from playwright.sync_api import sync_playwright,expect
BASE=os.getenv("TAY_TEST_URL","http://127.0.0.1:9484")
PAGES=['podologia','maos-e-pes','estetica','cilios-e-sobrancelhas','cabelos','maquiagem','unhas-em-gel','planeje-sua-visita']
OWNED={'podologia','maos-e-pes','unhas-em-gel','planeje-sua-visita'}
fixture={'site-team':[{'name':'Pessoa QA','services':['Podologia']}],'site-partners':[{'name':'Parceira QA','specialty':'Estética','bio':'Perfil de teste','phone':'69900000000'}],'site-blog':[]}
with sync_playwright() as p:
 b=p.chromium.launch(executable_path=os.environ['CHROMIUM'],args=['--no-sandbox','--disable-dev-shm-usage'])
 for width in (320,390,768,1440):
  ctx=b.new_context(viewport={'width':width,'height':850},service_workers='block',reduced_motion='reduce')
  external=[]; bad=[]
  def handler(r):
   u=urlparse(r.request.url)
   if u.hostname!='127.0.0.1':
    external.append(r.request.url);return r.fulfill(status=204,body='')
   if u.path=='/api/tay-hml':
    op=parse_qs(u.query).get('op',[''])[0]
    if op not in ('site-vitrine','site-team','site-partners','site-blog'):
     bad.append(op); return r.fulfill(status=403)
    return r.fulfill(json={'data':{k:{'data':v} for k,v in fixture.items()} if op=='site-vitrine' else fixture.get(op,[])})
   return r.continue_()
  ctx.route('**/*',handler)
  errs=[];page=ctx.new_page();page.on('pageerror',lambda e:errs.append(str(e)))
  page.goto(BASE+'/',wait_until='domcontentloaded')
  expect(page.locator('.review-card')).to_have_count(2)
  assert 'Cristiano Macedo' not in page.locator('#avaliacoes').inner_text()
  assert 'Fotografia aprovada' not in page.content()
  expect(page.locator('#equipe')).to_be_visible();expect(page.locator('#coworking')).to_be_visible()
  for slug in PAGES:
   page.goto(BASE+'/',wait_until='domcontentloaded')
   if slug in PAGES[:6]:
    page.locator(f'#servicos a[href="/{slug}.html"]').first.click()
    d=page.locator('#service-modal');expect(d).to_be_visible()
    d.locator(f'[data-service="{slug}"] a[data-full-service]').click()
   else:
    page.locator(f'#{"servicos" if slug=="unhas-em-gel" else "sobre"} a[href="/{slug}.html"]').click()
   page.wait_for_url(BASE+'/'+slug+'.html')
   assert page.evaluate('document.documentElement.scrollWidth===innerWidth'),(width,slug)
   expect(page.locator('h1')).to_have_count(1);expect(page.locator('h1')).to_be_visible()
   assert page.locator('link[rel=canonical]').get_attribute('href')=='https://www.taypodologia.com.br/'+slug+'.html'
   obj=json.loads(page.locator('script[type="application/ld+json"]').inner_text())
   assert obj['@graph'][0]['url'].endswith('/'+slug+'.html')
   assert any(x.get('@type')=='Service' for x in obj['@graph'])==(slug in OWNED and slug!='planeje-sua-visita')
   expect(page.locator('.tay-especialidade-abertura img')).to_have_js_property('complete',True)
   assert page.locator('.tay-especialidade-abertura img').evaluate('x=>x.naturalWidth')>0
   c=page.locator('.tay-especialidade-agenda .cta')
   if slug in OWNED:
    c.click();box=page.get_by_role('dialog',name='Pré-agendamento Tay Podologia');expect(box.locator('#pedido')).to_be_visible()
    if slug=='unhas-em-gel':
     expect(box.locator('#grupo-gel')).to_be_visible()
     assert box.locator('input[name="servico"][value="Alongamento de unhas"]').count()==1
     assert box.locator('input[name="servico"]:checked').count()==0
    if slug=='podologia':expect(box.locator('input[name="servico"][value="Podologia"]')).to_be_checked()
    box.get_by_role('button',name='Fechar pré-agendamento').click();expect(box).to_be_hidden()
   else:
    expect(c).to_be_visible();assert c.get_attribute('href')=='/#coworking'
    c.click();page.wait_for_url(BASE+'/#coworking')
    expect(page.locator('#coworking')).to_be_visible()
    assert page.locator('#coworking a.parceiro-whatsapp-link').get_attribute('href').startswith('https://wa.me/5569900000000?')
   assert not errs,errs
  assert not bad,bad
  assert not any('wa.me' in x for x in external)
  print(f'PASS {width}px: 8 páginas pela home, 6 modais e leitura completa, 4 lightboxes, 4 coworking, zero overflow, zero envio.',flush=True)
  ctx.close()
 b.close()

