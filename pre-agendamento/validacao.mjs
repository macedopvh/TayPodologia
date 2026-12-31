export const retorno = '2027-01-11';
export const emRecesso = dia => dia >= '2026-12-31' && dia < retorno;
export const avisoRecesso = 'Recesso de 31 de dezembro de 2026 a 10 de janeiro de 2027. Voltamos na segunda-feira, 11 de janeiro, às 8h. Já pode solicitar seu horário para janeiro.';

export function agoraEmPortoVelho(agora = new Date()) {
  const partes = Object.fromEntries(new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Porto_Velho', year: 'numeric', month: '2-digit',
    day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
  }).formatToParts(agora).map(({ type, value }) => [type, value]));
  return { data: partes.year + '-' + partes.month + '-' + partes.day, hora: partes.hour + ':' + partes.minute };
}

export function erroDataHorario(data,hora,agora=agoraEmPortoVelho()){
  const erro=(campo,mensagem)=>({campo,mensagem});
  if(!data)return erro('data','Informe a data desejada.');
  const dia=typeof data==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(data)?new Date(data+'T00:00:00Z'):null;
  if(!dia||!Number.isFinite(+dia)||dia.toISOString().slice(0,10)!==data)return erro('data','Informe uma data válida.');
  if(emRecesso(data))return erro('data',avisoRecesso);
  if(data<agora.data)return erro('data','Escolha a data de hoje ou uma data futura.');
  if(!hora)return erro('hora','Informe o horário desejado.');
  if(typeof hora!=='string'||!/^([01]\d|2[0-3]):[0-5]\d$/.test(hora))return erro('hora','Informe um horário válido.');
  if(data===agora.data&&hora<agora.hora)return erro('hora','Escolha um horário que ainda não passou.');
  return null;
}

export function mascararWhatsApp(valor){
  const original=valor.trim();
  if(!/^(?:\+55)?[\d(). -]*$/.test(original))return valor;
  let digitos=original.replace(/\D/g,'');
  if(original.startsWith('+55')||(digitos.length>11&&digitos.startsWith('55')))digitos=digitos.slice(2);
  if(digitos.length>11)return valor;
  if(!digitos)return original.startsWith('+55')?valor:'';
  if(digitos.length<=2)return '('+digitos;
  const ddd=digitos.slice(0,2), numero=digitos.slice(2);
  const prefixo=numero.startsWith('9')?5:4;
  const telefone=numero.length>prefixo?numero.slice(0,prefixo)+'-'+numero.slice(prefixo):numero;
  return '('+ddd+') '+telefone;
}
