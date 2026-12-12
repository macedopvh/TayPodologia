import { agoraEmPortoVelho } from '../pre-agendamento/pedido.mjs';
export { agoraEmPortoVelho };
export const PROFISSIONAIS = Object.freeze(['Profissional teste A','Profissional teste B','Profissional teste C']);
export const SERVICOS = Object.freeze(['Podologia','Manicure','Pedicure','Spa dos pés','Esmaltação simples','Esmaltação em gel nas mãos','Esmaltação em gel nos pés','Blindagem em gel','Alongamento de unhas','Manutenção de alongamento','Remoção de gel']);
export const CLIENTES = Object.freeze(Array.from({length:20}, (_, i) => 'Cliente teste ' + String(i + 1).padStart(2,'0')));
export const DURACOES = Object.freeze([15,30,45,60,75,90,105,120,150,180]);
const fmt = new Intl.DateTimeFormat('pt-BR',{weekday:'long',day:'numeric',month:'long',year:'numeric',timeZone:'UTC'});
export function dataValida(data) {
 if (!/^\d{4}-\d{2}-\d{2}$/.test(data || '')) return false;
 const d = new Date(data+'T12:00:00Z');
 return Number.isFinite(+d) && d.toISOString().slice(0,10) === data;
}
export function mudarDia(data,total) {
 if (!dataValida(data)) throw new Error('Selecione uma data válida.');
 const d = new Date(data+'T12:00:00Z'); d.setUTCDate(d.getUTCDate()+total);
 return d.toISOString().slice(0,10);
}
export function rotuloData(data) { return fmt.format(new Date(data+'T12:00:00Z')); }
export function minutos(hora) {
 if (!/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(hora || '')) return NaN;
 const [h,m]=hora.split(':').map(Number);return h*60+m;
}
export function exibirHora(n) {
 return Number.isInteger(n)&&n>=0&&n<1440 ? String(Math.floor(n/60)).padStart(2,'0')+':'+String(n%60).padStart(2,'0') : '—';
}
export function validarMarcacao(item, agenda, agora=agoraEmPortoVelho()) {
 validarContato(item.cliente,item.telefone);
 if (!PROFISSIONAIS.includes(item.profissional)) throw new Error('Selecione uma profissional.');
 if (!Array.isArray(item.servicos)||!item.servicos.length||item.servicos.some(s=>!SERVICOS.includes(s))) throw new Error('Selecione pelo menos um serviço do catálogo.');
 if (!dataValida(item.data)) throw new Error('Selecione uma data válida.');
 if (!DURACOES.includes(item.duracao)) throw new Error('Selecione a duração do atendimento.');
 const inicio=minutos(item.hora), fim=inicio+item.duracao;
 if (!Number.isFinite(inicio)) throw new Error('Informe um horário válido.');
 if (fim>=1440) throw new Error('O atendimento precisa terminar no mesmo dia.');
 if (item.data < agora.data || (item.data===agora.data && item.hora < agora.hora)) throw new Error('Escolha uma data e um horário que ainda não passaram em Porto Velho.');
 const conflito=agenda.find(o=>o.id!==item.id&&o.estado!=='cancelado'&&o.estado!=='falta'&&o.profissional===item.profissional&&o.data===item.data&&inicio<minutos(o.hora)+o.duracao&&fim>minutos(o.hora));
 if (conflito) throw new Error('Já existe atendimento para esta profissional entre '+conflito.hora+' e '+exibirHora(minutos(conflito.hora)+conflito.duracao)+'. Escolha outro horário.');
}
export function dadosFicticios(hoje) {
 const criar=(id,n,p,servico,data,hora,duracao,estado='confirmado')=>({id,cliente:CLIENTES[n],profissional:PROFISSIONAIS[p],servicos:[servico],data,hora,duracao,estado});
 const amanha=mudarDia(hoje,1);
 return [
  criar('demo-a',0,0,'Podologia',hoje,'09:00',45),
  criar('demo-b',1,1,'Manicure',hoje,'10:00',30),
  criar('demo-c',2,0,'Spa dos pés',hoje,'14:00',60),
  criar('demo-d',3,2,'Pedicure',hoje,'15:00',30,'cancelado'),
  criar('demo-e',4,0,'Podologia',amanha,'09:00',60),
  criar('demo-f',5,2,'Blindagem em gel',amanha,'11:00',60)
 ];
}

