import { ARTIGOS_POR_PAGINA, maisRecentes, paginaUrl, paginaValida, slugValido } from './catalogo.mjs';

export const OFFICIAL_ORIGIN = 'https://www.taypodologia.com.br';
export const PUBLIC_CACHE_TAG = 'tay-site-vitrine-publica-v1';
const articleUrl = slug => '/blog/?artigo=' + encodeURIComponent(slug);
const servicePaths = ['/', '/podologia.html', '/maos-e-pes.html', '/unhas-em-gel.html', '/planeje-sua-visita.html', '/estetica.html', '/cilios-e-sobrancelhas.html', '/cabelos.html', '/maquiagem.html'];
const safeText = value => typeof value === 'string' ? value : '';
const esc = value => safeText(value).replace(/[&<>"']/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
const jsonScript = value => JSON.stringify(value).replace(/[<>&\u2028\u2029]/g,c=>'\\u'+c.charCodeAt(0).toString(16).padStart(4,'0'));
const dateValid = value => /^\d{4}-\d{2}-\d{2}T/.test(safeText(value)) && Number.isFinite(Date.parse(value));
const displayDate = iso => new Intl.DateTimeFormat('pt-BR',{day:'numeric',month:'long',year:'numeric',timeZone:'America/Porto_Velho'}).format(new Date(iso));

// Só imagens publicadas e projetadas pela interface pública já existente.
// Nenhum URL do editor, parâmetro de redirecionamento ou domínio externo.
export function imagemPublica(src, thumb=false) {
  if(typeof src !== 'string' || !src.startsWith('/api/tay-hml?')) return '';
  try {
    const u=new URL(src,OFFICIAL_ORIGIN), q=u.searchParams;
    if(u.origin!==OFFICIAL_ORIGIN||u.pathname!=='/api/tay-hml'||u.hash||new Set(q.keys()).size!==[...q.keys()].length)return '';
    if(q.get('op')==='site-blog-photo'&&[...q.keys()].length===4&&/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(q.get('id')||'')&&/^[1-9]\d{0,7}$/.test(q.get('v')||'')&&['cover','body'].includes(q.get('slot'))) return u.pathname+u.search;
    if(thumb&&q.get('op')==='site-blog-thumb'&&[...q.keys()].length===2&&slugValido(q.get('slug')))return u.pathname+u.search;
  }catch{}
  return '';
}
function image(src,alt,cls,{thumb=false,lazy=false}={}){
 const path=imagemPublica(src,thumb);
 return path?'<img class="'+esc(cls)+'" src="'+esc(path)+'" alt="'+esc(alt)+'" decoding="async"'+(lazy?' loading="lazy"':'')+'>':'';
}
function card(row,level=2) {
 const thumb=row.thumbnail||{src:row.photo,alt:row.alt,kind:'cover'};
 const className='blog-card-capa'+(thumb.kind==='body'?' blog-card-img-interna':'');
 return '<li><article class="blog-card"><div class="blog-card-arte"><span aria-hidden="true">TAY</span>'+image(thumb.src,thumb.alt,className,{thumb:true,lazy:true})+'</div><div class="blog-card-conteudo"><h'+level+'><a href="'+esc(articleUrl(row.slug))+'">'+esc(row.title)+'</a></h'+level+'><p>'+esc(row.excerpt)+'</p></div></article></li>';
}
function paginator({page,totalPages,total}){
 if(totalPages<=1)return '';
 const first=(page-1)*ARTIGOS_POR_PAGINA+1;
 function link(label,n,rel=''){
   if(n===page)return '<span class="blog-pagina" aria-current="page" aria-label="Página '+n+', atual">'+label+'</span>';
   if(n===null)return '<span class="blog-pagina" aria-hidden="true">…</span>';
   const aria=rel==='prev'?'Página anterior':rel==='next'?'Próxima página':'Página '+n;
   return '<a class="blog-pagina" href="'+paginaUrl(n)+'" aria-label="'+aria+'"'+(rel?' rel="'+rel+'"':'')+'>'+label+'</a>';
 }
 const nums=[...new Set([1,page-1,page,page+1,totalPages])].filter(n=>n>=1&&n<=totalPages).sort((a,b)=>a-b);
 let links=page>1?link('←',page-1,'prev'):'';
 nums.forEach((n,i)=>{if(i&&n-nums[i-1]>1)links+=link('…',null);links+=link(String(n),n);});
 if(page<totalPages)links+=link('→',page+1,'next');
 return '<nav id="blog-paginacao" class="blog-paginacao" aria-label="Paginação do blog"><p id="blog-contagem">Artigos '+first+' a '+Math.min(total,first+ARTIGOS_POR_PAGINA-1)+' de '+total+'</p><div id="blog-paginas" class="blog-paginas">'+links+'</div></nav>';
}
function heading(title,html='') {
 return '<div id="blog-abertura" class="blog-abertura"><span class="eyebrow">TAY Podologia &amp; Estética</span><h1>'+esc(title)+'</h1>'+html+'</div>';
}
function article(item,related,qa){
 const capa=image(item.photo,item.alt,'blog-leitura-capa');
 const interior=image(item.bodyPhoto,item.bodyAlt,'blog-leitura-editorial',{lazy:true});
 const parts=safeText(item.body).trim().split(/\r?\n[\t ]*\r?\n(?:[\t ]*\r?\n)*/).map(p=>p.trim()).filter(Boolean);
 const body=parts.map((p,i)=>'<p>'+esc(p)+'</p>'+(i===0?interior:'')).join('');
 const date=dateValid(item.publishedAt)?'<time class="blog-data" datetime="'+esc(item.publishedAt)+'">'+esc(displayDate(item.publishedAt))+'</time>':'';
 return '<a class="blog-voltar" id="blog-voltar" href="/blog/"><span aria-hidden="true">←</span> Todos os artigos</a><article id="blog-artigo" class="blog-leitura"><h1>'+esc(item.title)+'</h1>'+(item.excerpt?'<p class="blog-chamada">'+esc(item.excerpt)+'</p>':'')+date+capa+'<div class="blog-corpo">'+body+'</div></article><aside id="blog-agendamento" class="blog-agendamento" aria-labelledby="blog-agendamento-titulo"><div class="blog-agendamento-texto"><h2 id="blog-agendamento-titulo">Quer marcar um atendimento?</h2><p>Peça um horário. Nossa recepção confirma a disponibilidade.</p></div><a class="btn blog-agendamento-botao" href="/pre-agendamento/'+(qa?'?teste=1':'')+'">Pré-agendar <span aria-hidden="true">→</span></a></aside>'+(related.length?'<section id="blog-continue" class="blog-continue" aria-labelledby="blog-continue-titulo"><div class="section-head"><span class="eyebrow">Blog TAY</span><h2 id="blog-continue-titulo">Continue lendo</h2></div><ul id="blog-outros" class="blog-artigos" aria-label="Outros artigos do blog">'+related.map(r=>card(r,3)).join('')+'</ul></section>':'');
}
function layout(template,{title,description,canonical,indexable,main,structured,qa=false}) {
 let markup=template.replace(/<title>[\s\S]*?<\/title>/,()=>'<title>'+esc(title)+'</title>')
   .replace(/<meta property="og:title" content="[^"]*">/,()=>'<meta property="og:title" content="'+esc(title)+'">')
   .replace(/<meta property="og:description" content="[^"]*">/,()=>'<meta property="og:description" content="'+esc(description)+'">')
   .replace(/<meta name="description" content="[^"]*">/,()=>'<meta name="description" content="'+esc(description)+'">')
   .replace(/<meta name="robots" content="[^"]*">/,'<meta name="robots" content="'+(indexable?'index,follow':'noindex,nofollow')+'">'+(canonical?'\n<link rel="canonical" href="'+esc(canonical)+'">':''))
   .replace(/<body class="tay-blog">/,'<body class="tay-blog" data-blog-ssr="true">')
   .replace(/(<main id="blog-conteudo"[^>]*>)[\s\S]*?(<\/main>)/,(_m,start,end)=>start+main+end)
   .replace(/ hidden data-when-section="blog"/g,' data-when-section="blog"')
   .replace(/<script type="module" src="\/blog\/site\.mjs[^"]*"><\/script>\s*/,'');
 if(structured)markup=markup.replace('</head>',()=>'<script type="application/ld+json">'+jsonScript(structured)+'</script>\n</head>');
 if(qa)markup=markup.replace(/href="\/pre-agendamento\/(\?[^"]*)?"/g,(_m,q)=>'href="/pre-agendamento/'+(q?q+(q.includes('teste=')?'':'&amp;teste=1'):'?teste=1')+'"');
 // Preserve hydration-free primary content even when shared client scripts fail.
 return markup;
}
function errorPage(template,code,origin,qa) {
 const notFound=code===404;
 const title=notFound?'Artigo ou página não encontrada':'Blog temporariamente indisponível';
 const message=notFound?'O endereço pode ter sido alterado ou a publicação retirada do ar.':'Não conseguimos carregar as publicações agora. Tente novamente mais tarde.';
 return {status:code,html:layout(template,{title:title+' | Blog TAY',description:message,canonical:null,indexable:false,qa,main:heading(title,'<p>'+esc(message)+'</p><p><a class="blog-voltar" href="/blog/">Voltar para o blog</a></p>')})};
}
export function erroSeo(template,code,origin,qa){return errorPage(template,code,origin,qa);}
export async function renderBlog({template,query={},origin,indexable,qa=false,read}) {
 const {artigo,pagina}=query;
 if(artigo!==undefined&&(!slugValido(artigo)||pagina!==undefined)||pagina!==undefined&&!paginaValida(pagina))return errorPage(template,404,origin,qa);
 if(artigo!==undefined){
  const r=await read({slug:artigo});
  if(r.status===404)return errorPage(template,404,origin,qa);
  if(r.status!==200)return errorPage(template,503,origin,qa);
  const item=r.body?.data;
  if(!item||item.slug!==artigo||!safeText(item.title).trim()||!safeText(item.body).trim())return errorPage(template,503,origin,qa);
  // Related editorial links use the same published catalogue; this optional
  // call is sequenced so it cannot compete with the same Apps Script lock.
  let suggestions=[];
  try {const s=await read({sugestoes:artigo});if(s.status===200&&Array.isArray(s.body?.data))suggestions=s.body.data.filter(x=>x?.slug!==artigo&&slugValido(x?.slug)&&safeText(x?.title).trim()&&x.published!==false).slice(0,3);}catch{}
  const canonical=origin+articleUrl(artigo),description=safeText(item.excerpt)||safeText(item.body).slice(0,160);
  const structured={"@context":"https://schema.org","@type":"BlogPosting","headline":item.title,"description":description,"mainEntityOfPage":canonical,"inLanguage":"pt-BR","publisher":{"@type":"Organization","name":"Tay Podologia e Estética","url":origin+'/'},"author":{"@type":"Organization","name":"Tay Podologia e Estética","url":origin+'/'}};
  if(dateValid(item.publishedAt))structured.datePublished=item.publishedAt;
  const photo=imagemPublica(item.photo)||imagemPublica(item.bodyPhoto);
  if(photo)structured.image=[origin+photo];
  return {status:200,html:layout(template,{title:item.title+' | Blog TAY',description,canonical,indexable,structured,qa,main:article(item,suggestions,qa)})};
 }
 const r=await read({pagina:pagina||'1'});
 if(r.status!==200||!Array.isArray(r.body?.data)||!r.body?.pagination)return errorPage(template,503,origin,qa);
 const {page,totalPages,total}=r.body.pagination;
 if(!Number.isSafeInteger(page)||!Number.isSafeInteger(totalPages)||!Number.isSafeInteger(total)||page<1||totalPages<1||total<0||page>totalPages)return errorPage(template,503,origin,qa);
 if(Number(pagina||1)!==page)return errorPage(template,404,origin,qa);
 if(pagina==='1')return {status:308,location:'/blog/'};
 const list=maisRecentes(r.body.data);
 const canonical=origin+paginaUrl(page);
 const title=(page===1?'Blog':'Blog TAY · Página '+page)+' | TAY Podologia & Estética';
 const main=heading('Blog TAY','<p>Podologia, beleza e cuidados que fazem diferença no dia a dia.</p>')+(list.length?'<ul id="blog-artigos" class="blog-artigos" aria-label="Artigos publicados">'+list.map(x=>card(x)).join('')+'</ul>':'<p class="blog-vazio" id="blog-status">Ainda não há artigos publicados.</p>')+paginator({page,totalPages,total});
 return {status:200,html:layout(template,{title,description:'Blog TAY: podologia, beleza e cuidados para a sua rotina.'+(page===1?'':' Página '+page+'.'),canonical,indexable,qa,main})};
}
export async function renderSitemap({read,origin}) {
 const r=await read({});
 if(r.status!==200||!Array.isArray(r.body?.data))return {status:503,xml:''};
 const rows=maisRecentes(r.body.data);
 const paths=[...servicePaths,'/blog/'];
 const pages=Math.ceil(rows.length/ARTIGOS_POR_PAGINA);
 for(let n=2;n<=pages;n++)paths.push(paginaUrl(n));
 for(const row of rows)paths.push(articleUrl(row.slug));
 const xml='<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'+[...new Set(paths)].map(path=>'<url><loc>'+esc(origin+path)+'</loc></url>').join('\n')+'\n</urlset>';
 return {status:200,xml};
}
