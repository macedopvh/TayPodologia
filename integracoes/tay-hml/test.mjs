import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash, createHmac } from 'node:crypto';
import vm from 'node:vm';
import { makeHandler, seal, unseal } from '../../api/tay-hml.mjs';

const origin='https://tay-preview.vercel.app', secret='s'.repeat(40);
const env={VERCEL_ENV:'test',TAY_HML_ENABLED:'1',TAY_HML_ORIGIN:origin,TAY_SESSION_SECRET:secret,TAY_HML_BRIDGE_URL:'https://script.google.com/macros/s/TEST/exec',TAY_HML_BRIDGE_SECRET:'b'.repeat(41)};
const request=async(env,override={},transport=()=>{throw Error('unexpected network');})=>{
 const res={headers:{},setHeader(k,v){this.headers[k]=v;},status(n){this.code=n;return this;},json(body){this.body=body;},send(blob){this.body=blob;},end(){}};
 await makeHandler(env,transport)({method:'POST',query:{},headers:{host:new URL(origin).host,origin,'content-type':'application/json'},body:{action:'profile'},...override},res);
 return res;
};
test('API denies disabled and Production; unauthenticated and unexpected origins rejected',async()=>{
 assert.equal((await request({})).code,503);
 assert.equal((await request({...env,VERCEL_ENV:'production'})).code,503);
 assert.equal((await request(env)).code,401);
 assert.equal((await request(env,{headers:{host:new URL(origin).host,origin:'https://else.test','content-type':'application/json'}})).code,403);
});
const key=env.TAY_HML_BRIDGE_SECRET;
const sign=s=>createHmac('sha256',key).update(s).digest('base64url');
const hash=s=>createHash('sha256').update(s).digest('hex');
const credentials={login:'admin-teste',code:'a'.repeat(32)};
const stamp='z'.repeat(43);
const cookieOf=r=>r.headers['Set-Cookie'].split(';')[0];

test('login local usa somente o verificador na ponte e guarda sessão curta em cookie',async()=>{
 const r=await request(env,{query:{op:'login'},body:credentials},async(url,opts)=>{
  assert.equal(url,env.TAY_HML_BRIDGE_URL);
  const {p,sig}=JSON.parse(opts.body);
  assert.equal(sig,sign(p));
  const q=JSON.parse(Buffer.from(p,'base64url').toString());
  assert.equal(q.kind,'login');assert.equal(q.actor,credentials.login);
  assert.equal(q.proof,hash(credentials.code));
  assert.ok(!('code' in q));
  return Response.json({ok:true,data:{stamp}});
 });
 const raw=r.headers['Set-Cookie'];
 assert.equal(r.code,200);assert.match(raw,/HttpOnly; Secure; SameSite=Strict; Max-Age=3600/);
 const token=cookieOf(r).split('=')[1], decoded=unseal(token,secret);
 assert.equal(decoded.actor,credentials.login);assert.equal(decoded.stamp,stamp);
 assert.equal(unseal(token+'x',secret),null);
 assert.notEqual(decoded.proof,hash(credentials.code));
 assert.equal((await request(env,{method:'GET',query:{op:'login'}})).code,405);
});
test('código errado, limitação e desligamento não concedem cookie',async()=>{
 const invalid=await request(env,{query:{op:'login'},body:{...credentials,code:'curto'}});
 assert.equal(invalid.code,401);
 const wrong=await request(env,{query:{op:'login'},body:credentials},async()=>Response.json({ok:false,code:'DENIED'}));
 assert.equal(wrong.code,401);assert.equal(wrong.headers['Set-Cookie'],undefined);
 const limit=await request(env,{query:{op:'login'},body:credentials},async()=>Response.json({ok:false,code:'LIMIT'}));
 assert.equal(limit.code,429);assert.equal(limit.headers['Set-Cookie'],undefined);
});
test('proxy envia identidade assinada, encerra acesso revogado e falha fechada na queda',async()=>{
 const session=seal({kind:'sheet-session',actor:'recepcao-teste',stamp,exp:Date.now()+120000},secret);
 const headers={host:new URL(origin).host,origin,'content-type':'application/json',cookie:'__Host-tay-hml='+session};
 const r=await request(env,{headers,body:{action:'profile',actor:'admin-teste',role:'admin'}},async(url,opt)=>{
  const q=JSON.parse(opt.body), payload=JSON.parse(Buffer.from(q.p,'base64url').toString());
  assert.equal(payload.actor,'recepcao-teste');assert.equal(payload.stamp,stamp);
  return Response.json({ok:true,data:{role:'recepcao'}});
 });
 assert.equal(r.code,200);
 assert.equal((await request(env,{headers},async()=>new Response('error',{status:502}))).code,503);
 const revoked=await request(env,{headers},async()=>Response.json({ok:false,code:'REVOKED'}));
 assert.equal(revoked.code,401);assert.match(revoked.headers['Set-Cookie'],/Max-Age=0/);
});