export const ESTADOS = Object.freeze({
 confirmado:'Aguardando chegada', chegou:'Na recepção', em_atendimento:'Em atendimento',
 concluido:'Concluído', falta:'Não compareceu',cancelado:'Cancelado'
});
export const ABERTOS = Object.freeze(['pendente','aguardando','parcial']);
const TRANSICOES={confirmado:['chegou','falta','cancelado'],chegou:['em_atendimento','cancelado'],em_atendimento:['concluido']};
export function podeAvancar(item, destino, agora=agoraEmPortoVelho()) {
 return Boolean(TRANSICOES[item.estado]?.includes(destino)) &&
  (destino==='cancelado'||item.data<=agora.data) &&
  (destino!=='falta'||item.data<agora.data||item.hora<=agora.hora);
}
export function pedidosFicticios(hoje) {
 return [
  {id:'pedido-demo-a',cliente:CLIENTES[6],servicos:['Podologia','Manicure'],preferencias:[PROFISSIONAIS[0],PROFISSIONAIS[1]],data:mudarDia(hoje,1),hora:'10:00',triagem:'pendente'},
  {id:'pedido-demo-b',cliente:CLIENTES[7],servicos:['Spa dos pés'],preferencias:[],data:'',hora:'',triagem:'aguardando'}
 ];
}
export function consultarPedido(p, agenda) {
 const agendados=new Set(agenda.filter(a=>a.pedidoId===p.id&&a.estado!=='cancelado').flatMap(a=>a.servicos));
 const faltam=p.servicos.filter(s=>!agendados.has(s));
 const estado=p.triagem==='encerrado'?'encerrado':!faltam.length?'agendado':faltam.length<p.servicos.length?'parcial':p.triagem;
 return {faltam,estado};
}

export function telefoneNormalizado(telefone) {
 const t=String(telefone||'').trim();
 if (!/^\+?[\d\s().-]+$/.test(t)) return '';
 const d=t.replace(/\D/g,'');
 if (d.length===10||d.length===11) return '55'+d;
 return (d.length===12||d.length===13)&&d.startsWith('55')?d:'';
}
export function validarContato(nome, telefone) {
 const n=String(nome||'').trim();
 if(n.length<2||n.length>80)throw new Error('Informe o nome fictício do cliente.');
 if(!telefoneNormalizado(telefone))throw new Error('Informe um WhatsApp de teste com DDD.');
}
const fmtAviso=new Intl.DateTimeFormat('pt-BR',{dateStyle:'short',timeStyle:'short',timeZone:'America/Porto_Velho'});
export function calcularLembretes(a, agora = new Date()) {
 const inicio=Date.parse(a.data+'T'+a.hora+':00-04:00');
 return [24,2].map(horas=>{
  const data=new Date(inicio-horas*3600000);
  const estado=a.estado!=='confirmado'?'Não previsto para este status':data<=agora?'Prazo já passou':'Previsto em teste';
  return {horas,data,estado,rotulo:Number.isFinite(+data)?fmtAviso.format(data):'Data inválida'};
 });
}
export const podeAvisarAtraso=estado=>estado==='confirmado'||estado==='chegou';
export function mensagemAtraso(a, minutos) {
 if(!podeAvisarAtraso(a.estado))return '';
 return 'Olá, '+(a.contato||a.cliente)+'! Aqui é da recepção da Tay. '+(a.contato?'O atendimento de '+a.cliente:'Seu atendimento')+' das '+a.hora+' está com cerca de '+minutos+' min de atraso. Pedimos desculpas pela espera. Se precisar remarcar, fale com a gente por aqui.';
}

