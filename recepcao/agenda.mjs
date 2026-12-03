import { agoraEmPortoVelho } from '../pre-agendamento/pedido.mjs';
export { agoraEmPortoVelho };
export const PROFISSIONAIS = Object.freeze(['Profissional teste A','Profissional teste B','Profissional teste C']);
export const SERVICOS = Object.freeze(['Podologia','Manicure','Pedicure','Manicure e pedicure','Spa dos pés','Esmaltação simples','Esmaltação em gel nas mãos','Esmaltação em gel nos pés','Blindagem em gel','Alongamento de unhas','Manutenção de alongamento','Remoção de gel']);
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
 if (!CLIENTES.includes(item.cliente)) throw new Error('Selecione um cliente de teste.');
 if (!PROFISSIONAIS.includes(item.profissional)) throw new Error('Selecione uma profissional.');
 if (!Array.isArray(item.servicos)||!item.servicos.length||item.servicos.some(s=>!SERVICOS.includes(s))) throw new Error('Selecione pelo menos um serviço do catálogo.');
 if (!dataValida(item.data)) throw new Error('Selecione uma data válida.');
 if (!DURACOES.includes(item.duracao)) throw new Error('Selecione a duração do atendimento.');
 const inicio=minutos(item.hora), fim=inicio+item.duracao;
 if (!Number.isFinite(inicio)) throw new Error('Informe um horário válido.');
 if (fim>=1440) throw new Error('O atendimento precisa terminar no mesmo dia.');
 if (item.data < agora.data || (item.data===agora.data && item.hora < agora.hora)) throw new Error('Escolha uma data e um horário que ainda não passaram em Porto Velho.');
 const conflito=agenda.find(o=>o.id!==item.id&&o.estado!=='cancelado'&&o.profissional===item.profissional&&o.data===item.data&&inicio<minutos(o.hora)+o.duracao&&fim>minutos(o.hora));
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
