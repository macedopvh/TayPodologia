import { api } from '../homologacao/conexao.mjs';
const get=id=>document.getElementById(id);
const msg=get('gestao-msg'), entrar=get('entrada'), workspace=get('gestao-workspace'), denied=get('gestao-negado');
function status(text){
 msg.textContent=text;msg.hidden=!text;
}
for(const button of document.querySelectorAll('[data-sair]')){
 button.addEventListener('click',async()=>{
  button.disabled=true;
  try{await api({},'logout');location.replace('/gestao/');}
  catch(e){status(e.message);button.disabled=false;}
 });
}
get('acesso').addEventListener('submit',async event=>{
 event.preventDefault();
 const submit=get('acesso-enviar'), code=get('acesso-codigo'), error=get('acesso-erro');
 if(submit.disabled)return;
 submit.disabled=true;error.hidden=true;
 try{
  await api({login:get('acesso-usuario').value,code:code.value},'login');
  code.value='';location.reload();
 }catch(e){code.value='';error.textContent=e.message;error.hidden=false;code.focus();}
 finally{submit.disabled=false;}
});
try{
 const profile=await api({action:'profile'});
 if(profile?.role!=='admin'){status('');denied.hidden=false;}
 else{
  if(document.body.dataset.modulo==='equipe'){
   const { instalarEquipe }=await import('./equipe/formulario.mjs');
   instalarEquipe(api).carregar();
  }
  status('');workspace.hidden=false;
 }
}catch(e){
 if(e.status===401){status('');entrar.hidden=false;}
 else status(e.message);
}
