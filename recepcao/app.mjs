import { PROFISSIONAIS, SERVICOS, DURACOES, agoraEmPortoVelho, dadosFicticios, pedidosFicticios, mudarDia, rotuloData, dataValida, minutos, exibirHora, validarMarcacao, validarMesmoPedido, consultarPedido, podeAvancar, ESTADOS, ABERTOS, validarContato, telefoneNormalizado, calcularLembretes, acoesWhatsapp, textoWhatsapp, linkWhatsapp, buscaCombina, semanaDe, horariosLivres, resumoRealizados, csvRealizados, agruparAtendimentos } from './agenda.mjs';
import { instalarBuscador, rotuloVaga, textoProposta } from './vagas.mjs';

import { mostrarMapa, instalarModos } from './painel-dia.mjs';
import { modoLaboratorio, importarPedidosSite, lerBloqueios, DEMO_AGENDA, PEDIDOS_SITE, BLOQUEIOS, pacienteFicticio,contatoFicticio,telefoneFicticio } from '../homologacao/dados.mjs';
const noLaboratorio=modoLaboratorio(location.search);
const $=id=>document.getElementById(id);
const chave=DEMO_AGENDA;
const dia=$('dia'), filtro=$('filtro'), situacao=$('situacao'), lista=$('lista');
const editor=$('editor'), form=$('formulario'), fila=$('lista-pedidos'), formPedido=$('form-pedido');
const erro=$('erro'), confirmacao=$('cancelamento'), avisos=$('avisos');
const hoje=()=>agoraEmPortoVelho().data;
const comTelefone=a=>({...a,telefone:a.telefone||'550090000'+(a.cliente.match(/\d+$/)?.[0]||'00').padStart(4,'0')});
let dados={agenda:dadosFicticios(hoje()).map(comTelefone),pedidos:pedidosFicticios(hoje()).map(comTelefone)};
let usaArmazenamento=true, editando=null, pedidoAtual=null, alvo=null, avisoAtual=null, vagaInicial=null;

function ler() {
 if(!usaArmazenamento)return dados;
 try {
  const valor=localStorage.getItem(chave);
  const lido=valor?JSON.parse(valor):dados;
  if(Array.isArray(lido)){
   dados={agenda:lido.map(comTelefone),pedidos:pedidosFicticios(hoje()).map(comTelefone)};
   localStorage.setItem(chave,JSON.stringify(dados));return dados;
  }
  if(!Array.isArray(lido.agenda)||!Array.isArray(lido.pedidos))throw new Error();
  const pedidos=importarPedidosSite(lido.pedidos);
  if(!valor||pedidos.length!==lido.pedidos.length){
   const novo={...lido,pedidos};localStorage.setItem(chave,JSON.stringify(novo));return novo;
  }
  return lido;
 } catch {
  usaArmazenamento=false;
  document.querySelector('.aviso').textContent='Use dados fictícios. Seu navegador não está salvando as alterações após recarregar. Nada será enviado.';
  return dados;
 }
}
function salvar(novos) {
 if(usaArmazenamento)try{localStorage.setItem(chave,JSON.stringify(novos));}catch{throw new Error('Não foi possível salvar neste navegador.');}
 dados=novos;
}
const bloqueiosDaDemo=()=>{try{return lerBloqueios();}catch{return [];}};
const agendaComBloqueios=agenda=>{
 const blocos=bloqueiosDaDemo().map(b=>({...b,estado:'confirmado'}));
 return [...agenda,...blocos];
};
const agendaDoDia=()=>agendaComBloqueios(ler().agenda);
const validarFicticio=a=>{
 if(noLaboratorio&&(!pacienteFicticio(a.cliente)||!contatoFicticio(a.contato)||!telefoneFicticio(a.telefone)))throw Error('Use apenas Cliente teste, Contato teste e WhatsApp (00) 90000-0000.');
};
function el(tag,txt,classe) {
 const e=document.createElement(tag);
 if(txt)e.textContent=txt;
 if(classe)e.className=classe;
 return e;
}
const escolha=(form,n)=>[...form.querySelectorAll('input[name="'+n+'"]:checked')].map(b=>b.value);
const rascunho=(erro,txt)=>{erro.textContent=txt;erro.hidden=!txt;};
const notificar=txt=>{$('feedback').textContent=txt;};
function adicionarOpcoes(destino,nome,opcoes){
 for(const valor of opcoes){
  const b=document.createElement('input');b.type='checkbox';b.name=nome;b.value=valor;
  const l=el('label');l.append(b,el('span',valor));destino.append(l);
 }
}
function botao(acao,texto,item){
 const b=el('button',texto);
 b.type='button';b.dataset.acao=acao;b.dataset.id=item.id;
 b.setAttribute('aria-label',texto+' '+item.cliente);
 return b;
}
function formatarTel(t){
 const n=telefoneNormalizado(t);
 if(!n)return 'WhatsApp não registrado';
 return '+55 ('+n.slice(2,4)+') '+n.slice(4,-4)+'-'+n.slice(-4);
}
for(const n of PROFISSIONAIS){filtro.add(new Option(n,n));$('rel-prof').add(new Option(n,n));$('profissional').add(new Option(n,n));}
adicionarOpcoes($('servicos'),'servico',SERVICOS);
adicionarOpcoes($('pedido-servicos'),'servico',SERVICOS);
adicionarOpcoes($('pedido-profs'),'preferencia',PROFISSIONAIS);