function harness({photos=false}={}){
 const rows=['tay-hml-v1'], data=new Map(), logs=[];
 let time=new Date(),day=new Date(+time+3*86400000).toISOString().slice(0,10);
 const toId=n=>'cb57b543-aaae-4e04-9eb0-'+String(n).padStart(12,'0');
 const makeCal=name=>{
  const events=new Map(); data.set(name,events);
  return {getName:()=>name,getTimeZone:()=> 'America/Porto_Velho',
   getEvents:(start,end)=>[...events.values()].filter(x=>x.getStartTime()<end&&x.getEndTime()>start),
   getEventById:id=>events.get(id),
   createEvent:(title,s,e)=>{const id='event'+(logs.push(title)),tags={};let transparency='OPAQUE';const x={getId:()=>id,getStartTime:()=>s,getEndTime:()=>e,getTransparency:()=>transparency,setTransparency:x=>transparency=x,setTag:(k,v)=>tags[k]=v,getTag:k=>tags[k],setTime:(a,b)=>{s=a;e=b;},deleteEvent:()=>events.delete(id)};events.set(id,x);return x;}
  };
 };
 const calendarA=makeCal('TAY HML | A'),calendarB=makeCal('TAY HML | B');
 const blocksA=makeCal('TAY HML | Bloqueios | A'),blocksB=makeCal('TAY HML | Bloqueios | B');
 const c={sheet:'mock',people:{a:{calendar:'a',blockCalendar:'blocks-a',name:'A',hours:{}},b:{calendar:'b',blockCalendar:'blocks-b',name:'B',hours:{}}},services:{Podologia:45,Manicure:30,Pedicure:45}};
 for(let d=0;d<7;d++)for(const person of Object.values(c.people))person.hours[d]=[['08:00','12:00'],['13:00','17:00']];
 const tab={getLastRow:()=>rows.length,getRange:(row,col,n)=>row==='A1'?{getValue:()=>rows[0]}:n===undefined?{setValue:v=>rows[row-1]=v}:{getValues:()=>rows.slice(row-1,row-1+n).map(x=>[x])}};
 const users=[
  ['Usuário','Perfil','Ativo','Profissional','Verificador'],
  [credentials.login,'admin','SIM','',hash(credentials.code)],
  ['profissional-a','profissional','SIM','a',hash('b'.repeat(32))],
  ['profissional-b','profissional','SIM','b',hash('c'.repeat(32))]
 ];
 const teamRows=[], drive=new Map(), prop=new Map(), editorialTabs=new Map(), editorialRows=new Map();
 let nextUuid=998;
 const folder='folder_hml_test_qwerty12345', purpose='tay-hml-team-photos-v1';
 if(photos){
  prop.set('TAY_HML_TEAM_PHOTOS_FOLDER',folder);
  drive.set(folder,{mimeType:'application/vnd.google-apps.folder',appProperties:{purpose},shared:false,trashed:false});
  for(const [kind,mark] of [['PARTNER','tay-hml-partners-v1'],['BLOG','tay-hml-blog-v1']]){
   const id=folder+'_'+kind;
   prop.set('TAY_HML_'+kind+'_PHOTOS_FOLDER',id);
   drive.set(id,{mimeType:'application/vnd.google-apps.folder',appProperties:{purpose:mark},shared:false,trashed:false});
  }
 }
 const sheetOf=(items)=>({
  getLastRow:()=>items.length,setFrozenRows(){},
  getRange:(row,col,n=1,m=1)=>{
   if(row==='A1')row=1;
   if(row==='D:D'||row==='A:A')return {setNumberFormat(){}};
   const getValues=()=>Array.from({length:n},(_,i)=>Array.from({length:m},(_,j)=>items[row+i-1]?.[(col||1)+j-1]??''));
   const setValues=v=>v.forEach((x,i)=>x.forEach((y,j)=>{items[row+i-1]??=[];items[row+i-1][(col||1)+j-1]=y;}));
   return {getValue:()=>getValues()[0][0],getValues,getDisplayValues:()=>getValues().map(row=>row.map(String)),setValues,setValue:x=>setValues([[x]])};
  }
 });
 let team=null;
 const cache=new Map();
 let locked=false;
 const v=vm.createContext({
  Drive:{Files:{get:id=>drive.get(id),create:(meta,blob)=>{
   const id='photo_hml_test_'+String(drive.size).padStart(12,'0');drive.set(id,{...meta,id,shared:false,trashed:false,size:String(blob.length),blob});return {id};
  }}},
  ScriptApp:{getOAuthToken:()=>'mock-token'},
  UrlFetchApp:{fetch:(u,opts)=>{
   assert.match(u,/^https:\/\/www\.googleapis\.com\/drive\/v3\/files\/photo_hml_test_[0-9]+\?alt=media$/);
   assert.equal(opts.followRedirects,false);
   const id=u.split('/').pop().split('?')[0], image=drive.get(id);
   return {getResponseCode:()=>image?200:404,getBlob:()=>({getBytes:()=>image.blob})};
  }},
  CalendarApp:{EventTransparency:{TRANSPARENT:'TRANSPARENT'},getCalendarById:id=>({a:calendarA,b:calendarB,'blocks-a':blocksA,'blocks-b':blocksB})[id]},
  SpreadsheetApp:{openById:()=>({getName:()=> 'TAY HML | Operações',getSheetByName:n=>n==='Usuarios'?sheetOf(users):n==='Equipe do site'?team:n==='Operacoes'?tab:editorialTabs.get(n)??(n==='Operações'?tab:null),insertSheet:n=>{if(n==='Equipe do site')return team=sheetOf(teamRows);assert.ok(['Parceiros do site','Blog do site','Cliques do coworking'].includes(n));const rows=[];const made=sheetOf(rows);editorialTabs.set(n,made);editorialRows.set(n,rows);return made;}}),flush(){}},
  PropertiesService:{getScriptProperties:()=>({getProperty:k=>({TAY_HML_BRIDGE_SECRET:key,TAY_HML_MODE:'synthetic',TAY_HML_SITE_INTAKE:'1',TAY_HML_SHEET:c.sheet,TAY_HML_PEOPLE:JSON.stringify(c.people),TAY_HML_SERVICES:JSON.stringify(c.services)})[k]??prop.get(k)})},
  LockService:{getScriptLock:()=>({tryLock:()=>{if(locked)return false;locked=true;return true;},hasLock:()=>locked,releaseLock(){locked=false;}})},
  CacheService:{getScriptCache:()=>({get:k=>cache.get(k),put:(k,x)=>cache.set(k,x),remove:k=>cache.delete(k)})},
  ContentService:{MimeType:{JSON:'json'},createTextOutput:s=>({setMimeType:()=>s})},
  Utilities:{formatDate:()=>day,getUuid:()=>toId(++nextUuid),
   base64EncodeWebSafe:b=>b.toString('base64url'),computeHmacSha256Signature:(d,k)=>createHmac('sha256',k).update(d).digest(),
   newBlob:(b,mime)=>mime?b:({getDataAsString:()=>b.toString()}),base64Decode:b=>Buffer.from(b,'base64'),base64Encode:b=>Buffer.from(b).toString('base64'),base64DecodeWebSafe:s=>Buffer.from(s,'base64url')
  }
 });
 vm.runInContext(readFileSync(new URL('./Code.gs',import.meta.url),'utf8'),v);
 const run=(a,role='recepcao',person='a')=>JSON.parse(JSON.stringify(v.dispatch_(c,{role,person},'mock@example.com',a)));
 const bridge=async(url,opt)=>Response.json(JSON.parse(v.doPost({postData:{contents:opt.body}})));
 const http=(body,{login=false,intake=false,publicTeam=false,cookie}={})=>request({...env,TAY_HML_SITE_INTAKE:'1'},{
  body,query:login?{op:'login'}:intake?{op:'intake'}:publicTeam?{op:'site-team'}:{},
  headers:{host:new URL(origin).host,origin,'content-type':'application/json',...(cookie?{cookie}:{})}
 },bridge);
 const draft={customer:'Cliente teste Ana',phone:'(00) 90000-1234',day,person:'a',time:'09:00',services:['Podologia']};
 const getPublic=query=>request(env,{method:'GET',query},bridge);
 const fetchPhoto=(id,rev)=>getPublic({op:'site-team-photo',id,v:String(rev)});
 return {run,http,fetchPhoto,draft,toId,day,rows,calendarA,calendarB,blocksA,blocksB,logs,c,drive,teamRows,editorialRows,getPublic,users,bridge,prop,cache,setFixtureDay:value=>day=value};
}
test('fila compartilhada, serviços parciais, conflito e remarcação/cancelamento auditados',()=>{
 const {run,draft,toId,day,rows,calendarA}=harness();
 const requestId=run({action:'request',op:toId(1),...draft,services:['Podologia','Manicure'],people:['a','b']}).id;
 assert.equal(run({action:'queue'})[0].remaining.length,2);
 assert.ok(run({action:'availability',...draft}).includes('09:00'));
 const id=run({action:'new',op:toId(2),...draft,requestId}).id;
 assert.deepEqual(run({action:'queue'})[0].remaining,['Manicure']);
 assert.throws(()=>run({action:'new',op:toId(3),...draft,services:['Manicure']}),/CONFLICT/);
 assert.equal(run({action:'new',op:toId(2),...draft,requestId}).id,id);
 assert.equal(rows.filter(s=>s.includes('"phase":"done"')).length,2);
 assert.equal(run({action:'day',day}).rows.length,1);
 run({action:'move',op:toId(4),id,rev:1,...draft,time:'11:00'});
 assert.equal(run({action:'day',day}).rows[0].rev,2);
 assert.ok(run({action:'availability',...draft}).includes('09:00'));
 assert.ok(!run({action:'availability',...draft}).includes('11:30'));
 assert.ok(!run({action:'availability',...draft}).includes('12:30'));
 run({action:'status',op:toId(5),id,status:'cancelado',rev:2});
 assert.equal(run({action:'day',day}).rows[0].status,'cancelado');
 assert.equal(calendarA.getEvents(new Date(day+'T00:00:00-04:00'),new Date(day+'T23:59:00-04:00')).length,0);
 assert.deepEqual(run({action:'queue'})[0].remaining,['Podologia','Manicure']);
});
test('profissionais isoladas, telefone oculto, financeiro agregado e operação somente fictícia',()=>{
 const {run,draft,toId,day}=harness();
 assert.throws(()=>run({action:'new',op:toId(1),...draft,customer:'Real',phone:'69999999999'}),/INVALID/);
 const id=run({action:'new',op:toId(2),...draft}).id;
 assert.equal(run({action:'day',day},'profissional','b').rows.length,0);
 assert.equal(run({action:'day',day},'profissional','a').rows[0].phone,undefined);
 assert.throws(()=>run({action:'queue'},'profissional'),/DENIED/);
 assert.throws(()=>run({action:'status',op:toId(3),id,rev:1,status:'cancelado'},'financeiro'),/DENIED/);
 assert.deepEqual(run({action:'report',from:day,to:day},'financeiro'),[]);
});
test('bloqueios externos contam, alterações externas geram divergência; falha fica pendente',()=>{
 const {run,draft,toId,day,rows,calendarA}=harness();
 calendarA.createEvent('bloqueio',new Date(day+'T08:00:00-04:00'),new Date(day+'T09:00:00-04:00'));
 assert.ok(!run({action:'availability',...draft}).includes('08:30'));
 run({action:'new',op:toId(1),...draft});
 calendarA.getEventById('event2').setTime(new Date(day+'T11:00:00-04:00'),new Date(day+'T11:45:00-04:00'));
 assert.equal(run({action:'day',day}).divergence,true);
 calendarA.createEvent=()=>{throw new Error('Google indisponível');};
 assert.throws(()=>run({action:'new',op:toId(2),...draft,time:'13:00'}));
 assert.match(rows.at(-1),/"phase":"pending"/);
 assert.equal(run({action:'day',day}).pending,true);
 assert.throws(()=>run({action:'new',op:toId(3),...draft,time:'15:00'}),/PENDING/);
});
test('busca em lote e proposta preservam disponibilidade; confirmar checa conflito novamente',()=>{
 const {run,draft,toId,day,calendarA,logs}=harness();
 const request=run({action:'request',op:toId(1),...draft,services:['Podologia','Manicure']}).id;
 assert.throws(()=>run({action:'availability-search',...draft},'profissional'),/DENIED/);
 const days=run({action:'availability-search',...draft,services:['Podologia','Manicure']});
 assert.equal(days.length,7);
 assert.ok(days[0].slots.some(s=>s.person==='a'&&s.services.length===2&&s.times.includes('09:00')));
 const option={day,parts:[{person:'a',time:'09:00',services:['Podologia'],duration:5},{person:'b',time:'09:45',services:['Manicure'],duration:5}]};
 run({action:'proposal',id:request,op:toId(2),option});
 assert.equal(logs.length,0);
 assert.equal(run({action:'queue'})[0].proposal.parts[0].duration,45);
 assert.equal(run({action:'queue'})[0].remaining.length,2);
 calendarA.createEvent('bloqueio',new Date(day+'T09:00:00-04:00'),new Date(day+'T09:45:00-04:00'));
 assert.throws(()=>run({action:'new',op:toId(3),...draft,requestId:request}),/CONFLICT/);
 run({action:'new',op:toId(4),...draft,requestId:request,person:'b',time:'09:45',services:['Manicure']});
 assert.deepEqual(run({action:'queue'})[0].remaining,['Podologia']);
});
test('proposta e confirmação aceitam mãos e pés simultâneos, sem reservar na proposta',()=>{
 const {run,draft,toId,day,logs}=harness();
 const id=run({action:'request',op:toId(1),...draft,services:['Manicure','Pedicure','Podologia']}).id;
 const a={person:'a',time:'09:00',services:['Manicure']}, b={person:'b',time:'09:00',services:['Pedicure']};
 assert.throws(()=>run({action:'proposal',op:toId(2),id,option:{day,parts:[a,{...b,person:'a'}]}}),/CONFLICT/);
 assert.throws(()=>run({action:'proposal',op:toId(3),id,option:{day,parts:[a,{...b,services:['Podologia']}]}}),/CONFLICT/);
 run({action:'proposal',op:toId(4),id,option:{day,parts:[a,b]}});
 assert.equal(logs.length,0);
 run({action:'new',op:toId(5),...draft,...a,requestId:id});
 assert.throws(()=>run({action:'new',op:toId(6),...draft,...b,services:['Podologia'],requestId:id}),/CONFLICT/);
 run({action:'new',op:toId(7),...draft,...b,requestId:id});
 const rows=run({action:'day',day}).rows;
 assert.equal(rows.length,2);assert.equal(rows[0].time,rows[1].time);assert.notEqual(rows[0].person,rows[1].person);
 assert.deepEqual(run({action:'queue'})[0].remaining,['Podologia']);
});

function pair(draft,toId){
 return {action:'parallel',...draft,op:toId(1),parts:[
  {person:'a',time:'10:00',services:['Manicure']},
  {person:'b',time:'10:00',services:['Pedicure']}
 ]};
}
test('agenda confirma as duas vagas juntas, sem adicionar à fila; repetição não duplica',()=>{
 const {run,draft,toId,day,logs}=harness(), a=pair(draft,toId);
 assert.throws(()=>run(a,'profissional','a'),/DENIED/);
 const out=run(a);
 assert.deepEqual(run(a),out);
 const result=run({action:'day',day});
 assert.equal(result.divergence,false);assert.equal(result.pending,false);
 assert.deepEqual(result.rows.map(r=>[r.person,r.time,r.requestId]),[['a','10:00',null],['b','10:00',null]]);
 assert.equal(result.rows[0].groupId,result.rows[1].groupId);
 assert.equal(logs.length,2);assert.deepEqual(run({action:'queue'}),[]);
});
test('se uma vaga mudou, nenhum dos dois atendimentos é gravado',()=>{
 const {run,draft,toId,day,calendarB,logs}=harness(), a=pair(draft,toId);
 calendarB.createEvent('Ocupado',new Date(day+'T10:30:00-04:00'),new Date(day+'T11:00:00-04:00'));
 assert.throws(()=>run(a),/CONFLICT/);
 assert.equal(logs.length,1);
 assert.deepEqual(run({action:'day',day}).rows,[]);
 assert.deepEqual(run({action:'queue'}),[]);
});
test('falha durante gravação do segundo evento não confirma parcialmente no painel',()=>{
 const {run,draft,toId,day,calendarA,calendarB}=harness(), a=pair(draft,toId);
 calendarB.createEvent=()=>{throw Error('Falha externa');};
 assert.throws(()=>run(a),/PENDING/);
 const data=run({action:'day',day});
 assert.equal(data.pending,true);assert.deepEqual(data.rows,[]);
 assert.deepEqual(calendarA.getEvents(new Date(day+'T00:00:00-04:00'),new Date(day+'T23:59:00-04:00')),[]);
});

