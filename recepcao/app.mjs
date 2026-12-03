import { CLIENTES, PROFISSIONAIS, SERVICOS, agoraEmPortoVelho, dadosFicticios, mudarDia, rotuloData, dataValida, minutos, exibirHora, validarMarcacao } from './agenda.mjs';

const $=id=>document.getElementById(id);
const chave='tay-recepcao-hml-v1';
const dia=$('dia'), filtro=$('filtro'), situacao=$('situacao'), lista=$('lista');
const editor=$('editor'), formulario=$('formulario'), cancelamento=$('cancelamento');
const erro=$('erro'), feedback=$('feedback');
const hoje=()=>agoraEmPortoVelho().data;
let agenda=dadosFicticios(hoje()), editando=null, alvoCancelar=null;
let usaArmazenamento=true;
function ler() {
 if (!usaArmazenamento) return agenda;
 try {
  const valor=localStorage.getItem(chave);
  if (!valor) { localStorage.setItem(chave,JSON.stringify(agenda));return agenda; }
  const atual=JSON.parse(valor);
  if (!Array.isArray(atual)) throw new Error();
  return atual;
 } catch {
  usaArmazenamento=false;
  document.querySelector('.aviso').textContent='Dados fictícios. Seu navegador não permite salvar localmente; as alterações serão perdidas ao recarregar. Nada será enviado.';
  return agenda;
 }
}
function salvar(itens) {
 if (usaArmazenamento) {
  try { localStorage.setItem(chave,JSON.stringify(itens)); }
  catch { throw new Error('Não foi possível salvar neste navegador. Tente novamente.'); }
 }
 agenda=itens;
}
function elemento(tag,txt,classe) {
 const e=document.createElement(tag);
 if (txt) e.textContent=txt;
 if (classe) e.className=classe;
 return e;
}
for (const nome of PROFISSIONAIS) { filtro.add(new Option(nome,nome)); $('profissional').add(new Option(nome,nome)); }
for (const nome of CLIENTES) $('cliente').add(new Option(nome,nome));
for (const servico of SERVICOS) {
 const label=elemento('label');
 const box=document.createElement('input');
 box.type='checkbox'; box.name='servico'; box.value=servico;
 label.append(box,elemento('span',servico)); $('servicos').append(label);
}
function textoItem(a) {return a.cliente+' · '+a.profissional+' · '+a.hora;}
function botao(acao,a) {
 const b=elemento('button',acao);
 b.type='button';b.dataset.acao=acao;b.dataset.id=a.id;
 b.setAttribute('aria-label',acao+' '+a.cliente);
 return b;
}
function render() {
 agenda=ler();
 $('titulo-dia').textContent=rotuloData(dia.value);
 const visiveis=agenda.filter(a=>a.data===dia.value&&(!filtro.value||a.profissional===filtro.value)&&(situacao.value==='todos'||a.estado===situacao.value)).sort((a,b)=>a.hora.localeCompare(b.hora)||a.profissional.localeCompare(b.profissional));
 $('contagem').textContent=visiveis.length + (visiveis.length===1?' agendamento':' agendamentos');
 $('vazio').hidden=Boolean(visiveis.length);
 const cards=visiveis.map(a=>{
  const li=elemento('li',null,'item'), hora=elemento('div'), sobre=elemento('div'), acoes=elemento('div',null,'item-acoes');
  hora.append(elemento('time',a.hora+' – '+exibirHora(minutos(a.hora)+a.duracao)));
  sobre.append(elemento('strong',a.cliente),elemento('p',a.profissional+' · '+a.servicos.join(', '),'secundario'),elemento('span',a.estado==='cancelado'?'Cancelado':'Confirmado','estado '+a.estado));
  if (a.estado!=='cancelado') acoes.append(botao('Remarcar',a),botao('Cancelar',a));
  li.append(hora,sobre,acoes);return li;
 });
 lista.replaceChildren(...cards);
}
function selecionarDia(data) { if (!dataValida(data)) return; dia.value=data; render(); }
function notificar(txt) {feedback.textContent=txt;}
selecionarDia(hoje());
dia.addEventListener('change',()=>{if(dataValida(dia.value))render();else selecionarDia(hoje());});
filtro.addEventListener('change',render);situacao.addEventListener('change',render);
$('anterior').addEventListener('click',()=>selecionarDia(mudarDia(dia.value||hoje(),-1)));
$('seguinte').addEventListener('click',()=>selecionarDia(mudarDia(dia.value||hoje(),1)));
$('hoje').addEventListener('click',()=>selecionarDia(hoje()));
window.addEventListener('storage',e=>{if(e.key===chave)render();});

