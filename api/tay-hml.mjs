import { dangerouslyDeleteByTag } from '@vercel/functions';
import { paginar, paginaValida, relacionados } from '../blog/catalogo.mjs';
import { createHmac, randomBytes, timingSafeEqual, createHash, scrypt } from 'node:crypto';
import { validarPedidoPublico } from '../pre-agendamento/pedido-publico.mjs';
import { erroDataHorario } from '../pre-agendamento/validacao.mjs';
import { consultaHorasValida, sugerirHorarios } from '../pre-agendamento/horarios.mjs';
import { pacienteFicticio, contatoFicticio, telefoneFicticio } from '../homologacao/dados.mjs';
const sessionName='__Host-tay-hml';
const officialOrigin='https://www.taypodologia.com.br';
const ba=s=>Buffer.from(s).toString('base64url');
const nonce=()=>randomBytes(24).toString('base64url');
const hmac=(secret,s)=>createHmac('sha256',secret).update(s).digest('base64url');
function equal(a,b){return typeof a==='string'&&typeof b==='string'&&Buffer.byteLength(a)===Buffer.byteLength(b)&&timingSafeEqual(Buffer.from(a),Buffer.from(b));}
export function seal(value,secret){const body=ba(JSON.stringify(value));return body+'.'+hmac(secret,body);}
export function unseal(raw,secret,now=Date.now()){
 if(typeof raw!=='string'||raw.length>3500||!/^[-\w]+\.[-\w]+$/.test(raw))return null;
 const [body,sig]=raw.split('.');
 if(!equal(sig,hmac(secret,body)))return null;
 try{const p=JSON.parse(Buffer.from(body,'base64url').toString());return Number.isFinite(p.exp)&&p.exp>now?p:null;}catch{return null;}
}
function cookies(req){return Object.fromEntries(String(req.headers.cookie||'').split(/;\s*/).filter(s=>s.includes('=')).map(s=>[s.split('=')[0],s.slice(s.indexOf('=')+1)]));}
const cookie=(v,age)=>sessionName+'='+v+'; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age='+age;
const digest=s=>createHash('sha256').update(s).digest('hex');
const userRE=/^[a-z][a-z0-9._-]{2,44}$/;
const codeRE=/^[A-Za-z0-9_-]{32}$/;
const chosenPassword=v=>typeof v==='string'&&v.length<=128&&Array.from(v).length>=15&&v.trim().length>0&&!/\p{Cc}/u.test(v);
let pendingKdfs=0;
async function passwordVerifier(account,password,key){
 if(pendingKdfs>=4)throw Object.assign(Error('O painel está ocupado.'),{code:'KDF_BUSY'});
 const salt=createHmac('sha256',key).update('tay/gestao/password/kdf-v1\0'+account).digest();
 pendingKdfs++;
 try{
  const derived=await new Promise((resolve,reject)=>
   scrypt(password,salt,32,{N:32768,r:8,p:3,maxmem:64*1024*1024},(e,r)=>e?reject(e):resolve(r)));
  return derived.toString('hex');
 }finally{pendingKdfs--;}
}
const stampRE=/^[\w-]{43}$/;
const jpegRE=/^\/9j\/[A-Za-z0-9+/]*={0,2}$/;
const profileIdRE=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
const validJpeg=input=>typeof input==='string'&&input.length<=286720&&input.length%4===0&&jpegRE.test(input);
const photoOps=new Set(['site-team-photo','site-partner-photo','site-blog-photo']);
const slugRE=/^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const validSlug=s=>typeof s==='string'&&s.length<=70&&slugRE.test(s);
function photoUrl(op,ref,slot){
 if(!ref||!profileIdRE.test(ref.id)||!Number.isInteger(ref.rev)||ref.rev<1||ref.rev>99999999)return '';
 return '/api/tay-hml?op='+op+'&id='+ref.id+'&v='+ref.rev+(slot?'&slot='+slot:'');
}
const cleanText=(v,max)=>typeof v==='string'?v.slice(0,max):'';
function publicPartner(raw,tracking=false){
 const {id,name,specialty,bio,phone,instagram,photo}=raw??{};
 const partnerId=typeof id==='string'&&profileIdRE.test(id)?id.toLowerCase():'';
 return {...(partnerId?{id:partnerId,...(tracking?{clickTrackingEnabled:true}:{})}:{}),name:cleanText(name,80),specialty:cleanText(specialty,100),bio:cleanText(bio,400),
  phone:typeof phone==='string'&&/^\d{10,11}$/.test(phone)?phone:'',
  instagram:cleanText(instagram,30),photo:photoUrl('site-partner-photo',photo)};
}
const vitrineTag='tay-site-vitrine-publica-v1';
const vitrineLeituras=['site-team','site-partners','site-blog'];
function equipePublica(rows){
 return rows.filter(x=>x?.published!==false).map(x=>({
  name:cleanText(x?.name,80),
  services:Array.isArray(x?.services)?x.services.filter(v=>typeof v==='string').map(v=>cleanText(v,100)).filter(Boolean):[],
  instagram:cleanText(x?.instagram,30),
  ...(photoUrl('site-team-photo',x?.photo)?{photo:photoUrl('site-team-photo',x.photo)}:{})
 })).filter(x=>x.name.trim()&&x.services.length);
}
async function vitrinePublica(send,tracking=false){
 const data={};
 // O Apps Script mantém um lock comum: os misses não podem disputar entre si.
 for(const kind of vitrineLeituras){
  data[kind]=null; // null = falha transitória; [] = seção de fato vazia.
  try{
   const result=await send({kind},7000);
   if(result?.ok!==true||!Array.isArray(result.data))continue;
   if(kind==='site-team')data[kind]={data:equipePublica(result.data)};
   if(kind==='site-partners')data[kind]={data:result.data.filter(x=>x?.published!==false).map(row=>publicPartner(row,tracking)).filter(x=>x.name&&x.phone)};
   if(kind==='site-blog')data[kind]=paginar(result.data.filter(x=>x?.published!==false)
     .map(x=>publicBlog(x,false)).filter(x=>x.slug&&x.title.trim()),1);
  }catch{/* As outras seções continuam disponíveis. */}
 }
 return data;
}
function publicBlog(raw,detail){
 const {title,slug,excerpt,body,photo,alt,bodyPhoto,bodyAlt,publishedAt}=raw??{};
 const safeSlug=validSlug(slug)?slug:'',cover=photoUrl('site-blog-photo',photo,'cover'),internal=photoUrl('site-blog-photo',bodyPhoto,'body');
 const coverAlt=cleanText(alt,180),internalAlt=cleanText(bodyAlt,180);
 // O Apps Script atual devolve a referência da foto interna só no detalhe.
 // O texto alternativo indica que vale resolver a imagem sob demanda, sem copiar o arquivo.
 const internalThumb=internal||(!detail&&safeSlug&&internalAlt.trim()?'/api/tay-hml?op=site-blog-thumb&slug='+safeSlug:'');
 const thumbnail=cover?{src:cover,alt:coverAlt,kind:'cover'}:
  internalThumb?{src:internalThumb,alt:internalAlt,kind:'body'}:null;
 return {title:cleanText(title,120),slug:safeSlug,excerpt:cleanText(excerpt,280),
  publishedAt:cleanText(publishedAt,32),photo:cover,alt:coverAlt,thumbnail,
  ...(detail?{body:cleanText(body,16000),bodyPhoto:internal,bodyAlt:internalAlt}:{})};
}