export function acoesWhatsapp(a, tipo, estadoPedido) {
 const conversa=['conversar','Abrir conversa sem texto'];
 if(tipo==='pedido'){
  if(estadoPedido==='encerrado'||estadoPedido==='agendado')return [conversa];
  const opcoes=[['responder','Responder ao pré-agendamento'],['propor','Propor horário'],['retorno','Pedir retorno']];
  return [...(estadoPedido==='aguardando'?[opcoes[2],...opcoes.slice(0,2)]:opcoes),conversa];
 }
 if(a.estado==='cancelado')return [['cancelar','Avisar cancelamento'],['remarcar','Oferecer remarcação'],conversa];
 if(a.estado==='falta')return [['remarcar','Oferecer remarcação'],conversa];
 if(a.estado==='confirmado')return [['confirmar','Confirmar horário'],['lembrar','Enviar lembrete'],['atraso','Avisar atraso'],conversa];
 if(podeAvisarAtraso(a.estado))return [['atraso','Avisar atraso'],conversa];
 return [conversa];
}
export function textoWhatsapp(a, acao, {atraso=10,data='',hora=''}={}) {
 const inicio='Olá, '+(a.contato||a.cliente)+'! Aqui é da recepção da Tay. ';
 const quando=dataValida(a.data)?' em '+a.data.split('-').reverse().join('/')+' às '+a.hora:'';
 switch(acao){
  case 'responder': return inicio+'Recebemos seu pedido de pré-agendamento. Vamos verificar os horários e te responder. Por enquanto, o horário ainda não está reservado.';
  case 'propor':
   if(dataValida(data)&&Number.isFinite(minutos(hora)))return inicio+'Temos uma opção para '+data.split('-').reverse().join('/')+' às '+hora+'. Esse horário funciona para você? Aguarde nossa confirmação para considerar a vaga reservada.';
   return inicio+'Estamos conferindo a agenda. Qual data e horário funcionam melhor para você?';
  case 'retorno': return inicio+'Você ainda tem interesse no pré-agendamento? Se quiser, podemos conferir outros horários.';
  case 'confirmar': return inicio+(a.contato?'O atendimento de '+a.cliente:'Seu atendimento')+' está confirmado'+quando+'. Se precisar ajustar o horário, fale com a gente por aqui.';
  case 'lembrar': return inicio+'Passando para lembrar '+(a.contato?'do atendimento de '+a.cliente:'do seu atendimento')+quando+'. Se precisar remarcar, fale com a gente por aqui.';
  case 'atraso': return mensagemAtraso(a,atraso);
  case 'cancelar': return inicio+'Seu atendimento'+quando+' foi cancelado. Se quiser, podemos combinar outro horário.';
  case 'remarcar': return inicio+'Podemos combinar um novo horário para o seu atendimento? Conte para a gente qual dia funciona melhor.';
  default: return '';
 }
}
export function linkWhatsapp(telefone,mensagem='') {
 const n=telefoneNormalizado(telefone);
 // Nesta versão o DDD 00 é dado fictício e nunca pode abrir uma conversa.
 if(!/^55[1-9]\d(?:9\d{8}|[2-5]\d{7})$/.test(n))return '';
 const u=new URL('https://wa.me/'+n);
 if(mensagem.trim())u.searchParams.set('text',mensagem.trim());
 return u.href;
}

export function buscaCombina(item, valor) {
 const normal = s => String(s ?? '').normalize('NFD').replace(/\p{M}/gu,'').toLowerCase().trim();
 const termo = normal(valor);
 if (!termo) return true;
 const dados = normal([item.cliente,item.profissional,...(item.servicos || [])].filter(Boolean).join(' '));
 const digitos = /^[+\d\s().-]+$/.test(termo) ? termo.replace(/\D/g,'') : '';
 return termo.split(/\s+/).every(t => dados.includes(t)) ||
  (digitos.length > 0 && telefoneNormalizado(item.telefone).includes(digitos));
}
export function semanaDe(data) {
 if (!dataValida(data)) return [];
 const dia = new Date(data+'T12:00:00Z').getUTCDay();
 const segunda = mudarDia(data,-((dia+6)%7));
 return Array.from({length:7},(_,i)=>mudarDia(segunda,i));
}
export function horariosLivres({data,profissional,duracao,id}, agenda, agora=agoraEmPortoVelho()) {
 if (!dataValida(data) || data<agora.data || !PROFISSIONAIS.includes(profissional) || !DURACOES.includes(duracao)) return [];
 const dia = new Date(data+'T12:00:00Z').getUTCDay();
 if(dia===0)return [];
 const limite=dia===6?15*60:18*60;
 const bloqueios=agenda.filter(a=>a.data===data&&a.profissional===profissional&&a.id!==id&&!['cancelado','falta'].includes(a.estado));
 const r=[];
 for(let inicio=450;inicio+duracao<=limite;inicio+=15){
  if(data===agora.data&&inicio<minutos(agora.hora))continue;
  const fim=inicio+duracao;
  if(!bloqueios.some(a=>inicio<minutos(a.hora)+a.duracao&&fim>minutos(a.hora)))r.push(exibirHora(inicio));
 }
 return r;
}

