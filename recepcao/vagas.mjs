import { podeEmParalelo } from './agenda.mjs';
import { recortarVagas } from './painel-dia.mjs';
const mins=t=>{const [h,m]=t.split(':').map(Number);return h*60+m;};
const labelDay=d=>new Intl.DateTimeFormat('pt-BR',{weekday:'short',day:'2-digit',month:'2-digit',timeZone:'UTC'}).format(new Date(d+'T12:00:00Z'));
const ord=(a,b)=>a<b?-1:a>b?1:0;
export function montarOpcoes(blocos,{dia,hora='',preferidas=[],servicos=[],max=6,permitirDividir=true,permitirParalelo=permitirDividir,vinculos={}}){
 const pv=new Set(preferidas), matches=[];
 for(const data of blocos){
  const grupos=data.slots.filter(g=>g.services.every(s=>!vinculos[s]||vinculos[s]===g.person)), all=grupos.filter(s=>s.services.length===servicos.length);
  const whole=all.flatMap(s=>s.times.map(time=>[{person:s.person,services:s.services,time,duration:s.duration}]));
  const split=[],parallel=[];
  if((permitirDividir||permitirParalelo)&&servicos.length>1&&servicos.length<=11){
   const single=servicos.map(name=>grupos.filter(x=>x.services.length===1&&x.services[0]===name)
    .flatMap(s=>s.times.map(time=>({person:s.person,services:s.services,time,duration:s.duration})))
    .sort((a,b)=>ord(a.time,b.time)||ord(a.person,b.person)));
   let visits=0;
   const search=(path,used)=>{
    if(++visits>16000)return;
    if(path.length===single.length){if(new Set(path.map(x=>x.person)).size>1)split.push(path);return;}
    if(split.length>=1800)return;
    const prev=path.at(-1),end=prev?mins(prev.time)+prev.duration:null;
    for(let i=0;i<single.length;i++)if(!used.has(i)&&(single.length<=3||i===path.length)){
     const visited=new Set(used).add(i);
     for(const s of single[i]){
      const m=mins(s.time);
      if(end!==null&&(m<end||m-end>30))continue;
      search([...path,s],visited);
      if(split.length>=1800||visits>16000)return;
     }
    }
   };
   if(permitirDividir)search([],new Set());
   if(permitirParalelo&&servicos.length===2&&podeEmParalelo([servicos[0]],[servicos[1]])){
    const mesmoHorario=new Map();
    for(const s of single[1]){
     if(!mesmoHorario.has(s.time))mesmoHorario.set(s.time,[]);
     mesmoHorario.get(s.time).push(s);
    }
    for(const a of single[0])for(const b of mesmoHorario.get(a.time)||[])if(a.person!==b.person)parallel.push([a,b]);
   }
  }
  for(const [mode,group] of [['whole',whole],['split',split],['parallel',parallel]])for(const parts of group){
   const start=mins(parts[0].time),end=Math.max(...parts.map(p=>mins(p.time)+p.duration));
   const gap=mode==='parallel'?0:end-start-parts.reduce((n,p)=>n+p.duration,0);
   const mismatch=parts.filter(p=>pv.size&&!pv.has(p.person)).length;
   matches.push({day:data.day,parts,mode,start,end,gap,mismatch,dist:hora?Math.abs(start-mins(hora)):start});
  }
 }
 const sorter=(a,b)=>a.mismatch-b.mismatch||(hora?a.dist-b.dist:0)||Number(b.mode==='parallel')-Number(a.mode==='parallel')||a.parts.length-b.parts.length||a.gap-b.gap||a.start-b.start||ord(a.parts[0].person,b.parts[0].person);
 const selecao=(opts)=>{
  const sorted=opts.sort(sorter);
  const one=sorted.find(x=>x.mode==='whole'), split=sorted.find(x=>x.mode==='split'), simultaneous=sorted.find(x=>x.mode==='parallel'),alt=sorted.find(x=>x.mismatch>0);
  const result=new Set([sorted[0],simultaneous,one,split,alt].filter(Boolean));
  for(const x of sorted)if(result.size<max)result.add(x);
  return [...result].sort(sorter).slice(0,max);
 };
 const sameDay=selecao(matches.filter(x=>x.day===dia));
 const next=matches.filter(x=>x.day>dia).sort((a,b)=>ord(a.day,b.day))[0]?.day;
 const alternatives=next?selecao(matches.filter(x=>x.day===next)).slice(0,sameDay.length?2:5):[];
 // The next ordinary vacancy may be earlier than the next shared slot.
 const nextParallel=matches.filter(x=>x.day>dia&&x.mode==='parallel')
  .sort((a,b)=>ord(a.day,b.day)||sorter(a,b))[0]||null;
 return {sameDay,alternatives,next,nextParallel};
}
export const rotuloVaga=(day,s,name)=>labelDay(day)+' · '+s.time+' · '+name(s.person)+' · '+s.services.join(' + ')+' ('+s.duration+' min)';
export function textoProposta(nome,option,nomePessoa){
 const horario=option.parts.map(slot=>rotuloVaga(option.day,slot,nomePessoa)).join('\n');
 const juntos=option.parts.length===2&&option.parts[0].time===option.parts[1].time&&podeEmParalelo(option.parts[0].services,option.parts[1].services);
 return 'Olá, '+nome+'! Aqui é da recepção da Tay. '+(juntos?'Podemos fazer mãos e pés ao mesmo tempo, com duas profissionais:':'Encontramos esta opção:')+'\n'+horario+'\nFunciona para você? A vaga só fica reservada após nossa confirmação.';
}
const el=(tag,txt='',cls='')=>{const x=document.createElement(tag);x.textContent=txt;x.className=cls;return x;};
function button(text,fn,cls=''){
 const b=el('button',text,cls);b.type='button';b.addEventListener('click',fn);return b;
}
function field(tag,id,title){
 const wrap=el('div','','campo'),lbl=el('label',title),control=el(tag);lbl.htmlFor=id;control.id=id;wrap.append(lbl,control);return [wrap,control];
}
export function instalarBuscador({getPeople,getServices,load,dayNow,onChoose,onProposal,onParallel,onSequence,warning,canSequence=()=>false,configurable=()=>false,onConfigure}){
 const dialog=el('dialog');dialog.id='buscador-vagas';dialog.setAttribute('aria-labelledby','buscador-titulo');
 const title=el('h2','Encontrar horário');title.id='buscador-titulo';
 const top=el('div','','modal-topo'), close=button('Fechar',()=>dialog.close());top.append(title,close);
 const intro=el('p','','modal-dica'), f=el('form','','encontrar-filtros');
 const [d,dia]=field('input','vagas-dia','Dia');dia.type='date';dia.required=true;
 const [h,hora]=field('input','vagas-hora','Horário de preferência (opcional)');hora.type='time';
 const [p,pessoa]=field('select','vagas-pessoa','Priorizar profissional');
 const catalog=el('details','','catalogo'), s=el('summary','Serviços: selecione'), box=el('div','','servicos');catalog.append(s,box);
 const submit=el('button','Buscar horários','primario');submit.type='submit';
 const junto=button('Buscar mãos e pés no mesmo horário',()=>{
  for(const b of box.querySelectorAll('input'))b.checked=['Manicure','Pedicure'].includes(b.value);
  mostrarVinculos(selected());invalidar();f.requestSubmit();
 });
 const filters=el('details','','filtros-busca'), options=el('div');
 filters.append(el('summary','Horário ou profissional de preferência'),options);options.append(h,p);
 const hint=el('p','','modal-dica ajuda-busca');hint.id='janela-busca';hint.hidden=true;
 const mapa=el('details','','filtros-busca'), vinculoCampos=el('div');mapa.hidden=true;
 mapa.append(el('summary','Escolher a profissional de cada serviço'),vinculoCampos);
 f.append(catalog,hint,d,mapa,filters,submit,junto);
 function mostrarVinculos(wanted){
  const iniciais=new Map([...vinculoCampos.querySelectorAll('select')].map(e=>[e.dataset.service,e.value]));
  mapa.hidden=!canSequence()||wanted.length<2;
  vinculoCampos.replaceChildren(...(mapa.hidden?[]:wanted.map((service,i)=>{
   const [wrap,input]=field('select','vagas-vinculo-'+i,service);
   input.dataset.service=service;input.append(new Option('Qualquer profissional apta',''),...getPeople().map(x=>new Option(x.name,x.id)));
   input.value=iniciais.get(service)||'';return wrap;
  })));
 }
 const vinculosEscolhidos=()=>mapa.hidden?{}:Object.fromEntries([...vinculoCampos.querySelectorAll('select')].filter(e=>e.value).map(e=>[e.dataset.service,e.value]));
 const info=el('p','','busca-info');info.role='status';info.setAttribute('aria-live','polite');
 const results=el('div','','resultados-vagas');
 dialog.append(top,intro,f,info,results);document.body.append(dialog);
 let context=null, seq=0;
 const setInfo=t=>{info.textContent=t;};
 const names=id=>getPeople().find(x=>x.id===id)?.name||id;
 const selected=()=>[...box.querySelectorAll(':checked')].map(x=>x.value);
 function invalidar(){
  seq++;submit.disabled=false;results.replaceChildren();
  s.textContent='Serviços: '+(selected().join(' + ')||'selecione');
  setInfo('');
 }
 f.addEventListener('change',event=>{if(box.contains(event.target))mostrarVinculos(selected());invalidar();});
 dialog.addEventListener('close',()=>{seq++;submit.disabled=false;});
 function montarPorProfissional(slots,preferidas,date,fragment){
  if(!slots.length)return;
  const ranking=(a,b)=>Number(preferidas.includes(b.person))-Number(preferidas.includes(a.person))||names(a.person).localeCompare(names(b.person),'pt-BR');
  const sec=el('section','','vagas-grupo');sec.append(el('h3','Profissionais livres no dia escolhido'));
  for(const slot of [...slots].sort(ranking)){
   const card=el('div','','vaga-opcao'), hours=el('div','','vagas-horas');
   card.append(el('strong',names(slot.person)),el('p',slot.duration+' min · '+slot.times.length+(slot.times.length===1?' horário':' horários')),hours);
   const options=slot.times.map(time=>button(time,()=>{const current=context;dialog.close();onChoose(current,date,{person:slot.person,services:slot.services,time,duration:slot.duration});}));
   if(options.length>10){
    const visible=options.slice(0,10),details=el('details'), hidden=el('div','','vagas-horas');
    details.append(el('summary','Ver mais '+(options.length-10)+' horários'),hidden);hidden.append(...options.slice(10));
    hours.append(...visible);card.append(details);
   }else hours.append(...options);
   sec.append(card);
  }
  fragment.append(sec);
 }
 function montar(heading, opts,fragment){
  if(!opts.length)return;
  const section=el('section','','vagas-grupo');section.append(el('h3',heading));
  for(const option of opts){
   const card=el('div','','vaga-opcao');
   const meta=option.mode==='parallel'?'Atendimentos simultâneos':option.parts.length>1?'Atendimentos em sequência':names(option.parts[0].person);
   card.append(el('strong',meta));
   if(option.mode==='parallel')card.append(el('p','Mesmo horário, duas profissionais · '+(option.end-option.start)+' min no total'));
   if(option.mismatch)card.append(el('span','Outra profissional disponível','vaga-extra'));
   for(const v of option.parts)card.append(el('p',rotuloVaga(option.day,v,names)));
   const actions=el('div','','item-acoes');
   const run=fn=>async e=>{
    const b=e.currentTarget;
    b.disabled=true;
    try{await fn();}catch(error){setInfo(error.message||'Não foi possível continuar.');}
    finally{b.disabled=false;}
   };
   if(context.request){
    actions.append(button('Guardar proposta sem reservar',run(async()=>{
     await onProposal(context.request,option,textoProposta(context.request.customer,option,names));dialog.close();
    }),'primario'));
   }else if(option.mode==='parallel'&&onParallel){
    actions.append(button('Escolher horário simultâneo',()=>{
     dialog.close();onParallel(option);
    },'primario'));
   }else if(option.mode==='split'&&onSequence&&canSequence()){
    actions.append(button('Escolher esta sequência',()=>{dialog.close();onSequence(option);},'primario'));
   }else if(option.parts.length===1){
    actions.append(button('Escolher este horário',()=>{const cfg=context;dialog.close();onChoose(cfg,option.day,option.parts[0]);},'primario'));
   }
   card.append(actions);section.append(card);
  }
  fragment.append(section);
 }
 f.addEventListener('submit',async e=>{
  e.preventDefault();const servicos=selected(), date=dia.value, pref=hora.value, ctx=context;
  if(!servicos.length){catalog.open=true;setInfo('Selecione pelo menos um serviço.');return;}
  const cur=++seq;submit.disabled=true;results.replaceChildren();setInfo('Consultando horários…');
  const preferidas=pessoa.value?[pessoa.value]:ctx.preferred;
  try{
   const payload=await load({day:date,services:servicos});
   if(cur!==seq)return;
   const operational=configurable()&&!Array.isArray(payload);
   let raw=operational?payload.days:payload;
   if(!Array.isArray(raw))throw new Error('Tente novamente.');
   if(operational&&(!payload.configured||!payload.eligible)){
    setInfo(payload.configured?'Nenhuma profissional está configurada para os serviços selecionados.':'A busca ainda precisa da jornada e da duração dos serviços das profissionais.');
    if(onConfigure)results.replaceChildren(button('Configurar horários e serviços',()=>{dialog.close();onConfigure();}));
    return;
   }
   if(ctx.janela)raw=recortarVagas(raw,ctx.janela);
   const opts=montarOpcoes(raw,{dia:date,hora:pref,preferidas,servicos,vinculos:vinculosEscolhidos(),permitirDividir:Boolean(ctx.request||operational&&onSequence&&canSequence()),permitirParalelo:Boolean(ctx.request||onParallel)});
   const today=opts.sameDay,later=opts.alternatives;
   const pair=servicos.length===2&&podeEmParalelo([servicos[0]],[servicos[1]]);
   const preferredPair=today.find(o=>o.mode==='parallel');
   const futurePair=opts.nextParallel;
   const fragment=document.createDocumentFragment();
   if(preferredPair)montar('Mãos e pés no mesmo horário',today.filter(o=>o.mode==='parallel'),fragment);
   else if(futurePair)montar('Próximo horário em que as duas podem atender juntas', [futurePair],fragment);
   if(operational&&!ctx.request&&servicos.length===1)
    montarPorProfissional(raw.find(d=>d.day===date)?.slots||[],preferidas,date,fragment);
   else montar(preferredPair?'Outras vagas no dia escolhido':'Vagas no dia escolhido',today.filter(o=>o.mode!=='parallel'),fragment);
   montar('Alternativas no próximo dia com vaga',later.filter(o=>o!==futurePair||preferredPair),fragment);
   if(operational&&payload.unavailable)fragment.append(el('p','Não consegui consultar '+payload.unavailable+(payload.unavailable===1?' agenda Google.':' agendas Google.'),'modal-dica'));
   results.replaceChildren(fragment);
   setInfo(operational&&payload.unavailable===payload.eligible?'Não foi possível verificar a disponibilidade para estes serviços.':ctx.janela&&!today.length?'Não cabe um horário para essa seleção nesta faixa. Escolha outro serviço ou volte para ver outros horários.':pair&&!preferredPair?(futurePair?'As duas profissionais não têm um horário em comum no dia escolhido. Veja a próxima opção juntas.':'Não há duas profissionais livres ao mesmo tempo para mãos e pés nos próximos 7 dias.'):(today.length?'Horários encontrados. A vaga só é confirmada ao salvar.':later.length?'Sem vaga no dia escolhido. Veja as alternativas abaixo.':'Não encontramos vaga nos próximos 7 dias para esta seleção. Tente outro dia ou consulte um serviço por vez.'));
  }catch(e){if(cur===seq)setInfo('Disponibilidade não verificada. '+(e?.message||'Tente novamente.'));}
  finally{if(cur===seq)submit.disabled=false;}
 });
 return ({day,hour='',request=null,services=[],preferred=[],janela=null}={})=>{
  context={request,preferred,janela};title.textContent=request?'Buscar horários para '+request.customer:janela?'Ver horários de '+names(janela.person):'Buscar por serviço';
  intro.textContent=warning;dia.min=dayNow();dia.value=day&&day>=dia.min?day:dia.min;hora.value=hour;
  filters.open=false;filters.hidden=Boolean(janela);d.hidden=Boolean(janela);
  hint.hidden=!janela;
  if(janela){const t=n=>String(Math.floor(n/60)).padStart(2,'0')+':'+String(n%60).padStart(2,'0');hint.textContent=labelDay(janela.day)+' · '+t(janela.ini)+' a '+t(janela.fim)+'. Escolha o serviço para conferir se ele cabe.';}
  pessoa.replaceChildren(new Option(preferred.length?'Preferências do pedido':'Qualquer profissional',''),...getPeople().map(x=>new Option(x.name,x.id)));
  if(!request&&preferred.length===1)pessoa.value=preferred[0];
  const opts=request?services:getServices();
  box.replaceChildren(...opts.map(value=>{
   const b=el('input');b.type='checkbox';b.value=value;b.checked=services.includes(value);
   const l=el('label');l.append(b,el('span',value));return l;
  }));
  junto.hidden=Boolean(request||janela)||!onParallel||!['Manicure','Pedicure'].every(v=>opts.includes(v));
  mapa.open=false;vinculoCampos.replaceChildren();mostrarVinculos(selected());
  invalidar();catalog.open=!services.length;dialog.showModal();(janela?s:dia).focus();
  if(services.length)f.requestSubmit();
 };
}