const modos=instalarModos();
const visoes=['agenda','pedidos','relatorio'];
function visao(nome){
 notificar('');
 $('novo').hidden=nome!=='agenda';
 for(const n of visoes){
  $('painel-'+n).hidden=n!==nome;$('ver-'+n).setAttribute('aria-pressed',String(n===nome));
 }
}
let linhasRelatorio=[];
function renderRelatorio(){
 try {
  linhasRelatorio=resumoRealizados(dados.agenda,$('rel-de').value,$('rel-ate').value,$('rel-prof').value);
  const total=linhasRelatorio.reduce((n,x)=>n+x.atendimentos,0);
  $('rel-total').textContent=total?total+' atendimento(s) concluído(s) no período.':'Nenhum atendimento concluído neste período.';
 }catch(e){linhasRelatorio=[];$('rel-total').textContent=e.message;}
 $('csv-relatorio').disabled=!linhasRelatorio.length;
 $('rel-lista').replaceChildren(...linhasRelatorio.map(l=>{
  const li=el('li',null,'item pedido-item'), box=el('div');
  box.append(el('h3',l.profissional),el('p',l.atendimentos+' atendimento(s) concluído(s)','secundario'));
  const ss=el('ul',null,'rel-servicos');
  for(const [s,n] of l.servicos)ss.append(el('li',s+' · '+n));
  li.append(box,ss);return li;
 }));
}
$('rel-de').value=semanaDe(hoje())[0];$('rel-ate').value=hoje();
for(const id of ['rel-de','rel-ate','rel-prof'])$(id).addEventListener('change',renderRelatorio);
$('csv-relatorio').addEventListener('click',()=>{
 if(!linhasRelatorio.length)return;
 const url=URL.createObjectURL(new Blob([csvRealizados(linhasRelatorio)],{type:'text/csv;charset=utf-8'}));
 const a=el('a');a.href=url;a.download='tay-servicos-'+$('rel-de').value+'-a-'+$('rel-ate').value+'.csv';a.click();
 setTimeout(()=>URL.revokeObjectURL(url),1000);
});
const ROTULO={pendente:'Pendente',aguardando:'Aguardando retorno',parcial:'Parcial',agendado:'Agendado',encerrado:'Encerrado'};
const diaCurto=new Intl.DateTimeFormat('pt-BR',{weekday:'short',day:'numeric',timeZone:'UTC'});
function renderSemana(agora){
 $('semana').replaceChildren(...semanaDe(dia.value).map(data=>{
  const n=dados.agenda.filter(a=>a.data===data&&(!filtro.value||a.profissional===filtro.value)&&!['cancelado','falta'].includes(a.estado)).length;
  const bot=el('button');bot.type='button';bot.dataset.dia=data;
  bot.setAttribute('aria-pressed',String(data===dia.value));
  if(data===agora.data)bot.setAttribute('aria-current','date');
  bot.setAttribute('aria-label',rotuloData(data)+', '+n+' atendimento(s)');
  bot.append(el('strong',diaCurto.format(new Date(data+'T12:00:00Z'))),el('span',n?String(n):'·','conta-dia'));
  return bot;
 }));
}
const agrupar=itens=>agruparAtendimentos(itens,a=>({grupo:a.grupoId,pedido:a.pedidoId,estado:a.estado,dia:a.data,hora:a.hora,profissional:a.profissional,servicos:a.servicos}));
function proximosAtendimentos(diaSelecionado,doDia,agora){
 const grupos=agrupar(doDia.filter(a=>a.estado==='confirmado'&&a.hora>=agora.hora).sort((a,b)=>a.hora.localeCompare(b.hora))).slice(0,2);
 $('proximos').hidden=diaSelecionado!==agora.data;
 $('lista-proximos').replaceChildren(...(grupos.length?grupos.map(g=>el('li',g[0].hora+' · '+g[0].cliente+' · '+g.flatMap(a=>a.servicos).join(' + '))):[el('li','Nenhum horário futuro confirmado para hoje.')]));
}
function acoesExtras(acoes){
 if(!acoes.childElementCount)return null;
 const extras=el('details',null,'mais-acoes');extras.append(el('summary','Outras ações'),acoes);return extras;
}
function render(){
 dados=ler();
 if(!$('painel-relatorio').hidden)renderRelatorio();
 const agora=agoraEmPortoVelho();
 renderSemana(agora);
 const doDia=dados.agenda.filter(a=>a.data===dia.value&&(!filtro.value||a.profissional===filtro.value));
 proximosAtendimentos(dia.value,doDia,agora);
 const semana=new Date(dia.value+'T12:00:00Z').getUTCDay();
 mostrarMapa($('mapa'),{day:dia.value,now:agora,people:PROFISSIONAIS.filter(id=>!filtro.value||filtro.value===id).map(id=>({
  id,name:id,work:semana===0?[]:[[450,semana===6?900:1080]],
  busy:agendaComBloqueios(doDia).filter(a=>a.data===dia.value).filter(a=>a.profissional===id&&!['cancelado','falta'].includes(a.estado)).map(a=>[minutos(a.hora),minutos(a.hora)+a.duracao])
 })),escolher:janela=>abrirBusca({day:janela.day,janela})});
 const listaBloqueios=bloqueiosDaDemo();
 const conflito=doDia.some(a=>!['cancelado','falta'].includes(a.estado)&&listaBloqueios.some(b=>b.data===a.data&&b.profissional===a.profissional&&minutos(a.hora)<minutos(b.hora)+b.duracao&&minutos(b.hora)<minutos(a.hora)+a.duracao));
 $('conflito-bloqueio').hidden=!conflito;
 const nFiltros=Number(Boolean(filtro.value))+Number(situacao.value!=='todos')+Number(Boolean($('busca-agenda').value.trim()));
 $('filtros-ativos').textContent=nFiltros?'('+nFiltros+' ativos)':'';
 for(const s of ['confirmado','chegou','em_atendimento','concluido'])$('n-'+s).textContent=doDia.filter(a=>a.estado===s).length;
 $('titulo-dia').textContent=rotuloData(dia.value);
 const itens=doDia.filter(a=>(situacao.value==='todos'||a.estado===situacao.value)&&buscaCombina(a,$('busca-agenda').value)).sort((a,b)=>a.hora.localeCompare(b.hora)||a.profissional.localeCompare(b.profissional));
 $('contagem').textContent=itens.length+(itens.length===1?' agendamento':' agendamentos');
 $('vazio').hidden=Boolean(itens.length);
 const montarAtendimento=(a,agrupado=false)=>{
  const li=el('li',null,'item'), h=el('div'), sobre=el('div'), ac=el('div',null,'item-acoes');
  h.append(el('time',a.hora+' – '+exibirHora(minutos(a.hora)+a.duracao)));
  if(!agrupado)sobre.append(el('strong',a.cliente));
  sobre.append(el('p',a.profissional+' · '+a.servicos.join(', '),'secundario'),el('span',ESTADOS[a.estado]||a.estado,'estado '+a.estado));
  for(const [s,txt] of [['chegou','Registrar chegada'],['em_atendimento','Iniciar atendimento'],['concluido','Concluir atendimento'],['falta','Não compareceu'],['cancelado','Cancelar']]){
   if(podeAvancar(a,s,agora))ac.append(botao(s,txt,a));
  }
  if(a.estado==='confirmado')ac.append(botao('remarcar','Remarcar',a));
  const whats=botao('whatsapp','Ver opções de WhatsApp',a);whats.classList.add('acao-whatsapp-linha');ac.append(whats);
  const next=ac.querySelector('[data-acao="chegou"],[data-acao="em_atendimento"],[data-acao="concluido"]');
  if(next){next.classList.add('primario');next.remove();}
  const extras=acoesExtras(ac),acoes=el('div',null,'item-acoes');
  if(next)acoes.append(next);
  if(extras)acoes.append(extras);
  li.append(h,sobre,acoes);return li;
 };
 lista.replaceChildren(...agrupar(itens).map(grupo=>{
  if(grupo.length===1)return montarAtendimento(grupo[0]);
  const bloco=el('li',null,'atendimento-simultaneo'), filhos=el('ul',null,'lista');
  bloco.append(el('strong',grupo[0].hora+' · '+grupo[0].cliente),el('span','Atendimento simultâneo','selo-simultaneo'));
  filhos.append(...grupo.map(a=>montarAtendimento(a,true)));bloco.append(filhos);return bloco;
 }));
 const consultados=dados.pedidos.map(p=>({p,...consultarPedido(p,dados.agenda)}));
 $('total-pedidos').textContent='('+consultados.filter(x=>ABERTOS.includes(x.estado)).length+')';
 const tipo=$('filtro-pedidos').value;
 const ps=consultados.filter(x=>(tipo==='todos'||ABERTOS.includes(x.estado)===(tipo==='abertos'))&&buscaCombina(x.p,$('busca-pedidos').value));
 $('vazio-pedidos').hidden=Boolean(ps.length);
 fila.replaceChildren(...ps.map(({p,estado,faltam})=>{
  const li=el('li',null,'item pedido-item'), sobre=el('div'), ac=el('div',null,'item-acoes'), secundarios=el('div',null,'item-acoes');
  sobre.append(el('h3',p.cliente));
  if(p.contato)sobre.append(el('p','Contato: '+p.contato,'secundario'));
  sobre.append(el('p',formatarTel(p.telefone),'secundario'),el('p','Pedido: '+p.servicos.join(', ')));
  if(p.origem==='site')sobre.append(el('p','Recebido pelo site','secundario'));
  const pref=[p.data?rotuloData(p.data):'data flexível',p.hora||'horário flexível',(p.preferencias||[]).join(', ')||'sem preferência de profissional'].join(' · ');
  sobre.append(el('p',pref,'secundario'),el('span',ROTULO[estado],'estado '+estado));
  if(estado==='parcial')sobre.append(el('p','Falta agendar: '+faltam.join(', '),'secundario'));
  if(ABERTOS.includes(estado)){
   const buscar=botao('confirmar-pedido','Buscar horários para este pedido',p);
   let temProposta=false;
   const proposta=p.proposta;
   if(proposta){
    const partes=proposta.parts.map((slot,i)=>({slot,i})).filter(({slot})=>slot.services.every(s=>faltam.includes(s)));
    if(partes.length){
     temProposta=true;
     const bloco=el('div',null,'proposta-salva');
     bloco.append(el('strong','Proposta preparada · sem reserva'));
     for(const {slot,i} of partes){
      bloco.append(el('p',rotuloVaga(proposta.day,slot,id=>id)));
      ac.append(botao('confirmar-vaga:'+i,'Confirmar '+slot.services.join(' + '),p));
     }
     sobre.append(bloco);ac.append(botao('whatsapp-proposta','Revisar proposta no WhatsApp',p));
    }
   }
   if(temProposta)secundarios.append(buscar);else{buscar.classList.add('primario');ac.append(buscar);}
   if(estado!=='parcial')secundarios.append(botao(estado==='aguardando'?'retomar':'aguardar',estado==='aguardando'?'Retomar pedido':'Aguardar retorno',p));
   secundarios.append(botao('encerrar','Encerrar pedido',p));
  }
  const whats=botao('whatsapp','WhatsApp',p);whats.classList.add('acao-whatsapp-linha');
  if(ac.childElementCount)secundarios.append(whats);else ac.append(whats);
  const extras=acoesExtras(secundarios);if(extras)ac.append(extras);
  li.append(sobre,ac);return li;
 }));
}
function selecionarDia(d){if(!dataValida(d))return;dia.value=d;render();}
if(location.hash==='#pedidos')visao('pedidos');
selecionarDia(hoje());
dia.addEventListener('change',()=>dataValida(dia.value)?render():selecionarDia(hoje()));
for(const x of [filtro,situacao,$('filtro-pedidos')])x.addEventListener('change',render);
for(const n of visoes)$('ver-'+n).addEventListener('click',()=>{visao(n);render();});
$('anterior').addEventListener('click',()=>selecionarDia(mudarDia(dia.value||hoje(),-1)));
$('seguinte').addEventListener('click',()=>selecionarDia(mudarDia(dia.value||hoje(),1)));
$('hoje').addEventListener('click',()=>selecionarDia(hoje()));
for(const id of ['busca-agenda','busca-pedidos'])$(id).addEventListener('input',render);
for(const [id,delta] of [['semana-anterior',-7],['semana-seguinte',7]])$(id).addEventListener('click',()=>selecionarDia(mudarDia(dia.value||hoje(),delta)));
$('semana').addEventListener('click',e=>{
 const data=e.target.closest('button[data-dia]')?.dataset.dia;
 if(data){selecionarDia(data);$('semana').querySelector('[aria-pressed="true"]')?.focus();}
});
window.addEventListener('storage',e=>{if([chave,PEDIDOS_SITE,BLOQUEIOS].includes(e.key))render();});