test('ponte lê o perfil do Sheets, nega duplicados e revoga sessão ao desativar ou trocar código',()=>{
 const header=['Usuário','Perfil','Ativo','Profissional','Verificador'];
 const user=[credentials.login,'admin','SIM','',hash(credentials.code)];
 const sheet=[header,user,['recepcao-teste','recepcao','SIM','',hash('b'.repeat(32))]];
 const props={TAY_HML_BRIDGE_SECRET:key,TAY_HML_MODE:'synthetic',TAY_HML_SHEET:'testsheet'};
 const cache=new Map();
 const v=vm.createContext({
  PropertiesService:{getScriptProperties:()=>({getProperty:k=>props[k]})},
  SpreadsheetApp:{openById:()=>({getName:()=> 'TAY HML | Operação',getSheetByName:n=>n==='Usuarios'?{getLastRow:()=>sheet.length,getRange:()=>({getDisplayValues:()=>sheet})}:null})},
  LockService:{getScriptLock:()=>({tryLock:()=>true,hasLock:()=>true,releaseLock(){}})},
  CacheService:{getScriptCache:()=>({get:k=>cache.get(k),put:(k,x)=>cache.set(k,x)})},
  ContentService:{MimeType:{JSON:'json'},createTextOutput:s=>({setMimeType:()=>s})},
  Utilities:{base64EncodeWebSafe:b=>b.toString('base64url'),computeHmacSha256Signature:(d,k)=>createHmac('sha256',k).update(d).digest(),newBlob:b=>({getDataAsString:()=>b.toString()}),base64DecodeWebSafe:s=>Buffer.from(s,'base64url')}
 });
 vm.runInContext(readFileSync(new URL('./Code.gs',import.meta.url),'utf8'),v);
 let n=0;
 const run=(payload, signed=true)=>{
  const p=Buffer.from(JSON.stringify({ts:Date.now(),nonce:String(++n).padStart(32,'0'),...payload})).toString('base64url');
  return JSON.parse(v.doPost({postData:{contents:JSON.stringify({p,sig:signed?sign(p):'inválida'})}}));
 };
 const login={kind:'login',actor:credentials.login,proof:user[4],source:'x'.repeat(43)};
 assert.equal(run(login,false).code,'DENIED');
 const session={kind:'session',actor:credentials.login,stamp:run(login).data.stamp,input:{action:'profile',role:'financeiro'}};
 assert.equal(run(session).data.role,'admin');
 user[2]='NÃO';
 assert.equal(run(login).code,'DENIED');
 assert.equal(run(session).code,'REVOKED');
 user[2]='SIM';
 sheet.push([...user]);
 assert.equal(run(session).code,'REVOKED');
 sheet.pop();
 user[4]=hash('c'.repeat(32));
 assert.equal(run(session).code,'REVOKED');
 assert.equal(run(login).code,'DENIED');
 for(let i=0;i<5;i++)run(login);
 assert.equal(run(login).code,'LIMIT');
});

test('contato da família fica separado ao confirmar, visível só para recepção ou admin',()=>{
 const {run,draft,toId,day}=harness();
 const contactName='Contato teste Ana';
 const request=run({action:'request',...draft,customer:'Cliente teste Miguel',contactName,op:toId(80)}).id;
 run({action:'new',...draft,requestId:request,op:toId(81)});
 const admin=run({action:'day',day},'admin').rows[0];
 assert.equal(admin.customer,'Cliente teste Miguel');assert.equal(admin.contactName,contactName);
 assert.equal(run({action:'day',day},'profissional').rows[0].contactName,undefined);
 assert.throws(()=>run({action:'request',...draft,contactName:'Uma pessoa real',op:toId(82)}),/INVALID/);
});

test('mapa diário inclui eventos externos sem conteúdo privado e marca calendário inacessível',()=>{
 const {run,day,calendarA,calendarB}=harness();
 calendarA.createEvent('texto que nunca vai ao painel',new Date(day+'T08:07:22-04:00'),new Date(day+'T09:11:36-04:00'));
 calendarA.createEvent('evento que cruza a meia-noite',new Date(day+'T23:30:00-04:00'),new Date(+new Date(day+'T23:30:00-04:00')+3600000));
 calendarB.getEvents=()=>{throw Error('indisponível');};
 const a=run({action:'day',day});
 assert.deepEqual(a.lanes,[{id:'a',work:[[480,720],[780,1020]],busy:[[487,552],[1410,1440]]},{id:'b',unknown:true}]);
 assert.ok(!JSON.stringify(a).includes('texto que nunca vai'));
 assert.deepEqual(run({action:'day',day},'profissional','b').lanes,[{id:'b',unknown:true}]);
 assert.deepEqual(run({action:'day',day},'financeiro').lanes,[]);
});

test('agenda de bloqueios só afeta a profissional, ignora eventos disponíveis e não revela motivo',()=>{
 const {run,draft,day,blocksA,blocksB}=harness();
 const instant=t=>new Date(day+'T'+t+':00-04:00');
 const a=blocksA.createEvent('Compromisso particular — não exportar',instant('09:00'),instant('09:45'));
 a.getTitle=()=>{throw Error('Não ler o título');};
 a.getDescription=()=>{throw Error('Não ler o motivo');};
 blocksA.createEvent('Disponível',instant('10:00'),instant('11:30')).setTransparency('TRANSPARENT');
 blocksB.createEvent('Ocupado',instant('11:00'),instant('12:00'));
 const data=run({action:'day',day},'profissional','a');
 assert.deepEqual(data.lanes,[{id:'a',work:[[480,720],[780,1020]],busy:[[540,585]]}]);
 assert.ok(!JSON.stringify(data).includes('Compromisso particular'));
 assert.ok(!JSON.stringify(data).includes(a.getId()));
 const slots=run({action:'availability-search',day,services:draft.services})[0].slots;
 assert.ok(!slots.find(s=>s.person==='a').times.includes('09:00'));
 assert.ok(slots.find(s=>s.person==='a').times.includes('09:45'));
 assert.ok(slots.find(s=>s.person==='a').times.includes('10:00'));
 assert.ok(slots.find(s=>s.person==='b').times.includes('09:00'));
 assert.ok(!slots.find(s=>s.person==='b').times.includes('11:00'));
});

test('bloqueios feitos após proposta são revalidados; mudar ou excluir bloqueio não altera atendimento',()=>{
 const {run,draft,toId,day,calendarA,blocksA}=harness();
 const instant=t=>new Date(day+'T'+t+':00-04:00');
 const requestId=run({...draft,action:'request',op:toId(70)}).id;
 const option={day,parts:[{person:'a',time:'09:00',services:['Podologia']}]};
 run({action:'proposal',id:requestId,op:toId(71),option});
 const block=blocksA.createEvent('Particular',instant('09:30'),instant('10:00'));
 assert.ok(!run({...draft,action:'availability'}).includes('09:00'));
 assert.throws(()=>run({action:'proposal',id:requestId,op:toId(72),option}),/CONFLICT/);
 assert.throws(()=>run({...draft,action:'new',requestId,op:toId(73)}),/CONFLICT/);
 assert.equal(calendarA.getEvents(instant('08:00'),instant('12:00')).length,0);
 block.deleteEvent();
 const id=run({...draft,action:'new',requestId,op:toId(73)}).id;
 const ev=calendarA.getEvents(instant('08:00'),instant('12:00'))[0];
 const late=blocksA.createEvent('Particular',instant('09:30'),instant('10:00'));
 // An external block can overlap later; the original booking is preserved and flagged.
 const conflict=run({action:'day',day},'recepcao').rows[0];
 assert.equal(conflict.blockConflict,true);
 assert.equal(conflict.status,'confirmado');
 assert.equal(+ev.getStartTime(),+instant('09:00'));
 assert.throws(()=>run({...draft,action:'move',id,rev:1,time:'09:15',op:toId(74)}),/CONFLICT/);
 assert.equal(+ev.getStartTime(),+instant('09:00'));
 late.deleteEvent();
 assert.equal(run({action:'day',day}).rows[0].blockConflict,undefined);
 assert.equal(calendarA.getEvents(instant('08:00'),instant('12:00')).length,1);
});

test('bloqueio de uma profissional impede confirmação simultânea e não é modificado pela recepção',()=>{
 const {run,draft,toId,day,calendarA,calendarB,blocksB,logs}=harness();
 const instant=t=>new Date(day+'T'+t+':00-04:00');
 const veto=blocksB.createEvent('Indisponível',instant('10:00'),instant('10:20'));
 assert.throws(()=>run(pair(draft,toId)),/CONFLICT/);
 assert.equal(calendarA.getEvents(instant('08:00'),instant('12:00')).length,0);
 assert.equal(calendarB.getEvents(instant('08:00'),instant('12:00')).length,0);
 assert.equal(blocksB.getEvents(instant('08:00'),instant('12:00'))[0],veto);
 veto.deleteEvent();
 run(pair(draft,toId));
 assert.deepEqual(logs.slice(1),['Atendimento TAY | Teste','Atendimento TAY | Teste']);
 assert.equal(blocksB.getEvents(instant('08:00'),instant('12:00')).length,0);
});

test('a integração não presume disponibilidade com calendário de bloqueios ausente, cruzado ou indisponível',()=>{
 const {run,draft,day,blocksA,c}=harness();
 for(const blockCalendar of [null,'a','blocks-b','inexistente']){
  c.people.a.blockCalendar=blockCalendar;
  assert.throws(()=>run({...draft,action:'availability'}),/UNAVAILABLE/);
  assert.deepEqual(run({action:'day',day}).lanes[0],{id:'a',unknown:true});
 }
 c.people.a.blockCalendar='blocks-a';
 blocksA.getEvents=()=>{throw Error('Google fora do ar');};
 assert.throws(()=>run({...draft,action:'availability-search'}),/Google fora do ar/);
 assert.deepEqual(run({action:'day',day}).lanes[0],{id:'a',unknown:true});
});