function response(res,status,data){return res.status(status).json(data);}
function cfg(env){
 const {TAY_SESSION_SECRET:secret,TAY_HML_BRIDGE_URL:bridge,TAY_HML_BRIDGE_SECRET:key}=env;
 const official=env.VERCEL_ENV==='production';
 const origin=official?officialOrigin:env.TAY_HML_ORIGIN;
 if((official?env.TAY_OFFICIAL_SITE_ENABLED!=='1':env.TAY_HML_ENABLED!=='1')||!secret||secret.length<32||!key||key.length<32||key===secret)return null;
 try{const b=new URL(bridge),o=new URL(origin);
  if(o.origin!==origin||o.protocol!=='https:'||(!official&&!o.hostname.endsWith('.vercel.app'))||b.origin!=='https://script.google.com'||!/^\/macros\/s\/[\w-]+\/exec$/.test(b.pathname)||b.search||b.hash)return null;
  return {origin,secret,bridge,key,official,siteIntake:!official&&env.TAY_HML_SITE_INTAKE==='1'};
 }catch{return null;}
}
const unavailable='Não foi possível acessar a integração da TAY. Confira a agenda antes de repetir.';
const errors={DENIED:[403,'Este acesso não tem permissão para a operação.'],INVALID:[400,'Revise os dados da operação.'],CONFLICT:[409,'Horário ocupado ou registro alterado. Atualize e tente outro horário.'],PENDING:[409,'Operação sem confirmação. Confira a agenda antes de tentar novamente.']};
export function makeHandler(env=process.env, fetcher=fetch, apagarCache=dangerouslyDeleteByTag){
 // The original business contract is exercised only by the in-process
 // synthetic Apps Script/Calendar fixture. A deployed handler always receives
 // process.env and native fetch; no URL, cookie, header or request can opt in.
 const isolatedFixture=env!==process.env&&env.VERCEL_ENV==='test'&&fetcher!==fetch;
 return async function(req,res){
  res.setHeader('Cache-Control','no-store');res.setHeader('Referrer-Policy','no-referrer');res.setHeader('X-Content-Type-Options','nosniff');
  const c=cfg(env);
  if(!c)return response(res,503,{error:'Integração da TAY ainda não configurada.'});
  const op=req.query?.op, input=req.body;
  const host=req.headers.host;
  let origin=c.origin;
  if(host!==new URL(c.origin).host){
   // A URL única da versão de produção, ainda protegida pela Vercel,
   // comprova apenas a leitura do conteúdo que já é público.
   const preflight=c.official&&/^[a-z0-9-]+\.vercel\.app$/.test(env.VERCEL_URL||'')&&host===env.VERCEL_URL;
   const leitura=(
    req.method==='GET'&&(photoOps.has(op)||['site-blog','site-blog-thumb','site-partners','site-vitrine'].includes(op))||
    req.method==='POST'&&op==='site-team'&&input&&Object.keys(input).length===0
   );
   if(!preflight||!leitura)return response(res,421,{error:'Use o endereço autorizado para acessar o painel.'});
   origin='https://'+host;
  }
  const tracking=c.official&&origin===officialOrigin&&env.TAY_PARTNER_CLICK_TRACKING_ENABLED==='1';
  const send=async (data,timeout=14000)=>{
   const p=ba(JSON.stringify({...data,...(c.official?{surface:'official'}:{}),ts:Date.now(),nonce:nonce()}));
   const r=await fetcher(c.bridge,{method:'POST',body:JSON.stringify({p,sig:hmac(c.key,p)}),headers:{'Content-Type':'application/json'},signal:AbortSignal.timeout(timeout)});
   if(!r.ok)throw Error('bridge');
   return r.json();
  };
  if(req.method==='GET'&&op==='site-vitrine'){
   if(Object.keys(req.query).length!==1)return response(res,400,{error:'Seleção inválida.'});
   const data=await vitrinePublica(send,tracking);
   if(vitrineLeituras.every(kind=>data[kind]===null))return response(res,503,{error:'Vitrine da TAY indisponível.'});
   if(c.official&&vitrineLeituras.every(kind=>data[kind]!==null)){
    // Apenas listas públicas completas. Fora da CDN, não persiste no navegador.
    // O TTL limita a defasagem mesmo se a invalidação ou edição direta falhar.
    res.setHeader('Vercel-CDN-Cache-Control','public, s-maxage=60');
    res.setHeader('Vercel-Cache-Tag',vitrineTag);
   }
   return response(res,200,{data});
  }
  if(req.method==='GET'&&photoOps.has(op)){
   const id=req.query?.id, version=req.query?.v, slot=req.query?.slot;
   if(typeof id!=='string'||!profileIdRE.test(id)||typeof version!=='string'||!/^\d{1,8}$/.test(version))return response(res,404,{error:'Foto indisponível.'});
   if(op==='site-blog-photo'&&!['cover','body'].includes(slot))return response(res,404,{error:'Foto indisponível.'});
   try{
    const result=await send({kind:op,id,rev:Number(version),...(op==='site-blog-photo'?{slot}:{})});
    const payload=result?.data?.jpeg;
    if(!result?.ok||!validJpeg(payload))return response(res,404,{error:'Foto indisponível.'});
    res.setHeader('Content-Type','image/jpeg');
    return res.status(200).send(Buffer.from(payload,'base64'));
   }catch{return response(res,404,{error:'Foto indisponível.'});}
  }
  if(req.method==='GET'&&op==='site-blog-thumb'){
   const slug=req.query?.slug;
   if(!validSlug(slug))return response(res,404,{error:'Foto indisponível.'});
   try{
    const result=await send({kind:'site-blog',slug});
    if(result?.ok===true&&result.data?.slug===slug&&result.data?.published!==false){
     const thumb=publicBlog(result.data,true).thumbnail;
     if(thumb){
      res.setHeader('Location',thumb.src);
      return res.status(307).send('');
     }
    }
    if(result?.code==='UNAVAILABLE')return response(res,503,{error:'Foto indisponível no momento.'});
   }catch{return response(res,503,{error:'Foto indisponível no momento.'});}
   return response(res,404,{error:'Foto indisponível.'});
  }
  if(req.method==='GET'&&['site-partners','site-blog'].includes(op)){
   const slug=req.query?.slug, pagina=req.query?.pagina, sugestoes=req.query?.sugestoes;
   if((pagina!==undefined||sugestoes!==undefined)&&(op!=='site-blog'||slug!==undefined||
      (pagina!==undefined&&(!paginaValida(pagina)||sugestoes!==undefined))||
      (sugestoes!==undefined&&!validSlug(sugestoes))))return response(res,400,{error:'Seleção de artigos inválida.'});
   if(slug!==undefined&&(op!=='site-blog'||!validSlug(slug)))return response(res,404,{error:'Artigo não encontrado.'});
   try{
    const result=await send({kind:op,...(slug!==undefined?{slug}:{})});
    if(slug!==undefined&&(result?.code==='NOT_FOUND'||result?.code==='INVALID'))return response(res,404,{error:'Artigo não encontrado.'});
    if(result?.ok===true){
     if(op==='site-partners'&&Array.isArray(result.data))return response(res,200,{data:result.data.map(row=>publicPartner(row,tracking)).filter(x=>x.name&&x.phone)});
     if(slug===undefined&&Array.isArray(result.data)){
      const rows=result.data.filter(x=>x?.published!==false).map(x=>publicBlog(x,false)).filter(x=>x.slug&&x.title.trim());
      if(pagina!==undefined)return response(res,200,paginar(rows,Number(pagina)));
      if(sugestoes!==undefined)return response(res,200,{data:relacionados(rows,sugestoes)});
      return response(res,200,{data:rows});
     }
     if(slug!==undefined&&result.data?.slug===slug){
      if(result.data?.published===false)return response(res,404,{error:'Artigo não encontrado.'});
      return response(res,200,{data:publicBlog(result.data,true)});
     }
    }
   }catch{}
   return response(res,503,{error:'Conteúdo da TAY indisponível.'});
  }
  if(req.method!=='POST')return response(res,405,{error:'Método não permitido.'});
  if(req.headers.origin!==origin||!/^application\/json(?:;|$)/i.test(req.headers['content-type']||''))return response(res,403,{error:'Origem não autorizada.'});
  if(op==='logout'){res.setHeader('Set-Cookie',cookie('',0));return response(res,200,{ok:true});}
  if(!input||typeof input!=='object'||Array.isArray(input))return response(res,400,{error:'Pedido inválido.'});
  // Public telemetry contains only two random/catalog identifiers, never customer data.
  if(op==='site-partner-click'){
   if(!tracking)return response(res,404,{error:'Operação indisponível.'});
   if(Object.keys(req.query).length!==1||Object.keys(input).length!==2||
     req.headers['sec-fetch-site']&&req.headers['sec-fetch-site']!=='same-origin'||
     !['partnerId','eventId'].every(k=>typeof input[k]==='string'&&profileIdRE.test(input[k])))
    return response(res,400,{error:'Pedido inválido.'});
   try{
    const result=await send({kind:'site-partner-click',input:{partnerId:input.partnerId.toLowerCase(),eventId:input.eventId.toLowerCase()}},5500);
    if(result?.code==='LIMIT')return response(res,429,{error:'Limite temporário.'});
    if(result?.code==='INVALID'||result?.code==='DENIED')return response(res,400,{error:'Pedido inválido.'});
    if(result?.ok===true){res.status(204).end();return;}
   }catch{}
   return response(res,503,{error:'Métrica indisponível.'});
  }
  if(!op&&input.action==='site-partner-clicks-report'){
   if(!tracking)return response(res,404,{error:'Operação indisponível.'});
   if(Object.keys(input).length!==2||![7,30].includes(input.dias))return response(res,400,{error:'Pedido inválido.'});
  }
  // A candidata SEO usa a ponte compartilhada em preview apenas para o
  // conteúdo editorial que já é público. Não consulte disponibilidade real,
  // não autentique usuários operacionais/legados e não use sessões antigas.
  // O formulário de laboratório funciona com dados fictícios locais.
  if(!c.official&&!isolatedFixture&&op==='site-request')return response(res,404,{error:'Registro pelo site indisponível.'});
  if(!c.official&&!isolatedFixture&&(op!=='site-team'||Object.keys(input).length!==0))
   return response(res,403,{error:'Homologação isolada: use os dados fictícios locais.'});
  const isBlogSave=!op&&input.action==='site-blog-save';
  const editorialSave=isBlogSave||!op&&['site-team-save','site-partner-save'].includes(input.action);
  const fields=isBlogSave?['photo','bodyPhoto']:editorialSave?['photo']:[];
  const photoFields=fields.filter(key=>Object.hasOwn(input,key));
  const withoutPhotos=Object.fromEntries(Object.entries(input).filter(([key])=>!photoFields.includes(key)));
  const limit=isBlogSave?23000:8000;
  if(JSON.stringify(withoutPhotos).length>limit)return response(res,400,{error:'Revise os dados e o tamanho dos textos.'});
  if(photoFields.some(key=>input[key]!==null&&!validJpeg(input[key])))return response(res,400,{error:'Escolha novamente a imagem. O recorte precisa ser JPG e ter até 210 KB.'});
  try{
   if(op==='login'){
    const actor=typeof input.login==='string'?input.login.trim().toLowerCase():'';
    const code=input.code;
    const kdfKey=c.official&&typeof env.TAY_PASSWORD_KDF_KEY==='string'&&env.TAY_PASSWORD_KDF_KEY.length>=32?env.TAY_PASSWORD_KDF_KEY:null;
    const legacy=typeof code==='string'&&codeRE.test(code);
    if(!userRE.test(actor)||(!legacy&&!(kdfKey&&chosenPassword(code))))return response(res,401,{error:'Usuário ou senha inválidos.'});
    const source=String(req.headers['x-vercel-forwarded-for']||'unknown').slice(0,80);
    const proofStrong=kdfKey?await passwordVerifier(actor,code,kdfKey):null;
    const result=await send({kind:'login',actor,source:hmac(c.secret,source),proof:legacy?digest(code):null,...(proofStrong?{proofStrong}:{})});
    if(result?.code==='LIMIT'){
     res.setHeader('Retry-After','300');
     return response(res,429,{error:'Muitas tentativas. Aguarde alguns minutos.'});
    }
    if(result?.code==='DENIED')return response(res,401,{error:'Usuário ou código inválido.'});
    if(result?.ok!==true||!stampRE.test(result.data?.stamp||'')){
     console.warn('TAY_LOGIN_BRIDGE', {cause:result?.code==='UNAVAILABLE'?'unavailable':'unexpected-response'});
     return response(res,503,{error:unavailable});
    }
    if(c.official&&result.data?.operational!==true)return response(res,401,{error:'Usuário ou código inválido.'});
    if(result.data.firstAccess===true){
     if(!c.official)return response(res,401,{error:'Conclua o primeiro acesso no painel oficial.'});
     res.setHeader('Set-Cookie',cookie(seal({kind:'official-first-access',actor,stamp:result.data.stamp,exp:Date.now()+600000},c.secret),600));
     return response(res,200,{ok:true,data:{firstAccess:true}});
    }
    res.setHeader('Set-Cookie',cookie(seal({kind:c.official?'official-session':'sheet-session',actor,stamp:result.data.stamp,exp:Date.now()+3600000},c.secret),3600));
    return response(res,200,{ok:true});
   }
   if(op==='password-prepare'||op==='password-save'){
    const s=unseal(cookies(req)[sessionName],c.secret);
    if(!c.official||s?.kind!=='official-first-access'||!userRE.test(s.actor)||!stampRE.test(s.stamp)){
     return response(res,401,{error:'Entre novamente para concluir o primeiro acesso.'});
    }
    const key=env.TAY_PASSWORD_KDF_KEY;
    if(typeof key!=='string'||key.length<32)return response(res,503,{error:'Não foi possível iniciar a troca de senha.'});
    if(op==='password-prepare')return response(res,200,{data:{ready:true}});
    const password=input.password;
    if(!chosenPassword(password))return response(res,400,{error:'Escolha uma senha com pelo menos 15 caracteres.'});
    const next=await passwordVerifier(s.actor,password,key);
    const sameProof=codeRE.test(password)?digest(password):null;
    const result=await send({kind:'change-first-code',actor:s.actor,stamp:s.stamp,next,method:'scrypt-v1',...(sameProof?{sameProof}:{})});
    if(result?.code==='INVALID')return response(res,400,{error:'Escolha uma senha diferente do código inicial.'});
    if(result?.code==='REVOKED')return response(res,401,{error:'Entre novamente. Se a troca já foi concluída, use a nova senha.'});
    if(!result?.ok||result.data?.operational!==true||!stampRE.test(result.data?.stamp||''))return response(res,503,{error:unavailable});
    res.setHeader('Set-Cookie',cookie(seal({kind:'official-session',actor:s.actor,stamp:result.data.stamp,exp:Date.now()+3600000},c.secret),3600));
    return response(res,200,{ok:true});
   }
   if(op==='site-availability'&&!c.official){
    const {dia,servicos}=input;
    if(Object.keys(input).length!==2||!consultaHorasValida(dia,servicos))
     return response(res,400,{error:'Confira a data e os serviços. A consulta cobre os próximos 30 dias.'});
    const source=String(req.headers['x-vercel-forwarded-for']||'unknown').slice(0,80);
    const result=await send({kind:'site-availability',source:hmac(c.secret,source),day:dia,services:servicos});
    if(result?.code==='LIMIT'){
     res.setHeader('Retry-After','60');
     return response(res,429,{error:'Muitas consultas. Aguarde um minuto ou informe uma preferência.'});
    }
    const data=result?.ok===true?sugerirHorarios(result.data,{dia,servicos}):null;
    return data?response(res,200,{data}):response(res,503,{error:'Não foi possível consultar horários agora.'});
   }
   if(op==='site-request'){
    if(!c.official||env.TAY_PUBLIC_REQUESTS_ENABLED!=='1')return response(res,404,{error:'Registro pelo site indisponível.'});
    const dados=validarPedidoPublico(input);
    if(!dados)return response(res,400,{error:'Confira os dados do pedido.'});
    const source=String(req.headers['x-vercel-forwarded-for']||'unknown').slice(0,80);
    const result=await send({kind:'site-request',source:hmac(c.secret,source),input:dados},7500);
    if(result?.code==='LIMIT'){
     res.setHeader('Retry-After','300');return response(res,429,{error:'Aguarde antes de tentar registrar novamente.'});
    }
    if(result?.code==='CONFLICT')return response(res,409,{error:'Já há outro pedido com esta referência.'});
    if(result?.code==='INVALID')return response(res,400,{error:'Confira os dados do pedido.'});
    if(result?.ok===true&&result.data?.id===dados.op)return response(res,200,{data:{id:dados.op}});
    return response(res,503,{error:'Não foi possível confirmar o registro do pedido.'});
   }
   if(op==='intake'&&c.siteIntake){
    const {day,time,customer,thirdParty,contactName,phone,services}=input;
    if(!Array.isArray(services)||!services.length)return response(res,400,{error:'Escolha pelo menos um serviço.'});
    const horario=erroDataHorario(day,time);
    if(horario)return response(res,400,{error:horario.mensagem,field:horario.campo});
    if(typeof customer!=='string'||!pacienteFicticio(customer.trim()))
     return response(res,400,{error:'Informe o nome fictício de quem vai ser atendido.',field:'nome-atendido'});
    if(typeof thirdParty!=='boolean')return response(res,400,{error:'Indique se o pedido é para outra pessoa.'});
    if(thirdParty&&(typeof contactName!=='string'||!contactName.trim()||!contatoFicticio(contactName.trim())))
     return response(res,400,{error:'Informe o nome fictício de quem vai receber a confirmação.',field:'nome-contato'});
    if(typeof phone!=='string'||!telefoneFicticio(phone.replace(/\D/g,'')))
     return response(res,400,{error:'Use o WhatsApp fictício (00) 90000-0051.',field:'whatsapp-contato'});
    const dados={op:input.op,customer,contactName:thirdParty?contactName:'',phone,services,day,time};
    const source=String(req.headers['x-vercel-forwarded-for']||'unknown').slice(0,80);
    const result=await send({kind:'intake',source:hmac(c.secret,source),input:dados});
    if(result?.code==='LIMIT'){res.setHeader('Retry-After','300');return response(res,429,{error:'Muitos pedidos de teste. Aguarde antes de repetir.'});}
    if(result?.ok===true&&/^[a-f0-9-]{36}$/i.test(result.data?.id||''))return response(res,200,{data:{id:result.data.id}});
    if(result?.code==='INVALID')return response(res,400,{error:'Revise os dados fictícios, os serviços e a data.'});
    return response(res,503,{error:unavailable});
   }
   if(op==='site-team'){
    const result=await send({kind:'site-team'});
    if(result?.ok!==true||!Array.isArray(result.data))return response(res,503,{error:'Equipe da TAY indisponível.'});
    return response(res,200,{data:result.data.map(({name,services,instagram,photo})=>({
     name,services,instagram,
     ...(photo&&profileIdRE.test(photo.id)&&Number.isInteger(photo.rev)&&photo.rev>0?
       {photo:'/api/tay-hml?op=site-team-photo&id='+photo.id+'&v='+photo.rev}:{})
    }))});
   }
   if(op)return response(res,404,{error:'Operação indisponível.'});
   const s=unseal(cookies(req)[sessionName],c.secret);
   if(s?.kind!==(c.official?'official-session':'sheet-session')||!userRE.test(s.actor)||!stampRE.test(s.stamp))return response(res,401,{error:'Entre com seu usuário e código de acesso.'});
   const result=await send({kind:'session',actor:s.actor,stamp:s.stamp,input});
   if(result?.ok===true&&(!c.official||result.operational===true)){
    if(c.official&&editorialSave&&(input.id!==undefined||input.published===true)){
     try{
      // Não servir cadastro retirado do ar enquanto atualiza o cache.
      await apagarCache(vitrineTag,{revalidationDeadlineSeconds:60});
     }catch{
      console.warn('TAY_VITRINE_INVALIDATION_UNAVAILABLE');
     }
    }
    return response(res,200,{data:result.data});
   }
   if(result?.code==='REVOKED'||(c.official&&result?.ok===true)){
    res.setHeader('Set-Cookie',cookie('',0));
    return response(res,401,{error:'Acesso encerrado. Entre novamente ou fale com a administração.'});
   }
   const error=Object.hasOwn(errors,result?.code)?errors[result.code]:null;
   if(editorialSave&&result?.code==='CONFLICT')
    return response(res,409,{error:'Já existe um cadastro com esse nome ou endereço, ou alguém editou o registro. Atualize e confira.'});
   if(result?.code==='MEDIA_UNAVAILABLE')return response(res,503,{error:'Não foi possível guardar ou carregar a imagem. Nada foi publicado com a nova imagem.'});
   if(input.action==='site-blog-save'&&result?.code==='INVALID')return response(res,400,{error:'Confira título, endereço, resumo e texto. Para publicar com imagens, preencha suas descrições.'});
   if(result?.code==='LIMIT'&&editorialSave)return response(res,409,{error:'Limite de cadastros atingido.'});
   if(error)return response(res,error[0],{error:error[1]});
   return response(res,503,{error:unavailable});
  }catch(e){
   if(e?.code==='KDF_BUSY'){res.setHeader('Retry-After','5');return response(res,429,{error:'O painel está ocupado. Tente novamente em alguns segundos.'});}
   if(op==='login')console.warn('TAY_LOGIN_EXCEPTION',{cause:['TimeoutError','AbortError','TypeError'].includes(e?.name)?e.name:'unexpected'});
   return response(res,503,{error:unavailable});
  }
 };
}
export default makeHandler();