function listarHorarios(){
 const opcoes=horariosLivres({data:$('data').value,profissional:$('profissional').value,duracao:Number($('duracao').value),id:editando?.id},agendaDoDia());
 $('horas-livres').replaceChildren(...(opcoes.length?opcoes.map(h=>{
  const b=el('button',h);b.type='button';b.dataset.hora=h;return b;
 }):[el('p',$('profissional').value&&$('data').value?'Nenhuma sugestão livre para esse dia e duração.':'Escolha a profissional e a data primeiro.','modal-dica')]));
}
$('disponibilidade').addEventListener('toggle',()=>{if($('disponibilidade').open)listarHorarios();});
$('horas-livres').addEventListener('click',e=>{
 const h=e.target.closest('button[data-hora]')?.dataset.hora;
 if(h){$('hora').value=h;atualizarEditor();$('hora').focus();}
});
function atualizarEditor(relistar=true){
 const n=escolha(form,'servico').length;
 $('resumo-servicos').textContent=n?n+(n===1?' serviço selecionado':' serviços selecionados'):'Selecionar serviços';
 $('termino').textContent=exibirHora(minutos($('hora').value)+Number($('duracao').value));
 rascunho(erro,'');
 if(relistar&&$('disponibilidade').open)listarHorarios();
}
function abrirEditor(a=null,p=null,faltam=[],vaga=null){
 editando=a;pedidoAtual=p;vagaInicial=vaga;form.reset();$('disponibilidade').open=false;
 $('seletor-servicos').open=Boolean(p);
 $('titulo-editor').textContent=a?'Remarcar atendimento':p?'Confirmar horário do pedido':'Novo agendamento';
 $('salvar').textContent=a?'Salvar remarcação':p?'Confirmar na agenda':'Salvar agendamento';
 $('cliente').value=a?.cliente||p?.cliente||'';
 $('telefone').value=(a||p)?formatarTel((a||p).telefone):'';
 const contato=(a||p)?.contato;
 $('contato-editor').hidden=!contato;
 $('contato-editor').textContent=contato?'Confirmação com '+contato:'';
 for(const id of ['cliente','telefone'])$(id).readOnly=Boolean(p||a?.pedidoId);
 $('profissional').value=vaga?.person||a?.profissional||(p ? (p.preferencias.length===1?p.preferencias[0]:'') : filtro.value);
 $('data').min=hoje();
 $('data').value=vaga?.day||a?.data||(p?.data>=hoje()?p.data:dia.value>=hoje()?dia.value:hoje());
 $('hora').value=vaga?.time||a?.hora||p?.hora||'';
 $('duracao').value=vaga?.duration||a?.duracao||'30';
 $('origem-editor').hidden=!p&&!vaga;
 $('origem-editor').textContent=vaga?'Horário selecionado. O painel confere a disponibilidade novamente ao salvar.':p?'Pedido de '+p.cliente+'. Confirme somente os serviços que cabem neste horário.':'';
 for(const b of form.querySelectorAll('[name="servico"]')){
  b.disabled=Boolean(p&&!faltam.includes(b.value)||a?.pedidoId);b.closest('label').hidden=Boolean(p&&!faltam.includes(b.value));
  b.checked=vaga?vaga.services.includes(b.value):a?a.servicos.includes(b.value):faltam.includes(b.value);
 }
 atualizarEditor();editor.showModal();(vaga&&p?$('salvar'):p||a?.pedidoId?$('profissional'):$('cliente')).focus();
}
const listaProfissionais=()=>PROFISSIONAIS.map(id=>({id,name:id}));
const MINUTOS_DEMO={'Podologia':45,'Manicure':30,'Pedicure':30,'Manicure e pedicure':60,'Spa dos pés':45,'Esmaltação simples':15,'Esmaltação em gel nas mãos':45,'Esmaltação em gel nos pés':45,'Blindagem em gel':60,'Alongamento de unhas':90,'Manutenção de alongamento':75,'Remoção de gel':30};
const arredondar=n=>DURACOES.find(d=>d>=n);
const abrirBusca=instalarBuscador({
 getPeople:listaProfissionais,getServices:()=>SERVICOS,dayNow:hoje,
 warning:'As vagas abaixo consideram somente serviços e agendas fictícias deste navegador.',
 load:({day,services})=>{
  const marcacoes=agendaDoDia(), grupos=services.length===1?[services]:[services,...services.map(s=>[s])];
  return Array.from({length:7},(_,i)=>{
   const data=mudarDia(day,i);
   const slots=PROFISSIONAIS.flatMap(person=>grupos.flatMap(ss=>{
    const duration=arredondar(ss.reduce((n,s)=>n+MINUTOS_DEMO[s],0));
    return duration?[{person,services:ss,duration,times:horariosLivres({data,profissional:person,duracao:duration},marcacoes)}]:[];
   }));
   return {day:data,slots};
  });
 },
 onChoose:(_cfg,day,slot)=>abrirEditor(null,null,[],{...slot,day}),
 onParallel:option=>abrirPedido(option),
 onProposal:(req,option)=>{
  const atual=ler(), p=atual.pedidos.find(x=>x.id===req.id), s=p&&consultarPedido(p,atual.agenda);
  if(!s||!ABERTOS.includes(s.estado)||option.parts.some(slot=>slot.services.some(x=>!s.faltam.includes(x))))throw Error('O pedido mudou. Atualize a fila e refaça a busca.');
  if(option.parts.some(v=>!horariosLivres({data:option.day,profissional:v.person,duracao:v.duration},agendaComBloqueios(atual.agenda)).includes(v.time)))throw Error('Uma vaga mudou. Busque horários novamente.');
  for(const v of option.parts)validarMesmoPedido({pedidoId:p.id,data:option.day,hora:v.time,profissional:v.person,servicos:v.services,duracao:v.duration},atual.agenda);
  salvar({...atual,pedidos:atual.pedidos.map(x=>x.id===req.id?{...p,proposta:{day:option.day,parts:option.parts}}:x)});
  render();notificar('Proposta guardada. Revise a mensagem no WhatsApp. Nenhum horário foi reservado.');
 }
});
$('novo').addEventListener('click',()=>abrirBusca({day:dia.value,preferred:filtro.value?[filtro.value]:[]}));
for(const id of ['fechar-editor','voltar-editor'])$(id).addEventListener('click',()=>editor.close());
form.addEventListener('input',e=>atualizarEditor(['data','profissional','duracao'].includes(e.target.id)));
form.addEventListener('submit',event=>{
 event.preventDefault();
 const atual=ler(), origem=pedidoAtual;
 const a={id:editando?.id||crypto.randomUUID(),revisao:(editando?.revisao||0)+1,cliente:$('cliente').value.trim(),contato:origem?.contato||editando?.contato||'',telefone:telefoneNormalizado($('telefone').value),profissional:$('profissional').value,servicos:escolha(form,'servico'),data:$('data').value,hora:$('hora').value,duracao:Number($('duracao').value),estado:'confirmado',pedidoId:origem?.id||editando?.pedidoId||null};
 try{
  if(editando&&!atual.agenda.some(x=>x.id===editando.id&&x.estado==='confirmado'&&(x.revisao||0)===(editando.revisao||0)))throw new Error('O atendimento mudou. Feche e abra o registro novamente.');
  if(origem){
   const atualPedido=atual.pedidos.find(p=>p.id===origem.id);
   const s=atualPedido&&consultarPedido(atualPedido,atual.agenda);
   if(!s||!ABERTOS.includes(s.estado)||a.servicos.some(x=>!s.faltam.includes(x)))throw new Error('O pedido mudou. Feche e abra o registro novamente.');
  }
  validarFicticio(a);
  validarMarcacao(a,agendaComBloqueios(atual.agenda));
  validarMesmoPedido(a,atual.agenda);
  if(vagaInicial&&!horariosLivres(a,agendaComBloqueios(atual.agenda)).includes(a.hora))throw new Error('A vaga não está mais disponível. Volte à busca e escolha outro horário.');
  salvar({...atual,agenda:editando?atual.agenda.map(o=>o.id===a.id?a:o):[...atual.agenda,a]});
  editor.close();$('busca-agenda').value='';situacao.value='todos';if(filtro.value&&filtro.value!==a.profissional)filtro.value='';
  selecionarDia(a.data);
  if(origem){
   const s=consultarPedido(origem,dados.agenda);
   notificar(s.faltam.length?'Horário confirmado. Ainda falta agendar: '+s.faltam.join(', ')+'.':'Todos os serviços desse pedido foram agendados.');
   $('ver-pedidos').focus({preventScroll:true});
  }else{
   visao('agenda');notificar(editando?'Atendimento remarcado.':'Agendamento registrado.');$('novo').focus({preventScroll:true});
  }
 }catch(e){
  rascunho(erro,e.message);
  if(!a.servicos.length){$('seletor-servicos').open=true;$('servicos').querySelector('input:not(:disabled)')?.focus();}
 }
});