test('da API assinada ao Sheets e Calendar simulados: bloqueio, duas confirmações concorrentes e isolamento',async()=>{
 const {http,draft,toId,day,calendarA,blocksA}=harness();
 const instant=t=>new Date(day+'T'+t+':00-04:00');
 const sessionA=cookieOf(await http({login:'profissional-a',code:'b'.repeat(32)},{login:true}));
 const sessionB=cookieOf(await http({login:'profissional-b',code:'c'.repeat(32)},{login:true}));
 const admin=cookieOf(await http(credentials,{login:true}));
 const admin2=cookieOf(await http(credentials,{login:true}));
 const a={...draft,action:'new',op:toId(62)};
 assert.equal((await http(a,{cookie:sessionA})).code,403);
 assert.equal((await http({action:'queue'},{cookie:sessionA})).code,403);
 const req=await http({...draft,action:'request',customer:'Cliente teste Criança',contactName:'Contato teste Responsável',op:toId(61)},{cookie:admin});
 const requestId=req.body.data.id;
 const create={...a,requestId};
 const block=blocksA.createEvent('Compromisso privado',instant('09:00'),instant('10:00'));
 assert.equal((await http(create,{cookie:admin})).code,409);
 block.deleteEvent();
 const contenders=await Promise.all([http(create,{cookie:admin}),http({...create,op:toId(63)},{cookie:admin2})]);
 assert.deepEqual(contenders.map(x=>x.code).sort(),[200,409]);
 assert.equal(calendarA.getEvents(instant('08:00'),instant('12:00')).length,1);
 const self=await http({action:'day',day},{cookie:sessionA});
 assert.equal(self.body.data.rows.length,1);
 assert.equal(self.body.data.rows[0].phone,undefined);
 assert.equal(self.body.data.rows[0].contactName,undefined);
 const other=await http({action:'day',day},{cookie:sessionB});
 assert.deepEqual(other.body.data.rows,[]);
 assert.deepEqual(other.body.data.lanes.map(l=>l.id),['b']);
 const view=await http({action:'day',day},{cookie:admin});
 assert.equal(view.body.data.rows[0].customer,'Cliente teste Criança');
 assert.equal(view.body.data.rows[0].contactName,'Contato teste Responsável');
 assert.equal(view.body.data.rows[0].phone,'5500900001234');
});

test('pré-agendamento do site entra uma vez na fila sem conta, não reserva e não pode executar outra ação',async()=>{
 const {http,run,draft,toId,day,calendarA}=harness();
 const a={...draft,action:'new',op:toId(90),customer:'Cliente teste Miguel',thirdParty:true,contactName:'Contato teste Ana',phone:'(00) 90000-0051'};
 assert.equal((await request(env,{query:{op:'intake'},body:a})).code,404);
 const admin=cookieOf(await http(credentials,{login:true}));
 const before=run({action:'availability',...draft});
 const first=await http(a,{intake:true});
 assert.equal(first.code,200);
 const retry=await http(a,{intake:true});
 assert.deepEqual(first.body,retry.body);
 assert.deepEqual(Object.keys(first.body.data),['id']);
 assert.deepEqual(run({action:'availability',...draft}),before);
 assert.equal(calendarA.getEvents(new Date(day+'T08:00:00-04:00'),new Date(day+'T12:00:00-04:00')).length,0);
 const queue=await http({action:'queue'},{cookie:admin});
 assert.equal(queue.body.data.length,1);
 assert.deepEqual([queue.body.data[0].source,queue.body.data[0].customer,queue.body.data[0].contactName,queue.body.data[0].phone],
  ['site','Cliente teste Miguel','Contato teste Ana','5500900000051']);
 assert.equal((await http({...a,op:toId(91),phone:'(69) 91234-9876'},{intake:true})).code,400);
 assert.equal((await http({...draft,action:'new',requestId:first.body.data.id,op:toId(92)},{cookie:admin})).code,200);
 const actual=run({action:'day',day}).rows[0];
 assert.equal(actual.phone,'5500900000051');
 assert.equal(actual.contactName,'Contato teste Ana');
});

test('os 11 serviços do formulário chegam juntos à fila conectada, sem reservar nem restaurar o combo',async()=>{
 const {run,http,draft,toId,calendarA,calendarB,day,c}=harness();
 const code=readFileSync(new URL('./Configurar.gs',import.meta.url),'utf8');
 const {catalog,people}=vm.runInNewContext(code+'\n;({catalog:TAY_HML_CATALOGO,people:TAY_HML_CATALOGO_POR_PROFISSIONAL})');
 const html=readFileSync(new URL('../../pre-agendamento/index.html',import.meta.url),'utf8');
 const services=[...html.matchAll(/name="servico" value="([^"]+)"/g)].map(match=>match[1]);
 assert.equal(services.length,11);
 assert.deepEqual(services,Object.keys(catalog));
 c.services=catalog;
 for(const [id,entries] of Object.entries(people))c.people[id].services=entries;
 assert.deepEqual(run({action:'profile'}).services,services);
 const r=await http({...draft,op:toId(701),thirdParty:false,services},{intake:true});
 assert.equal(r.code,200);
 const item=run({action:'queue'}).find(x=>x.id===toId(701));
 assert.equal(item.status,'pendente');
 assert.deepEqual(item.services,services);
 assert.deepEqual(item.remaining,services);
 assert.deepEqual(calendarA.getEvents(new Date(0),new Date('2100-01-01')),[]);
 assert.deepEqual(calendarB.getEvents(new Date(0),new Date('2100-01-01')),[]);
 assert.throws(()=>run({action:'request',...draft,op:toId(702),services:['Manicure e pedicure']}),/INVALID/);
 for(const service of services){
  const slots=run({action:'availability-search',day,services:[service]})[0].slots;
  assert.deepEqual(slots.map(x=>x.person),Object.keys(people).filter(p=>people[p].includes(service)));
  assert.ok(slots.some(x=>x.duration===catalog[service]&&x.times.length));
 }
});

test('site conectado recusa pedido incompleto antes de escrever na fila; data e horário são obrigatórios',async()=>{
 const {http,run,draft,toId}=harness();
 const entrada={...draft,op:toId(750),thirdParty:true,contactName:'Contato teste Ana'};
 for(const [alteracao,field] of [
  [{day:''},'data'],[{day:'2026-02-30'},'data'],[{day:'2020-01-01'},'data'],
  [{time:''},'hora'],[{time:'27:00'},'hora'],
  [{customer:''},'nome-atendido'],[{phone:''},'whatsapp-contato'],
  [{phone:'90000-0051'},'whatsapp-contato'],[{contactName:''},'nome-contato']
 ]){
  const r=await http({...entrada,...alteracao},{intake:true});
  assert.equal(r.code,400);assert.equal(r.body.field,field);
 }
 assert.equal((await http({...entrada,services:[]},{intake:true})).code,400);
 assert.equal((await http({...entrada,thirdParty:undefined},{intake:true})).code,400);
 assert.deepEqual(run({action:'queue'}),[]);
 assert.equal((await http({...entrada,thirdParty:false,contactName:''},{intake:true})).code,200);
 assert.equal(run({action:'queue'})[0].status,'pendente');
});

test('equipe institucional: rascunho, publicar, editar e ocultar sem alterar agendas',async()=>{
 const {run,http,rows,calendarA,day}=harness();
 const publicRows=async()=> (await http({}, {publicTeam:true})).body.data;
 assert.deepEqual(await publicRows(),[]);
 for(const role of ['recepcao','profissional','financeiro']){
  assert.throws(()=>run({action:'site-team-list'},role),/DENIED/);
  assert.throws(()=>run({action:'site-team-save',name:'Marina Duarte',services:['Podologia'],published:true},role),/DENIED/);
 }
 const data={action:'site-team-save',name:'Marina Duarte',services:['Podologia','Pedicure'],published:false};
 assert.equal((await http(data)).code,401);
 for(const bad of [{services:[]},{services:['Manicure e pedicure']},{instagram:'@perfil..inválido'},{name:'=HYPERLINK("example.test")'}]){
  assert.throws(()=>run({...data,...bad},'admin'),/INVALID/);
 }
 assert.deepEqual(run({action:'site-team-list'},'admin').services,['Podologia','Manicure','Pedicure']);
 const draft=run(data,'admin');
 assert.equal(draft.instagram,'');
 assert.deepEqual(await publicRows(),[]);
 assert.throws(()=>run({...data,name:'marina duarte'},'admin'),/CONFLICT/);
 const show=run({...data,id:draft.id,rev:draft.rev,published:true,instagram:'@perfil_teste'},'admin');
 assert.deepEqual(await publicRows(),[{name:'Marina Duarte',services:['Podologia','Pedicure'],instagram:'perfil_teste'}]);
 assert.throws(()=>run({...data,id:draft.id,rev:draft.rev},'admin'),/CONFLICT/);
 run({...data,id:show.id,rev:show.rev,published:false},'admin');
 assert.deepEqual(await publicRows(),[]);
 assert.equal(rows.length,1);
 assert.deepEqual(calendarA.getEvents(new Date(day+'T00:00:00-04:00'),new Date(day+'T23:59:00-04:00')),[]);
});

test('iniciais do primeiro e último nome e Instagram opcional',async()=>{
 const {iniciais,handleInstagram}=await import('../../equipe-site/visual.mjs');
 assert.equal(iniciais(' Cristiano  Macedo '),'CM');
 assert.equal(iniciais('Áurea da Luz'),'ÁL');
 assert.equal(iniciais('Ana'),'A');
 assert.equal(handleInstagram('@Perfil.Teste'),'perfil.teste');
 assert.equal(handleInstagram('https://instagram.com/perfil'),'');
});

