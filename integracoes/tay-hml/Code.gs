/* Ponte TAY: gestão autenticada e simulação isolada. */
const TZ='America/Porto_Velho';
const BLOCK_PREFIX='TAY HML | Bloqueios | ';
const BOOKING_TITLE='Atendimento TAY | Teste';
const STATES=['confirmado','chegou','em_atendimento','concluido','falta','cancelado'];
const MOVE={confirmado:['chegou','falta','cancelado'],chegou:['em_atendimento','cancelado'],em_atendimento:['concluido']};
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const own_=(obj,k)=>Object.prototype.hasOwnProperty.call(obj,k);
const STR=v=>typeof v==='string'?v.trim():'';
function fail_(code){throw new Error(code);}
function out_(data){return ContentService.createTextOutput(JSON.stringify(data)).setMimeType(ContentService.MimeType.JSON);}
function eq_(a,b){if(typeof a!=='string'||typeof b!=='string'||a.length!==b.length)return false;let n=0;for(let i=0;i<a.length;i++)n|=a.charCodeAt(i)^b.charCodeAt(i);return n===0;}
function config_(){
 const p=PropertiesService.getScriptProperties();
 const key=p.getProperty('TAY_HML_BRIDGE_SECRET');
 if(p.getProperty('TAY_HML_MODE')!=='synthetic'||!key||key.length<32)fail_('UNAVAILABLE');
 return {key,siteIntake:p.getProperty('TAY_HML_SITE_INTAKE')==='1', sheet:p.getProperty('TAY_HML_SHEET'), people:JSON.parse(p.getProperty('TAY_HML_PEOPLE')||'{}'), services:JSON.parse(p.getProperty('TAY_HML_SERVICES')||'{}')};
}
function doPost(e){
 let lock;
 try{
  const c=config_(),raw=e?.postData?.contents;
  if(typeof raw!=='string'||raw.length>890000)fail_('DENIED');
  const {p,sig}=JSON.parse(raw);
  if(typeof p!=='string'||!/^[-\w]+$/.test(p))fail_('DENIED');
  const expected=Utilities.base64EncodeWebSafe(Utilities.computeHmacSha256Signature(p,c.key)).replace(/=+$/,'');
  if(!eq_(sig,expected))fail_('DENIED');
  const q=JSON.parse(Utilities.newBlob(Utilities.base64DecodeWebSafe(p)).getDataAsString());
  if(!Number.isFinite(q.ts)||Math.abs(Date.now()-q.ts)>90000||!/^[-\w]{32}$/.test(q.nonce))fail_('DENIED');
  if(raw.length>14000&&(q.kind!=='session'||!['site-team-save','site-partner-save','site-blog-save'].includes(q.input?.action)))fail_('DENIED');
  if(q.kind==='site-team-photo')return out_({ok:true,data:teamPhotoPublic_(c,q)});
  if(q.kind==='site-partner-photo')return out_({ok:true,data:editorialPhotoPublic_(c,'partner',q)});
  if(q.kind==='site-blog-photo')return out_({ok:true,data:editorialPhotoPublic_(c,'blog',q)});
  const cache=CacheService.getScriptCache();
  if(q.kind==='site-partner-click'){
   if(q.surface!=='official'||!partnerClicksEnabled_())fail_('DENIED');
   validatePartnerClick_(q.input);
   // Telemetry is optional: fail cheaply before the shared operational lock.
   if(!cache.get('pc-event:'+q.input.eventId))partnerClickLimits_(q.input.partnerId,cache);
  }
  lock=LockService.getScriptLock();
  if(!lock.tryLock(q.kind==='site-partner-click'?100:3500))fail_('UNAVAILABLE');
  if(cache.get('nonce:'+q.nonce))fail_('DENIED');
  cache.put('nonce:'+q.nonce,'1',180);
  if(q.kind==='login'){
   if(!/^[-\w]{43}$/.test(q.source)||(!/^[a-f0-9]{64}$/.test(q.proof||'')&&!/^[a-f0-9]{64}$/.test(q.proofStrong||'')))fail_('DENIED');
   const slot=Math.floor(Date.now()/300000);
   const limit='login:'+q.source+':'+slot, total='login:all:'+slot;
   const current=Number(cache.get(limit)||0), all=Number(cache.get(total)||0);
   if(current>=8||all>=90)fail_('LIMIT');
   cache.put(limit,String(current+1),310);
   cache.put(total,String(all+1),310);
   const user=user_(c,q.actor);
   if(!user||!eq_(user.method==='scrypt-v1'?q.proofStrong:q.proof,user.hash))fail_('DENIED');
   const operational=REAL_ROLES.includes(user.role);
   if(q.surface==='official'&&!operational)fail_('DENIED');
   return out_({ok:true,data:{stamp:stamp_(c,q.actor,user),...(operational?{operational:true}:{}) ,...(user.firstAccess?{firstAccess:true}:{})}});
  }
  if(q.kind==='site-availability'){
   if(q.surface==='official'||!/^[-\w]{43}$/.test(q.source))fail_('DENIED');
   const today=Utilities.formatDate(new Date(),TZ,'yyyy-MM-dd');
   if(q.day<today||day_(q.day)>day_(addDay_(today,30)))fail_('INVALID');
   services_(c,q.services);
   const minute=Math.floor(Date.now()/60000);
   const source='site-availability:'+q.source+':'+minute,total='site-availability:all:'+minute;
   const current=Number(cache.get(source)||0),all=Number(cache.get(total)||0);
   if(current>=10||all>=40)fail_('LIMIT');
   cache.put(source,String(current+1),65);cache.put(total,String(all+1),65);
   // A consulta não ocupa o lock durante a leitura do Google Agenda e nunca escreve reservas.
   lock.releaseLock();lock=null;
   return out_({ok:true,data:searchRealAvailability_(configOperacaoTay_(c),{day:q.day,services:q.services},1,true)});
  }
  if(q.kind==='site-partner-click'){
   return out_({ok:true,data:partnerClick_(c,q.input,cache)});
  }
  if(q.kind==='site-request'){
   if(q.surface!=='official'||PropertiesService.getScriptProperties().getProperty('TAY_PUBLIC_REQUESTS_ENABLED')!=='1'||!/^[-\w]{43}$/.test(q.source))fail_('DENIED');
   return out_({ok:true,data:publicRequest_(c,q.input,cache,q.source)});
  }
  if(q.kind==='intake'){
   if(q.surface==='official'||!c.siteIntake||!/^[-\w]{43}$/.test(q.source))fail_('DENIED');
   const slot=Math.floor(Date.now()/300000);
   const bySource='intake:'+q.source+':'+slot,total='intake:all:'+slot;
   const count=Number(cache.get(bySource)||0),all=Number(cache.get(total)||0);
   if(count>=5||all>=50)fail_('LIMIT');
   cache.put(bySource,String(count+1),310);cache.put(total,String(all+1),310);
   const a=q.input;
   if(!a||typeof a!=='object'||Array.isArray(a))fail_('INVALID');
   const actor='@formulario-teste';
   return out_({ok:true,data:dispatch_(c,{role:'recepcao'},actor,{
    action:'request',op:a.op,customer:a.customer,contactName:a.contactName,phone:a.phone,
    services:a.services,day:a.day,time:a.time
   })});
  }
  if(q.kind==='site-team')return out_({ok:true,data:publishedTeam_(c)});
  if(q.kind==='site-partners')return out_({ok:true,data:editorialPublished_(c,'partner')});
  if(q.kind==='site-blog')return out_({ok:true,data:editorialPublished_(c,'blog',q.slug)});
  if(q.kind==='change-first-code'){
   if(q.surface!=='official'||!/^[a-f0-9]{64}$/.test(q.next||''))fail_('DENIED');
   const user=user_(c,q.actor);
   if(!user||!user.firstAccess||!REAL_ROLES.includes(user.role)||!eq_(q.stamp,stamp_(c,q.actor,user))||eq_(q.next,user.hash))fail_('REVOKED');
   if(q.method!==undefined&&q.method!=='scrypt-v1')fail_('INVALID');
   if(q.method==='scrypt-v1'&&eq_(q.sameProof,user.hash))fail_('INVALID');
   const method=q.method==='scrypt-v1'?'scrypt-v1':'';
   book_(c).getSheetByName('Usuarios').getRange(user.row,5,1,3).setValues([[q.next,'NAO',method]]);
   SpreadsheetApp.flush();
   return out_({ok:true,data:{stamp:stamp_(c,q.actor,{...user,hash:q.next}),operational:true}});
  }
  if(q.kind!=='session')fail_('DENIED');
  const user=user_(c,q.actor);
  if(!user||user.firstAccess||!eq_(q.stamp,stamp_(c,q.actor,user)))fail_('REVOKED');
  const operational=REAL_ROLES.includes(user.role);
  if(q.surface==='official'&&!operational)fail_('REVOKED');
  if(q.input?.action==='site-partner-clicks-report'){
   if(q.surface!=='official'||!partnerClicksEnabled_()||!['gestao','admin-operacao'].includes(user.role))fail_('DENIED');
   return out_({ok:true,operational:true,data:partnerClicksReport_(c,q.input)});
  }
  return out_({ok:true,data:dispatch_(c,{role:user.role,person:user.person},q.actor,q.input),...(operational?{operational:true}:{})});
 }catch(e){
  const code=['DENIED','INVALID','UNAVAILABLE','CONFLICT','PENDING','REVOKED','LIMIT','MEDIA_UNAVAILABLE','NOT_FOUND'].includes(e.message)?e.message:'UNAVAILABLE';
  return out_({ok:false,code});
 }finally{if(lock?.hasLock())lock.releaseLock();}
}
function synthetic_(name){return typeof name==='string'&&name.startsWith('TAY HML | ');}
const USER_HEADER=['Usuário','Perfil','Ativo','Profissional','Verificador'];
// Entrada pública limitada: a mesma fila da Gestão, sem consultar calendários.
function publicRequest_(c,a,cache,source){
 if(!a||typeof a!=='object'||Array.isArray(a)||!UUID.test(a.op||''))fail_('INVALID');
 const settings={...c,operational:true};
 const customer=contact_(a,settings);
 const item={id:a.op,...customer,services:services_(settings,a.services),day:a.day,time:a.time,status:'pendente',source:'site'};
 const fingerprint=Utilities.base64EncodeWebSafe(Utilities.computeHmacSha256Signature(JSON.stringify(item),c.key)).replace(/=+$/,'');
 const slot=Math.floor(Date.now()/300000), per='site-request:'+source+':'+slot, total='site-request:all:'+slot;
 const count=Number(cache.get(per)||0),all=Number(cache.get(total)||0);
 if(count>=8||all>=60)fail_('LIMIT');
 cache.put(per,String(count+1),310);cache.put(total,String(all+1),310);
 // doPost segura o lock até persistir ou confirmar que o mesmo pedido já existe.
 const tab=tab_(settings), prior=snapshot_(tab).ops.get(a.op);
 if(prior){
  if(prior.actor!=='@formulario-site'||prior.fingerprint!==fingerprint||prior.phase!=='done')fail_('CONFLICT');
  return {id:a.op};
 }
 const today=Utilities.formatDate(new Date(),TZ,'yyyy-MM-dd');
 if(day_(a.day)<day_(today)||day_(a.day)>day_(addDay_(today,365)))fail_('INVALID');
 time_(a.time);
 if(a.day===today&&dateTime_(a.day,a.time)<new Date(Date.now()-60000))fail_('INVALID');
 log_(tab,{actor:'@formulario-site',op:a.op,id:a.op,type:'request',phase:'done',fingerprint,item});
 return {id:a.op};
}
function book_(c){
 const s=SpreadsheetApp.openById(c.sheet);
 if(!synthetic_(s.getName()))fail_('UNAVAILABLE');
 return s;
}
function user_(c,login){
 if(typeof login!=='string'||!/^[a-z][a-z0-9._-]{2,44}$/.test(login))return null;
 const tab=book_(c).getSheetByName('Usuarios');
 if(!tab||tab.getLastRow()>501)fail_('UNAVAILABLE');
 const rows=tab.getRange(1,1,Math.max(1,tab.getLastRow()),7).getDisplayValues();
 if(!USER_HEADER.every((x,i)=>rows[0][i]===x))fail_('UNAVAILABLE');
 const matched=rows.map((r,i)=>({r,row:i+1})).slice(1).filter(x=>x.r[0].trim().toLowerCase()===login);
 if(matched.length!==1)return null;
 const [,role,active,person,hash,first,method]=matched[0].r.map(s=>s.trim());
 if(active.toUpperCase()!=='SIM'||!['admin','recepcao','profissional','financeiro',...REAL_ROLES].includes(role)||!/^[a-f0-9]{64}$/.test(hash))return null;
 if(role==='profissional'&&!own_(c.people,person))return null;
 if(method&&method!=='scrypt-v1')return null;
 return {role,person:role==='profissional'?person:'',hash,row:matched[0].row,firstAccess:first==='SIM',method};
}
function stamp_(c,login,user){
 const data=JSON.stringify([login,user.role,user.person,user.hash]);
 return Utilities.base64EncodeWebSafe(Utilities.computeHmacSha256Signature(data,c.key)).replace(/=+$/,'');
}
function tab_(c){
 const s=book_(c);
 const name=c.operational?'Operação da agenda':'Operacoes',marker=c.operational?'tay-agenda-operacao-v1':'tay-hml-v1';
 let tab=s.getSheetByName(name);
 if(!tab&&c.operational){tab=s.insertSheet(name);tab.getRange(1,1).setValue(marker);SpreadsheetApp.flush();}
 if(!tab||tab.getRange('A1').getValue()!==marker)fail_('UNAVAILABLE');
 return tab;
}
function log_(tab,t){
 const last=tab.getLastRow();
 tab.getRange(last+1,1).setValue(JSON.stringify({...t,at:new Date().toISOString()}));
 SpreadsheetApp.flush();
}
function snapshot_(tab){
 const last=tab.getLastRow(),state={records:new Map(),requests:new Map(),ops:new Map(),pending:new Map()};
 if(last<2)return state;
 if(last>10001)fail_('UNAVAILABLE');
 for(const [raw] of tab.getRange(2,1,last-1,1).getValues()){
  if(!raw)continue;
  const x=JSON.parse(raw);
  if(!x.op||!x.id)fail_('UNAVAILABLE');
  state.ops.set(x.op,x);
  if(x.phase==='pending')state.pending.set(x.op,x);
  if(x.phase==='done'){
   state.pending.delete(x.op);
   if(x.type==='parallel'||x.type==='group'){for(const item of x.items)state.records.set(item.id,item);}
   else (x.type==='request'?state.requests:state.records).set(x.id,x.item);
  }
 }
 return state;
}
function person_(c,id){
 if(!own_(c.people,id))fail_('INVALID');
 return c.people[id];
}
function calendar_(c,id){
 if(c.operational){const cal=person_(c,id).cal;if(!cal)fail_('UNAVAILABLE');return cal;}
 const cal=CalendarApp.getCalendarById(person_(c,id).calendar);
 if(!cal||!synthetic_(cal.getName())||cal.getName().startsWith(BLOCK_PREFIX)||cal.getTimeZone()!==TZ)fail_('UNAVAILABLE');
 return cal;
}
function blockCalendar_(c,id){
 const p=person_(c,id);
 if(!p.blockCalendar||Object.entries(c.people).some(([other,x])=>x.calendar===p.blockCalendar||(other!==id&&x.blockCalendar===p.blockCalendar)))fail_('UNAVAILABLE');
 const cal=CalendarApp.getCalendarById(p.blockCalendar);
 if(!cal||cal.getName()!==BLOCK_PREFIX+p.name||cal.getTimeZone()!==TZ)fail_('UNAVAILABLE');
 return cal;
}
function occupied_(c,id,start,end,cal=calendar_(c,id)){
 const toRange=e=>({start:+e.getStartTime(),end:+e.getEndTime()});
 const bookings=cal.getEvents(start,end).filter(e=>!c.operational||e.getTransparency()!==CalendarApp.EventTransparency.TRANSPARENT).map(e=>({...toRange(e),eventId:e.getId()}));
 if(c.operational)return bookings;
 // Read only the period and busy flag from the separate calendar. Never export names, IDs or notes.
 const blocks=blockCalendar_(c,id).getEvents(start,end)
  .filter(e=>e.getTransparency()!==CalendarApp.EventTransparency.TRANSPARENT)
  .map(e=>({...toRange(e),blocked:true}));
 return [...bookings,...blocks];
}
function day_(s){
 if(typeof s!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(s))fail_('INVALID');
 const d=new Date(s+'T00:00:00Z');
 if(!Number.isFinite(+d)||d.toISOString().slice(0,10)!==s)fail_('INVALID');
 return d;
}
function time_(s){if(typeof s!=='string'||!/^([01]\d|2[0-3]):[0-5]\d$/.test(s))fail_('INVALID');const [h,m]=s.split(':').map(Number);return h*60+m;}
function hr_(m){return String(Math.floor(m/60)).padStart(2,'0')+':'+String(m%60).padStart(2,'0');}
function dateTime_(d,t){return new Date(d+'T'+t+':00-04:00');}
function services_(c,ss){
 if(!Array.isArray(ss)||ss.length<1||ss.length>Object.keys(c.services).length||new Set(ss).size!==ss.length||ss.some(s=>typeof s!=='string'||!own_(c.services,s)||!Number.isInteger(c.services[s])||c.services[s]<5||c.services[s]>180))fail_('INVALID');
 return ss;
}
function contact_(a,c){
 const customer=STR(a.customer),phone=STR(a.phone).replace(/\D/g,''),contactName=STR(a.contactName);
 if(c?.operational){
  const validName=x=>x.length>=2&&x.length<=60&&/[\p{L}]/u.test(x)&&!/\p{C}/u.test(x);
  const national=phone.length>=12&&phone.startsWith('55')?phone.slice(2):phone;
  if(!validName(customer)||(contactName&&!validName(contactName))||! /^(?:[1-9][1-9])(?:[2-5]\d{7}|9\d{8})$/.test(national))fail_('INVALID');
  return {customer,phone:'55'+national,...(contactName?{contactName}:{})};
 }
 if(!/^Cliente teste [\p{L}\d -]{1,45}$/u.test(customer)||! /^(?:55)?009\d{8}$/.test(phone))fail_('INVALID');
 if(contactName&&!/^Contato teste [\p{L}\d -]{1,45}$/u.test(contactName))fail_('INVALID');
 return {customer,phone:phone.length===11?'55'+phone:phone,...(contactName?{contactName}:{})};
}
function visible_(p,a){
 if(p.role==='financeiro')return {person:a.person,day:a.day,services:a.services,status:a.status};
 if(p.role==='profissional'){const {phone,contactName,requestId,eventId,...own}=a;return own;}
 const {eventId,...a2}=a;return a2;
}
function duration_(c,a){
 if(c.operational){if(!Number.isInteger(a.duration)||a.duration<5||a.duration>240)fail_('INVALID');return a.duration;}
 const n=services_(c,a.services).reduce((total,s)=>total+c.services[s],0);
 if(n>240)fail_('INVALID');
 return n;
}
function ranges_(c,person,day){
 const w=day_(day).getUTCDay(), info=person_(c,person);
 return (info.hours?.[w]||[]).map(([from,to])=>[time_(from),time_(to)]);
}
function openTimes_(c,person,day,duration,cal,except,known){
 const lim=new Date(Date.now()+91*86400000);
 if(day_(day)>lim)fail_('INVALID');
 const rs=ranges_(c,person,day),start=dateTime_(day,'00:00'),end=new Date(+start+86400000);
 const events=(known||occupied_(c,person,start,end,cal)).filter(e=>!except||e.blocked||e.eventId!==except);
 const now=Date.now(),list=[];
 for(const [from,to] of rs) for(let m=from;m+duration<=to&&m+duration<1440;m+=15){
  const d=+dateTime_(day,hr_(m));
  if(d>now&&!events.some(e=>e.start<d+duration*60000&&e.end>d))list.push(hr_(m));
 }
 return [...new Set(list)].sort();
}
function addDay_(day,n){const d=day_(day);d.setUTCDate(d.getUTCDate()+n);return d.toISOString().slice(0,10);}
function eligible_(p,services){return !Array.isArray(p.services)||services.every(s=>p.services.includes(s));}
function searchAvailability_(c,a){
 const first=day_(a.day),end=new Date(Date.now()+91*86400000);
 if(first>end)fail_('INVALID');
 const days=Array.from({length:7},(_,i)=>addDay_(a.day,i)).filter(d=>day_(d)<=end);
 if(!days.length)fail_('INVALID');
 const ss=services_(c,a.services),groups=ss.length===1?[ss]:[ss,...ss.map(s=>[s])];
 const calendars=Object.entries(c.people).slice(0,20).map(([person,conf])=>{
  const cal=calendar_(c,person), events=occupied_(c,person,dateTime_(days[0],'00:00'),dateTime_(addDay_(days.at(-1),1),'00:00'),cal);
  return {person,conf,cal,events};
 });
 return days.map(day=>({day,slots:calendars.flatMap(({person,conf,cal,events})=>groups.flatMap(services=>{
  const duration=services.reduce((n,x)=>n+c.services[x],0);
  if(duration>240||!eligible_(conf,services))return [];
  return [{person,services,duration,times:openTimes_(c,person,day,duration,cal,null,events)}];
 }))}));
}
function paralelo_(a,b){
 const ss=[...a.services,...b.services];
 return a.time===b.time&&a.person!==b.person&&a.services.length===1&&b.services.length===1&&ss.includes('Manicure')&&ss.includes('Pedicure');
}
function overlapPedido_(c,state,a,id){
 if(!a.requestId)return;
 const t=time_(a.time), end=t+duration_(c,a);
 for(const b of state.records.values()){
  if(b.id===id||b.requestId!==a.requestId||b.day!==a.day||['cancelado','falta'].includes(b.status))continue;
  const bt=time_(b.time);
  if(t<bt+duration_(c,b)&&bt<end&&!paralelo_(a,b))fail_('CONFLICT');
 }
}
function proposed_(c,state,id,a){
 const old=state.requests.get(id);
 if(!old||old.status==='encerrado'||!a.option||!Array.isArray(a.option.parts)||!a.option.parts.length||a.option.parts.length>(c.operational?11:3))fail_('INVALID');
 const day=a.option.day;day_(day);
 const booked=new Set([...state.records.values()].filter(x=>x.requestId===id&&!['cancelado','falta'].includes(x.status)).flatMap(x=>x.services));
 const seen=new Set();let end=null;
 const parallel=a.option.parts.length===2&&a.option.parts.every(p=>p&&Array.isArray(p.services))&&paralelo_(...a.option.parts);
 const parts=a.option.parts.map(x=>{
  const person=x.person,time=x.time,start=time_(time),services=services_(c,x.services),duration=duration_(c,{services,duration:x.duration});
  if(c.operational)assertSmartBooking_(c,person,day,time,services,duration);
  if((end!==null&&(start<end||start-end>30)&&!parallel)||services.some(s=>!old.services.includes(s)||booked.has(s)||seen.has(s)))fail_('CONFLICT');
  if(!eligible_(person_(c,person),services)||!openTimes_(c,person,day,duration,calendar_(c,person)).includes(time))fail_('CONFLICT');
  overlapPedido_(c,state,{person,time,services,day,requestId:id,duration},null);
  end=start+duration;services.forEach(s=>seen.add(s));return {person,time,services,duration};
 });
 return {...old,proposal:{day,parts}};
}
function dayOccupancy_(c,p,day,rows){
 const start=+dateTime_(day,'00:00'),end=start+86400000;
 const people=Object.keys(c.people).filter(id=>p.role!=='profissional'||id===p.person);
 const blockConflicts=new Set();
 const lanes=people.slice(0,20).map(id=>{
  try{
   const work=ranges_(c,id,day);
   const occupied=occupied_(c,id,new Date(start),new Date(end));
   const blocks=occupied.filter(e=>e.blocked);
   if(blocks.length)for(const row of rows.filter(x=>x.person===id&&['confirmado','chegou','em_atendimento'].includes(x.status))){
    const begin=+dateTime_(row.day,row.time),finish=begin+duration_(c,row)*60000;
    if(blocks.some(e=>e.start<finish&&e.end>begin))blockConflicts.add(row.id);
   }
   const busy=occupied.map(e=>[
    Math.max(0,Math.floor((e.start-start)/60000)),Math.min(1440,Math.ceil((e.end-start)/60000))
   ]).filter(([a,b])=>a<b);
   return {id,work,busy};
  }catch{return {id,unknown:true};}
 });
 return {lanes,blockConflicts};
}
function dispatch_(c,p,actor,a){
 if(!a||typeof a!=='object'||Array.isArray(a))fail_('INVALID');
 const roleReal=REAL_ROLES.includes(p.role);
 const onlyEditorial=new Set(['site-team-list','site-team-save','site-team-photo-preview','site-partner-list','site-partner-save','site-partner-photo-preview','site-blog-list','site-blog-save','site-blog-photo-preview']);
 if(roleReal){
  p={role:'admin'};
  if(!onlyEditorial.has(a.action))c=configOperacaoTay_(c);
 }
 if(a.action==='real-day'){
  if(!roleReal)fail_('DENIED');
  return consultaRealTay_(c,a);
 }
 const reception=['admin','recepcao'].includes(p.role);
 if(['site-team-list','site-team-save','site-team-photo-preview'].includes(a.action))return teamAdmin_(c,p,actor,a);
 if(['site-partner-list','site-partner-save','site-partner-photo-preview'].includes(a.action))return editorialAdmin_(c,p,actor,'partner',a);
 if(['site-blog-list','site-blog-save','site-blog-photo-preview'].includes(a.action))return editorialAdmin_(c,p,actor,'blog',a);
 if(['agenda-rules-list','agenda-rules-save'].includes(a.action)){
  if(!c.operational)fail_('DENIED');
  return a.action==='agenda-rules-list'?agendaRulesList_(c):saveAgendaRule_(c,actor,a);
 }
 if(c.operational&&a.action==='availability-search')return searchRealAvailability_(c,a);
 if(a.action==='profile')return {role:p.role,...(c.operational?{operational:true,smartBooking:true,multiBooking:true}:{}),services:Object.keys(c.services),people:Object.entries(c.people).filter(([id])=>reception||p.role==='financeiro'||id===p.person).map(([id,r])=>({id,name:r.name}))};
 const tab=tab_(c), state=snapshot_(tab);
 if(a.action==='day'){
  day_(a.day);
  const rows=[...state.records.values()].filter(x=>x.day===a.day&&(p.role!=='profissional'||x.person===p.person)&&(p.role!=='financeiro'||x.status==='concluido'));
  let divergence=false;
  if(p.role!=='financeiro'){
   const calendars=new Map();
   for(const x of rows.filter(x=>x.status==='confirmado')){
    if(!calendars.has(x.person))calendars.set(x.person,calendar_(c,x.person));
    const ev=calendars.get(x.person).getEventById(x.eventId);
    if(!ev||ev.getTag('tayHmlId')!==x.id||+ev.getStartTime()!==+dateTime_(x.day,x.time)||+ev.getEndTime()!==+dateTime_(x.day,x.time)+duration_(c,x)*60000){divergence=true;break;}
   }
  }
  const {lanes,blockConflicts}=p.role==='financeiro'?{lanes:[],blockConflicts:new Set()}:dayOccupancy_(c,p,a.day,rows);
  return {rows:rows.map(x=>({...visible_(p,x),...(blockConflicts.has(x.id)?{blockConflict:true}:{})})),pending:reception&&state.pending.size>0,divergence,lanes};
 }
 if(a.action==='report'){
  if(!reception&&p.role!=='financeiro')fail_('DENIED');
  const first=day_(a.from),last=day_(a.to);
  if(last<first||+last-+first>366*86400000)fail_('INVALID');
  const counts={};
  for(const x of state.records.values())if(x.status==='concluido'&&x.day>=a.from&&x.day<=a.to)for(const s of x.services){
   const key=JSON.stringify([x.person,s]);counts[key]=(counts[key]||0)+1;
  }
  return Object.entries(counts).map(([key,total])=>({person:JSON.parse(key)[0],service:JSON.parse(key)[1],total}));
 }
 if(!reception)fail_('DENIED');
 if(a.action==='queue')return [...state.requests.values()].map(r=>{
  const reserved=new Set([...state.records.values()].filter(x=>x.requestId===r.id&&!['cancelado','falta'].includes(x.status)).flatMap(x=>x.services));
  return {...r,remaining:r.services.filter(s=>!reserved.has(s))};
 });
 if(a.action==='availability-search'){if(state.pending.size)fail_('PENDING');return searchAvailability_(c,a);}
 if(a.action==='availability'){
  if(state.pending.size)fail_('PENDING');
  const old=state.records.get(a.id), except=old?.person===a.person?old?.eventId:null;
  if(!eligible_(person_(c,a.person),services_(c,a.services)))return [];
  return openTimes_(c,a.person,a.day,duration_(c,old||a),calendar_(c,a.person),except);
 }
 if(!UUID.test(a.op||''))fail_('INVALID');
 const oldOp=state.ops.get(a.op);
 if(oldOp){
  if(oldOp.actor!==actor)fail_('DENIED');
  if(oldOp.phase!=='done')fail_('PENDING');
  return {id:oldOp.id};
 }
 if(state.pending.size)fail_('PENDING');
 const id=['new','request','parallel','group'].includes(a.action)?a.op:STR(a.id);
 if(!UUID.test(id))fail_('INVALID');
 if(a.action==='group'){if(!c.operational)fail_('DENIED');return bookGroupTay_(c,tab,state,actor,a,id);}
 if(a.action==='parallel'){
  if(c.operational&&a.staffChecked!==true)fail_('INVALID');
  const requestId=c.operational?STR(a.requestId)||null:null;
  const request=requestId?state.requests.get(requestId):null;
  if(requestId&&(!request||request.status==='encerrado'))fail_('INVALID');
  const client=request||contact_(a,c);
  day_(a.day);
  if(!Array.isArray(a.parts)||a.parts.length!==2||a.parts.some(x=>!x||!Array.isArray(x.services))||!paralelo_(...a.parts))fail_('INVALID');
  if(c.operational){
   const selected=services_(c,a.services);
   if(selected.length!==2||!a.parts.flatMap(x=>x.services).every(s=>selected.includes(s)))fail_('INVALID');
  }
  if(!c.operational&&person_(c,a.parts[0].person).calendar===person_(c,a.parts[1].person).calendar)fail_('INVALID');
  if(request){
   const booked=new Set([...state.records.values()].filter(x=>x.requestId===requestId&&!['cancelado','falta'].includes(x.status)).flatMap(x=>x.services));
   if(a.parts.some(x=>x.services.some(s=>!request.services.includes(s)||booked.has(s))))fail_('CONFLICT');
  }
  const items=a.parts.map((x,i)=>{
   const services=services_(c,x.services),duration=duration_(c,{services,duration:x.duration});
   if(c.operational&&a.ruleChecked===true)assertSmartBooking_(c,x.person,a.day,x.time,services,duration);
   if(request)overlapPedido_(c,state,{person:x.person,time:x.time,services,day:a.day,requestId,duration},null);
   const cal=calendar_(c,x.person);
   if(!eligible_(person_(c,x.person),services)||!openTimes_(c,x.person,a.day,duration,cal).includes(x.time))fail_('CONFLICT');
   const item={id:i===0?id:Utilities.getUuid(),groupId:id,requestId,customer:client.customer,phone:client.phone,...(client.contactName?{contactName:client.contactName}:{}),...(c.operational?{duration}:{}),person:x.person,services,day:a.day,time:x.time,status:'confirmado',rev:1};
   const start=dateTime_(a.day,x.time),end=new Date(+start+duration*60000);
   return {cal,item,start,end};
  });
  // Validate both availability windows before either calendar is touched.
  const journal={actor,op:a.op,id,action:'parallel',type:'parallel',items:items.map(x=>x.item)};
  log_(tab,{...journal,phase:'pending'});
  const created=[];
  try{
   for(const {cal,item,start,end} of items){
    const event=cal.createEvent(c.operational?'Atendimento TAY':BOOKING_TITLE,start,end);
    created.push(event);
    event.setTag('tayHmlId',item.id);item.eventId=event.getId();
   }
  }catch{
   for(const event of created){try{event.deleteEvent();}catch{}}
   // A remote failure may have happened after a write. The pending log blocks confirmation until checked.
   fail_('PENDING');
  }
  log_(tab,{...journal,phase:'done'});
  return {id};
 }
 if(a.action==='request'){
  const item={id,...contact_(a,c),services:services_(c,a.services),status:'pendente',...(actor==='@formulario-teste'?{source:'site'}:{})};
  if(a.day){day_(a.day);item.day=a.day;}if(a.time){time_(a.time);item.time=a.time;}
  if(c.operational&&(!Array.isArray(a.people)||!a.people.length||a.people.length>item.services.length))fail_('INVALID');
  if(a.people!==undefined){if(!Array.isArray(a.people)||a.people.length>12||new Set(a.people).size!==a.people.length)fail_('INVALID');for(const id of a.people)person_(c,id);item.people=a.people;}
  log_(tab,{actor,op:a.op,id,type:'request',phase:'done',item});return {id};
 }
 if(a.action==='proposal'){
  const item=proposed_(c,state,id,a);
  log_(tab,{actor,op:a.op,id,type:'request',phase:'done',item});return {id};
 }
 if(a.action==='queue-status'){
  const prior=state.requests.get(id);
  if(!prior||!['pendente','aguardando','encerrado'].includes(a.status))fail_('INVALID');
  log_(tab,{actor,op:a.op,id,type:'request',phase:'done',item:{...prior,status:a.status}});return {id};
 }
 const old=state.records.get(id);
 if(a.action==='status'){
  if(!old||a.rev!==old.rev||!MOVE[old.status]?.includes(a.status))fail_('CONFLICT');
  const now=Utilities.formatDate(new Date(),TZ,'yyyy-MM-dd');
  if(a.status!=='cancelado'&&old.day>now)fail_('INVALID');
  if(a.status==='falta'&&dateTime_(old.day,old.time)>new Date())fail_('INVALID');
  const item={...old,status:a.status,rev:old.rev+1};
  if(a.status==='cancelado'){
   const ev=calendar_(c,old.person).getEventById(old.eventId);
   if(!ev||ev.getTag('tayHmlId')!==id||+ev.getStartTime()!==+dateTime_(old.day,old.time)||c.operational&&+ev.getEndTime()!==+dateTime_(old.day,old.time)+duration_(c,old)*60000)fail_('CONFLICT');
   log_(tab,{actor,op:a.op,id,action:'cancelado',phase:'pending',type:'appointment',item});ev.deleteEvent();
  }
  log_(tab,{actor,op:a.op,id,phase:'done',type:'appointment',item});return {id};
 }
 if(!['new','move'].includes(a.action))fail_('INVALID');
 if(a.action==='move'&&(!old||old.status!=='confirmado'||a.rev!==old.rev||old.person!==a.person))fail_('CONFLICT');
 const requestId=old?.requestId||STR(a.requestId)||null;
 const request=requestId?state.requests.get(requestId):null;
 if(requestId&&(!request||request.status==='encerrado'&&!old))fail_('INVALID');
 const ss=old?.services||services_(c,a.services);
 if(request&&!old){
  const booked=new Set([...state.records.values()].filter(x=>x.requestId===requestId&&!['cancelado','falta'].includes(x.status)).flatMap(x=>x.services));
  if(ss.some(s=>!request.services.includes(s)||booked.has(s)))fail_('CONFLICT');
 }
 const client=old||request||contact_(a,c);
 if(c.operational&&a.staffChecked!==true)fail_('INVALID');
 if(c.operational&&a.ruleChecked===true)assertSmartBooking_(c,a.person,a.day,a.time,ss,old?.duration??a.duration);
 const cal=calendar_(c,a.person), duration=duration_(c,{services:ss,duration:old?.duration??a.duration});
 const suggested=openTimes_(c,a.person,a.day,duration,cal,old?.eventId);
 if(!eligible_(person_(c,a.person),ss)||!suggested.includes(a.time))fail_('CONFLICT');
 overlapPedido_(c,state,{person:a.person,time:a.time,services:ss,day:a.day,requestId,duration},id);
 if(c.operational&&old?.groupId){
  const lo=time_(a.time),hi=lo+duration;
  for(const part of state.records.values())if(part.id!==id&&part.groupId===old.groupId&&part.day===a.day&&!['cancelado','falta'].includes(part.status)){
   const start=time_(part.time);
   if(lo<start+duration_(c,part)&&start<hi&&!paralelo_({person:a.person,time:a.time,services:ss},part))fail_('CONFLICT');
  }
 }
 const start=dateTime_(a.day,a.time),end=new Date(+start+duration*60000);
 const ev=old?cal.getEventById(old.eventId):null;
 if(old&&(!ev||ev.getTag('tayHmlId')!==id||+ev.getStartTime()!==+dateTime_(old.day,old.time)))fail_('CONFLICT');
 const item={id,requestId,...(old?.groupId?{groupId:old.groupId,groupMode:old.groupMode}:{}),customer:client.customer,phone:client.phone,...(client.contactName?{contactName:client.contactName}:{}),person:a.person,services:ss,...(c.operational?{duration}:{}),day:a.day,time:a.time,status:'confirmado',rev:(old?.rev||0)+1};
 log_(tab,{actor,op:a.op,id,phase:'pending',action:a.action,type:'appointment',item});
 if(ev){ev.setTime(start,end);item.eventId=ev.getId();}
 else {const n=cal.createEvent(c.operational?'Atendimento TAY':BOOKING_TITLE,start,end);n.setTag('tayHmlId',id);item.eventId=n.getId();}
 log_(tab,{actor,op:a.op,id,phase:'done',type:'appointment',item});
 return {id};
}


