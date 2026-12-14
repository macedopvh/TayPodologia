import { agruparAtendimentos, agoraEmPortoVelho, mudarDia, podeAvisarAtraso } from '../agenda.mjs';
import { instalarBuscador, rotuloVaga, textoProposta } from '../vagas.mjs';
import { mostrarMapa, instalarModos } from '../painel-dia.mjs';
import { mascararWhatsApp } from '../../pre-agendamento/validacao.mjs';
import { api } from '../../homologacao/conexao.mjs';
import { instalarRegras } from './regras.mjs';
const $=id=>document.getElementById(id), msg=$('msg'), dialog=$('editor'), form=$('form');
const today=new Intl.DateTimeFormat('sv-SE',{year:'numeric',month:'2-digit',day:'2-digit',timeZone:'America/Porto_Velho'}).format();
import { referenciaPedido } from '../../pre-agendamento/pedido-publico.mjs';
const labels={confirmado:'Aguardando chegada',chegou:'Na recepção',em_atendimento:'Em atendimento',concluido:'Concluído',falta:'Não compareceu',cancelado:'Cancelado',aguardando:'Aguardando retorno',pendente:'Pendente',encerrado:'Encerrado'};
let profile=null,ctx=null,view='agenda',requestSeq=0,slotSeq=0,mutating=false,pauseActions=false;
function node(tag,s){const n=document.createElement(tag);n.textContent=s;return n;}
function person(id){return profile.people.find(x=>x.id===id)?.name||'Profissional';}
function message(s){msg.textContent=s;msg.classList.toggle('aviso-discreto',['Agendas de teste consultadas.','Fila de simulação.','Resumo da simulação.','Google Agenda consultado · Porto Velho'].includes(s));}
const modos=instalarModos();
function showRows(el,rows,render,empty){
 el.replaceChildren(...(rows.length?rows.map(render):[node('li',empty)]));
}
function line(title,details,actions=[],extras=[],estado='',visiveis=1){
 const li=node('li',''), info=node('div',''), a=node('div','');
 li.className='item pedido-item';a.className='item-acoes';info.append(node('h3',title));
 if(estado)info.append(node('span',labels[estado]||estado));
 if(estado)info.lastChild.className='estado '+estado;
 for(const d of details.filter(Boolean))info.append(node('p',d));
 const botao=([text,fn])=>{const b=node('button',text);b.type='button';b.addEventListener('click',fn);return b;};
 a.append(...actions.slice(0,visiveis).map(botao));
 if(actions.length)a.firstChild.classList.add('primario');
 extras=[...actions.slice(visiveis),...extras];
 if(extras.length){
  const menu=node('details',''), b=node('div','');menu.className='mais-acoes';b.className='item-acoes';
  b.append(...extras.map(botao));menu.append(node('summary','Outras ações'),b);a.append(menu);
 }
 li.append(info,a);return li;
}
const recepcao=()=>['recepcao','admin'].includes(profile.role);
async function operation(data,text){
 if(mutating)return;
 mutating=true;
 try{await api({...data,op:crypto.randomUUID()});await refresh();message(text);}
 catch(e){message(e.message);}
 finally{mutating=false;}
}
async function copy(s){
 try{await navigator.clipboard.writeText(s);message('Rascunho copiado. Nada foi enviado.');}
 catch{message('Não deu para copiar neste navegador.');}
}
function summary(items,day){
 const box=$('turno');box.hidden=!recepcao()||day!==today;
 if(box.hidden)return;
 const hour=new Intl.DateTimeFormat('en-GB',{hour:'2-digit',minute:'2-digit',timeZone:'America/Porto_Velho',hourCycle:'h23'}).format();
 const confirmados=items.filter(x=>x.status==='confirmado');
 const proximos=agrupar(confirmados.filter(x=>x.time>=hour)).slice(0,2).map(g=>node('li',g[0].time+' · '+g[0].customer+' · '+g.flatMap(x=>x.services).join(' + ')));
 const lista=node('ul','');lista.append(...(proximos.length?proximos:[node('li','Nenhum horário futuro confirmado para hoje.')]));
 box.replaceChildren(node('h2','Próximos atendimentos'),lista);
}
const agrupar=itens=>agruparAtendimentos(itens,x=>({grupo:x.groupId,modo:x.groupMode,pedido:x.requestId,estado:x.status,dia:x.day,hora:x.time,profissional:x.person,servicos:x.services}));
function listDay(x,agrupado=false){
 const actions=[], extras=[];
 if(recepcao()&&!pauseActions){
  if(x.status==='confirmado')extras.push(['Copiar confirmação para WhatsApp',()=>copy('Olá, '+(x.contactName||x.customer)+'! O horário de '+x.customer+' na Tay está confirmado para '+x.day.split('-').reverse().join('/')+' às '+x.time+'.')]);
  if(podeAvisarAtraso(x.status))extras.push(['Copiar aviso de atraso para WhatsApp',()=>copy('Olá, '+(x.contactName||x.customer)+'! Aqui é da recepção da Tay. O atendimento de '+x.customer+' das '+x.time+' sofreu um atraso. Pedimos desculpas e vamos te atualizar por aqui.')]);
  if(x.status==='confirmado')actions.push(['Registrar chegada',()=>operation({action:'status',id:x.id,rev:x.rev,status:'chegou'},'Chegada registrada.')]);
  if(x.status==='confirmado')extras.unshift(['Remarcar atendimento',()=>open('move',x)],['Não compareceu',()=>{if(confirm('Registrar ausência?'))operation({action:'status',id:x.id,rev:x.rev,status:'falta'},'Ausência registrada.');}]);
  if(['confirmado','chegou'].includes(x.status))extras.push(['Cancelar atendimento',()=>{if(confirm(profile.operational?'Cancelar e liberar o horário no Google Agenda?':'Cancelar e liberar o horário de teste?'))operation({action:'status',id:x.id,rev:x.rev,status:'cancelado'},'Atendimento cancelado.');}]);
  if(['chegou','em_atendimento'].includes(x.status)){
   const next=x.status==='chegou'?'em_atendimento':'concluido';
   actions.push([next==='concluido'?'Concluir atendimento':'Iniciar atendimento',()=>operation({action:'status',id:x.id,rev:x.rev,status:next},'Atendimento atualizado.')]);
  }
 }
 return line(agrupado?x.time+' · '+person(x.person):x.time+' · '+x.customer,[agrupado?x.services.join(', '):person(x.person)+' · '+x.services.join(', '),x.contactName?'Contato: '+x.contactName:''],actions,extras,x.status);
}
function listGroup(group){
 if(group.length===1)return listDay(group[0]);
 const bloco=node('li',''), filhos=node('ul',''), selo=node('span',group[0].groupMode==='sequence'?'Atendimento em sequência':'Atendimento simultâneo');
 bloco.className='atendimento-simultaneo';filhos.className='lista';selo.className='selo-simultaneo';
 filhos.append(...group.map(x=>listDay(x,true)));
 bloco.append(node('strong',group[0].time+' · '+group[0].customer),selo,filhos);return bloco;
}
function listQueue(x){
 const done=x.status==='encerrado'||!x.remaining.length;
 const buscar=profile.operational&&!profile.smartBooking?['Agendar pedido',()=>open('new',x,true)]:['Buscar horários',()=>abrirBusca({day:x.day||today,hour:x.time,request:{id:x.id,customer:x.customer},services:x.remaining,preferred:x.people||[]})];
 const a=[], extras=done?[]:[['Aguardar retorno',()=>operation({action:'queue-status',id:x.id,status:'aguardando'},'Pedido atualizado.')],['Encerrar',()=>{if(confirm('Encerrar sem cancelar horários já confirmados?'))operation({action:'queue-status',id:x.id,status:'encerrado'},'Pedido encerrado.');}]];
 if(x.status==='encerrado')a.push(['Reabrir pedido',()=>operation({action:'queue-status',id:x.id,status:'pendente'},'Pedido reaberto.')]);
 if(profile.multiBooking&&!done)extras.push(['Agendar manualmente este pedido',()=>open('new',x,true)]);
 const parts=x.proposal?.parts.filter(slot=>slot.services.every(s=>x.remaining.includes(s)))||[];
 if(!done&&parts.length){
  extras.unshift(buscar);
  a.push(['Copiar proposta para WhatsApp',()=>copy(textoProposta(x.customer,{day:x.proposal.day,parts},person))]);
  const simultaneo=profile.smartBooking&&parts.length===2&&parts[0].person!==parts[1].person&&parts[0].time===parts[1].time&&parts.every(p=>p.services.length===1)&&parts.some(p=>p.services[0]==='Manicure')&&parts.some(p=>p.services[0]==='Pedicure');
  const sequencia=profile.multiBooking&&parts.length>1&&!simultaneo;
  if(simultaneo)a.push(['Confirmar simultâneos',()=>open('parallel',x,true,null,{day:x.proposal.day,parts})]);
  else if(sequencia)a.push(['Confirmar sequência',()=>open('group',x,true,null,{day:x.proposal.day,parts})]);
  else for(const slot of parts)a.push(['Confirmar '+slot.services.join(' + '),()=>open('new',x,true,{...slot,day:x.proposal.day})]);
 }
 if(!done&&!parts.length)a.push(buscar);
 if(!done)extras.push(['Copiar resposta',()=>copy('Olá, '+(x.contactName||x.customer)+'! Recebemos seu pedido. Vamos conferir os horários e te responder. Por enquanto, a vaga ainda não está reservada.')]);
 const pending=x.remaining.length===0?'Agendado':x.remaining.length<x.services.length?'Parcial':x.source==='site'&&profile.operational&&x.status==='pendente'?'Aguardando contato pelo WhatsApp':labels[x.status];
 return line(x.customer,[x.source==='site'?(profile.operational?'Pedido do site · '+referenciaPedido(x.id):'Recebido pelo site'):'',x.contactName?'Contato: '+x.contactName:'',x.phone?(profile.operational?'WhatsApp: ':'WhatsApp de teste: ')+x.phone:'','Serviços: '+x.services.join(', '),x.remaining.length?'Falta agendar: '+x.remaining.join(', '):'',x.day?'Preferência: '+x.day.split('-').reverse().join('/')+' '+(x.time||''):'',x.people?.length?x.people.map(person).join(', '):'',...(!done&&parts.length?['Proposta preparada. Confirme o horário só depois de combinar com o cliente.',...parts.map(slot=>rotuloVaga(x.proposal.day,slot,person))]:[])],a,extras,x.status==='encerrado'?'encerrado':pending,parts.length?parts.length+1:1);
}
async function refresh(){
 const seq=++requestSeq,target=view, key=target==='agenda'?'agenda':target==='fila'?'fila':'contagens';
 $(key).replaceChildren(node('li','Consultando…'));
 if(target==='agenda')$('mapa').replaceChildren(node('p','Consultando agendas…'));
 try{
  if(target==='agenda'&&profile.consultation){
   const day=$('dia').value;
   $('ontem').disabled=day<=today;
   const d=await api({action:'real-day',day});
   if(seq!==requestSeq)return;
   const lanes=new Map(d.lanes.map(l=>[l.id,l]));
   const selected=profile.people.filter(x=>!$('filtro').value||$('filtro').value===x.id);
   message('Google Agenda consultado · Porto Velho');
   mostrarMapa($('mapa'),{day,now:agoraEmPortoVelho(),
    people:selected.map(x=>({...x,...lanes.get(x.id)})),consultavel:false,real:true});
  }else if(target==='agenda'){
   const d=await api({action:'day',day:$('dia').value});
   if(seq!==requestSeq)return;
   pauseActions=d.pending||d.divergence;
   $('criar').disabled=pauseActions;
   const fonte=profile.operational?'o Google Agenda':'a agenda de teste';
   message(d.divergence?'A agenda foi alterada fora do painel. Confira '+fonte+' antes de confirmar.':d.pending?'Há uma operação pendente. Confira '+fonte+' antes de confirmar outro horário.':d.rows.some(x=>x.blockConflict)?'Há um bloqueio sobre um atendimento confirmado. Ele foi mantido; confira '+fonte+'.':profile.operational?'Google Agenda consultado · Porto Velho':'Agendas de teste consultadas.');
   const rs=d.rows.filter(x=>!$('filtro').value||$('filtro').value===x.person).sort((a,b)=>a.time.localeCompare(b.time));
   const lanes=new Map((d.lanes||[]).map(l=>[l.id,l]));
   const consultavel=recepcao()&&!pauseActions&&!profile.operational;
   $('mapa-dica').hidden=!(consultavel||profile.operational);
   mostrarMapa($('mapa'),{day:$('dia').value,now:agoraEmPortoVelho(),
    people:profile.people.filter(x=>!$('filtro').value||$('filtro').value===x.id).map(x=>({...x,...lanes.get(x.id)})),
    consultavel,real:profile.operational,escolher:janela=>abrirBusca({day:janela.day,janela})});
   summary(rs,$('dia').value);
   showRows($(key),agrupar(rs),listGroup,'Nenhum registro do painel nesta data.');
  }else if(target==='fila'){
   const rs=await api({action:'queue'});
   if(seq!==requestSeq)return;
   showRows($(key),rs,listQueue,'Nenhum pedido registrado.');message(profile.operational?'':'Fila de simulação.');
  }else{
   const rs=await api({action:'report',from:$('de').value,to:$('ate').value});
   if(seq!==requestSeq)return;
   showRows($(key),rs,x=>line(person(x.person),[x.service+' · '+x.total]),'Nenhum serviço concluído neste período.');
   message(profile.operational?'':'Resumo da simulação.');
  }
 }catch(e){if(seq===requestSeq){$(key).replaceChildren();$('turno').hidden=true;if(target==='agenda')$('mapa').replaceChildren(node('p','Horários indisponíveis para consulta. Troque a data ou tente novamente.'));message(e.message);}}
}
function tab(name){
 view=name;
 for(const n of document.querySelectorAll('[data-tab]')){const is=n.dataset.tab===name;n.setAttribute('aria-pressed',String(is));$('tab-'+n.dataset.tab).hidden=!is;}
 return refresh();
}
for(const b of document.querySelectorAll('[data-tab]'))b.addEventListener('click',()=>tab(b.dataset.tab));
for(const id of ['dia','filtro'])$(id).addEventListener('change',()=>{if($('dia').value)refresh();});
for(const [id,delta] of [['ontem',-1],['amanha',1],['hoje',0]])$(id).addEventListener('click',()=>{
 $('dia').value=delta?mudarDia($('dia').value||today,delta):agoraEmPortoVelho().data;refresh();
});
$('relatorio').addEventListener('click',refresh);
$('fone').addEventListener('input',()=>{if(profile?.operational)$('fone').value=mascararWhatsApp($('fone').value);});
$('fechar').addEventListener('click',()=>{dialog.close();slotSeq++;});
dialog.addEventListener('close',()=>{slotSeq++;ctx=null;});
const configurarAgenda=instalarRegras({getServices:()=>profile?.services||[]});
$('agenda-regras').addEventListener('click',configurarAgenda);
$('agenda-manual').addEventListener('click',()=>open('new'));
const abrirBusca=instalarBuscador({
 configurable:()=>profile?.smartBooking===true,canSequence:()=>profile?.multiBooking===true,onConfigure:configurarAgenda,
 getPeople:()=>profile?.people||[],getServices:()=>profile?.services||[],dayNow:()=>today,
 warning:'Escolha o serviço antes de cadastrar o paciente. Buscar não reserva horário.',
 load:a=>api({...a,action:'availability-search'}),
 onChoose:(_,day,slot)=>open('new',null,false,{...slot,day}),
 onParallel:option=>open('parallel',null,false,null,option),
 onSequence:option=>open('group',null,false,null,option),
 onProposal:async(req,option)=>{
  await api({action:'proposal',op:crypto.randomUUID(),id:req.id,option:{day:option.day,parts:option.parts}});
  await refresh();message('Proposta preparada. Copie para o WhatsApp. Nenhuma vaga foi reservada.');
 }
});
$('criar').addEventListener('click',()=>profile.operational&&!profile.smartBooking?open('new'):abrirBusca({day:$('dia').value,preferred:$('filtro').value?[$('filtro').value]:[]}));
$('pedido').addEventListener('click',()=>open('request'));
$('sair').addEventListener('click',async()=>{try{await api({},'logout');location.replace(location.pathname);}catch(e){message(e.message);}});
function services(){return [...$('servicos').querySelectorAll('input:checked')].map(x=>x.value);}
function resetSlot(){slotSeq++;$('vaga').replaceChildren(new Option('Consulte a disponibilidade',''));$('vaga').disabled=true;}
const rota=vaga=>vaga.day.split('-').reverse().join('/')+' às '+vaga.time+' · '+person(vaga.person)+' · '+vaga.services.join(' + ');
function multiplosManual(){
 return Boolean(profile?.multiBooking&&ctx?.mode==='new'&&!ctx.smart&&services().length>1&&!$('mesma-profissional').checked);
}
function paraleloManual(){
 return multiplosManual()&&$('ativar-simultaneo').checked&&services().length===2&&services().includes('Manicure')&&services().includes('Pedicure');
}
const grupo=$('grupo-manual');
function partesManuais(){
 return [...grupo.querySelectorAll('fieldset')].map(row=>({services:[row.dataset.service],person:row.querySelector('select').value,
  time:row.querySelector('input[type=time]').value,duration:Number(row.querySelector('input[type=number]').value)}));
}
function sincronizarHorasManuais(){
 const rows=[...grupo.querySelectorAll('input[type=time]')],sim=paraleloManual();
 rows.slice(1).forEach(x=>{x.readOnly=sim;if(sim)x.value=rows[0].value;});
}
function editarPartesManuais(ss){
 const prior=new Map(partesManuais().map(p=>[p.services[0],p]));
 const content=ss.map((service,i)=>{
  const old=prior.get(service), row=node('fieldset',''), title=node('legend',service);
  row.className='grupo-servico';row.dataset.service=service;row.append(title);
  const select=node('select','');
  select.required=true;select.append(new Option('Selecione a profissional',''),...profile.people.map(x=>new Option(x.name,x.id)));
  select.value=old?.person||(i===0?$('prof').value:'');
  const time=node('input','');time.type='time';time.step='900';time.required=true;time.value=old?.time||'';
  const duration=node('input','');duration.type='number';duration.required=true;duration.min='5';duration.max='180';duration.step='1';duration.inputMode='numeric';
  duration.value=old?.duration||'';
  for(const [caption,input] of [['Profissional',select],['Horário',time],['Duração (min)',duration]]){
   const label=node('label',caption);input.setAttribute('aria-label',service+' · '+caption);label.append(input);row.append(label);
  }
  return row;
 });
 grupo.replaceChildren(...content);sincronizarHorasManuais();
}
grupo.addEventListener('change',sincronizarHorasManuais);
function atualizarCamposOperacao(){
 if(!profile?.operational||!ctx)return;
 const req=ctx.mode==='request', smart=ctx.smart, multi=multiplosManual(), ss=services(), novo=ctx.mode==='new'&&!smart&&ss.length>1;
 const pode=multi&&ss.length===2&&ss.includes('Manicure')&&ss.includes('Pedicure');
 if(!pode)$('ativar-simultaneo').checked=false;
 $('modo-multiplos').hidden=!novo;
 $('modo-simultaneo').hidden=!pode;
 grupo.hidden=!multi;
 if(multi)editarPartesManuais(ss);else grupo.replaceChildren();
 $('campo-duracao').hidden=multi;
 $('duracao').required=!req&&!smart&&!multi;
 $('campo-prof').hidden=req||Boolean(ctx.parallel)||multi;
 $('prof').required=!req&&!ctx.parallel&&!multi;
 $('disponibilidade').hidden=req||Boolean(ctx.parallel)||multi;
 $('prof').labels[0].textContent='Profissional (obrigatória)';
}
function abrirSlots(rs){
 $('vaga').replaceChildren(new Option(rs.length?'Selecione um horário':'Sem horário livre',''),...rs.map(s=>new Option(s,s)));
 $('vaga').disabled=!rs.length;
}
function open(mode,x=null,linked=false,vaga=null,parallel=null){
 form.reset();grupo.replaceChildren();
 const smart=Boolean(profile.smartBooking&&(vaga||parallel));
 ctx={mode,x,linked,parallel,smart,op:crypto.randomUUID()};
 const req=mode==='request', move=mode==='move';
 const chosen=parallel?.parts||[];
 const nota=$('paralelo');nota.hidden=!parallel;nota.replaceChildren();
 if(parallel)nota.append(node('strong',mode==='group'?'Serviços em sequência':'Mesmo horário, duas profissionais'),...chosen.map(v=>node('p',rotuloVaga(parallel.day,v,person))));
 $('resumo-vaga').hidden=!vaga;
 $('resumo-vaga').textContent=vaga?rota(vaga):'';
 $('titulo').textContent=mode==='group'?'Confirmar sequência de serviços':parallel?'Confirmar atendimento simultâneo':req?'Registrar pedido':move?'Remarcar atendimento':'Confirmar atendimento';
 $('cliente').value=x?.customer||'';$('contato').value=x?.contactName||'';$('fone').value=x?.phone||'';
 $('cliente').readOnly=$('contato').readOnly=$('fone').readOnly=Boolean(x);
 $('campo-prof').hidden=req||Boolean(parallel);$('campo-pref').hidden=!req;$('campo-hora').hidden=!req;
 $('prof').required=!req&&!parallel;
 $('pref').required=Boolean(req&&profile.operational);
 $('pref').labels[0].textContent=profile.operational?'Profissional para o pedido (obrigatória)':'Preferências (opcional)';
 $('prof').disabled=req||move||smart;$('prof').value=vaga?.person||x?.person||(profile.operational&&!req?$('filtro').value:'');
 $('data').disabled=$('hora').disabled=$('pref').disabled=Boolean(parallel)||smart;
 $('hora').value=chosen[0]?.time||'';
 for(const o of $('pref').options)o.selected=chosen.some(v=>v.person===o.value);
 $('data').value=parallel?.day||vaga?.day||x?.day||(req?'':$('dia').value);$('data').required=!req;
 $('disponibilidade').hidden=req||Boolean(parallel);$('salvar').textContent=mode==='group'?'Confirmar todos os serviços':parallel?'Confirmar os dois serviços':req?'Adicionar à fila':move?'Confirmar novo horário':'Confirmar agendamento';$('erro').textContent='';$('buscar').disabled=false;$('salvar').disabled=false;form.dataset.busy='';
 $('servicos').replaceChildren(...(move?x.services:linked?x.remaining:profile.services).map(s=>{
  const l=node('label','');const b=document.createElement('input');b.type='checkbox';b.value=s;b.checked=move||Boolean(vaga?.services.includes(s))||chosen.some(v=>v.services.includes(s));b.disabled=move||Boolean(parallel)||smart;l.append(b,node('span',s));return l;
 }));
 const real=profile.operational&&!req&&!smart;
 $('buscar').hidden=smart;
 $('regras-operacao').hidden=!real;
 $('jornada-conferida').required=Boolean(real);
 $('duracao').required=Boolean(real);
 $('duracao').readOnly=move;
 $('duracao').value=smart&&vaga?String(vaga.duration):move&&x?.duration?String(x.duration):'';
 atualizarCamposOperacao();
 resetSlot();
 if(vaga){$('vaga').replaceChildren(new Option(vaga.time+' (revalidado ao salvar)',vaga.time));$('vaga').disabled=false;}
 dialog.showModal();
}
for(const id of ['prof','data','servicos','duracao','mesma-profissional','ativar-simultaneo'])$(id).addEventListener('change',()=>{$('resumo-vaga').hidden=true;atualizarCamposOperacao();resetSlot();});
$('buscar').addEventListener('click',async()=>{
 const seq=++slotSeq;
 $('vaga').disabled=true;$('erro').textContent='Consultando…';
 try{
  const acao={action:'availability',day:$('data').value}, id=$('prof').value;
  if(profile.operational&&(!id||!acao.day||!services().length||!$('duracao').value||!$('duracao').checkValidity()))throw new Error('Escolha a profissional, os serviços, a data e a duração.');
  const result=await api({...acao,person:id,services:services(),id:ctx?.mode==='move'?ctx.x.id:null,...(profile.operational?{duration:Number($('duracao').value)}:{})});
  if(seq!==slotSeq)return;
  abrirSlots(result);$('erro').textContent='';
 }catch(e){if(seq===slotSeq)$('erro').textContent=e.message;}
});
form.addEventListener('submit',async e=>{
 e.preventDefault();if(!ctx||form.dataset.busy)return;
 const {mode,x,linked,op,parallel,smart}=ctx,ss=services();
 if(!ss.length){$('erro').textContent='Selecione o serviço.';return;}
 const a={action:mode,op,customer:$('cliente').value,contactName:$('contato').value,phone:$('fone').value,day:$('data').value,services:ss};
 const sim=paraleloManual();
 if(parallel){a.parts=parallel.parts.map(v=>({person:v.person,time:v.time,services:v.services,...(smart?{duration:v.duration}:{})}));if(linked)a.requestId=x.id;}
 else if(multiplosManual()){
  const parts=partesManuais();
  if(parts.some(p=>!p.person||!p.time||!p.duration)){$('erro').textContent='Escolha a profissional, o horário e a duração de cada serviço.';return;}
  if(sim&&new Set(parts.map(p=>p.person)).size!==2){$('erro').textContent='Para atender ao mesmo tempo, selecione duas profissionais distintas.';return;}
  const min=t=>Number(t.slice(0,2))*60+Number(t.slice(3));
  const ord=[...parts].sort((a,b)=>a.time.localeCompare(b.time));
  if(!sim&&ord.some((p,i)=>i&&min(p.time)<min(ord[i-1].time)+ord[i-1].duration)){$('erro').textContent='Os horários em sequência não podem se sobrepor.';return;}
  a.action=sim?'parallel':'group';a.parts=parts;
  if(linked)a.requestId=x.id;
 }
 else if(mode==='request'){
  a.time=$('hora').value;a.people=[...$('pref').selectedOptions].map(o=>o.value);
  if(profile.operational&&(!a.people.length||a.people.length>ss.length)){$('erro').textContent='Selecione pelo menos uma profissional, sem ultrapassar o número de serviços.';return;}
 }
 else{a.person=$('prof').value;if(!a.person){$('erro').textContent='Selecione a profissional.';return;}a.time=$('vaga').value;if(!a.time){$('erro').textContent='Consulte e selecione um horário.';return;}if(linked)a.requestId=x.id;if(mode==='move'){a.id=x.id;a.rev=x.rev;}}
 if(profile.operational&&mode!=='request'){a.duration=Number($('duracao').value);a.staffChecked=smart||$('jornada-conferida').checked;if(smart)a.ruleChecked=true;}
 form.dataset.busy='1';$('salvar').disabled=true;$('fechar').disabled=true;
 try{
  await api(a);
  dialog.close();
  if(a.action==='parallel'||a.action==='group'){
   $('dia').value=parallel?.day||a.day;$('filtro').value='';modos('atendimentos');
   await tab('agenda');message(a.action==='group'?'Serviços em sequência confirmados no Google Agenda.':profile.operational?'Os dois serviços foram confirmados no mesmo horário no Google Agenda.':'Os dois serviços foram confirmados no mesmo horário nas agendas de teste.');
  }else{
   if(mode!=='request'&&!linked){$('dia').value=a.day;modos('atendimentos');}
   await refresh();message(mode==='request'?'Pedido recebido. Nenhum horário foi reservado.':profile.operational?'Horário confirmado no Google Agenda.':'Horário gravado na agenda de teste.');
  }
 }catch(e){$('erro').textContent=e.message;}
 finally{form.dataset.busy='';$('salvar').disabled=false;$('fechar').disabled=false;}
});
dialog.addEventListener('cancel',e=>{if(form.dataset.busy)e.preventDefault();});
$('acesso').addEventListener('submit',async event=>{
 event.preventDefault();
 if($('acesso-enviar').disabled)return;
 $('acesso-enviar').disabled=true;
 $('acesso-erro').hidden=true;
 try{
  const sessao=await api({login:$('acesso-usuario').value,code:$('acesso-codigo').value},'login');
  $('acesso-codigo').value='';
  if(sessao?.firstAccess){location.assign('/gestao/primeiro-acesso/');return;}
  location.replace(location.pathname);
 }catch(e){
  $('acesso-codigo').value='';
  $('acesso-erro').textContent=e.message;
  $('acesso-erro').hidden=false;
  $('acesso-codigo').focus();
 }finally{$('acesso-enviar').disabled=false;}
});
for(const id of ['dia','de','ate'])$(id).value=today;
try{
 profile=await api({action:'profile'});
 const opts=profile.people;
 for(const id of ['filtro','prof','pref'])$(id).append(...opts.map(x=>new Option(x.name,x.id)));
 $('filtro').prepend(new Option('Todas as profissionais','',true,true));
 $('prof').prepend(new Option('Selecione','',true,true));
 for(const n of document.querySelectorAll('[data-tab]'))n.hidden=profile.role==='profissional'?n.dataset.tab!=='agenda':profile.role==='financeiro'?n.dataset.tab!=='relatorio':false;
 $('voltar-modulos').hidden=profile.role!=='admin';
 $('filtro-profissional').hidden=profile.people.length<2;
 if(profile.consultation){
  $('contexto-agenda').textContent='Agendas reais da TAY · Somente consulta';
  $('agenda-modos').hidden=true;
  $('horarios-dia').setAttribute('aria-label','Intervalos sem eventos no Google Agenda');
  $('mapa-dica').textContent='Intervalos sem eventos no horário da clínica. Verifique a jornada da profissional e a duração do serviço antes de agendar.';
  for(const b of document.querySelectorAll('[data-tab]'))b.hidden=b.dataset.tab!=='agenda';
  $('dia').min=today;
  $('ontem').disabled=$('dia').value<=today;
 }else if(profile.operational){
  $('contexto-agenda').textContent='Gestão da agenda · Google Agenda integrado';
  $('criar').textContent=profile.smartBooking?'Buscar por serviço':'Novo agendamento';
  $('agenda-manual').hidden=!profile.smartBooking;$('agenda-regras').hidden=!profile.smartBooking;
  $('modo-horarios').textContent='Consultar horários';
  $('tab-relatorio').querySelector('.modal-dica').textContent='Serviços marcados como concluídos no painel. Eventos lançados diretamente no Google Agenda não entram neste relatório.';
  $('mapa-dica').textContent='Intervalos sem eventos no horário da clínica. Confira a jornada da profissional antes de confirmar.';
  $('cliente').placeholder='Nome completo';
  $('contato').placeholder='Nome do responsável';
  $('fone').labels[0].textContent='WhatsApp com DDD';
  $('fone').placeholder='(69) 9XXXX-XXXX';
 }else $('contexto-agenda').textContent='Simulação. Use apenas dados fictícios.';
 $('criar').hidden=profile.consultation||!recepcao();$('sessao').hidden=false;$('sair').hidden=false;
 tab(profile.role==='financeiro'?'relatorio':'agenda');
}catch(e){
 message(e.status===401?'Entre para consultar a agenda.':e.message);
 $('entrada').hidden=false;
 $('acesso').hidden=e.status!==401;
}