test('fotos de perfil: armazenamento privado, revisão, remoção e rascunho',async()=>{
 const {run,http,fetchPhoto,teamRows,drive}=harness({photos:true});
 const jpeg=readFileSync(new URL('./fixture-editorial.jpg',import.meta.url)).toString('base64');
 const record={action:'site-team-save',name:'Laura Teste Moraes',services:['Podologia'],published:false,photo:jpeg};
 assert.throws(()=>run(record,'recepcao'),/DENIED/);
 assert.throws(()=>run({...record,photo:'bGFsbGE='},'admin'),/INVALID/);
 const a=run(record,'admin');
 assert.equal(a.hasPhoto,true);assert.ok(!Object.hasOwn(a,'photoFile'));
 const stored=teamRows[2][8], f=drive.get(stored);
 assert.equal(f.shared,false);assert.equal(f.appProperties.profile,a.id);
 assert.deepEqual((await http({}, {publicTeam:true})).body.data,[]);
 assert.equal((await fetchPhoto(a.id,a.rev)).code,404);
 assert.throws(()=>run({action:'site-team-photo-preview',id:a.id},'profissional'),/DENIED/);
 assert.equal(run({action:'site-team-photo-preview',id:a.id},'admin').jpeg,jpeg);
 const b=run({action:'site-team-save',id:a.id,rev:a.rev,name:a.name,services:a.services,published:true},'admin');
 const data=(await http({}, {publicTeam:true})).body.data[0];
 assert.equal(data.photo,'/api/tay-hml?op=site-team-photo&id='+b.id+'&v='+b.rev);
 assert.ok(!JSON.stringify(data).includes(stored));
 const bytes=await fetchPhoto(b.id,b.rev);
 assert.equal(bytes.code,200);assert.equal(bytes.headers['Content-Type'],'image/jpeg');assert.equal(bytes.body.toString('base64'),jpeg);
 assert.equal((await fetchPhoto(b.id,a.rev)).code,404);
 run({action:'site-team-save',id:b.id,rev:b.rev,name:b.name,services:b.services,published:true,photo:null},'admin');
 assert.equal((await fetchPhoto(b.id,b.rev)).code,404);
 assert.ok(!Object.hasOwn((await http({}, {publicTeam:true})).body.data[0],'photo'));
 assert.ok(drive.has(stored)&&!drive.get(stored).shared);
});

const sampleJpeg=()=>readFileSync(new URL('./fixture-editorial.jpg',import.meta.url)).toString('base64');
test('fotos e textos de parceiros respeitam rascunho, revisão, dados privados e agenda separada',async()=>{
 const {http,run,getPublic,calendarA,calendarB,day,editorialRows,drive}=harness({photos:true});
 const session=cookieOf(await http(credentials,{login:true}));
 const input={action:'site-partner-save',name:'Rosa Teste Nogueira',specialty:'Atendimento fictício',bio:'Perfil usado apenas em homologação.',phone:'(69) 90000-0000',instagram:'@teste_tay',published:false,photo:sampleJpeg()};
 const available={action:'availability-search',day,services:['Podologia']};
 const before=run(available),beforeLanes=run({action:'day',day}).lanes;
 assert.ok(before[0].slots.length);
 assert.equal((await http(input)).code,401);
 assert.throws(()=>run(input,'recepcao'),/DENIED/);
 assert.equal((await http({...input,phone:'90000-0000'},{cookie:session})).code,400);
 const draft=(await http(input,{cookie:session})).body.data;
 assert.ok(draft.hasPhoto);
 assert.deepEqual((await getPublic({op:'site-partners'})).body.data,[]);
 const originalFile=editorialRows.get('Parceiros do site')[2][7];
 const original=drive.get(originalFile);
 assert.equal(original.shared,false);
 assert.equal(original.appProperties.purpose,'tay-hml-partners-v1');
 assert.equal((await getPublic({op:'site-partner-photo',id:draft.id,v:String(draft.rev)})).code,404);
 const fields={...input,id:draft.id,rev:draft.rev,published:true};delete fields.photo;
 const published=(await http(fields,{cookie:session})).body.data;
 const [result]=(await getPublic({op:'site-partners'})).body.data;
 assert.equal(result.name,input.name);assert.equal(result.phone,'69900000000');
 assert.ok(!JSON.stringify(result).includes(originalFile));
 assert.equal(result.photo,'/api/tay-hml?op=site-partner-photo&id='+published.id+'&v='+published.rev);
 const image=await getPublic({op:'site-partner-photo',id:published.id,v:String(published.rev)});
 assert.equal(image.body.toString('base64'),input.photo);
 assert.equal((await getPublic({op:'site-blog-photo',id:published.id,v:String(published.rev),slot:'cover'})).code,404);
 assert.equal((await http({...fields,rev:published.rev,photo:null},{cookie:session})).code,200);
 assert.equal((await getPublic({op:'site-partner-photo',id:published.id,v:String(published.rev)})).code,404);
 assert.deepEqual(run(available),before);
 assert.deepEqual(run({action:'day',day}).lanes,beforeLanes);
 const frame=[new Date(day+'T00:00:00-04:00'),new Date(day+'T23:59:00-04:00')];
 assert.deepEqual(calendarA.getEvents(...frame),[]);
 assert.deepEqual(calendarB.getEvents(...frame),[]);
});
test('Blog: duas imagens privadas, textos alternativos obrigatórios na publicação e links revogados ao ocultar',async()=>{
 const {http,run,getPublic,editorialRows,drive}=harness({photos:true});
 const session=cookieOf(await http(credentials,{login:true}));
 const article={action:'site-blog-save',title:'Cuidados no dia a dia',slug:'cuidados-no-dia-a-dia',excerpt:'Resumo de homologação.',
  body:'Orientação editorial fictícia.\n\nSegundo parágrafo.',published:false,photo:sampleJpeg(),bodyPhoto:sampleJpeg()};
 assert.throws(()=>run(article,'profissional'),/DENIED/);
 const draft=(await http(article,{cookie:session})).body.data;
 assert.equal(draft.hasPhoto,true);assert.equal(draft.hasBodyPhoto,true);
 const [cover,inner]=editorialRows.get('Blog do site')[2].slice(7,9);
 assert.notEqual(cover,inner);
 assert.equal(drive.get(cover).appProperties.slot,'cover');
 assert.equal(drive.get(inner).appProperties.slot,'body');
 const link=(record,slot)=>({op:'site-blog-photo',id:record.id,v:String(record.rev),slot});
 assert.equal((await getPublic({op:'site-blog',slug:article.slug})).code,404);
 assert.equal((await getPublic(link(draft,'cover'))).code,404);
 const asAdmin=(await http({action:'site-blog-photo-preview',id:draft.id,slot:'body'},{cookie:session})).body.data;
 assert.equal(asAdmin.jpeg,article.bodyPhoto);
 const edit={...article,id:draft.id,rev:draft.rev,published:true};
 delete edit.photo;delete edit.bodyPhoto;
 assert.equal((await http(edit,{cookie:session})).code,400);
 const sent=(await http({...edit,alt:'Padrão abstrato',bodyAlt:'Cartão de teste'},{cookie:session})).body.data;
 const index=(await getPublic({op:'site-blog'})).body.data;
 assert.ok(!Object.hasOwn(index[0],'body')&&!Object.hasOwn(index[0],'bodyPhoto'));
 const numbered=(await getPublic({op:'site-blog',pagina:'1'})).body;
 assert.deepEqual(numbered.data,index);
 assert.deepEqual(numbered.pagination,{page:1,totalPages:1,total:1});
 assert.deepEqual((await getPublic({op:'site-blog',sugestoes:article.slug})).body.data,[]);
 assert.equal((await getPublic({op:'site-blog',pagina:'0'})).code,400);
 assert.equal((await getPublic({op:'site-blog',slug:article.slug,pagina:'1'})).code,400);
 const detail=(await getPublic({op:'site-blog',slug:article.slug})).body.data;
 assert.equal(detail.body,article.body);
 assert.ok(!JSON.stringify(detail).includes(cover)&&!JSON.stringify(detail).includes(inner));
 assert.equal((await getPublic(link(sent,'cover'))).body.toString('base64'),article.photo);
 assert.equal((await getPublic(link(sent,'body'))).body.toString('base64'),article.bodyPhoto);
 assert.equal((await getPublic(link(sent,'not-a-slot'))).code,404);
 assert.equal((await http({...edit,rev:sent.rev,published:false},{cookie:session})).code,200);
 assert.equal((await getPublic(link(sent,'cover'))).code,404);
 assert.equal((await getPublic({op:'site-blog',slug:article.slug})).code,404);
 assert.equal((await getPublic({op:'site-blog',slug:['cuidados-no-dia-a-dia']})).code,404);
});
test('editorial não publica arquivo compartilhado no Drive e rejeita formato inválido',async()=>{
 const {http,run,getPublic,editorialRows,drive}=harness({photos:true});
 const login=cookieOf(await http(credentials,{login:true}));
 const body={action:'site-partner-save',name:'Pessoa Teste',specialty:'Serviço fictício',bio:'Descrição fictícia.',phone:'69900000000',published:true};
 const headerOnly=Buffer.concat([Buffer.from([255,216,255]),Buffer.alloc(80,4),Buffer.from([255,217])]).toString('base64');
 assert.equal((await http({...body,photo:headerOnly},{cookie:login})).code,400);
 const rec=run({...body,photo:sampleJpeg()},'admin');
 const file=editorialRows.get('Parceiros do site')[2][7];
 drive.get(file).shared=true;
 assert.equal((await getPublic({op:'site-partner-photo',id:rec.id,v:String(rec.rev)})).code,404);
});

test('thumb editorial: capa, foto interna sem duplicação e reserva sem fotos',async()=>{
 const {http,run,getPublic,drive}=harness({photos:true});
 const sessao=cookieOf(await http(credentials,{login:true}));
 const row={action:'site-blog-save',title:'Primeira visita',slug:'primeira-visita',excerpt:'Resumo de teste.',body:'Conteúdo de teste sem dados reais.',published:true};
 const internal={...row,bodyPhoto:sampleJpeg(),bodyAlt:'Imagem interna.'};
 const withCover={...internal,slug:'com-capa',photo:sampleJpeg(),alt:'Imagem de capa.'};
 const without={...row,slug:'sem-imagem'};
 const draft={...internal,slug:'rascunho',published:false};
 const internalSaved=run(internal,'admin'),coverSaved=run(withCover,'admin');
 run(without,'admin');run(draft,'admin');
 const count=drive.size;
 const index=(await getPublic({op:'site-blog',pagina:'1'})).body.data;
 const bySlug=slug=>index.find(a=>a.slug===slug);
 const src=(x,slot)=>'/api/tay-hml?op=site-blog-photo&id='+x.id+'&v='+x.rev+'&slot='+slot;
 const thumb=slug=>getPublic({op:'site-blog-thumb',slug});
 assert.deepEqual(bySlug('com-capa').thumbnail,{src:src(coverSaved,'cover'),alt:'Imagem de capa.',kind:'cover'});
 assert.deepEqual(bySlug('primeira-visita').thumbnail,{src:'/api/tay-hml?op=site-blog-thumb&slug=primeira-visita',alt:'Imagem interna.',kind:'body'});
 assert.equal(bySlug('sem-imagem').thumbnail,null);
 assert.equal(bySlug('rascunho'),undefined);
 const lookup=await thumb('primeira-visita');
 assert.equal(lookup.code,307);
 assert.equal(lookup.headers.Location,src(internalSaved,'body'));
 assert.equal(lookup.headers['Cache-Control'],'no-store');
 assert.equal((await thumb('com-capa')).headers.Location,src(coverSaved,'cover'));
 assert.equal((await thumb('sem-imagem')).code,404);
 assert.equal((await thumb('rascunho')).code,404);
 assert.equal((await thumb('../primeira-visita')).code,404);
 const detail=(await getPublic({op:'site-blog',slug:'primeira-visita'})).body.data;
 assert.equal(detail.photo,'');
 assert.equal(detail.bodyPhoto,src(internalSaved,'body'));
 assert.equal(drive.size,count);
 const hide={...row,id:internalSaved.id,rev:internalSaved.rev,published:false};
 assert.equal((await http(hide,{cookie:sessao})).code,200);
 assert.equal((await thumb('primeira-visita')).code,404);
});

