import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash, createHmac } from 'node:crypto';
import vm from 'node:vm';
import { makeHandler, seal, unseal } from '../../api/tay-hml.mjs';

const origin='https://tay-preview.vercel.app', secret='s'.repeat(40);
const env={TAY_HML_ENABLED:'1',TAY_HML_ORIGIN:origin,TAY_SESSION_SECRET:secret,TAY_HML_BRIDGE_URL:'https://script.google.com/macros/s/TEST/exec',TAY_HML_BRIDGE_SECRET:'b'.repeat(41)};
const request=async(env,override={},transport=()=>{throw Error('unexpected network');})=>{
 const res={headers:{},setHeader(k,v){this.headers[k]=v;},status(n){this.code=n;return this;},json(body){this.body=body;},end(){}};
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

function harness(){
 const rows=['tay-hml-v1'], data=new Map(), logs=[];
 let time=new Date(),day=new Date(+time+3*86400000).toISOString().slice(0,10);
 const toId=n=>'cb57b543-aaae-4e04-9eb0-'+String(n).padStart(12,'0');
 const makeCal=name=>{
  const events=new Map(); data.set(name,events);
  return {getName:()=>name,getTimeZone:()=> 'America/Porto_Velho',
   getEvents:(start,end)=>[...events.values()].filter(x=>x.getStartTime()<end&&x.getEndTime()>start),
   getEventById:id=>events.get(id),
   createEvent:(title,s,e)=>{const id='event'+(logs.push(title)),tags={};const x={getId:()=>id,getStartTime:()=>s,getEndTime:()=>e,setTag:(k,v)=>tags[k]=v,getTag:k=>tags[k],setTime:(a,b)=>{s=a;e=b;},deleteEvent:()=>events.delete(id)};events.set(id,x);return x;}
  };
 };
 const calendarA=makeCal('TAY HML | A'),calendarB=makeCal('TAY HML | B');
 const c={sheet:'mock',people:{a:{calendar:'a',name:'A',hours:{}},b:{calendar:'b',name:'B',hours:{}}},services:{Podologia:45,Manicure:30,Pedicure:45}};
 for(let d=0;d<7;d++)for(const person of Object.values(c.people))person.hours[d]=[['08:00','12:00'],['13:00','17:00']];
 const tab={getLastRow:()=>rows.length,getRange:(row,col,n)=>row==='A1'?{getValue:()=>rows[0]}:n===undefined?{setValue:v=>rows[row-1]=v}:{getValues:()=>rows.slice(row-1,row-1+n).map(x=>[x])}};
 const v=vm.createContext({CalendarApp:{getCalendarById:id=>({a:calendarA,b:calendarB})[id]},SpreadsheetApp:{openById:()=>({getName:()=> 'TAY HML | Operações',getSheetByName:()=>tab}),flush(){}},Utilities:{formatDate:()=>day,getUuid:()=>toId(999)}});
 vm.runInContext(readFileSync(new URL('./Code.gs',import.meta.url),'utf8'),v);
 const run=(a,role='recepcao',person='a')=>JSON.parse(JSON.stringify(v.dispatch_(c,{role,person},'mock@example.com',a)));
 const draft={customer:'Cliente teste Ana',phone:'(00) 90000-1234',day,person:'a',time:'09:00',services:['Podologia']};
 return {run,draft,toId,day,rows,calendarA,calendarB,logs};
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