export function resumoRealizados(agenda, de, ate, profissional='') {
 if(!dataValida(de)||!dataValida(ate)||de>ate)throw new Error('Confira o período do relatório.');
 const porProfissional=new Map();
 for(const a of agenda){
  if(a.estado!=='concluido'||a.data<de||a.data>ate||(profissional&&a.profissional!==profissional))continue;
  if(!porProfissional.has(a.profissional))porProfissional.set(a.profissional,{profissional:a.profissional,atendimentos:0,servicos:new Map()});
  const linha=porProfissional.get(a.profissional);
  linha.atendimentos++;
  for(const servico of new Set(a.servicos))linha.servicos.set(servico,(linha.servicos.get(servico)||0)+1);
 }
 return [...porProfissional.values()].sort((a,b)=>a.profissional.localeCompare(b.profissional,'pt-BR')).map(linha=>({
  ...linha,servicos:[...linha.servicos].sort(([a],[b])=>a.localeCompare(b,'pt-BR'))
 }));
}
export function csvRealizados(linhas) {
 const celula=v=>{const s=String(v);return '"'+(/^[\s]*[=+\-@\t\r]/.test(s)?"'"+s:s).replaceAll('"','""')+'"';};
 return '\ufeff'+[['Profissional','Serviço','Quantidade concluída'],...linhas.flatMap(l=>l.servicos.map(([s,n])=>[l.profissional,s,n]))].map(colunas=>colunas.map(celula).join(';')).join('\r\n');
}

export function podeEmParalelo(a,b){
 const intercalar=[...a,...b];
 return a.length===1&&b.length===1&&intercalar.includes('Manicure')&&intercalar.includes('Pedicure');
}

export function validarMesmoPedido(item,agenda){
 if(!item.pedidoId)return;
 const inicio=minutos(item.hora),fim=inicio+item.duracao;
 const conflito=agenda.some(x=>{
  if(x.pedidoId!==item.pedidoId||x.id===item.id||x.data!==item.data||['cancelado','falta'].includes(x.estado))return false;
  const outro=minutos(x.hora);
  return outro<fim&&inicio<outro+x.duracao&&
   !(outro===inicio&&item.profissional!==x.profissional&&podeEmParalelo(item.servicos,x.servicos));
 });
 if(conflito)throw new Error('Esses serviços do pedido não podem acontecer no mesmo horário. Escolha outra vaga.');
}

export function agruparAtendimentos(itens, normalizar){
 const grupos=new Map(), linhas=[], indices=[];
 for(const item of itens){
  const x=normalizar(item), pares=x.grupo||x.pedido;
  const chave=pares&&!['cancelado','falta'].includes(x.estado)
   ?JSON.stringify([x.grupo?'direto':'pedido',pares,x.dia,x.modo==='sequence'?'sequence':x.hora]):null;
  if(!chave){indices.push([item]);continue;}
  if(!grupos.has(chave)){grupos.set(chave,[]);indices.push(grupos.get(chave));}
  grupos.get(chave).push(item);
 }
 for(const itens of indices){
  if(itens.length>1&&itens.every(x=>normalizar(x).modo==='sequence')){linhas.push(itens);continue;}
  if(itens.length===2){
   const [a,b]=itens.map(normalizar);
   if(a.profissional!==b.profissional&&podeEmParalelo(a.servicos,b.servicos)){linhas.push(itens);continue;}
  }
  for(const item of itens)linhas.push([item]);
 }
 return linhas;
}