// Site editorial: no calendar writes or operational relationships.
const TEAM_SHEET='Equipe do site';
const TEAM_MARKER='tay-hml-equipe-v1';
const TEAM_CACHE='site-team:v2';
const TEAM_PHOTO_COL=9;
const TEAM_HEADER=['ID','Nome','Serviços','Instagram','Publicado','Revisão','Alterado em','Alterado por'];
function teamTab_(c,create){
 tab_(c); // Confirm both the test workbook prefix and the existing environment marker.
 const s=book_(c);
 let tab=s.getSheetByName(TEAM_SHEET);
 if(!tab&&create){
  tab=s.insertSheet(TEAM_SHEET);
  tab.getRange('A1').setValue(TEAM_MARKER);
  tab.getRange(2,1,1,TEAM_HEADER.length).setValues([TEAM_HEADER]);
  tab.setFrozenRows(2);
  tab.getRange('D:D').setNumberFormat('@');
 }
 if(tab){
  const header=tab.getRange(2,1,1,TEAM_HEADER.length).getValues()[0];
  if(tab.getRange('A1').getValue()!==TEAM_MARKER||tab.getLastRow()>102||!TEAM_HEADER.every((x,i)=>header[i]===x))fail_('UNAVAILABLE');
 }
 return tab;
}
function teamName_(value){
 const name=STR(value).normalize('NFC').replace(/ +/g,' ');
 if(!/^[\p{L}\p{M}][\p{L}\p{M} .’'\-]{1,79}$/u.test(name))fail_('INVALID');
 return name;
}
function teamInstagram_(value){
 const handle=STR(value).replace(/^@/,'').toLowerCase();
 if(handle&&(!/^[a-z0-9_][a-z0-9._]{0,29}$/.test(handle)||handle.endsWith('.')||handle.includes('..')))fail_('INVALID');
 return handle;
}
function teamRows_(c,tab){
 if(!tab||tab.getLastRow()<3)return [];
 return tab.getRange(3,1,tab.getLastRow()-2,TEAM_PHOTO_COL).getValues().map(([id,name,data,instagram,published,rev,_at,_actor,photoFile],i)=>{
  if(!UUID.test(id)||!Number.isInteger(rev)||rev<1||typeof published!=='boolean')fail_('UNAVAILABLE');
  const services=JSON.parse(data);
  if(!Array.isArray(services))fail_('UNAVAILABLE');
  return {id,name:teamName_(name),services:services.filter(s=>typeof s==='string'&&own_(c.services,s)),instagram:teamInstagram_(instagram),published,rev,photoFile:STR(photoFile),row:i+3};
 });
}
function publishedTeam_(c){
 const cache=CacheService.getScriptCache();
 const prev=cache.get(TEAM_CACHE);
 if(prev)return JSON.parse(prev);
 const result=teamRows_(c,teamTab_(c,false)).filter(x=>x.published&&x.services.length).map(({id,name,services,instagram,photoFile,rev})=>({name,services,instagram,...(photoFile&&teamPhotosEnabled_()?{photo:{id,rev}}:{})}));
 cache.put(TEAM_CACHE,JSON.stringify(result),45);
 return result;
}
function teamAdmin_(c,p,actor,a){
 if(p.role!=='admin')fail_('DENIED');
 const compact=({row,photoFile,...item})=>({...item,hasPhoto:Boolean(photoFile)});
 if(a.action==='site-team-list')return {services:Object.keys(c.services),photosEnabled:teamPhotosEnabled_(),rows:teamRows_(c,teamTab_(c,false)).map(compact)};
 if(a.action==='site-team-photo-preview'){
  if(!UUID.test(a.id))fail_('INVALID');
  const row=teamRows_(c,teamTab_(c,false)).find(x=>x.id===a.id);
  return row?.photoFile&&teamPhotosEnabled_()?{jpeg:teamPhotoRead_(row)}:{jpeg:null};
 }
 const name=teamName_(a.name), services=services_(c,a.services), instagram=teamInstagram_(a.instagram);
 if(typeof a.published!=='boolean')fail_('INVALID');
 const update=a.id!==undefined;
 if(update&&(!UUID.test(a.id)||!Number.isInteger(a.rev)))fail_('INVALID');
 const tab=teamTab_(c,true),rows=teamRows_(c,tab),stored=rows.find(x=>x.id===a.id);
 if(update&&(!stored||stored.rev!==a.rev))fail_('CONFLICT');
 if(!update&&rows.length>=100)fail_('LIMIT');
 const folded=value=>value.normalize('NFD').replace(/\p{M}/gu,'').toLowerCase();
 if(rows.some(x=>x.id!==a.id&&folded(x.name)===folded(name)))fail_('CONFLICT');
 const next={id:stored?.id||Utilities.getUuid(),name,services,instagram,published:a.published,rev:(stored?.rev||0)+1};
 const wantsPhoto=own_(a,'photo');
 let photoFile=stored?.photoFile||'';
 if(wantsPhoto){
  if(!teamPhotosEnabled_())fail_('MEDIA_UNAVAILABLE');
  if(a.photo!==null&&typeof a.photo!=='string')fail_('INVALID');
  photoFile=a.photo===null?'':teamPhotoWrite_(next,a.photo);
 }
 const header=tab.getRange(2,TEAM_PHOTO_COL);
 if(header.getValue()&&header.getValue()!=='Foto (arquivo privado)')fail_('UNAVAILABLE');
 if(!header.getValue())header.setValue('Foto (arquivo privado)');
 tab.getRange(stored?.row||tab.getLastRow()+1,1,1,TEAM_PHOTO_COL)
  .setValues([[next.id,name,JSON.stringify(services),instagram,next.published,next.rev,new Date().toISOString(),actor,photoFile]]);
 SpreadsheetApp.flush();
 CacheService.getScriptCache().remove(TEAM_CACHE);
 return {...next,hasPhoto:Boolean(photoFile)};
}


const TEAM_DRIVE_MARKER='tay-hml-team-photos-v1';
const TEAM_DRIVE_PROP='TAY_HML_TEAM_PHOTOS_FOLDER';
const TEAM_JPEG_LIMIT=210*1024;
const TEAM_DRIVE_ID=/^[a-zA-Z0-9_-]{12,100}$/;
function teamPhotosEnabled_(){return TEAM_DRIVE_ID.test(PropertiesService.getScriptProperties().getProperty(TEAM_DRIVE_PROP)||'');}
function teamPhotoFolderId_(){
 const id=PropertiesService.getScriptProperties().getProperty(TEAM_DRIVE_PROP)||'';
 if(!TEAM_DRIVE_ID.test(id))fail_('MEDIA_UNAVAILABLE');
 return id;
}
// Run in the project editor as the authorised TAY user, once, on synthetic data.
function ativarFotosEquipeTayHml(){
 const c=config_();
 tab_(c);
 const lock=LockService.getScriptLock();
 lock.waitLock(5000);
 try{
  const props=PropertiesService.getScriptProperties();
  if(teamPhotosEnabled_()){
   const stored=Drive.Files.get(teamPhotoFolderId_(),{fields:'mimeType,trashed,appProperties,shared'});
   if(stored.trashed||stored.shared||stored.mimeType!=='application/vnd.google-apps.folder'||stored.appProperties?.purpose!==TEAM_DRIVE_MARKER)fail_('MEDIA_UNAVAILABLE');
  }else{
   const folder=Drive.Files.create({name:'TAY HML | Fotos da equipe',mimeType:'application/vnd.google-apps.folder',appProperties:{purpose:TEAM_DRIVE_MARKER}});
   if(!TEAM_DRIVE_ID.test(folder.id))fail_('MEDIA_UNAVAILABLE');
   props.setProperty(TEAM_DRIVE_PROP,folder.id);
  }
  console.log('Pasta privada de fotos da equipe de homologação pronta.');
 }finally{lock.releaseLock();}
}
function teamJpeg_(b64){
 if(typeof b64!=='string'||b64.length>Math.ceil(TEAM_JPEG_LIMIT/3)*4||!/^\/9j\/[A-Za-z0-9+/]*={0,2}$/.test(b64)||b64.length%4)fail_('INVALID');
 const bytes=Utilities.base64Decode(b64);
 const at=i=>bytes[i]&255;
 if(bytes.length<64||bytes.length>TEAM_JPEG_LIMIT||at(0)!==255||at(1)!==216||at(bytes.length-2)!==255||at(bytes.length-1)!==217)fail_('INVALID');
 let offset=2, validSize=false;
 while(offset+4<bytes.length&&at(offset)===255){
  while(offset<bytes.length&&at(offset)===255)offset++;
  if(offset+2>=bytes.length)break;
  const marker=at(offset++),size=(at(offset)<<8)|at(offset+1);
  if(marker===218||size<2||offset+size>bytes.length)break;
  if([192,193,194].includes(marker)&&size>=8){
   const height=(at(offset+3)<<8)|at(offset+4),width=(at(offset+5)<<8)|at(offset+6);
   validSize=at(offset+2)===8&&width>=150&&height>=150&&width<=1280&&height<=1280&&width*height<=1200000;
   break;
  }
  offset+=size;
 }
 if(!validSize)fail_('INVALID');
 return bytes;
}
function teamPhotoWrite_(row,value){
 const bytes=teamJpeg_(value);
 const folder=teamPhotoFolderId_();
 const info=Drive.Files.get(folder,{fields:'mimeType,trashed,appProperties,shared'});
 if(info.trashed||info.shared||info.mimeType!=='application/vnd.google-apps.folder'||info.appProperties?.purpose!==TEAM_DRIVE_MARKER)fail_('MEDIA_UNAVAILABLE');
 const name=row.id+'-'+row.rev+'.jpg';
 const image=Drive.Files.create({name,mimeType:'image/jpeg',parents:[folder],appProperties:{purpose:TEAM_DRIVE_MARKER,profile:row.id}},Utilities.newBlob(bytes,'image/jpeg',name),{fields:'id'});
 if(!TEAM_DRIVE_ID.test(image.id))fail_('MEDIA_UNAVAILABLE');
 return image.id;
}
function teamPhotoRead_(row){
 const folder=teamPhotoFolderId_();
 if(!TEAM_DRIVE_ID.test(row.photoFile))fail_('NOT_FOUND');
 const image=Drive.Files.get(row.photoFile,{fields:'mimeType,trashed,parents,size,appProperties,shared'});
 if(image.trashed||image.shared||image.mimeType!=='image/jpeg'||!image.parents?.includes(folder)||image.appProperties?.purpose!==TEAM_DRIVE_MARKER||image.appProperties?.profile!==row.id||!(Number(image.size)>0&&Number(image.size)<=TEAM_JPEG_LIMIT))fail_('NOT_FOUND');
 const url='https://www.googleapis.com/drive/v3/files/'+encodeURIComponent(row.photoFile)+'?alt=media';
 const res=UrlFetchApp.fetch(url,{headers:{Authorization:'Bearer '+ScriptApp.getOAuthToken()},followRedirects:false,muteHttpExceptions:true});
 if(res.getResponseCode()!==200)fail_('MEDIA_UNAVAILABLE');
 const bytes=res.getBlob().getBytes();
 const b64=Utilities.base64Encode(bytes);
 teamJpeg_(b64);
 return b64;
}
function teamPhotoPublic_(c,q){
 if(!teamPhotosEnabled_()||!UUID.test(q.id)||!Number.isInteger(q.rev))fail_('NOT_FOUND');
 const row=teamRows_(c,teamTab_(c,false)).find(x=>x.id===q.id&&x.rev===q.rev&&x.published&&x.services.length&&x.photoFile);
 if(!row)fail_('NOT_FOUND');
 return {jpeg:teamPhotoRead_(row)};
}

// Publishing records are separate from service eligibility, access and calendars.
const EDITORIAL_DATA={
 partner:{tab:'Parceiros do site',marker:'tay-hml-partners-v1',folder:'TAY HML | Fotos dos parceiros',prop:'TAY_HML_PARTNER_PHOTOS_FOLDER'},
 blog:{tab:'Blog do site',marker:'tay-hml-blog-v1',folder:'TAY HML | Imagens do blog',prop:'TAY_HML_BLOG_PHOTOS_FOLDER'}
};
const EDITORIAL_HEADERS=['ID','Conteúdo JSON','Publicado','Revisão','Alterado em','Alterado por','Publicado em','Imagem principal privada','Imagem do artigo privada'];
const EDITORIAL_LIMIT=200;
const ARTICLE_SLUG=/^[a-z0-9]+(?:-[a-z0-9]+)*$/;
function editorialText_(v,max,{required=false,multiline=false}={}){
 if(typeof v!=='string'){if(!required&&(v===undefined||v===null))return '';fail_('INVALID');}
 let result=v.normalize('NFC').replace(/\r\n?/g,'\n').replace(/\t/g,' ').trim();
 if(multiline)result=result.replace(/[ ]+\n/g,'\n');
 else result=result.replace(/\s+/gu,' ');
 if((required&&!result)||result.length>max||/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(result))fail_('INVALID');
 return result;
}
function editorialSlug_(v){
 if(typeof v!=='string'||v.length>70||!ARTICLE_SLUG.test(v))fail_('INVALID');
 return v;
}
function partnerPhone_(v){
 if(typeof v!=='string'||!/^[+()0-9 .-]{10,24}$/.test(v))fail_('INVALID');
 let d=v.replace(/\D/g,'');
 if(d.length>=12&&d.startsWith('55'))d=d.slice(2);
 if(!/^[1-9][0-9][2-9]\d{7,8}$/.test(d))fail_('INVALID');
 return d;
}
function editorialTab_(c,kind,create){
 tab_(c);
 const spec=EDITORIAL_DATA[kind], book=book_(c);
 let tab=book.getSheetByName(spec.tab);
 if(!tab&&create){
  tab=book.insertSheet(spec.tab);
  tab.getRange('A1').setValue(spec.marker);
  tab.getRange(2,1,1,EDITORIAL_HEADERS.length).setValues([EDITORIAL_HEADERS]);
  tab.setFrozenRows(2);
 }
 if(tab){
  const values=tab.getRange(2,1,1,EDITORIAL_HEADERS.length).getValues()[0];
  if(tab.getRange('A1').getValue()!==spec.marker||tab.getLastRow()>EDITORIAL_LIMIT+2||!EDITORIAL_HEADERS.every((label,i)=>label===values[i]))fail_('UNAVAILABLE');
 }
 return tab;
}
function editorialRows_(tab){
 if(!tab||tab.getLastRow()<3)return [];
 return tab.getRange(3,1,tab.getLastRow()-2,EDITORIAL_HEADERS.length).getValues().map(([id,encoded,published,rev,_at,_actor,publishedAt,coverFile,bodyFile],i)=>{
  if(!UUID.test(id)||!Number.isInteger(rev)||rev<1||typeof published!=='boolean')fail_('UNAVAILABLE');
  const data=JSON.parse(encoded);
  if(!data||typeof data!=='object'||Array.isArray(data))fail_('UNAVAILABLE');
  return {id,data,published,rev,publishedAt:STR(publishedAt),coverFile:STR(coverFile),bodyFile:STR(bodyFile),sheetRow:i+3};
 });
}
function editorialCompact_(row){
 return {...row.data,id:row.id,rev:row.rev,published:row.published,publishedAt:row.publishedAt,hasPhoto:Boolean(row.coverFile),hasBodyPhoto:Boolean(row.bodyFile)};
}
function editorialPublished_(c,kind,slug){
 if(kind==='blog'&&slug!==undefined)editorialSlug_(slug);
 const rows=editorialRows_(editorialTab_(c,kind,false)).filter(x=>x.published);
 if(kind==='blog')rows.sort((a,b)=>b.publishedAt.localeCompare(a.publishedAt));
 const ready=editorialMediaEnabled_(kind),compact=row=>{
  const ref=ready?{id:row.id,rev:row.rev}:null;
  const {body,...summary}=row.data;
  return {...summary,...(kind==='partner'?{id:row.id}:{}),...(slug!==undefined?{body}:{}),publishedAt:row.publishedAt,
   ...(ref&&row.coverFile?{photo:ref}:{}),
   ...(ref&&row.bodyFile&&slug!==undefined?{bodyPhoto:ref}:{})};
 };
 if(kind==='blog'&&slug!==undefined){
  const row=rows.find(x=>x.data.slug===slug);
  if(!row)fail_('NOT_FOUND');
  return compact(row);
 }
 return rows.map(compact);
}
function editorialAdmin_(c,p,actor,kind,a){
 if(p.role!=='admin')fail_('DENIED');
 const prefix='site-'+kind+'-';
 if(a.action===prefix+'list')return {rows:editorialRows_(editorialTab_(c,kind,false)).map(editorialCompact_),photosEnabled:editorialMediaEnabled_(kind)};
 if(a.action===prefix+'photo-preview'){
  const slot=a.slot??'cover';
  if(!UUID.test(a.id)||kind==='partner'&&slot!=='cover'||!['cover','body'].includes(slot))fail_('INVALID');
  const row=editorialRows_(editorialTab_(c,kind,false)).find(x=>x.id===a.id);
  if(!row||!editorialMediaEnabled_(kind)||!editorialFile_(row,slot))return {jpeg:null};
  return {jpeg:editorialPhotoRead_(kind,row,slot)};
 }
 const blog=kind==='blog';
 if(a.action!==prefix+'save'||typeof a.published!=='boolean'||(!blog&&own_(a,'bodyPhoto')))fail_('INVALID');
 const update=a.id!==undefined;
 if(update&&(!UUID.test(a.id)||!Number.isInteger(a.rev)))fail_('INVALID');
 const data=blog?{
  title:editorialText_(a.title,120,{required:true}),slug:editorialSlug_(a.slug),
  excerpt:editorialText_(a.excerpt,280,{required:a.published}),
  body:editorialText_(a.body,16000,{required:a.published,multiline:true}),
  alt:editorialText_(a.alt,180),bodyAlt:editorialText_(a.bodyAlt,180)
 }:{
  name:teamName_(a.name),specialty:editorialText_(a.specialty,100,{required:true}),
  bio:editorialText_(a.bio,400,{required:true,multiline:true}),phone:partnerPhone_(a.phone),
  instagram:teamInstagram_(a.instagram)
 };
 const oldTab=editorialTab_(c,kind,false),rows=editorialRows_(oldTab),old=rows.find(x=>x.id===a.id);
 if(update&&(!old||old.rev!==a.rev))fail_('CONFLICT');
 if(!update&&rows.length>=EDITORIAL_LIMIT)fail_('LIMIT');
 const matchKey=blog?'slug':'name',folded=v=>v.normalize('NFD').replace(/\p{M}/gu,'').toLowerCase();
 if(rows.some(x=>x.id!==a.id&&folded(x.data[matchKey])===folded(data[matchKey])))fail_('CONFLICT');
 const revised={id:old?.id||Utilities.getUuid(),data,rev:(old?.rev||0)+1,published:a.published,
  publishedAt:a.published?(old?.publishedAt||new Date().toISOString()):'',
  coverFile:old?.coverFile||'',bodyFile:old?.bodyFile||''};
 const updates=[];
 for(const [field,slot,key] of [['photo','cover','coverFile'],['bodyPhoto','body','bodyFile']]){
  const incoming=own_(a,field);
  if(incoming){
   if(!editorialMediaEnabled_(kind))fail_('MEDIA_UNAVAILABLE');
   if(a[field]!==null&&typeof a[field]!=='string')fail_('INVALID');
   updates.push({slot,key,bytes:a[field]===null?null:teamJpeg_(a[field])});
  }
  if(blog&&a.published&&(incoming?a[field]!==null:revised[key])&&!data[slot==='cover'?'alt':'bodyAlt'])fail_('INVALID');
 }
 // Validate both files and metadata before touching the Sheet row.
 for(const up of updates)revised[up.key]=up.bytes?editorialPhotoWrite_(kind,revised,up.slot,up.bytes):'';
 const target=oldTab||editorialTab_(c,kind,true);
 target.getRange(old?.sheetRow||target.getLastRow()+1,1,1,EDITORIAL_HEADERS.length).setValues([
  [revised.id,JSON.stringify(data),revised.published,revised.rev,new Date().toISOString(),actor,revised.publishedAt,revised.coverFile,revised.bodyFile]
 ]);
 SpreadsheetApp.flush();
 return editorialCompact_(revised);
}
function editorialMediaEnabled_(kind){
 const id=PropertiesService.getScriptProperties().getProperty(EDITORIAL_DATA[kind].prop)||'';
 return TEAM_DRIVE_ID.test(id);
}
function editorialFolder_(kind){
 const config=EDITORIAL_DATA[kind],id=PropertiesService.getScriptProperties().getProperty(config.prop)||'';
 if(!TEAM_DRIVE_ID.test(id))fail_('MEDIA_UNAVAILABLE');
 const stored=Drive.Files.get(id,{fields:'mimeType,trashed,appProperties,shared'});
 if(stored.trashed||stored.shared||stored.mimeType!=='application/vnd.google-apps.folder'||stored.appProperties?.purpose!==config.marker)fail_('MEDIA_UNAVAILABLE');
 return id;
}
// Execute once in the TAY account, using drive.file (only app-created/selected files).
function ativarMidiasSiteTayHml(){
 ativarFotosEquipeTayHml();
 const c=config_();tab_(c);
 const lock=LockService.getScriptLock();
 lock.waitLock(5000);
 try{
  const props=PropertiesService.getScriptProperties();
  for(const [kind,spec] of Object.entries(EDITORIAL_DATA)){
   if(editorialMediaEnabled_(kind)){editorialFolder_(kind);continue;}
   const folder=Drive.Files.create({name:spec.folder,mimeType:'application/vnd.google-apps.folder',appProperties:{purpose:spec.marker}});
   if(!TEAM_DRIVE_ID.test(folder.id))fail_('MEDIA_UNAVAILABLE');
   props.setProperty(spec.prop,folder.id);
  }
  console.log('Três pastas privadas de mídia da TAY prontas em homologação.');
 }finally{lock.releaseLock();}
}
function editorialFile_(row,slot){return slot==='cover'?row.coverFile:row.bodyFile;}
function editorialPhotoWrite_(kind,row,slot,bytes){
 const folder=editorialFolder_(kind),purpose=EDITORIAL_DATA[kind].marker;
 const name=row.id+'-'+row.rev+'-'+slot+'.jpg';
 const image=Drive.Files.create({name,mimeType:'image/jpeg',parents:[folder],appProperties:{purpose,profile:row.id,slot}},Utilities.newBlob(bytes,'image/jpeg',name),{fields:'id'});
 if(!TEAM_DRIVE_ID.test(image.id))fail_('MEDIA_UNAVAILABLE');
 return image.id;
}
function editorialPhotoRead_(kind,row,slot){
 const file=editorialFile_(row,slot),folder=editorialFolder_(kind),purpose=EDITORIAL_DATA[kind].marker;
 if(!TEAM_DRIVE_ID.test(file))fail_('NOT_FOUND');
 const image=Drive.Files.get(file,{fields:'mimeType,trashed,parents,size,appProperties,shared'});
 if(image.trashed||image.shared||image.mimeType!=='image/jpeg'||!image.parents?.includes(folder)||image.appProperties?.purpose!==purpose||image.appProperties?.profile!==row.id||image.appProperties?.slot!==slot||!(Number(image.size)>0&&Number(image.size)<=TEAM_JPEG_LIMIT))fail_('NOT_FOUND');
 const response=UrlFetchApp.fetch('https://www.googleapis.com/drive/v3/files/'+encodeURIComponent(file)+'?alt=media',{
  headers:{Authorization:'Bearer '+ScriptApp.getOAuthToken()},followRedirects:false,muteHttpExceptions:true
 });
 if(response.getResponseCode()!==200)fail_('MEDIA_UNAVAILABLE');
 const b64=Utilities.base64Encode(response.getBlob().getBytes());
 teamJpeg_(b64);
 return b64;
}
function editorialPhotoPublic_(c,kind,q){
 const slot=kind==='partner'?'cover':q.slot;
 if(!editorialMediaEnabled_(kind)||!UUID.test(q.id)||!Number.isInteger(q.rev)||!['cover','body'].includes(slot))fail_('NOT_FOUND');
 const rec=editorialRows_(editorialTab_(c,kind,false)).find(x=>x.id===q.id&&x.rev===q.rev&&x.published);
 if(!rec||!editorialFile_(rec,slot))fail_('NOT_FOUND');
 return {jpeg:editorialPhotoRead_(kind,rec,slot)};
}

const REAL_ROLES=['gestao','admin-operacao','recepcao-operacao'];
function agendasReaisTay_(c){
 const tab=book_(c).getSheetByName('Agendas da operação');
 if(!tab||tab.getLastRow()<2||tab.getLastRow()>21)fail_('UNAVAILABLE');
 const [header,...rows]=tab.getRange(1,1,tab.getLastRow(),1).getDisplayValues().map(([id])=>id);
 if(header!=='Agenda Google')fail_('UNAVAILABLE');
 const ids=rows;
 if(!Array.isArray(ids)||ids.length<1||ids.length>20||new Set(ids).size!==ids.length||
    ids.some(id=>typeof id!=='string'||!/^[-\w]+@group\.calendar\.google\.com$/.test(id)))fail_('UNAVAILABLE');
 const allowed=new Set(ids);
 const owned=new Map(CalendarApp.getAllOwnedCalendars().filter(cal=>allowed.has(cal.getId())).map(cal=>[cal.getId(),cal]));
 // Stable opaque index, never send provider identifiers or event contents to the browser.
 return ids.map((key,i)=>{
  const cal=owned.get(key), name=cal?.getName()||'';
  const ok=name.startsWith('TAY | ')&&cal.getTimeZone()===TZ;
  const opaque=Utilities.base64EncodeWebSafe(Utilities.computeHmacSha256Signature('agenda|'+key,c.key)).replace(/=+$/,'').slice(0,22);
  return {id:'agenda-'+opaque,name:ok?name.slice(6):'Agenda '+(i+1),cal:ok?cal:null};
 }).sort((a,b)=>a.name.localeCompare(b.name,'pt-BR'));
}
function configOperacaoTay_(c){
 const entries=agendasReaisTay_(c);
 const hours={1:[['08:00','19:00']],2:[['08:00','19:00']],3:[['08:00','19:00']],4:[['08:00','19:00']],5:[['08:00','19:00']],6:[['08:00','15:00']]};
 return {...c,operational:true,people:Object.fromEntries(entries.map(x=>[x.id,{...x,hours}]))};
}
function consultaRealTay_(c,a){
 if(a.action!=='real-day')fail_('DENIED');
 const start=dateTime_(a.day,'00:00');
 if(Math.abs(+start-Date.now())>92*86400000)fail_('INVALID');
 return {lanes:dayOccupancy_(c,{role:'admin'},a.day,[]).lanes};
}

// Jornada e duração confirmadas pela Gestão; nunca reutiliza horários da simulação.
const AGENDA_RULE_TAB='Configuração da agenda';
const AGENDA_RULE_MARKER='tay-agenda-grade-v1';
function agendaRuleTab_(c,create){
 const book=book_(c);
 let tab=book.getSheetByName(AGENDA_RULE_TAB);
 if(!tab&&create){tab=book.insertSheet(AGENDA_RULE_TAB);tab.getRange(1,1).setValue(AGENDA_RULE_MARKER);SpreadsheetApp.flush();}
 if(tab&&(tab.getRange('A1').getValue()!==AGENDA_RULE_MARKER||tab.getLastRow()>501))fail_('UNAVAILABLE');
 return tab;
}
function agendaRuleRows_(t){
 if(!t||t.getLastRow()<=1)return [];
 const records=t.getRange(2,1,t.getLastRow()-1,1).getValues().flatMap(([raw],i)=>{
  if(!raw)return [];
  try{const rec=JSON.parse(raw);if(!/^agenda-[-\w]{22}$/.test(rec.id)||!Number.isInteger(rec.rev)||rec.rev<1||!rec.minutes||!rec.hours)fail_('UNAVAILABLE');return [{...rec,index:i+2}];}
  catch{fail_('UNAVAILABLE');}
 });
 if(new Set(records.map(r=>r.id)).size!==records.length)fail_('UNAVAILABLE');
 return records;
}
function agendaRulesList_(c){
 const rules=new Map(agendaRuleRows_(agendaRuleTab_(c,false)).map(r=>[r.id,r]));
 const source={...c,operational:false};
 let equipe=[];
 // Só usa o perfil público com nome completo idêntico como referência, não como regra.
 try{equipe=teamRows_(source,teamTab_(source,false)).filter(x=>x.published);}catch{}
 return Object.values(c.people).map(p=>{
  const r=rules.get(p.id), same=equipe.filter(t=>t.name.trim().toLowerCase()===p.name.trim().toLowerCase());
  return {id:p.id,name:p.name,minutes:r?.minutes||{},hours:r?.hours||{},rev:r?.rev||0,
   suggested:same.length===1?same[0].services.filter(s=>own_(c.services,s)):[]};
 });
}
function saveAgendaRule_(c,actor,a){
 const p=person_(c,a.person);
 if(!p.cal||!a.minutes||!a.hours||typeof a.minutes!=='object'||typeof a.hours!=='object'||Array.isArray(a.minutes)||Array.isArray(a.hours))fail_('INVALID');
 const minutes={};
 for(const [service,duration] of Object.entries(a.minutes)){
  if(!own_(c.services,service)||!Number.isInteger(duration)||duration<5||duration>180)fail_('INVALID');
  minutes[service]=duration;
 }
 const hours={};
 for(const [d,rs] of Object.entries(a.hours)){
  if(!/^[0-6]$/.test(d)||!Array.isArray(rs)||rs.length>2)fail_('INVALID');
  let end=-1;
  for(const range of rs){
   if(!Array.isArray(range)||range.length!==2)fail_('INVALID');
   const start=time_(range[0]),finish=time_(range[1]);
   if(start<end||finish<=start||!(p.hours[d]||[]).some(([lo,hi])=>time_(lo)<=start&&time_(hi)>=finish))fail_('INVALID');
   end=finish;
  }
  if(rs.length)hours[d]=rs;
 }
 if(Boolean(Object.keys(minutes).length)!==Boolean(Object.keys(hours).length))fail_('INVALID');
 const tab=agendaRuleTab_(c,true),prior=agendaRuleRows_(tab).find(x=>x.id===p.id),rev=prior?.rev||0;
 if(a.rev!==rev)fail_('CONFLICT');
 const row={id:p.id,minutes,hours,rev:rev+1,actor,updatedAt:new Date().toISOString()};
 tab.getRange(prior?.index??tab.getLastRow()+1,1).setValue(JSON.stringify(row));
 SpreadsheetApp.flush();
 return {rev:row.rev};
}
function ruleDuration_(rule,services){
 if(!rule||!services.every(s=>own_(rule.minutes,s)&&Number.isInteger(rule.minutes[s])&&rule.minutes[s]>=5&&rule.minutes[s]<=180))return null;
 const sum=services.reduce((n,s)=>n+rule.minutes[s],0);
 return sum<=240?sum:null;
}
function assertSmartBooking_(c,person,day,time,services,duration,rules){
 const rule=(rules||agendaRuleRows_(agendaRuleTab_(c,false))).find(x=>x.id===person);
 if(ruleDuration_(rule,services)!==duration)fail_('CONFLICT');
 const t=time_(time), weekday=day_(day).getUTCDay();
 if(!(rule.hours[weekday]||[]).some(([a,b])=>time_(a)<=t&&t+duration<=time_(b)))fail_('CONFLICT');
}
function searchRealAvailability_(c,a,horizon=7,readOnly=false){
 const first=day_(a.day),now=new Date(),lim=new Date(+now+91*86400000);
 if(first>lim||a.day<Utilities.formatDate(now,TZ,'yyyy-MM-dd'))fail_('INVALID');
 const ss=services_(c,a.services);
 const days=Array.from({length:horizon},(_,i)=>addDay_(a.day,i)).filter(x=>day_(x)<=lim),groups=ss.length===1?[ss]:[ss,...ss.map(s=>[s])];
 const tab=!readOnly||book_(c).getSheetByName('Operação da agenda')?tab_(c):null;
 if(tab&&snapshot_(tab).pending.size)fail_('PENDING');
 const rules=agendaRuleRows_(agendaRuleTab_(c,false));
 const result={days:days.map(day=>({day,slots:[]})),configured:0,eligible:0,unavailable:0};
 for(const rule of rules){
  if(!own_(c.people,rule.id)||!Object.keys(rule.minutes).length||!Object.keys(rule.hours).length)continue;
  result.configured++;
  const combinations=groups.flatMap(g=>{const duration=ruleDuration_(rule,g);return duration?[{services:g,duration}]:[];});
  if(!combinations.length)continue;
  result.eligible++;
  try{
   const cal=calendar_(c,rule.id), events=occupied_(c,rule.id,dateTime_(days[0],'00:00'),dateTime_(addDay_(days.at(-1),1),'00:00'),cal);
   const checked={...c,people:{[rule.id]:{...c.people[rule.id],hours:rule.hours}}};
   for(const block of result.days)for(const p of combinations){
    const times=openTimes_(checked,rule.id,block.day,p.duration,cal,null,events);
    if(times.length)block.slots.push({person:rule.id,...p,times});
   }
  }catch{result.unavailable++;}
 }
 return result;
}

// Reserva todos os serviços em sequência na mesma operação. A grade validada
// continua separada dos registros legados e cada parte retém sua duração.
function bookGroupTay_(c,tab,state,actor,a,id){
 if(a.staffChecked!==true||!Array.isArray(a.parts)||a.parts.length<2||a.parts.length>11)fail_('INVALID');
 const selected=services_(c,a.services),planServices=new Set();
 day_(a.day);
 const requestId=STR(a.requestId)||null,request=requestId?state.requests.get(requestId):null;
 if(requestId&&(!request||request.status==='encerrado'))fail_('INVALID');
 const client=request||contact_(a,c);
 const existing=request?new Set([...state.records.values()].filter(x=>x.requestId===requestId&&!['cancelado','falta'].includes(x.status)).flatMap(x=>x.services)):null;
 const rules=a.ruleChecked===true?agendaRuleRows_(agendaRuleTab_(c,false)):null;
 const parts=a.parts.map(raw=>{
  if(!raw||typeof raw!=='object')fail_('INVALID');
  const services=services_(c,raw.services);
  for(const service of services){
   if(planServices.has(service)||!selected.includes(service)||request&&(!request.services.includes(service)||existing.has(service)))fail_('CONFLICT');
   planServices.add(service);
  }
  const duration=duration_(c,{duration:raw.duration}),time=raw.time,from=time_(time),person=raw.person;
  if(rules)assertSmartBooking_(c,person,a.day,time,services,duration,rules);
  return {services,duration,time,from,to:from+duration,person};
 }).sort((a,b)=>a.from-b.from);
 if(planServices.size!==selected.length)fail_('INVALID');
 for(let i=1;i<parts.length;i++)if(parts[i].from<parts[i-1].to||a.ruleChecked===true&&parts[i].from-parts[i-1].to>30)fail_('CONFLICT');
 const cals=new Map(),occupied=new Map(),start=dateTime_(a.day,'00:00'),end=new Date(+start+86400000);
 const items=parts.map((p,i)=>{
  if(!cals.has(p.person)){
   const cal=calendar_(c,p.person);cals.set(p.person,cal);occupied.set(p.person,occupied_(c,p.person,start,end,cal));
  }
  if(!openTimes_(c,p.person,a.day,p.duration,cals.get(p.person),null,occupied.get(p.person)).includes(p.time))fail_('CONFLICT');
  if(requestId)overlapPedido_(c,state,{...p,day:a.day,requestId},null);
  return {id:i===0?id:Utilities.getUuid(),groupId:id,groupMode:'sequence',requestId,customer:client.customer,phone:client.phone,
   ...(client.contactName?{contactName:client.contactName}:{}),person:p.person,services:p.services,duration:p.duration,day:a.day,time:p.time,status:'confirmado',rev:1};
 });
 const record={actor,op:a.op,id,action:a.action,type:'group',items};
 log_(tab,{...record,phase:'pending'});
 const created=[];
 try{
  for(const item of items){
   const start=dateTime_(item.day,item.time),finish=new Date(+start+item.duration*60000);
   const event=cals.get(item.person).createEvent('Atendimento TAY',start,finish);
   created.push(event);event.setTag('tayHmlId',item.id);item.eventId=event.getId();
  }
 }catch{
  for(const event of created){try{event.deleteEvent();}catch{}}
  fail_('PENDING');
 }
 log_(tab,{...record,phase:'done'});
 return {id};
}

// Privacy-minimized, production-only partner click metric. No customer metadata.
const PARTNER_CLICKS_TAB='Cliques do coworking';
const PARTNER_CLICKS_MARKER='tay-partner-clicks-v1';
const PARTNER_CLICKS_HEADERS=['Dia (Porto Velho)','Parceiro UUID','Cliques'];
const PARTNER_CLICKS_MAX_ROWS=25000;
function partnerClicksEnabled_(){
 return PropertiesService.getScriptProperties().getProperty('TAY_PARTNER_CLICK_TRACKING_ENABLED')==='1';
}
function partnerClickTab_(c,create){
 const book=book_(c);
 let tab=book.getSheetByName(PARTNER_CLICKS_TAB);
 if(!tab&&create){
  tab=book.insertSheet(PARTNER_CLICKS_TAB);
  tab.getRange('A1').setValue(PARTNER_CLICKS_MARKER);
  tab.getRange(2,1,1,3).setValues([PARTNER_CLICKS_HEADERS]);
  tab.setFrozenRows(2);
  tab.getRange('A:A').setNumberFormat('@');
 }
 if(tab){
  const header=tab.getRange(2,1,1,3).getValues()[0];
  if(tab.getRange('A1').getValue()!==PARTNER_CLICKS_MARKER||
   !PARTNER_CLICKS_HEADERS.every((label,i)=>header[i]===label)||
   tab.getLastRow()>PARTNER_CLICKS_MAX_ROWS+2)fail_('UNAVAILABLE');
 }
 return tab;
}
function partnerClickRows_(tab){
 if(!tab||tab.getLastRow()<3)return [];
 const seen=new Set();
 return tab.getRange(3,1,tab.getLastRow()-2,3).getValues().map(([day,id,clicks],i)=>{
  if(typeof day!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(day)||typeof id!=='string'||!UUID.test(id)||
   !Number.isSafeInteger(clicks)||clicks<1||seen.has(day+'|'+id))fail_('UNAVAILABLE');
  seen.add(day+'|'+id);
  return {day,id,clicks,row:i+3};
 });
}
function validatePartnerClick_(input){
 if(!input||typeof input!=='object'||Array.isArray(input)||Object.keys(input).length!==2||
  !['partnerId','eventId'].every(k=>typeof input[k]==='string'&&UUID.test(input[k])&&input[k]===input[k].toLowerCase()))fail_('INVALID');
}
function partnerClickLimits_(partnerId,cache){
 const minute=Math.floor(Date.now()/60000),global='pc-all:'+minute,local='pc-partner:'+partnerId+':'+minute;
 const all=Number(cache.get(global)||0),individual=Number(cache.get(local)||0);
 if(all>=40||individual>=12)fail_('LIMIT');
 return {global,local,all,individual};
}
function partnerClick_(c,input,cache){
 validatePartnerClick_(input);
 const {partnerId,eventId}=input;
 // Verify UUID against the actual currently published editorial catalog; no mutation here.
 const partner=editorialRows_(editorialTab_(c,'partner',false)).find(row=>row.id===partnerId&&row.published);
 if(!partner)fail_('INVALID');
 // Replay protection is deliberately short-lived and best effort: Apps Script CacheService may evict.
 const dedupe='pc-event:'+eventId;
 if(cache.get(dedupe))return {accepted:true};
 const {global,local,all,individual}=partnerClickLimits_(partnerId,cache);
 const day=Utilities.formatDate(new Date(),TZ,'yyyy-MM-dd');
 const tab=partnerClickTab_(c,true),rows=partnerClickRows_(tab);
 const row=rows.find(r=>r.day===day&&r.id===partnerId);
 if(row&&row.clicks>=10000||!row&&rows.length>=PARTNER_CLICKS_MAX_ROWS)fail_('LIMIT');
 if(row)tab.getRange(row.row,3).setValue(row.clicks+1);
 else tab.getRange(tab.getLastRow()+1,1,1,3).setValues([[day,partnerId,1]]);
 SpreadsheetApp.flush();
 cache.put(dedupe,'1',600);
 cache.put(global,String(all+1),65);cache.put(local,String(individual+1),65);
 return {accepted:true};
}
function partnerClicksReport_(c,input){
 if(!input||Object.keys(input).length!==2||![7,30].includes(input.dias))fail_('INVALID');
 const fim=Utilities.formatDate(new Date(),TZ,'yyyy-MM-dd'),inicio=addDay_(fim,1-input.dias);
 const counts=new Map(),rows=partnerClickRows_(partnerClickTab_(c,false));
 for(const row of rows)if(row.day>=inicio&&row.day<=fim)counts.set(row.id,(counts.get(row.id)||0)+row.clicks);
 const catalog=editorialRows_(editorialTab_(c,'partner',false));
 const items=catalog.filter(row=>row.published||counts.has(row.id)).map(row=>({id:row.id,
  name:STR(row.data.name),specialty:STR(row.data.specialty),clicks:counts.get(row.id)||0}));
 const known=new Set(items.map(row=>row.id));
 for(const [id,clicks] of counts)if(!known.has(id))items.push({id,name:'Perfil indisponível',specialty:'',clicks});
 items.sort((a,b)=>b.clicks-a.clicks||a.name.localeCompare(b.name,'pt-BR')||a.id.localeCompare(b.id));
 return {periodo:{inicio,fim},dias:input.dias,items,total:items.reduce((sum,row)=>sum+row.clicks,0)};
}