test('gestão real tem um único papel; agenda, pedidos e relatórios ficam fora de Operacoes de teste',()=>{
 const code=readFileSync(new URL('./Code.gs',import.meta.url),'utf8');
 const now=new Date(), d=new Date(+now+86400000);
 while(d.getUTCDay()===0)d.setUTCDate(d.getUTCDate()+1);
 const day=d.toISOString().slice(0,10);
 const id1='p123@group.calendar.google.com',id2='p789@group.calendar.google.com',outside='p456@group.calendar.google.com';
 const mkDate=t=>new Date(day+'T'+t+':00-04:00');
 const ids=[id1,id2];
 const event=(start,end,tag='',transparency='OPAQUE')=>{
  const tags={tayHmlId:tag};
  return {getId:()=>tag,getTitle:()=>assert.fail('Não deve ler título privado'),getStartTime:()=>start,getEndTime:()=>end,
    getTransparency:()=>transparency,setTag:(k,v)=>{tags[k]=v;},getTag:k=>tags[k],setTime:(a,b)=>{start=a;end=b;}};
 };
 const written=[], e=event(mkDate('10:00'),mkDate('10:45'),'externo'), initial=[e,event(mkDate('09:00'),mkDate('09:45'),'livre','TRANSPARENT')];
 const cal=(id,name,initial=[])=>{
  const evs=new Map(initial.map(x=>[x.getId(),x]));
  return {getId:()=>id,getName:()=>name,getTimeZone:()=> 'America/Porto_Velho',getEvents:(from,to)=>[...evs.values()].filter(x=>x.getStartTime()<to&&x.getEndTime()>from),getEventById:id=>evs.get(id),
    createEvent:(title,start,end)=>{const k='nw'+(written.length+1), x=event(start,end,k);x.deleteEvent=()=>evs.delete(k);written.push({title,start,end,id: k,cal:id});evs.set(k,x);return x;}};
 };
 const calendars=[cal(id1,'TAY | Profissional Um',initial),cal(outside,'TAY | Excluída'),cal(id2,'TAY | Profissional Dois')];
 const marks=['tay-hml-v1'], operational=[], rules=[];
 const tab={getLastRow:()=>ids.length+1,getRange:()=>({getDisplayValues:()=>['Agenda Google',...ids].map(id=>[id])})};
 const journal=arr=>({getLastRow:()=>arr.length,getRange:(row,col,n)=>row==='A1'?{getValue:()=>arr[0]}:n===undefined?{setValue:v=>arr[row-1]=v}:{getValues:()=>arr.slice(row-1,row-1+n).map(x=>[x])}});
 let opTab=null,ruleTab=null,i=99;
 const op=()=> 'cb57b543-aaae-4e04-9eb0-'+String(++i).padStart(12,'0');
 const context=vm.createContext({
  CalendarApp:{getAllOwnedCalendars:()=>calendars,EventTransparency:{TRANSPARENT:'TRANSPARENT'}},
  SpreadsheetApp:{openById:()=>({getName:()=> 'TAY HML | Operação',getSheetByName:n=>n==='Agendas da operação'?tab:n==='Operações'?journal(marks):n==='Operação da agenda'?opTab:n==='Configuração da agenda'?ruleTab:null,insertSheet:n=>{if(n==='Configuração da agenda')return ruleTab=journal(rules);assert.equal(n,'Operação da agenda');return opTab=journal(operational);}}),flush(){}},
  Utilities:{getUuid:op,formatDate:()=>day,base64EncodeWebSafe:b=>b.toString('base64url'),computeHmacSha256Signature:(d,k)=>createHmac('sha256',k).update(d).digest()}
 });
 vm.runInContext(code,context);
 const run=(role,a)=>JSON.parse(JSON.stringify(context.dispatch_({sheet:'test',key,services:{Podologia:45,Manicure:30,Pedicure:45}}, {role}, 'operador',a)));
 const p=run('admin-operacao',{action:'profile'});
 assert.equal(p.operational,true);assert.equal(p.role,'admin');assert.equal(p.people.length,2);
 assert.deepEqual(run('recepcao-operacao',{action:'profile'}),p);assert.deepEqual(run('gestao',{action:'profile'}),p);
 assert.ok(!JSON.stringify(p).includes('@'));
 const person=p.people.find(x=>x.name==='Profissional Um').id, second=p.people.find(x=>x.name==='Profissional Dois').id;
 assert.throws(()=>run('admin',{action:'real-day',day}),/DENIED/);
 assert.throws(()=>run('admin-operacao',{action:'real-day',day:'2100-01-01'}),/INVALID/);
 assert.deepEqual(run('recepcao-operacao',{action:'real-day',day}).lanes.find(x=>x.id===person).busy,[[600,645]]);
 const book={action:'new',op:op(),customer:'Pessoa QA',contactName:'Contato QA',phone:'(69) 90000-0000',person,day,time:'09:00',services:['Podologia'],duration:35,staffChecked:true};
 assert.throws(()=>run('gestao',{...book,staffChecked:false}),/INVALID/);
 assert.throws(()=>run('gestao',{...book,time:'10:00'}),/CONFLICT/);
 assert.throws(()=>run('gestao',{...book,phone:'(00) 90000-0000'}),/INVALID/);
 assert.equal(written.length,0);
 assert.ok(run('gestao',{...book,action:'availability'}).includes('09:00'));
 const newId=run('gestao',book).id;
 assert.equal(run('gestao',book).id,newId);
 assert.equal(written.length,1);assert.equal(written[0].title,'Atendimento TAY');
 assert.equal(+written[0].end-+written[0].start,35*60000);
 assert.equal(run('gestao',{action:'day',day}).rows[0].customer,'Pessoa QA');
 assert.throws(()=>run('gestao',{...book,op:op()}),/CONFLICT/);
 assert.equal(run('gestao',{action:'queue'}).length,0);
 assert.throws(()=>run('gestao',{...book,op:op(),action:'request',services:['Manicure','Pedicure']}),/INVALID/);
 const siteOp=op(), site={op:siteOp,customer:'Paciente de Demonstração',contactName:'Contato de Demonstração',phone:'69900000000',services:['Pedicure'],day,time:'16:00'};
 const cc={sheet:'test',key,services:{Podologia:45,Manicure:30,Pedicure:45}};
 const map=new Map(), publicCache={get:k=>map.get(k),put:(k,v)=>map.set(k,v)};
 const previous=context.CalendarApp.getAllOwnedCalendars;
 context.CalendarApp.getAllOwnedCalendars=()=>assert.fail('A entrada do site não acessa Google Agenda');
 const siteWrite=(draft=site)=>context.publicRequest_(cc,draft,publicCache,'a'.repeat(43));
 const oldRows=operational.length;
 assert.equal(siteWrite().id,siteOp);
 assert.equal(siteWrite().id,siteOp);
 assert.throws(()=>siteWrite({...site,customer:'Outro nome'}),/CONFLICT/);
 assert.throws(()=>siteWrite({...site,op:op(),services:['Desconhecido']}),/INVALID/);
 assert.equal(operational.length,oldRows+1);
 assert.equal(written.length,1);
 context.CalendarApp.getAllOwnedCalendars=previous;
 const pending=run('gestao',{action:'queue'}).find(x=>x.id===siteOp);
 assert.equal(pending.status,'pendente');assert.equal(pending.source,'site');assert.equal(pending.contactName,site.contactName);
 assert.deepEqual(pending.remaining,['Pedicure']);

 const reqId=run('gestao',{...book,op:op(),action:'request',services:['Manicure','Pedicure'],people:[person,second]}).id;
 assert.equal(run('gestao',{action:'queue'}).find(x=>x.id===reqId).remaining.length,2);
 assert.equal(written.length,1);
 run('gestao',{...book,action:'parallel',requestId:reqId,op:op(),services:['Manicure','Pedicure'],parts:[{person,time:'11:00',duration:30,services:['Manicure']},{person:second,time:'11:00',duration:45,services:['Pedicure']}]});
 assert.equal(written.length,3);
 assert.equal(+written[1].start,+written[2].start);assert.notEqual(written[1].cal,written[2].cal);
 assert.equal(run('gestao',{action:'queue'}).find(x=>x.id===reqId).remaining.length,0);
 const update=(status,rev)=>run('gestao',{action:'status',id:newId,op:op(),rev,status});
 update('chegou',1);update('em_atendimento',2);update('concluido',3);
 assert.deepEqual(run('gestao',{action:'report',from:day,to:day}),[{person,service:'Podologia',total:1}]);
 assert.deepEqual(marks,['tay-hml-v1']);assert.equal(operational[0],'tay-agenda-operacao-v1');
 // Configuração real: sem regra confirmada, nenhum horário da clínica vira vaga.
 const search=(services)=>run('gestao',{action:'availability-search',day,services});
 assert.equal(search(['Podologia']).configured,0);
 const publicSearch=(services)=>JSON.parse(JSON.stringify(context.searchRealAvailability_(
   context.configOperacaoTay_({sheet:'test',key,services:{Podologia:45,Manicure:30,Pedicure:45}}),{day,services},1,true)));
 assert.deepEqual(publicSearch(['Podologia']).days,[{day,slots:[]}]);
 const before=JSON.stringify([marks,operational,rules,written]);
 const weekday=new Date(day+'T00:00:00Z').getUTCDay();
 const hours={[weekday]:[['08:00','12:00'],['13:00','15:00']]};
 const save=(a)=>run('gestao',{action:'agenda-rules-save',...a});
 assert.throws(()=>run('admin',{action:'agenda-rules-save',person}),/DENIED/);
 assert.throws(()=>save({person,rev:0,minutes:{Podologia:45},hours:{[weekday]:[['06:00','15:00']]}}),/INVALID/);
 assert.throws(()=>save({person,rev:0,minutes:{'Outro serviço':45},hours}),/INVALID/);
 assert.equal(save({person,rev:0,minutes:{Podologia:40,Manicure:25},hours}).rev,1);
 assert.equal(save({person:second,rev:0,minutes:{Pedicure:35},hours}).rev,1);
 assert.throws(()=>save({person,rev:0,minutes:{Podologia:55},hours}),/CONFLICT/);
 const beforePublic=JSON.stringify([marks,operational,rules,written]);
 const publicPods=publicSearch(['Podologia']);
 assert.equal(publicPods.days.length,1);
 assert.equal(publicPods.days[0].slots[0].times.includes('10:15'),false);
 assert.equal(publicPods.days[0].slots[0].times.includes('13:00'),true);
 assert.equal(JSON.stringify([marks,operational,rules,written]),beforePublic);
 assert.notEqual(before,beforePublic);
 const pods=search(['Podologia']);
 const today=pods.days[0].slots;
 assert.equal(today.length,1);assert.equal(today[0].person,person);assert.equal(today[0].duration,40);
 assert.ok(today[0].times.includes('13:00'));
 assert.ok(!today[0].times.includes('12:00')&&!today[0].times.includes('10:15')&&!today[0].times.includes('11:00'));
 const both=search(['Manicure','Pedicure']).days[0].slots;
 assert.ok(both.find(x=>x.person===person&&x.services[0]==='Manicure').times.includes('13:00'));
 assert.ok(both.find(x=>x.person===second&&x.services[0]==='Pedicure').times.includes('13:00'));
 assert.throws(()=>run('gestao',{...book,op:op(),time:'12:00',duration:40,ruleChecked:true}),/CONFLICT/);
 assert.throws(()=>run('gestao',{...book,op:op(),time:'13:00',duration:35,ruleChecked:true}),/CONFLICT/);
 const smart=run('gestao',{...book,op:op(),time:'13:00',duration:40,ruleChecked:true});
 assert.equal(run('gestao',{action:'day',day}).rows.find(x=>x.id===smart.id).duration,40);
 const beforeGroup=written.length;
 const g={...book,action:'group',op:op(),ruleChecked:true,services:['Manicure','Pedicure'],
  parts:[{person,time:'13:45',duration:25,services:['Manicure']},{person:second,time:'14:15',duration:35,services:['Pedicure']}]};
 assert.throws(()=>run('gestao',{...g,parts:[g.parts[0],{...g.parts[1],time:'14:00'}]}),/CONFLICT/);
 assert.throws(()=>run('gestao',{...g,parts:[g.parts[0],{...g.parts[1],person}]}),/CONFLICT/);
 assert.throws(()=>run('gestao',{...g,parts:[g.parts[0],{...g.parts[1],duration:55}]}),/CONFLICT/);
 assert.equal(written.length,beforeGroup);
 const gid=run('gestao',g).id;
 assert.equal(run('gestao',g).id,gid);assert.equal(written.length,beforeGroup+2);
 const grouped=run('gestao',{action:'day',day}).rows.filter(x=>x.groupId===gid);
 assert.deepEqual(grouped.map(x=>[x.person,x.time,x.groupMode]),[[person,'13:45','sequence'],[second,'14:15','sequence']]);
 assert.throws(()=>run('gestao',{action:'move',op:op(),id:grouped[1].id,person:second,time:'14:00',day,rev:1,staffChecked:true}),/CONFLICT/);


 ids.reverse();
 assert.deepEqual(run('gestao',{action:'profile'}),p);
 ids.push(id1);
 assert.throws(()=>run('gestao',{action:'profile'}),/UNAVAILABLE/);
});