function servicosMarcados() {return [...formulario.querySelectorAll('[name="servico"]:checked')].map(b=>b.value);}
function atualizarEditor() {
 const total=servicosMarcados().length;
 $('resumo-servicos').textContent=total ? total+(total===1?' serviço selecionado':' serviços selecionados') : 'Selecionar serviços';
 $('termino').textContent=exibirHora(minutos($('hora').value)+Number($('duracao').value));
 erro.hidden=true;erro.textContent='';
}
function abrirEditor(a) {
 editando=a;
 formulario.reset(); $('seletor-servicos').open=false;
 $('titulo-editor').textContent=a?'Remarcar atendimento':'Novo agendamento';
 $('salvar').textContent=a?'Salvar remarcação':'Salvar agendamento';
 $('cliente').value=a?.cliente||'';
 $('profissional').value=a?.profissional||filtro.value;
 $('data').min=hoje();
 $('data').value=a?.data||(dia.value>=hoje()?dia.value:hoje());
 $('hora').value=a?.hora||'';
 $('duracao').value=a?.duracao||'30';
 for (const box of formulario.querySelectorAll('[name="servico"]')) box.checked=a?.servicos.includes(box.value)||false;
 atualizarEditor(); editor.showModal(); $('cliente').focus();
}
$('novo').addEventListener('click',()=>abrirEditor(null));
for(const n of ['fechar-editor','voltar-editor']) $(n).addEventListener('click',()=>editor.close());
formulario.addEventListener('input',atualizarEditor);
formulario.addEventListener('submit',event=>{
 event.preventDefault();
 const atual=ler();
 if (editando&&!atual.some(x=>x.id===editando.id&&x.estado!=='cancelado'&&(x.revisao||0)===(editando.revisao||0))) {
  erro.textContent='O atendimento foi alterado em outra aba. Feche e abra o registro novamente.';erro.hidden=false;return;
 }
 const a={id:editando?.id||crypto.randomUUID(),revisao:(editando?.revisao||0)+1,cliente:$('cliente').value,profissional:$('profissional').value,servicos:servicosMarcados(),data:$('data').value,hora:$('hora').value,duracao:Number($('duracao').value),estado:'confirmado'};
 try {
  validarMarcacao(a,atual);
  salvar(editando?atual.map(o=>o.id===a.id?a:o):[...atual,a]);
  editor.close();situacao.value='confirmado';if(filtro.value&&filtro.value!==a.profissional)filtro.value='';
  selecionarDia(a.data);notificar(editando?'Atendimento remarcado.':'Agendamento registrado.');
  $('novo').focus({preventScroll:true});
 } catch(e) {
  erro.textContent=e.message;erro.hidden=false;
  if (!a.servicos.length) { $('seletor-servicos').open=true;$('servicos').querySelector('input').focus(); }
 }
});
lista.addEventListener('click',e=>{
 const b=e.target.closest('button[data-id]');
 if (!b) return;
 const a=ler().find(x=>x.id===b.dataset.id&&x.estado==='confirmado');
 if(!a){render();return;}
 if(b.dataset.acao==='Remarcar') abrirEditor(a);
 else {alvoCancelar=a;$('alvo-cancelar').textContent=textoItem(a);cancelamento.returnValue='';cancelamento.showModal();}
});
cancelamento.addEventListener('close',()=>{
 if(cancelamento.returnValue==='cancelar'&&alvoCancelar){
  try {
   const atual=ler();
   if(!atual.some(a=>a.id===alvoCancelar.id&&a.estado==='confirmado'&&(a.revisao||0)===(alvoCancelar.revisao||0))) throw new Error('O atendimento foi alterado. Confira a agenda antes de cancelar.');
   salvar(atual.map(a=>a.id===alvoCancelar.id?{...a,estado:'cancelado',revisao:(a.revisao||0)+1}:a));
   render();notificar('Atendimento cancelado. O horário foi liberado.');$('novo').focus({preventScroll:true});
  } catch(e) {notificar(e.message);}
 }
 alvoCancelar=null;
});
