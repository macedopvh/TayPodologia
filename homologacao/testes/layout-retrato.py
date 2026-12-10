from playwright.sync_api import sync_playwright
import os,sys
stage=sys.argv[1] if len(sys.argv)>1 else 'after'
BASE=os.environ.get('TAY_TEST_URL','http://127.0.0.1:9462')
SHOTS=os.environ.get('TAY_SCREENSHOT_DIR')
with sync_playwright() as p:
 browser=p.chromium.launch(executable_path=os.environ.get('CHROMIUM') or None,args=['--no-sandbox','--disable-dev-shm-usage','--no-zygote','--disable-gpu','--no-proxy-server'])
 cases=[
  ('android-desktop',980,1610,True,True),
  ('desktop-estreito',820,1180,False,False),
  ('tablet-desktop',1100,1440,True,True),
  ('monitor-vertical',1440,1920,False,False),
  ('mobile',390,844,True,True),
  ('desktop',1440,900,False,False),
 ]
 for mode,w,h,m,t in cases:
  ctx=browser.new_context(viewport={'width':w,'height':h},is_mobile=m,has_touch=t,locale='pt-BR',reduced_motion='reduce',service_workers='block')
  ctx.route('**/*',lambda route:route.continue_() if route.request.url.startswith(BASE+'/') else route.abort())
  page=ctx.new_page()
  page.goto(BASE+'/?teste=conectado')
  geom=page.evaluate("""() => {
   const sel=s=>document.querySelector(s);
   const box=s=>{const r=sel(s).getBoundingClientRect();return {left:r.left,right:r.right,top:r.top,bottom:r.bottom,w:r.width,h:r.height}};
   return {viewport:[innerWidth,innerHeight],width:document.documentElement.scrollWidth,
    font:getComputedStyle(sel('#topo h1')).fontSize,
    columns:getComputedStyle(sel('#topo .editorial')).gridTemplateColumns,
    header:box('header'),intro:box('#topo .editorial>div:first-child .eyebrow'),bio:box('#topo .founder-copy .eyebrow'),left:box('#topo .editorial>div:first-child'),img:box('.founder-photo img'),
    founder:box('.founder-copy'),hero:box('#topo'),
    menu:getComputedStyle(sel('#mobile-menu-toggle')).display,
    nav:getComputedStyle(sel('#main-nav')).display,
    navBox:box('#main-nav'), brand:box('header .brand'), cta:box('header .btn'),
    loaded:sel('.founder-photo img').complete&&sel('.founder-photo img').naturalWidth>0,
    portrait:matchMedia('(max-aspect-ratio:4/5)').matches,coarse:matchMedia('(pointer:coarse)').matches};
  }""")
  print(mode,geom,flush=True)
  if SHOTS: page.screenshot(path=f'{SHOTS}/{stage}-{mode}.png')
  if stage=='after':
   assert geom['width']==w and geom['loaded'],geom
   if mode not in ('mobile','desktop'):
    assert geom['portrait'] and len(geom['columns'].split())==3,geom
    assert geom['menu']=='none' and geom['nav']=='flex',geom
    assert geom['brand']['right'] <= geom['navBox']['left'] < geom['navBox']['right'] <= geom['cta']['left'],geom
    assert geom['left']['right'] <= geom['img']['left'] < geom['img']['right'] <= geom['founder']['left'],geom
    assert geom['header']['bottom'] <= min(geom['intro']['top'],geom['bio']['top']),geom
    assert geom['img']['bottom']==geom['hero']['bottom'] and geom['hero']['h'] < h*.7,geom
    assert page.get_by_role('navigation',name='Navegação principal').get_by_role('link').count()==5
   if mode=='android-desktop':
    assert geom['coarse'] and geom['viewport']==[w,h],geom
   if mode=='mobile':
    assert len(geom['columns'].split())==1 and geom['menu']=='grid'
    assert geom['left']['bottom'] <= geom['img']['top'] < geom['img']['bottom'] <= geom['founder']['top'],geom
    page.get_by_role('button',name='Abrir menu').click()
    assert page.locator('#main-nav').is_visible()
    page.locator('#mobile-menu-toggle').click()
    assert not page.locator('#main-nav').is_visible()
   if mode=='desktop':
    assert len(geom['columns'].split())==3 and geom['menu']=='none'
    assert geom['img']['top'] < geom['header']['bottom'], geom
   page.get_by_role('link',name='Pedir um horário',exact=True).click()
   dialog=page.get_by_role('dialog',name='Pré-agendamento Tay Podologia')
   dialog.get_by_role('button',name='Enviar pedido de teste').wait_for(state='visible')
   assert dialog.locator('input[name="servico"]').count()==11
  ctx.close()
 browser.close()