test('a virada só abre o host oficial com a chave; não carrega as sessões nem a entrada de simulação',async()=>{
 const official='https://www.taypodologia.com.br';
 const production={...env,VERCEL_ENV:'production',TAY_OFFICIAL_SITE_ENABLED:'1',TAY_HML_SITE_INTAKE:'1'};
 const headers={host:new URL(official).host,origin:official,'content-type':'application/json'};
 const asOfficial=async(body={action:'profile'},opts={},transport=()=>assert.fail('unexpected transport'))=>request(production,{headers,body,...opts},transport);
 assert.equal((await request(production)).code,421);
 assert.equal((await asOfficial({day:'2026-12-12'},{query:{op:'intake'}})).code,404);
 const fixture=seal({kind:'sheet-session',actor:'admin-teste',stamp,exp:Date.now()+120000},secret);
 assert.equal((await asOfficial({action:'profile'},{headers:{...headers,cookie:'__Host-tay-hml='+fixture}})).code,401);
 const plainLogin=await asOfficial(credentials,{query:{op:'login'}},async()=>Response.json({ok:true,data:{stamp}}));
 assert.equal(plainLogin.code,401);
 assert.equal(plainLogin.headers['Set-Cookie'],undefined);
 const realLogin=await asOfficial({...credentials,login:'tay-operacao'},{query:{op:'login'}},async(url,opts)=>{
  assert.equal(JSON.parse(Buffer.from(JSON.parse(opts.body).p,'base64url')).surface,'official');
  return Response.json({ok:true,data:{stamp,operational:true}});
 });
 assert.equal(realLogin.code,200);
 assert.equal(unseal(cookieOf(realLogin).split('=')[1],secret).kind,'official-session');
 const editorial=await asOfficial(undefined,{method:'GET',query:{op:'site-blog'}},async()=>Response.json({ok:true,data:[]}));
 assert.equal(editorial.code,200);
 const read=await asOfficial({action:'real-day',day:'2026-12-12'},{headers:{...headers,cookie:cookieOf(realLogin)}},async()=>Response.json({ok:true,operational:true,data:{lanes:[]}}));
 assert.equal(read.code,200);
 const stale=await asOfficial({action:'profile'},{headers:{...headers,cookie:cookieOf(realLogin)}},async()=>Response.json({ok:true,data:{role:'admin'}}));
 assert.equal(stale.code,401);
});

test('consulta pública em HML é assinatura de leitura; valida entrada, protege vazamentos e respeita limites',async()=>{
 const dia=new Date(Date.now()+86400000*3).toISOString().slice(0,10),body={dia,servicos:['Podologia']};
 const pub={query:{op:'site-availability'},body};
 const full={days:[{day:dia,slots:[{person:'agenda-'+'x'.repeat(22),duration:40,services:['Podologia'],times:['09:15'],private:'nome de paciente'}]}],
   configured:1,eligible:1,unavailable:0,private:'título do calendário'};
 const r=await request(env,pub,async(url,opts)=>{
  const {p,sig}=JSON.parse(opts.body);
  assert.equal(sig,sign(p));
  const data=JSON.parse(Buffer.from(p,'base64url').toString());
  assert.deepEqual(Object.keys(data).sort(),['day','kind','nonce','services','source','ts']);
  assert.equal(data.kind,'site-availability');
  assert.match(data.source,/^[-\w]{43}$/);
  return Response.json({ok:true,data:full});
 });
 assert.equal(r.code,200);
 assert.equal(r.headers['Cache-Control'],'no-store');
 assert.deepEqual(r.body,{data:{dia,estado:'consultado',horarios:[{hora:'09:15',formato:'servico'}]}});
 assert.equal((await request(env,{...pub,body:{...body,contactName:'não coletar'}})).code,400);
 assert.equal((await request(env,{...pub,body:{...body,servicos:['Manicure e pedicure']}})).code,400);
 assert.equal((await request(env,{...pub,headers:{host:new URL(origin).host,origin:'https://fora.test','content-type':'application/json'}})).code,403);
 const official='https://www.taypodologia.com.br';
 assert.equal((await request({...env,VERCEL_ENV:'production',TAY_OFFICIAL_SITE_ENABLED:'1'},{...pub,
   headers:{host:new URL(official).host,origin:official,'content-type':'application/json'}})).code,404);
 const limited=await request(env,pub,async()=>Response.json({ok:false,code:'LIMIT'}));
 assert.equal(limited.code,429);assert.equal(limited.headers['Retry-After'],'60');
 const noLink=await request(env,pub,async()=>Response.json({ok:false,code:'UNAVAILABLE'}));
 assert.equal(noLink.code,503);assert.ok(!('data' in noLink.body));
});

test('prévia protegida da produção só lê conteúdo publicado, sem acessar a Gestão',async()=>{
 const host='tay-release-preview.vercel.app';
 const prod={...env,VERCEL_ENV:'production',VERCEL_URL:host,TAY_OFFICIAL_SITE_ENABLED:'1'};
 const headers={host,origin:'https://'+host,'content-type':'application/json'};
 const checked=[];
 const bridge=async(_url,{body})=>{
  const q=JSON.parse(Buffer.from(JSON.parse(body).p,'base64url').toString());
  checked.push(q.kind);assert.equal(q.surface,'official');
  return Response.json({ok:true,data:[]});
 };
 assert.equal((await request(prod,{method:'GET',query:{op:'site-blog'},headers},bridge)).code,200);
 assert.equal((await request(prod,{method:'GET',query:{op:'site-partners'},headers},bridge)).code,200);
 assert.equal((await request(prod,{query:{op:'site-team'},headers,body:{}},bridge)).code,200);
 for(const op of ['login','logout','intake','site-availability']){
  assert.equal((await request(prod,{query:{op},headers,body:{}},bridge)).code,421);
 }
 assert.equal((await request(prod,{headers,body:{action:'site-team-save'}},bridge)).code,421);
 assert.equal((await request(prod,{query:{op:'site-team'},headers:{...headers,origin:'https://other.test'},body:{}},bridge)).code,403);
 assert.equal((await request(prod,{method:'GET',query:{op:'site-blog'},headers:{host:'taypodologia.vercel.app'}},bridge)).code,421);
 assert.deepEqual(checked,['site-blog','site-partners','site-team']);
});