function atualizarPedido(){
 const ss=escolha(formPedido,'servico'), ps=escolha(formPedido,'preferencia');
 $('resumo-pedido-servicos').textContent=ss.length?ss.length+' selecionado(s)':'Selecionar serviços';
 $('resumo-pedido-profs').textContent=ps.length?ps.join(', '):'Sem preferência';
 rascunho($('erro-pedido'),'');
}
let paraleloEmEdicao=null;
function abrirPedido(option=null){
 paraleloEmEdicao=option;formPedido.reset();
 formPedido.querySelectorAll('details').forEach(d=>d.open=false);
 const nota=$('pedido-paralelo');nota.hidden=!option;nota.replaceChildren();
 $('titulo-pedido-editor').textContent=option?'Confirmar atendimento simultâneo':'Registrar pré-agendamento';
 $('dica-pedido-editor').textContent=option?'Preencha o contato e confirme os dois serviços de uma vez. Não vai para a fila de pré-agendamentos.':'Anote as preferências do pedido. Nenhum horário fica reservado nesta etapa.';
 $('salvar-pedido').textContent=option?'Confirmar os dois serviços':'Adicionar à fila';
 for(const b of formPedido.querySelectorAll('input[name="servico"],input[name="preferencia"],#pedido-data,#pedido-hora')){
  b.disabled=Boolean(option);
  const campo=b.closest('fieldset,.campo');if(campo)campo.hidden=Boolean(option);
 }
 if(option){
  const parts=option.parts;
  for(const b of formPedido.querySelectorAll('input[name="servico"]'))b.checked=parts.some(v=>v.services.includes(b.value));
  for(const b of formPedido.querySelectorAll('input[name="preferencia"]'))b.checked=parts.some(v=>v.person===b.value);
  $('pedido-data').value=option.day;$('pedido-hora').value=parts[0].time;
  nota.append(el('strong','Mesmo horário, duas profissionais'),...parts.map(v=>el('p',rotuloVaga(option.day,v,id=>id))));
 }
 atualizarPedido();$('pedido-editor').showModal();$('pedido-cliente').focus();
}
$('novo-pedido').addEventListener('click',()=>abrirPedido());
$('fechar-pedido').addEventListener('click',()=>$('pedido-editor').close());
formPedido.addEventListener('input',atualizarPedido);
formPedido.addEventListener('submit',event=>{
 event.preventDefault();
 const p={id:crypto.randomUUID(),cliente:$('pedido-cliente').value.trim(),telefone:telefoneNormalizado($('pedido-telefone').value),servicos:escolha(formPedido,'servico'),preferencias:escolha(formPedido,'preferencia'),data:$('pedido-data').value,hora:$('pedido-hora').value,triagem:'pendente'};
 try{
  validarContato(p.cliente,p.telefone);validarFicticio(p);
  if(!p.servicos.length)throw new Error('Selecione pelo menos um serviço.');
  if(p.data&&!dataValida(p.data))throw new Error('Informe uma data válida.');
  const atual=ler(), option=paraleloEmEdicao;
  if(option){
   const grupoId=crypto.randomUUID(), agenda=[...atual.agenda];
   for(const v of option.parts){
    const a={id:crypto.randomUUID(),revisao:1,grupoId,cliente:p.cliente,telefone:p.telefone,profissional:v.person,servicos:v.services,data:option.day,hora:v.time,duracao:v.duration,estado:'confirmado',pedidoId:null};
    if(!horariosLivres(a,agendaComBloqueios(agenda)).includes(a.hora))throw Error('Um dos horários não está mais disponível. Nenhum serviço foi agendado. Volte à busca.');
    validarMarcacao(a,agendaComBloqueios(agenda));agenda.push(a);
   }
   salvar({...atual,agenda});
   $('pedido-editor').close();$('busca-agenda').value='';filtro.value='';situacao.value='todos';
   visao('agenda');selecionarDia(option.day);notificar('Os dois serviços foram confirmados no mesmo horário.');$('novo').focus({preventScroll:true});
   return;
  }
  salvar({...atual,pedidos:[p,...atual.pedidos]});
  $('pedido-editor').close();$('busca-pedidos').value='';$('filtro-pedidos').value='abertos';render();notificar('Pedido registrado. Nenhum horário foi reservado.');
 }catch(e){rascunho($('erro-pedido'),e.message);}
});
function pedirConfirmacao(tipo,item){
 alvo={tipo,item};
 const cancelar=tipo==='cancelado', falta=tipo==='falta';
 $('titulo-cancelar').textContent=cancelar?'Cancelar atendimento?':falta?'Registrar não comparecimento?':'Encerrar pedido?';
 $('alvo-cancelar').textContent=item.cliente+(item.hora?' · '+item.hora:'');
 $('dica-cancelar').textContent=cancelar?'O horário ficará livre e o registro ficará no histórico.':falta?'O histórico registrará que o cliente não compareceu.':'O pedido sairá da fila. Horários já confirmados não serão cancelados.';
 $('confirmar-acao').textContent=cancelar?'Confirmar cancelamento':falta?'Confirmar ausência':'Confirmar encerramento';
 confirmacao.returnValue='';confirmacao.showModal();
}
function transicionar(a,destino){
 const atual=ler(), x=atual.agenda.find(i=>i.id===a.id);
 if(!x||!podeAvancar(x,destino)||(x.revisao||0)!==(a.revisao||0))throw new Error('O horário ou status mudou. Confira a agenda.');
 salvar({...atual,agenda:atual.agenda.map(i=>i.id===x.id?{...x,estado:destino,revisao:(x.revisao||0)+1}:i)});
 render();notificar(destino==='cancelado'?'Atendimento cancelado. O horário foi liberado.':'Atendimento atualizado: '+ESTADOS[destino]+'.');$('ver-agenda').focus({preventScroll:true});
}
confirmacao.addEventListener('close',()=>{
 if(confirmacao.returnValue!=='confirmar'||!alvo){alvo=null;return;}
 const {tipo,item}=alvo;alvo=null;
 try{
  if(tipo!=='encerrar')transicionar(item,tipo);
  else {
   const atual=ler(), p=atual.pedidos.find(i=>i.id===item.id);
   if(!p||!ABERTOS.includes(consultarPedido(p,atual.agenda).estado))throw new Error('O pedido mudou. Confira a fila.');
   salvar({...atual,pedidos:atual.pedidos.map(i=>i.id===p.id?{...p,triagem:'encerrado'}:i)});
   render();notificar('Pedido encerrado sem cancelar horários já confirmados.');$('ver-pedidos').focus();
  }
 }catch(e){notificar(e.message);render();}
});
fila.addEventListener('click',e=>{
 const b=e.target.closest('button[data-id]');if(!b)return;
 const atual=ler(), p=atual.pedidos.find(x=>x.id===b.dataset.id);
 if(!p){render();return;}
 const {estado,faltam}=consultarPedido(p,atual.agenda);
 if(b.dataset.acao==='whatsapp'){abrirWhatsapp(p,'pedido',estado);return;}
 if(!ABERTOS.includes(estado)){render();return;}
 try{
  if(b.dataset.acao==='confirmar-pedido')abrirBusca({day:p.data||hoje(),hour:p.hora,request:{id:p.id,customer:p.cliente},services:faltam,preferred:p.preferencias||[]});
  else if(b.dataset.acao==='whatsapp-proposta'){
   const partes=p.proposta?.parts.filter(slot=>slot.services.every(s=>faltam.includes(s)))||[];
   if(partes.length)abrirWhatsapp(p,'pedido',estado,textoProposta(p.contato||p.cliente,{day:p.proposta.day,parts:partes},id=>id));
  }else if(b.dataset.acao.startsWith('confirmar-vaga:')){
   const slot=p.proposta?.parts[Number(b.dataset.acao.split(':')[1])];
   if(slot&&slot.services.every(s=>faltam.includes(s)))abrirEditor(null,p,faltam,{...slot,day:p.proposta.day});
  }
  else if(b.dataset.acao==='encerrar')pedirConfirmacao('encerrar',p);
  else{
   const triagem=b.dataset.acao==='aguardar'?'aguardando':'pendente';
   salvar({...atual,pedidos:atual.pedidos.map(x=>x.id===p.id?{...x,triagem}:x)});
   render();notificar('Pedido atualizado: '+ROTULO[triagem]+'.');$('ver-pedidos').focus();
  }
 }catch(e){notificar(e.message);}
});
lista.addEventListener('click',e=>{
 const b=e.target.closest('button[data-id]');if(!b)return;
 const a=ler().agenda.find(x=>x.id===b.dataset.id);if(!a){render();return;}
 try{
  const ac=b.dataset.acao;
  if(ac==='whatsapp')abrirWhatsapp(a,'agenda');
  else if(ac==='remarcar'&&a.estado==='confirmado')abrirEditor(a);
  else if(['cancelado','falta'].includes(ac)&&podeAvancar(a,ac))pedirConfirmacao(ac,a);
  else transicionar(a,ac);
 }catch(e){notificar(e.message);render();}
});


