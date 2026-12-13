import { api } from '../../homologacao/conexao.mjs';
const get=id=>document.getElementById(id);
const gerar=get('gerar'), copiar=get('copiar'), confirmar=get('confirmar');
let ticket='';
const info=mensagem=>{get('situacao').textContent=mensagem;};
gerar.addEventListener('click', async()=>{
 gerar.disabled=true; confirmar.disabled=true;
 ticket='';get('valor').value='';get('nova').hidden=true;
 try{
  const r=await api({},'password-prepare');
  if(!r?.next||!r.ticket)throw Error('Não foi possível gerar a nova senha.');
  get('valor').value=r.next;ticket=r.ticket;get('nova').hidden=false;
  info('Salve a nova senha em um local seguro antes de confirmar.');
 }catch(e){info(e.message);}
 finally{gerar.disabled=false;confirmar.disabled=!ticket;}
});
copiar.addEventListener('click',async()=>{
 try{await navigator.clipboard.writeText(get('valor').value);info('Senha copiada. Guarde antes de confirmar.');}
 catch{get('valor').select();info('Selecione e copie a senha manualmente antes de confirmar.');}
});
confirmar.addEventListener('click',async()=>{
 if(!ticket)return;
 gerar.disabled=true;confirmar.disabled=true;
 try{await api({ticket},'password-save');get('valor').value='';ticket='';location.replace('/gestao/');}
 catch(e){info(e.message);gerar.disabled=false;confirmar.disabled=false;}
});
