import { createHmac, randomBytes, timingSafeEqual, createHash } from 'node:crypto';
import { erroDataHorario } from '../pre-agendamento/validacao.mjs';
import { pacienteFicticio, contatoFicticio, telefoneFicticio } from '../homologacao/dados.mjs';
const sessionName='__Host-tay-hml';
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
const stampRE=/^[\w-]{43}$/;
const jpegRE=/^\/9j\/[A-Za-z0-9+/]*={0,2}$/;
const profileIdRE=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
const validJpeg=input=>typeof input==='string'&&input.length<=286720&&input.length%4===0&&jpegRE.test(input);

function response(res,status,data){return res.status(status).json(data);}
function cfg(env){
 const {TAY_HML_ORIGIN:origin,TAY_SESSION_SECRET:secret,TAY_HML_BRIDGE_URL:bridge,TAY_HML_BRIDGE_SECRET:key}=env;
 if(env.VERCEL_ENV==='production'||env.TAY_HML_ENABLED!=='1'||!secret||secret.length<32||!key||key.length<32||key===secret)return null;
 try{const b=new URL(bridge),o=new URL(origin);
  if(o.origin!==origin||o.protocol!=='https:'||!o.hostname.endsWith('.vercel.app')||b.origin!=='https://script.google.com'||!/^\/macros\/s\/[\w-]+\/exec$/.test(b.pathname)||b.search||b.hash)return null;
  return {origin,secret,bridge,key,siteIntake:env.TAY_HML_SITE_INTAKE==='1'};
 }catch{return null;}
}
const unavailable='Não foi possível acessar a integração de homologação. Confira a agenda de teste antes de repetir.';
const errors={DENIED:[403,'Este acesso não tem permissão para a operação.'],INVALID:[400,'Revise os dados da operação.'],CONFLICT:[409,'Horário ocupado ou registro alterado. Atualize e tente outro horário.'],PENDING:[409,'Operação sem confirmação. Confira a agenda antes de tentar novamente.']};
export function makeHandler(env=process.env, fetcher=fetch){
 return async function(req,res){
  res.setHeader('Cache-Control','no-store');res.setHeader('Referrer-Policy','no-referrer');res.setHeader('X-Content-Type-Options','nosniff');
  const c=cfg(env);
  if(!c)return response(res,503,{error:'Integração de homologação ainda não configurada.'});
  if(req.headers.host!==new URL(c.origin).host)return response(res,421,{error:'Use o endereço oficial da homologação.'});
  const send=async data=>{
   const p=ba(JSON.stringify({...data,ts:Date.now(),nonce:nonce()}));
   const r=await fetcher(c.bridge,{method:'POST',body:JSON.stringify({p,sig:hmac(c.key,p)}),headers:{'Content-Type':'application/json'},signal:AbortSignal.timeout(14000)});
   if(!r.ok)throw Error('bridge');
   return r.json();
  };
  const op=req.query?.op, input=req.body;
  if(req.method==='GET'&&op==='site-team-photo'){
   const id=req.query?.id, version=req.query?.v;
   if(typeof id!=='string'||!profileIdRE.test(id)||typeof version!=='string'||!/^\d{1,8}$/.test(version))return response(res,404,{error:'Foto indisponível.'});
   try{
    const result=await send({kind:'site-team-photo',id,rev:Number(version)});
    const payload=result?.data?.jpeg;
    if(!result?.ok||!validJpeg(payload))return response(res,404,{error:'Foto indisponível.'});
    res.setHeader('Content-Type','image/jpeg');
    return res.status(200).send(Buffer.from(payload,'base64'));
   }catch{return response(res,404,{error:'Foto indisponível.'});}
  }
  if(req.method!=='POST')return response(res,405,{error:'Método não permitido.'});
  if(req.headers.origin!==c.origin||!/^application\/json(?:;|$)/i.test(req.headers['content-type']||''))return response(res,403,{error:'Origem não autorizada.'});
  if(op==='logout'){res.setHeader('Set-Cookie',cookie('',0));return response(res,200,{ok:true});}
  const withPhoto=!op&&input?.action==='site-team-save'&&Object.hasOwn(input,'photo');
  if(!input||typeof input!=='object'||Array.isArray(input)||JSON.stringify(input).length>(withPhoto?294000:8000))return response(res,400,{error:'Pedido inválido.'});
  if(withPhoto&&input.photo!==null&&!validJpeg(input.photo))return response(res,400,{error:'Escolha novamente a foto. O recorte precisa ser JPG e ter até 210 KB.'});
  try{
   if(op==='login'){
    const actor=typeof input.login==='string'?input.login.trim().toLowerCase():'';
    const code=input.code;
    if(!userRE.test(actor)||typeof code!=='string'||!codeRE.test(code))return response(res,401,{error:'Usuário ou código inválido.'});
    const source=String(req.headers['x-vercel-forwarded-for']||'unknown').slice(0,80);
    const result=await send({kind:'login',actor,source:hmac(c.secret,source),proof:digest(code)});
    if(result?.code==='LIMIT'){
     res.setHeader('Retry-After','300');
     return response(res,429,{error:'Muitas tentativas. Aguarde alguns minutos.'});
    }
    if(result?.code==='DENIED')return response(res,401,{error:'Usuário ou código inválido.'});
    if(result?.ok!==true||!stampRE.test(result.data?.stamp||''))return response(res,503,{error:unavailable});
    res.setHeader('Set-Cookie',cookie(seal({kind:'sheet-session',actor,stamp:result.data.stamp,exp:Date.now()+3600000},c.secret),3600));
    return response(res,200,{ok:true});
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
    if(result?.ok!==true||!Array.isArray(result.data))return response(res,503,{error:'Equipe de homologação indisponível.'});
    return response(res,200,{data:result.data.map(({name,services,instagram,photo})=>({
     name,services,instagram,
     ...(photo&&profileIdRE.test(photo.id)&&Number.isInteger(photo.rev)&&photo.rev>0?
       {photo:'/api/tay-hml?op=site-team-photo&id='+photo.id+'&v='+photo.rev}:{})
    }))});
   }
   if(op)return response(res,404,{error:'Operação indisponível.'});
   const s=unseal(cookies(req)[sessionName],c.secret);
   if(s?.kind!=='sheet-session'||!userRE.test(s.actor)||!stampRE.test(s.stamp))return response(res,401,{error:'Entre com seu usuário e código de acesso.'});
   const result=await send({kind:'session',actor:s.actor,stamp:s.stamp,input});
   if(result?.ok===true)return response(res,200,{data:result.data});
   if(result?.code==='REVOKED'){
    res.setHeader('Set-Cookie',cookie('',0));
    return response(res,401,{error:'Acesso encerrado. Entre novamente ou fale com a administração.'});
   }
   const error=Object.hasOwn(errors,result?.code)?errors[result.code]:null;
   if(input.action==='site-team-save'&&result?.code==='CONFLICT')
    return response(res,409,{error:'Já existe um perfil com esse nome ou alguém alterou este cadastro. Atualize a lista e confira.'});
   if(result?.code==='MEDIA_UNAVAILABLE')return response(res,503,{error:'Não foi possível guardar ou carregar a foto. A agenda não foi alterada.'});
   if(error)return response(res,error[0],{error:error[1]});
   return response(res,503,{error:unavailable});
  }catch{return response(res,503,{error:unavailable});}
 };
}
export default makeHandler();