function atualizarLink(){
 if(!avisoAtual)return;
 const t=$('campo-numero-teste').hidden?avisoAtual.telefone:$('numero-teste').value;
 const link=noLaboratorio?'':linkWhatsapp(t,$('texto-whatsapp').value);
 const abertura=$('abrir-whatsapp');
 abertura.hidden=!link;
 if(link)abertura.href=link;
 else abertura.removeAttribute('href');
}
function preencherWhatsapp(){
 if(!avisoAtual)return;
 const acao=$('acao-whatsapp').value;
 $('campo-atraso').hidden=acao!=='atraso';
 $('campo-proposta').hidden=acao!=='propor';
 $('texto-whatsapp').value=textoWhatsapp(avisoAtual,acao,{atraso:Number($('atraso').value),data:$('proposta-data').value,hora:$('proposta-hora').value});
 $('aviso-copia').textContent='';
 atualizarLink();
}
function abrirWhatsapp(a,tipo,estado,proposta=null){
 avisoAtual=a;
 if(noLaboratorio)$('modo-whatsapp').textContent='Apenas um rascunho. Este teste não abre o WhatsApp nem envia mensagens.';
 $('contato-avisos').textContent=(a.contato?a.contato+' · Contato de '+a.cliente:a.cliente)+' · '+formatarTel(a.telefone);
 const status=$('status-avisos');
 status.hidden=tipo!=='agenda'||a.estado!=='em_atendimento';
 status.textContent=status.hidden?'':'O atendimento já começou. Não há aviso de atraso.';
 const seletor=$('acao-whatsapp');
 seletor.replaceChildren(...acoesWhatsapp(a,tipo,estado).map(([chave,nome])=>new Option(nome,chave)));
 $('simulacao-lembretes').hidden=tipo!=='agenda';
 $('simulacao-lembretes').open=false;
 $('lembretes').replaceChildren(...(tipo==='agenda'?calcularLembretes(a).map(x=>el('li',x.horas+' h antes: '+x.rotulo+' · '+x.estado)):[]));
 $('campo-numero-teste').hidden=noLaboratorio||Boolean(linkWhatsapp(a.telefone));
 $('numero-teste').value='';$('atraso').value='10';$('proposta-data').value='';$('proposta-hora').value='';
 preencherWhatsapp();
 if(proposta){$('texto-whatsapp').value=proposta;atualizarLink();}
 avisos.showModal();seletor.focus();
}
$('fechar-avisos').addEventListener('click',()=>avisos.close());
avisos.addEventListener('close',()=>{
 avisoAtual=null;
 $('numero-teste').value='';
 $('texto-whatsapp').value='';
 $('abrir-whatsapp').removeAttribute('href');
});
for(const n of ['acao-whatsapp','atraso','proposta-data','proposta-hora'])$(n).addEventListener('change',preencherWhatsapp);
for(const n of ['texto-whatsapp','numero-teste'])$(n).addEventListener('input',atualizarLink);
$('copiar-whatsapp').addEventListener('click',async()=>{
 const campo=$('texto-whatsapp');
 if(!campo.value.trim()){$('aviso-copia').textContent='Não há texto para copiar.';return;}
 try{await navigator.clipboard.writeText(campo.value);$('aviso-copia').textContent='Mensagem copiada. Nada foi enviado.';}
 catch{campo.select();$('aviso-copia').textContent='Texto selecionado. Copie manualmente. Nada foi enviado.';}
});
