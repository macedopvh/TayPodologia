import { agruparAtendimentos, agoraEmPortoVelho, mudarDia, podeAvisarAtraso } from '../agenda.mjs';
import { instalarBuscador, rotuloVaga, textoProposta } from '../vagas.mjs';
import { mostrarMapa, instalarModos } from '../painel-dia.mjs';
import { api } from '../../homologacao/conexao.mjs';
const $=id=>document.getElementById(id), msg=$('msg'), dialog=$('editor'), form=$('form');
const today=new Intl.DateTimeFormat('sv-SE',{year:'numeric',month:'2-digit',day:'2-digit',timeZone:'America/Porto_Velho'}).format();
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
const agrupar=itens=>agruparAtendimentos(itens,x=>({grupo:x.groupId,pedido:x.requestId,estado:x.status,dia:x.day,hora:x.time,profissional:x.person,servicos:x.services}));
function listDay(x,agrupado=false){
 const actions=[], extras=[];
 if(recepcao()&&!pauseActions){
  if(x.status==='confirmado')extras.push(['Copiar confirmação para WhatsApp',()=>copy('Olá, '+(x.contactName||x.customer)+'! O horário de '+x.customer+' na Tay está confirmado para '+x.day.split('-').reverse().join('/')+' às '+x.time+'.')]);
  if(podeAvisarAtraso(x.status))extras.push(['Copiar aviso de atraso para WhatsApp',()=>copy('Olá, '+(x.contactName||x.customer)+'! Aqui é da recepção da Tay. O atendimento de '+x.customer+' das '+x.time+' sofreu um atraso. Pedimos desculpas e vamos te atualizar por aqui.')]);
  if(x.status==='confirmado')actions.push(['Registrar chegada',()=>operation({action:'status',id:x.id,rev:x.rev,status:'chegou'},'Chegada registrada.')]);
  if(x.status==='confirmado')extras.unshift(['Remarcar atendimento',()=>open('move',x)],['Não compareceu',()=>{if(confirm('Registrar ausência?'))operation({action:'status',id:x.id,rev:x.rev,status:'falta'},'Ausência registrada.');}]);
  if(['confirmado','chegou'].includes(x.status))extras.push(['Cancelar atendimento',()=>{if(confirm('Cancelar e liberar o horário de teste?'))operation({action:'status',id:x.id,rev:x.rev,status:'cancelado'},'Atendimento cancelado.');}]);
  if(['chegou','em_atendimento'].includes(x.status)){
   const next=x.status==='chegou'?'em_atendimento':'concluido';
   actions.push([next==='concluido'?'Concluir atendimento':'Iniciar atendimento',()=>operation({action:'status',id:x.id,rev:x.rev,status:next},'Atendimento atualizado.')]);
  }
 }
 return line(agrupado?person(x.person):x.time+' · '+x.customer,[agrupado?x.services.join(', '):person(x.person)+' · '+x.services.join(', '),x.contactName?'Contato: '+x.contactName:''],actions,extras,x.status);
}
function listGroup(group){
 if(group.length===1)return listDay(group[0]);
 const bloco=node('li',''), filhos=node('ul',''), selo=node('span','Atendimento simultâneo');
 bloco.className='atendimento-simultaneo';filhos.className='lista';selo.className='selo-simultaneo';
 filhos.append(...group.map(x=>listDay(x,true)));
 bloco.append(node('strong',group[0].time+' · '+group[0].customer),selo,filhos);return bloco;
}
function listQueue(x){
 const done=x.status==='encerrado'||!x.remaining.length;
 const buscar=['Buscar horários',()=>abrirBusca({day:x.day||today,hour:x.time,request:{id:x.id,customer:x.customer},services:x.remaining,preferred:x.people||[]})];
 const a=[], extras=done?[]:[['Aguardar retorno',()=>operation({action:'queue-status',id:x.id,status:'aguardando'},'Pedido atualizado.')],['Encerrar',()=>{if(confirm('Encerrar sem cancelar horários já confirmados?'))operation({action:'queue-status',id:x.id,status:'encerrado'},'Pedido encerrado.');}]];
 if(x.status==='encerrado')a.push(['Reabrir pedido',()=>operation({action:'queue-status',id:x.id,status:'pendente'},'Pedido reaberto.')]);
 const parts=x.proposal?.parts.filter(slot=>slot.services.every(s=>x.remaining.includes(s)))||[];
 if(!done&&parts.length){
  extras.unshift(buscar);
  a.push(['Copiar proposta para WhatsApp',()=>copy(textoProposta(x.customer,{day:x.proposal.day,parts},person))]);
  for(const slot of parts)a.push(['Confirmar '+slot.services.join(' + '),()=>open('new',x,true,{...slot,day:x.proposal.day})]);
 }
 if(!done&&!parts.length)a.push(buscar);
 if(!done)extras.push(['Copiar resposta',()=>copy('Olá, '+(x.contactName||x.customer)+'! Recebemos seu pedido. Vamos conferir os horários e te responder. Por enquanto, a vaga ainda não está reservada.')]);
 const pending=x.remaining.length===0?'Agendado':x.remaining.length<x.services.length?'Parcial':labels[x.status];
 return line(x.customer,[x.source==='site'?'Recebido pelo site':'',x.contactName?'Contato: '+x.contactName:'',x.phone?'WhatsApp de teste: '+x.phone:'','Serviços: '+x.services.join(', '),x.remaining.length?'Falta agendar: '+x.remaining.join(', '):'',x.day?'Preferência: '+x.day.split('-').reverse().join('/')+' '+(x.time||''):'',x.people?.length?x.people.map(person).join(', '):'',...(!done&&parts.length?['Proposta preparada. Confirme o horário só depois de combinar com o cliente.',...parts.map(slot=>rotuloVaga(x.proposal.day,slot,person))]:[])],a,extras,x.status==='encerrado'?'encerrado':pending,parts.length?parts.length+1:1);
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
   message(d.divergence?'A agenda foi alterada fora do painel. Confira a agenda de teste antes de confirmar.':d.pending?'Há uma operação pendente. Confira a agenda de teste antes de confirmar outro horário.':d.rows.some(x=>x.blockConflict)?'Há um bloqueio sobre um atendimento confirmado. Ele foi mantido; confira a agenda de teste.':'Agendas de teste consultadas.');
   const rs=d.rows.filter(x=>!$('filtro').value||$('filtro').value===x.person).sort((a,b)=>a.time.localeCompare(b.time));
   const lanes=new Map((d.lanes||[]).map(l=>[l.id,l]));
   const consultavel=recepcao()&&!pauseActions;
   $('mapa-dica').hidden=!consultavel;
   mostrarMapa($('mapa'),{day:$('dia').value,now:agoraEmPortoVelho(),
    people:profile.people.filter(x=>!$('filtro').value||$('filtro').value===x.id).map(x=>({...x,...lanes.get(x.id)})),
    consultavel,escolher:janela=>abrirBusca({day:janela.day,janela})});
   summary(rs,$('dia').value);
   showRows($(key),agrupar(rs),listGroup,'Nenhum registro do painel nesta data.');
  }else if(target==='fila'){
   const rs=await api({action:'queue'});
   if(seq!==requestSeq)return;
   showRows($(key),rs,listQueue,'Nenhum pedido registrado.');message('Fila de simulação.');
  }else{
   const rs=await api({action:'report',from:$('de').value,to:$('ate').value});
   if(seq!==requestSeq)return;
   showRows($(key),rs,x=>line(person(x.person),[x.service+' · '+x.total]),'Nenhum serviço concluído neste período.');
   message('Resumo da simulação.');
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
$('fechar').addEventListener('click',()=>{dialog.close();slotSeq++;});
dialog.addEventListener('close',()=>{slotSeq++;ctx=null;});
const abrirBusca=instalarBuscador({
 getPeople:()=>profile?.people||[],getServices:()=>profile?.services||[],dayNow:()=>today,
 warning:'Escolha o serviço antes de cadastrar o paciente. Buscar não reserva horário.',
 load:a=>api({...a,action:'availability-search'}),
 onChoose:(_,day,slot)=>open('new',null,false,{...slot,day}),
 onParallel:option=>open('parallel',null,false,null,option),
 onProposal:async(req,option)=>{
  await api({action:'proposal',op:crypto.randomUUID(),id:req.id,option:{day:option.day,parts:option.parts}});
  await refresh();message('Proposta preparada. Copie para o WhatsApp. Nenhuma vaga foi reservada.');
 }
});
$('criar').addEventListener('click',()=>abrirBusca({day:$('dia').value,preferred:$('filtro').value?[$('filtro').value]:[]}));
$('pedido').addEventListener('click',()=>open('request'));
$('sair').addEventListener('click',async()=>{try{await api({},'logout');location.replace(location.pathname);}catch(e){message(e.message);}});
function services(){return [...$('servicos').querySelectorAll('input:checked')].map(x=>x.value);}
function resetSlot(){slotSeq++;$('vaga').replaceChildren(new Option('Consulte a disponibilidade',''));$('vaga').disabled=true;}
const rota=vaga=>vaga.day.split('-').reverse().join('/')+' às '+vaga.time+' · '+person(vaga.person)+' · '+vaga.services.join(' + ');
function open(mode,x=null,linked=false,vaga=null,parallel=null){
 form.reset();ctx={mode,x,linked,parallel,op:crypto.randomUUID()};
 const req=mode==='request', move=mode==='move';
 const chosen=parallel?.parts||[];
 const nota=$('paralelo');nota.hidden=!parallel;nota.replaceChildren();
 if(parallel)nota.append(node('strong','Mesmo horário, duas profissionais'),...chosen.map(v=>node('p',rotuloVaga(parallel.day,v,person))));
 $('resumo-vaga').hidden=!vaga;
 $('resumo-vaga').textContent=vaga?rota(vaga):'';
 $('titulo').textContent=parallel?'Confirmar atendimento simultâneo':req?'Registrar pedido':move?'Remarcar atendimento':'Confirmar atendimento';
 $('cliente').value=x?.customer||'';$('contato').value=x?.contactName||'';$('fone').value=x?.phone||'';
 $('cliente').readOnly=$('contato').readOnly=$('fone').readOnly=Boolean(x);
 $('campo-prof').hidden=req||Boolean(parallel);$('campo-pref').hidden=!req;$('campo-hora').hidden=!req;
 $('prof').disabled=req||move;$('prof').value=vaga?.person||x?.person||'';
 $('data').disabled=$('hora').disabled=$('pref').disabled=Boolean(parallel);
 $('hora').value=chosen[0]?.time||'';
 for(const o of $('pref').options)o.selected=chosen.some(v=>v.person===o.value);
 $('data').value=parallel?.day||vaga?.day||x?.day||(req?'':$('dia').value);$('data').required=!req;
 $('disponibilidade').hidden=req||Boolean(parallel);$('salvar').textContent=parallel?'Confirmar os dois serviços':req?'Adicionar à fila':move?'Confirmar novo horário':'Confirmar agendamento';$('erro').textContent='';$('buscar').disabled=false;$('salvar').disabled=false;form.dataset.busy='';
 $('servicos').replaceChildren(...(move?x.services:linked?x.remaining:profile.services).map(s=>{
  const l=node('label','');const b=document.createElement('input');b.type='checkbox';b.value=s;b.checked=move||Boolean(vaga?.services.includes(s))||chosen.some(v=>v.services.includes(s));b.disabled=move||Boolean(parallel);l.append(b,node('span',s));return l;
 }));
 resetSlot();
 if(vaga){$('vaga').replaceChildren(new Option(vaga.time+' (revalidado ao salvar)',vaga.time));$('vaga').disabled=false;}
 dialog.showModal();
}
for(const id of ['prof','data','servicos'])$(id).addEventListener('change',()=>{$('resumo-vaga').hidden=true;resetSlot();});
$('buscar').addEventListener('click',async()=>{
 const seq=++slotSeq;
 $('vaga').disabled=true;$('erro').textContent='Consultando…';
 try{
  const r=await api({action:'availability',person:$('prof').value,day:$('data').value,services:services(),id:ctx?.mode==='move'?ctx.x.id:null});
  if(seq!==slotSeq)return;
  $('vaga').replaceChildren(new Option(r.length?'Selecione um horário':'Sem horário livre',''),...r.map(s=>new Option(s,s)));
  $('vaga').disabled=!r.length;$('erro').textContent='';
 }catch(e){if(seq===slotSeq)$('erro').textContent=e.message;}
});
form.addEventListener('submit',async e=>{
 e.preventDefault();if(!ctx||form.dataset.busy)return;
 const {mode,x,linked,op,parallel}=ctx,ss=services();
 if(!ss.length){$('erro').textContent='Selecione o serviço.';return;}
 const a={action:mode,op,customer:$('cliente').value,contactName:$('contato').value,phone:$('fone').value,day:$('data').value,services:ss};
 if(parallel){a.parts=parallel.parts.map(v=>({person:v.person,time:v.time,services:v.services}));}
 else if(mode==='request'){a.time=$('hora').value;a.people=[...$('pref').selectedOptions].map(o=>o.value);}
 else{a.person=$('prof').value;a.time=$('vaga').value;if(!a.time){$('erro').textContent='Consulte e selecione um horário.';return;}if(linked)a.requestId=x.id;if(mode==='move'){a.id=x.id;a.rev=x.rev;}}
 form.dataset.busy='1';$('salvar').disabled=true;$('fechar').disabled=true;
 try{
  await api(a);
  dialog.close();
  if(parallel){
   $('dia').value=parallel.day;$('filtro').value='';modos('atendimentos');
   await tab('agenda');message('Os dois serviços foram confirmados no mesmo horário nas agendas de teste.');
  }else{
   if(mode!=='request'&&!linked){$('dia').value=a.day;modos('atendimentos');}
   await refresh();message(mode==='request'?'Pedido recebido. Nenhum horário foi reservado.':'Horário gravado na agenda de teste.');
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
  await api({login:$('acesso-usuario').value,code:$('acesso-codigo').value},'login');
  $('acesso-codigo').value='';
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
 }else $('contexto-agenda').textContent='Simulação. Use apenas dados fictícios.';
 $('criar').hidden=profile.consultation||!recepcao();$('sessao').hidden=false;$('sair').hidden=false;
 tab(profile.role==='financeiro'?'relatorio':'agenda');
}catch(e){
 message(e.status===401?'Entre para consultar a agenda.':e.message);
 $('entrada').hidden=false;
 $('acesso').hidden=e.status!==401;
}