test('primeiro acesso salva a senha escolhida, nunca a envia em texto à planilha e invalida o código inicial',async()=>{
 const {users,bridge}=harness();
 const user='primeiro-acesso';
 const original='x'.repeat(32);
 const picked='Minha frase fictícia de teste 29';
 const row=[user,'gestao','SIM','',hash(original),'SIM'];
 users.push(row);
 const official='https://www.taypodologia.com.br';
 const prod={...env,VERCEL_ENV:'production',TAY_OFFICIAL_SITE_ENABLED:'1',TAY_PASSWORD_KDF_KEY:'k'.repeat(64)};
 const seen=[];
 const transport=async(url,opts)=>{
  const q=JSON.parse(Buffer.from(JSON.parse(opts.body).p,'base64url').toString());
  seen.push(q);
  assert.ok(!JSON.stringify(q).includes(picked));
  return bridge(url,opts);
 };
 const call=(op,body={},cookie)=>request(prod,{
  query:op?{op}:{},body,headers:{host:new URL(official).host,origin:official,'content-type':'application/json',...(cookie?{cookie}:{})}
 },transport);
 assert.equal((await call('password-prepare')).code,401);
 const first=await call('login',{login:user,code:original});
 assert.equal(first.body.data.firstAccess,true);
 const pending=cookieOf(first);
 assert.equal((await call('',{action:'site-team-list'},pending)).code,401);
 const ready=await call('password-prepare',{},pending);
 assert.deepEqual(ready.body,{data:{ready:true}});
 assert.equal((await call('password-save',{password:'short'},pending)).code,400);
 assert.equal((await call('password-save',{password:original},pending)).code,400);
 assert.equal(row[4],hash(original));
 const changed=await call('password-save',{password:picked},pending);
 assert.equal(changed.code,200);
 assert.equal(row[5],'NAO');
 assert.equal(row[6],'scrypt-v1');
 assert.match(row[4],/^[a-f0-9]{64}$/);
 assert.notEqual(row[4],hash(picked));
 assert.equal(seen.findLast(q=>q.kind==='change-first-code').next,row[4]);
 assert.equal((await call('password-save',{password:picked},pending)).code,401);
 assert.equal((await call('login',{login:user,code:original})).code,401);
 assert.equal((await call('login',{login:user,code:'Senha incorreta de teste'},pending)).code,401);
 const again=await call('login',{login:user,code:picked});
 assert.equal(again.code,200);
 assert.equal(again.body.data?.firstAccess,undefined);
 assert.equal((await call('',{action:'site-team-list'},cookieOf(again))).code,200);
});

test('intake oficial usa apenas a operação assinada e nunca expõe dados do pedido',async()=>{
 const official='https://www.taypodologia.com.br';
 const production={...env,VERCEL_ENV:'production',TAY_OFFICIAL_SITE_ENABLED:'1',TAY_PUBLIC_REQUESTS_ENABLED:'1'};
 const headers={host:new URL(official).host,origin:official,'content-type':'application/json'};
 const body={op:'6f574713-c288-4212-b770-993f95754f43',customer:'Pessoa QA',contactName:'Contato QA',phone:'69900000000',services:['Podologia'],day:new Date(Date.now()+86400000).toISOString().slice(0,10),time:'10:00',action:'session'};
 const rq={headers,body,query:{op:'site-request'}};
 assert.equal((await request({...production,TAY_PUBLIC_REQUESTS_ENABLED:'0'},rq)).code,404);
 assert.equal((await request({...env,TAY_PUBLIC_REQUESTS_ENABLED:'1'},{body,query:rq.query})).code,404);
 assert.equal((await request(production,{...rq,headers:{...headers,origin:'https://other.example'}})).code,403);
 assert.equal((await request(production,{...rq,body:{...body,phone:'00900000000'}})).code,400);
 const r=await request(production,rq,async(_url,opts)=>{
  const {p,sig}=JSON.parse(opts.body);
  assert.equal(sig,sign(p));
  const q=JSON.parse(Buffer.from(p,'base64url'));
  assert.equal(q.surface,'official');assert.equal(q.kind,'site-request');assert.equal(q.input.action,undefined);
  assert.equal(q.input.customer,body.customer);
  return Response.json({ok:true,data:{id:body.op,other:'não mostrar'}});
 });
 assert.equal(r.code,200);assert.deepEqual(r.body,{data:{id:body.op}});assert.equal(r.headers['Cache-Control'],'no-store');
 assert.equal((await request(production,rq,async()=>Response.json({ok:false,code:'LIMIT'}))).code,429);
 assert.equal((await request(production,rq,async()=>{throw Error('timeout');})).code,503);
});

test('cliques de parceiros: DTO estável, flag dupla, armazenamento agregado, autorização e isolamento reais no fixture offline',async()=>{
 const h=harness(), prodOrigin='https://www.taypodologia.com.br';
 const prod={...env,VERCEL_ENV:'production',TAY_OFFICIAL_SITE_ENABLED:'1',TAY_PARTNER_CLICK_TRACKING_ENABLED:'1'};
 const headers={host:new URL(prodOrigin).host,origin:prodOrigin,'content-type':'application/json','sec-fetch-site':'same-origin','x-vercel-forwarded-for':'fixture-never-store'};
 const action={action:'site-partner-save',name:'Parceiro fictício A',specialty:'Cabelo',bio:'Somente teste',phone:'69900000000',published:true};
 const a=h.run(action,'admin'), b=h.run({...action,name:'Parceiro fictício B',specialty:'Cílios'},'admin');
 const draft=h.run({...action,name:'Rascunho',published:false},'admin');
 const hit=(partnerId,eventId,extra={},config=prod,head=headers,transport=h.bridge)=>request(config,{query:{op:'site-partner-click'},headers:head,body:{partnerId,eventId,...extra}},transport);
 const get=(config=prod,head=headers)=>request(config,{method:'GET',query:{op:'site-partners'},headers:head},h.bridge);
 const preview={...env,VERCEL_ENV:'preview',TAY_PARTNER_CLICK_TRACKING_ENABLED:'1'};
 const previewHeaders={host:new URL(origin).host,origin,'content-type':'application/json'};
 assert.equal((await hit(a.id,h.toId(1),{},preview,previewHeaders)).code,404);
 assert.equal((await hit(a.id,h.toId(1),{},{...prod,TAY_PARTNER_CLICK_TRACKING_ENABLED:'0'})).code,404);
 assert.equal((await hit(a.id,h.toId(1))).code,400); // Script flag missing
 assert.equal(h.editorialRows.has('Cliques do coworking'),false);
 h.prop.set('TAY_PARTNER_CLICK_TRACKING_ENABLED','1');
 const catalog=(await get()).body.data;
 assert.equal(catalog.find(x=>x.id===a.id).clickTrackingEnabled,true);
 assert.equal(catalog.find(x=>x.id===draft.id),undefined);
 const off=(await get({...prod,TAY_PARTNER_CLICK_TRACKING_ENABLED:'0'})).body.data;
 assert.equal(off.find(x=>x.id===a.id).clickTrackingEnabled,undefined);
 assert.equal((await hit(a.id,h.toId(1),{phone:'69900000000'})).code,400);
 assert.equal((await hit(a.id,h.toId(1),{},prod,{...headers,origin:'https://evil.test'})).code,403);
 assert.equal((await hit(a.id,h.toId(1),{},prod,{...headers,'sec-fetch-site':'cross-site'})).code,400);
 assert.equal((await hit(draft.id,h.toId(1))).code,400);
 assert.equal((await hit(h.toId(99999),h.toId(1))).code,400);
 let signed;
 const inspect=async(url,opts)=>{
  signed=JSON.parse(Buffer.from(JSON.parse(opts.body).p,'base64url').toString());
  return h.bridge(url,opts);
 };
 assert.equal((await hit(a.id,h.toId(1),{},prod,headers,inspect)).code,204);
 assert.deepEqual(Object.keys(signed).sort(),['input','kind','nonce','surface','ts']);
 assert.deepEqual(signed.input,{partnerId:a.id,eventId:h.toId(1)});
 assert.equal((await hit(a.id,h.toId(1))).code,204);
 assert.equal((await hit(a.id,h.toId(2))).code,204);
 assert.equal((await hit(b.id,h.toId(3))).code,204);
 const day=h.day, next=new Date(Date.parse(day+'T00:00:00Z')+86400000).toISOString().slice(0,10);
 h.setFixtureDay(next);
 assert.equal((await hit(a.id,h.toId(4))).code,204);
 const sheet=h.editorialRows.get('Cliques do coworking');
 assert.deepEqual(sheet.slice(2),[[day,a.id,2],[day,b.id,1],[next,a.id,1]]);
 assert.doesNotMatch(JSON.stringify(sheet),/fixture-never-store|69900000000|Parceiro fictício/);
 const updated=h.run({...action,id:a.id,rev:a.rev,name:'Parceiro A renomeado'},'admin');
 assert.equal(updated.id,a.id);
 const op='site-partner-clicks-report', code='p'.repeat(32);
 const report=async(cookie,extra={},config=prod)=>request(config,{headers:{...headers,...(cookie?{cookie}:{})},body:{action:op,dias:7,...extra}},h.bridge);
 assert.equal((await report()).code,401);
 h.users.push(['gestao-teste','gestao','SIM','',hash(code)],['recepcao-operacional','recepcao-operacao','SIM','',hash(code)]);
 const login=async(name)=>request(prod,{query:{op:'login'},headers,body:{login:name,code}},h.bridge);
 const adminLogin=await login('gestao-teste'), receptionist=await login('recepcao-operacional');
 assert.equal(adminLogin.code,200);assert.equal(receptionist.code,200);
 const adminCookie=cookieOf(adminLogin), receptionCookie=cookieOf(receptionist);
 const result=await report(adminCookie);
 assert.equal(result.code,200);
 assert.equal(result.body.data.total,4);
 assert.equal(result.body.data.dias,7);
 assert.equal(result.body.data.periodo.fim,next);
 assert.equal(result.body.data.items.find(x=>x.id===a.id).clicks,3);
 assert.equal(result.body.data.items.find(x=>x.id===a.id).name,'Parceiro A renomeado');
 assert.equal(result.body.data.items.find(x=>x.id===b.id).clicks,1);
 assert.equal((await report(adminCookie,{dias:31})).code,400);
 assert.equal((await report(receptionCookie)).code,403);
 assert.equal((await report(adminCookie,{}, {...prod,TAY_PARTNER_CLICK_TRACKING_ENABLED:'0'})).code,404);
 assert.equal((await request(preview,{headers:previewHeaders,body:{action:op,dias:7}},h.bridge)).code,404);
 // Existing fixture rate counters keep requests within limits; no IP field.
 let rateLimited=false;
 for(let i=10;i<35;i++){
  const r=await hit(b.id,h.toId(i));
  if(r.code===429){rateLimited=true;break;}
  assert.equal(r.code,204);
 }
 assert.equal(rateLimited,true);
 assert.equal(h.logs.length,0);
});
