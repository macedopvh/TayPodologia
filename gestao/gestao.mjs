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
  const sessao=await api({login:get('acesso-usuario').value,code:code.value},'login');
  code.value='';
  if(sessao?.firstAccess){location.assign('/gestao/primeiro-acesso/');return;}
  location.reload();
 }catch(e){code.value='';error.textContent=e.message;error.hidden=false;code.focus();}
 finally{submit.disabled=false;}
});
try{
 const profile=await api({action:'profile'});
 if(profile?.role!=='admin'){status('');denied.hidden=false;}
 else{
  const modulo=document.body.dataset.modulo;
  if(modulo==='equipe'){
   const { instalarEquipe }=await import('./equipe/formulario.mjs?v=3');
   instalarEquipe(api).carregar();
  }else if(modulo==='parceiros'){
   const { instalarParceiros }=await import('./parceiros/formulario.mjs?v=2');
   instalarParceiros(api).carregar();
  }else if(modulo==='blog'){
   const { instalarBlog }=await import('./blog/editor.mjs');
   instalarBlog(api).carregar();
  }
  status('');workspace.hidden=false;
 }
}catch(e){
 if(e.status===401){status('');entrar.hidden=false;}
 else status(e.message);
}
