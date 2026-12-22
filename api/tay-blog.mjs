import { readFileSync } from 'node:fs';
import { makeHandler } from './tay-hml.mjs';
import { OFFICIAL_ORIGIN, PUBLIC_CACHE_TAG, erroSeo, renderBlog, renderSitemap } from '../blog/seo.mjs';
const template=readFileSync(new URL('../blog/index.html',import.meta.url),'utf8');

export function makeBlogHandler(env=process.env,fetcher=fetch,cacheDelete){
 const original=makeHandler(env,fetcher,cacheDelete);
 return async function(req,res){
  res.setHeader('Cache-Control','no-store');
  res.setHeader('Referrer-Policy','no-referrer');
  res.setHeader('X-Content-Type-Options','nosniff');
  const host=req.headers.host;
  const indexable=env.VERCEL_ENV==='production'&&host===new URL(OFFICIAL_ORIGIN).host;
  // No preview with another hostname may reach the bridge. In official
  // production a unique deployment hostname is permitted for read-only preflight
  // by makeHandler, but this renderer never indexes that hostname.
  const configured=env.VERCEL_ENV==='production'?OFFICIAL_ORIGIN:env.TAY_HML_ORIGIN;
  let origin;
  try{const u=new URL(configured);if(u.origin===configured&&u.protocol==='https:'&&(u.host===host||env.VERCEL_ENV==='production'&&host===env.VERCEL_URL&&/^[a-z0-9-]+\.vercel\.app$/.test(host)))origin='https://'+host;}catch{}
  if(!indexable)res.setHeader('X-Robots-Tag','noindex,nofollow');
  const mode=req.query?.mode;
  const text=(status,body,type)=>{res.setHeader('Content-Type',type);return res.status(status).send(req.method==='HEAD'?'':body);};
  const noindex=()=>res.setHeader('X-Robots-Tag','noindex,nofollow');
  if(!['GET','HEAD'].includes(req.method)){noindex();res.setHeader('Allow','GET, HEAD');return text(405,'Método não permitido.','text/plain; charset=utf-8');}
  if(!origin){noindex();return text(421,'Use o endereço autorizado.','text/plain; charset=utf-8');}
  if(mode==='robots')return text(200,indexable?'User-agent: *\nAllow: /\nSitemap: '+OFFICIAL_ORIGIN+'/sitemap.xml\n':'User-agent: *\nDisallow: /\n','text/plain; charset=utf-8');
  if(!['html','sitemap'].includes(mode)){noindex();return text(404,'Não encontrado.','text/plain; charset=utf-8');}
  // Fixed op and query projected by the renderer, no arbitrary URL, no request
  // cookies/credentials/POST; reuses the exact public bridge authorization and
  // Apps Script serializer. Caller parameters cannot select admin actions.
  const read=async params=>{
    let status=503,body;
    const mock={setHeader(){},status(n){status=n;return this;},json(value){body=value;return this;},send(value){body=value;return this;}};
    await original({method:'GET',headers:{host},query:{op:'site-blog',...params}},mock);
    return {status,body};
  };
  function successCache(){
   if(indexable&&!Object.keys(req.query||{}).some(k=>!['mode','artigo','pagina','alias'].includes(k))){
     res.setHeader('Vercel-CDN-Cache-Control','public, s-maxage=60');
     res.setHeader('Vercel-Cache-Tag',PUBLIC_CACHE_TAG);
   }
  }
  if(mode==='sitemap'){
   try{const result=await renderSitemap({read,origin:OFFICIAL_ORIGIN});if(result.status===200){successCache();return text(200,result.xml,'application/xml; charset=utf-8');}}catch{}
   noindex();res.setHeader('Retry-After','60');return text(503,'Sitemap temporariamente indisponível.','text/plain; charset=utf-8');
  }
  const qa=env.VERCEL_ENV!=='production';
  let result;
  try{
   result=await renderBlog({template,query:req.query,origin:OFFICIAL_ORIGIN,indexable,qa,read});
   if(req.query.alias==='1'&&result.status===200)result={status:308,location:'/blog/'+(req.query.artigo?'?artigo='+encodeURIComponent(req.query.artigo):req.query.pagina?'?pagina='+encodeURIComponent(req.query.pagina):'')};
  }catch{result=erroSeo(template,503,origin,qa);}
  if(result.location){res.setHeader('Location',result.location);return text(308,'','text/plain; charset=utf-8');}
  if(result.status===200)successCache();else noindex();
  if(result.status===503)res.setHeader('Retry-After','60');
  return text(result.status,result.html,'text/html; charset=utf-8');
 };
}
export default makeBlogHandler();
