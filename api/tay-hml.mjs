import { createHmac, randomBytes, timingSafeEqual, createHash } from 'node:crypto';
const sessionName='__Host-tay-hml', stateName='__Host-tay-oauth';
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
function cookies(req){return Object.fromEntries(String(req.headers.cookie||'').split(/;\s*/).map(s=>[s.split('=')[0],s.slice(s.indexOf('=')+1)]));}
const cookie=(name,v,age)=>name+'='+v+'; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age='+age;
const HOME='/recepcao/conectada/';
function response(res,status,data){return res.status(status).json(data);}
function redirect(res,path){res.setHeader('Location',path);return res.status(303).end();}
function cfg(env){
 const {TAY_HML_ORIGIN:origin,TAY_GOOGLE_CLIENT_ID:client,TAY_GOOGLE_CLIENT_SECRET:clientSecret,TAY_SESSION_SECRET:secret,TAY_HML_BRIDGE_URL:bridge,TAY_HML_BRIDGE_SECRET:key}=env;
 if(env.VERCEL_ENV==='production'||env.TAY_HML_ENABLED!=='1'||!client||!clientSecret||!secret||secret.length<32||!key||key.length<32||key===secret)return null;
 try{const b=new URL(bridge),o=new URL(origin);
  if(o.origin!==origin||o.protocol!=='https:'||b.origin!=='https://script.google.com'||!/^\/macros\/s\/[\w-]+\/exec$/.test(b.pathname)||b.search||b.hash)return null;
  return {origin,client,clientSecret,secret,bridge,key,callback:origin+'/api/tay-hml?op=callback'};
 }catch{return null;}
}
export function makeHandler(env=process.env, fetcher=fetch){
 return async function(req,res){
  res.setHeader('Cache-Control','no-store');res.setHeader('Referrer-Policy','no-referrer');res.setHeader('X-Content-Type-Options','nosniff');
  const c=cfg(env);
  if(!c)return response(res,503,{error:'Integração de homologação ainda não configurada.'});
  if(req.headers.host!==new URL(c.origin).host)return response(res,421,{error:'Use o endereço oficial da homologação.'});
  const op=req.query?.op;
  const jar=cookies(req);
  if(op==='login'&&req.method==='GET'){
   const state=nonce(), verifier=nonce()+nonce();
   res.setHeader('Set-Cookie',cookie(stateName,seal({kind:'state',state,verifier,exp:Date.now()+600000},c.secret),600));
   const u=new URL('https://accounts.google.com/o/oauth2/v2/auth');
   u.search=new URLSearchParams({client_id:c.client,redirect_uri:c.callback,response_type:'code',scope:'openid email',state,code_challenge:createHash('sha256').update(verifier).digest('base64url'),code_challenge_method:'S256',prompt:'select_account'});
   return redirect(res,u.href);
  }
  try{
   if(op==='callback'&&req.method==='GET'){
    res.setHeader('Set-Cookie',cookie(stateName,'',0));
    const st=unseal(jar[stateName],c.secret);
    if(st?.kind!=='state'||!equal(st.state,req.query.state)||typeof req.query.code!=='string')return redirect(res,HOME+'?login=negado');
    const token=await fetcher('https://oauth2.googleapis.com/token',{method:'POST',body:new URLSearchParams({code:req.query.code,code_verifier:st.verifier,client_id:c.client,client_secret:c.clientSecret,redirect_uri:c.callback,grant_type:'authorization_code'}),signal:AbortSignal.timeout(10000)});
    if(!token.ok)return redirect(res,HOME+'?login=negado');
    const {access_token}=await token.json();
    if(!access_token)return redirect(res,HOME+'?login=negado');
    const u=await fetcher('https://openidconnect.googleapis.com/v1/userinfo',{headers:{Authorization:'Bearer '+access_token},signal:AbortSignal.timeout(10000)});
    const p=u.ok?await u.json():null;
    if(!p?.sub||p.email_verified!==true||typeof p.email!=='string')return redirect(res,HOME+'?login=negado');
    res.setHeader('Set-Cookie',[cookie(stateName,'',0),cookie(sessionName,seal({kind:'session',sub:p.sub,email:p.email.toLowerCase(),exp:Date.now()+3600000},c.secret),3600)]);
    return redirect(res,HOME);
   }
   if(req.method!=='POST')return response(res,405,{error:'Método não permitido.'});
   if(req.headers.origin!==c.origin||!/^application\/json(?:;|$)/i.test(req.headers['content-type']||''))return response(res,403,{error:'Origem não autorizada.'});
   if(op==='logout'){res.setHeader('Set-Cookie',cookie(sessionName,'',0));return response(res,200,{ok:true});}
   const s=unseal(jar[sessionName],c.secret);
   if(s?.kind!=='session')return response(res,401,{error:'Entre com sua conta Google.'});
   const input=req.body;
   if(!input||typeof input!=='object'||Array.isArray(input)||JSON.stringify(input).length>8000)return response(res,400,{error:'Pedido inválido.'});
   const p=ba(JSON.stringify({actor:s.email,ts:Date.now(),nonce:nonce(),input}));
   const upstream=await fetcher(c.bridge,{method:'POST',body:JSON.stringify({p,sig:hmac(c.key,p)}),headers:{'Content-Type':'application/json'},signal:AbortSignal.timeout(14000)});
   if(!upstream.ok)return response(res,503,{error:'Integração fora de sincronia. Não confirme o horário pelo painel.'});
   const result=await upstream.json();
   if(result?.ok===true)return response(res,200,{data:result.data});
   const error={DENIED:[403,'Conta Google sem acesso ao painel.'],INVALID:[400,'Revise os dados e as permissões da operação.'],CONFLICT:[409,'Horário ocupado ou registro alterado. Atualize e tente outro horário.'],PENDING:[409,'Operação sem confirmação. Confira a agenda antes de tentar novamente.']}[result?.code];
   if(error)return response(res,error[0],{error:error[1]});
   return response(res,503,{error:'Integração fora de sincronia. Não confirme o horário pelo painel.'});
  }catch{return response(res,503,{error:'Não foi possível confirmar a operação. Confira a agenda de teste antes de repetir.'});}
 };
}
export default makeHandler();
