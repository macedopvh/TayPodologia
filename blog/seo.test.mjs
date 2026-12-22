import test from 'node:test';
import assert from 'node:assert/strict';
import { makeBlogHandler } from '../api/tay-blog.mjs';
import { makeHandler, seal } from '../api/tay-hml.mjs';
import { modoPreAgendamento } from '../pre-agendamento/pedido.mjs';
import { readFileSync } from 'node:fs';
import { createServer } from 'node:http';

const preview='taypodologia-git-rece-5f4018-cristianomendes1989-4608s-projects.vercel.app';
const official='www.taypodologia.com.br';
const env={VERCEL_ENV:'preview',TAY_HML_ENABLED:'1',TAY_HML_ORIGIN:'https://'+preview,TAY_SESSION_SECRET:'s'.repeat(40),TAY_HML_BRIDGE_URL:'https://script.google.com/macros/s/TEST/exec',TAY_HML_BRIDGE_SECRET:'b'.repeat(41)};
const prod={...env,VERCEL_ENV:'production',TAY_OFFICIAL_SITE_ENABLED:'1'};
const rows=Array.from({length:12},(_,i)=>({slug:'artigo-'+(i+1),title:i===0?'Clínica $& <script>alert(1)</script>':'Artigo '+(i+1),excerpt:'Dica "segura" & útil',body:'Parágrafo inicial <iframe onclick="bad()"></iframe>.\n\nSegundo parágrafo.',publishedAt:'2026-12-'+String(i+1).padStart(2,'0')+'T12:00:00Z',photo:{id:'cb57b543-aaae-4e04-9eb0-000000000001',rev:1},alt:'Foto "real" & cuidados',published:true}));
const calls=[];
const fetcher=async (url,opts)=>{
 assert.equal(url,env.TAY_HML_BRIDGE_URL);
 const q=JSON.parse(Buffer.from(JSON.parse(opts.body).p,'base64url'));
 calls.push(q.kind);
 assert.equal(q.kind,'site-blog');
 if(q.slug==='falha')return new Response('',{status:503});
 if(q.slug==='rascunho')return Response.json({ok:true,data:{...rows[0],slug:'rascunho',published:false}});
 if(q.slug){const found=rows.find(r=>r.slug===q.slug);return Response.json(found?{ok:true,data:found}:{ok:false,code:'NOT_FOUND'});}
 return Response.json({ok:true,data:[...rows,{...rows[0],slug:'rascunho',published:false}]});
};
function response(){
 return {headers:{},setHeader(k,v){this.headers[k]=v;},status(n){this.code=n;return this;},json(body){this.body=body;return this;},send(body){this.body=body;return this;}};
}
async function run(query,config=env,{host=new URL(config===prod?'https://'+official:env.TAY_HML_ORIGIN).host,method='GET'}={}){
 const r=response();await makeBlogHandler(config,fetcher)({method,headers:{host},query},r);return r;
}
const h1count=html=>(html.match(/<h1[\s>]/g)||[]).length;
test('blog SSR preview: listagem, links navegáveis, metadados, noindex, paginação',async()=>{
 const r=await run({mode:'html'});assert.equal(r.code,200);
 assert.equal(r.headers['X-Robots-Tag'],'noindex,nofollow');assert.equal(r.headers['Vercel-CDN-Cache-Control'],undefined);
 assert.match(r.body,/data-blog-ssr="true"/);assert.match(r.body,/href="\/blog\/\?artigo=artigo-12"/);assert.match(r.body,/href="\/blog\/\?pagina=2"/);
 assert.match(r.body,/<link rel="canonical" href="https:\/\/www\.taypodologia\.com\.br\/blog\/">/);
 assert.equal(h1count(r.body),1);assert.doesNotMatch(r.body,/Carregando o blog|rascunho|site\.mjs\?v=11/);
 assert.match(r.body,/href="\/pre-agendamento\/\?teste=1"/);
 const p=await run({mode:'html',pagina:'2'});assert.equal(p.code,200);assert.match(p.body,/Artigo 2/);assert.match(p.body,/<link rel="canonical" href="[^"]+\?pagina=2"/);
 assert.equal((await run({mode:'html',pagina:'9'})).code,404);
 const first=await run({mode:'html',pagina:'1'});assert.equal(first.code,308);assert.equal(first.headers.Location,'/blog/');
});
test('article SSR exact query permalink, escaping, one H1, SEO production metadata tested only with fixture',async()=>{
 const r=await run({mode:'html',artigo:'artigo-1'},prod);assert.equal(r.code,200);
 assert.equal(r.headers['X-Robots-Tag'],undefined);
 assert.match(r.body,/<meta name="robots" content="index,follow">/);
 assert.match(r.body,/<title>Clínica \$&amp; &lt;script&gt;alert\(1\)&lt;\/script&gt; \| Blog TAY<\/title>/);
 assert.match(r.body,/<link rel="canonical" href="https:\/\/www\.taypodologia\.com\.br\/blog\/\?artigo=artigo-1">/);
 assert.match(r.body,/Parágrafo inicial &lt;iframe onclick=&quot;bad\(\)&quot;&gt;&lt;\/iframe&gt;\./);
 assert.doesNotMatch(r.body,/<script>alert\(1\)<\/script>|<iframe onclick=/);
 assert.match(r.body,/<time class="blog-data"/);assert.match(r.body,/Foto &quot;real&quot; &amp; cuidados/);
 assert.equal(h1count(r.body),1);assert.match(r.body,/id="blog-outros"/);
 const json=r.body.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1];
 assert.doesNotMatch(json,/<script>/);assert.equal(JSON.parse(json)['@type'],'BlogPosting');
 assert.equal(r.headers['Vercel-CDN-Cache-Control'],'public, s-maxage=60');
 assert.equal(r.headers['Vercel-Cache-Tag'],'tay-site-vitrine-publica-v1');
 const old=await run({mode:'html',alias:'1',artigo:'artigo-1'});assert.equal(old.code,308);assert.equal(old.headers.Location,'/blog/?artigo=artigo-1');
});
test('missing, unpublished, invalid, upstream outage: real HTTP 404 or retryable 503, never cached',async()=>{
 for(const slug of ['nao-existe','rascunho','../login', ['artigo-1','artigo-2']]){
  const r=await run({mode:'html',artigo:slug},prod);assert.equal(r.code,404);
  assert.equal(r.headers['Vercel-CDN-Cache-Control'],undefined);assert.equal(r.headers['X-Robots-Tag'],'noindex,nofollow');assert.equal(h1count(r.body),1);
 }
 const r=await run({mode:'html',artigo:'falha'},prod);assert.equal(r.code,503);assert.equal(r.headers['Retry-After'],'60');assert.equal(r.headers['Vercel-CDN-Cache-Control'],undefined);
});
test('dynamic sitemap includes all published pages, pagination, excludes draft and private URLs; preview separated',async()=>{
 for(const config of [env,prod]){
  const r=await run({mode:'sitemap'},config);assert.equal(r.code,200);assert.match(r.headers['Content-Type'],/application\/xml/);
  assert.match(r.body,/\/unhas-em-gel\.html/);assert.match(r.body,/\/planeje-sua-visita\.html/);
  assert.match(r.body,/\/blog\/\?artigo=artigo-1<\/loc>/);assert.match(r.body,/\/blog\/\?pagina=2<\/loc>/);
  assert.doesNotMatch(r.body,/rascunho|\/gestao\/|\/pre-agendamento\//);
  const robots=await run({mode:'robots'},config);
  if(config===env){assert.doesNotMatch(r.body,new RegExp(preview));assert.match(r.body,/www\.taypodologia\.com\.br/);assert.equal(r.headers['X-Robots-Tag'],'noindex,nofollow');assert.match(robots.body,/Disallow: \//);}
  else assert.match(robots.body,/Sitemap: https:\/\/www\.taypodologia\.com\.br\/sitemap\.xml/);
 }
});
test('preview guard rejects every operational mutation, old cookies, agenda queries and remote intake before fetch; public blog continues',async()=>{
 const before=calls.length;
 const signed=seal({kind:'sheet-session',actor:'admin-teste',stamp:'x'.repeat(43),exp:Date.now()+120000},env.TAY_SESSION_SECRET);
 const headers={host:preview,origin:'https://'+preview,'content-type':'application/json',cookie:'__Host-tay-hml='+signed};
 for(const [op,body] of [['login',{login:'real',code:'x'.repeat(32)}],['site-availability',{dia:'2026-12-28',servicos:['Podologia']}],['intake',{customer:'Cliente teste João'}],['site-request',{customer:'Cliente'}],['password-save',{password:'abcdefghijklmno'}],['archive',{action:'real-day'}],[undefined,{action:'site-blog-save',published:true}],[undefined,{action:'real-day'}],[undefined,{action:'profile'}],['site-team',{action:'bogus'}]]){
  const r=response();await makeHandler(env,fetcher)({method:'POST',headers,query:op?{op}:{},body},r);assert.equal(r.code,op==='site-request'?404:403,String(op));
 }
 const wrong=await run({mode:'html'},env,{host:'unapproved-preview.vercel.app'});assert.equal(wrong.code,421);
 const post=await run({mode:'html'},env,{method:'POST'});assert.equal(post.code,405);
 assert.equal(calls.length,before);
 for(const search of ['', '?teste=1','?teste=conectado'])assert.deepEqual(modoPreAgendamento(search,{hostname:preview,search},'whatsapp'),{teste:true,conectado:false,consultarAgenda:false});
 assert.deepEqual(modoPreAgendamento('?teste=1',{hostname:official,search:'?teste=1'},'whatsapp'),{teste:false,conectado:false,consultarAgenda:false});
 const form=readFileSync(new URL('../pre-agendamento/index.html',import.meta.url),'utf8');assert.doesNotMatch(form,/Cliente teste Miguel|Pedido recebido na fila de teste|resultado-teste|modo-teste-publico/);
 assert.equal((await run({mode:'html'})).code,200);
});
test('HTTP entry fixture with routes equivalent to vercel.json returns SSR to JS-free client',async()=>{
 const server=createServer(async(req,res)=>{
  const u=new URL(req.url,'http://127.0.0.1');
  const routes=JSON.parse(readFileSync(new URL('../vercel.json',import.meta.url))).routes;
  const match=routes.find(r=>r.dest&&new RegExp(r.src).test(u.pathname));
  if(!match){res.writeHead(404);res.end();return;}
  const q=new URL(match.dest,'http://local').searchParams;for(const [key,v] of u.searchParams)q.append(key,v);
  const query={};for(const key of new Set(q.keys()))query[key]=q.getAll(key).length===1?q.get(key):q.getAll(key);
  await makeBlogHandler(env,fetcher)({method:req.method,headers:{host:preview},query},{setHeader:(k,v)=>res.setHeader(k,v),status(n){res.statusCode=n;return this;},send(b){res.end(b);return this;}});
 });
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 try{
  const base='http://127.0.0.1:'+server.address().port;
  const r=await fetch(base+'/blog/?artigo=artigo-1');assert.equal(r.status,200);assert.match(await r.text(),/Segundo parágrafo/);
  assert.equal((await fetch(base+'/blog/?artigo=rascunho')).status,404);
  assert.equal((await fetch(base+'/blog/?artigo=falha')).status,503);
  assert.equal((await fetch(base+'/sitemap.xml')).status,200);
 }finally{await new Promise(resolve=>server.close(resolve));}
});
