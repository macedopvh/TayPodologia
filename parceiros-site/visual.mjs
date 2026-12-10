function entradaTelefoneValida(value){
 const source=String(value??'').trim();
 return /^[+0-9() .-]*$/.test(source)&&(!source.includes('+')||/^\+55(?:[^+]+)$/.test(source));
}
export function telefoneNacional(value){
 if(!entradaTelefoneValida(value))return '';
 const digits=String(value??'').replace(/[^0-9]/g,'');
 return /^55\d{10,11}$/.test(digits)?digits.slice(2):digits;
}
export function numeroWhatsApp(value){
 const phone=telefoneNacional(value);
 return /^[1-9][0-9][2-9][0-9]{7,8}$/.test(phone)?phone:'';
}
export function mascaraTelefone(value){
 const digits=telefoneNacional(value);
 if(!entradaTelefoneValida(value)||digits.length>11)return String(value??'').trim();
 if(!digits)return '';
 if(digits.length<3)return '('+digits+(digits.length===2?')':'');
 const local=digits.slice(2), prefix='('+digits.slice(0,2)+') ';
 return prefix+(local.length>4?local.slice(0,-4)+'-'+local.slice(-4):local);
}
export function chaveNome(value){
 return String(value??'').trim().replace(/\s+/gu,' ').normalize('NFC').toLocaleLowerCase('pt-BR');
}
