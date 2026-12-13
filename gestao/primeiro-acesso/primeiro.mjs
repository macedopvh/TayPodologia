import { api } from '../../homologacao/conexao.mjs';
const get=id=>document.getElementById(id);
const form=get('trocar-senha'), nova=get('nova-senha'), confirma=get('confirmar-senha'), salvar=get('salvar-senha'), situacao=get('situacao');
form.addEventListener('submit',async event=>{
 event.preventDefault();
 if(salvar.disabled)return;
 if(nova.value!==confirma.value){situacao.textContent='As senhas não coincidem.';confirma.focus();return;}
 if(Array.from(nova.value).length<15){situacao.textContent='Use pelo menos 15 caracteres.';nova.focus();return;}
 salvar.disabled=true;
 try{
  await api({password:nova.value},'password-save');
  form.reset();
  location.replace('/gestao/');
 }catch(e){situacao.textContent=e.message;salvar.disabled=e.status===401;}
});
try{
 await api({},'password-prepare');
 salvar.disabled=false;
}catch(e){situacao.textContent=e.message;}
