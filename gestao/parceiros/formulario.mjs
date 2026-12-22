import { elemento, thumb, handleInstagram } from '../../equipe-site/visual.mjs';
import { numeroWhatsApp, mascaraTelefone } from '../../parceiros-site/visual.mjs';
import { criarEditorFoto } from '../equipe/foto.mjs';
import { instalarRelatorioCliques } from './relatorio-cliques.mjs?v=2';

export function instalarParceiros(api){
 const get=id=>document.getElementById('parceiro-'+id);
 const form=get('form'), name=get('nome'), specialty=get('especialidade'), bio=get('descricao');
 const phone=get('whatsapp'), handle=get('instagram'), published=get('publicar'), saving=get('salvar');
 const list=get('lista'), listState=get('carregando'), msg=get('msg'), cancel=get('limpar'), reload=get('recarregar');
 const menuList=get('menu-lista'), menuNew=get('menu-novo'), viewList=get('tela-lista'), viewForm=get('tela-form'), notice=get('retorno');
 const menuClicks=get('menu-cliques'), viewClicks=get('tela-cliques');
 const relatorio=instalarRelatorioCliques(api);
 const foto=criarEditorFoto({prefixo:'parceiro',api,nome:name,acaoPreview:'site-partner-photo-preview'});
 let selected=null, ready=false, savingProfile=false, loadRevision=0;

 function show(editor){
  const clicks=editor==='cliques', cadastro=editor===true;
  viewList.hidden=clicks||cadastro;
  viewForm.hidden=!cadastro;
  viewClicks.hidden=!clicks;
  menuList.setAttribute('aria-pressed',String(!clicks&&!cadastro));
  menuNew.setAttribute('aria-pressed',String(cadastro));
  menuClicks.setAttribute('aria-pressed',String(clicks));
  if(!clicks)relatorio.ocultar();
 }
 function clean(){
  selected=null;
  form.reset();
  foto.reset();
  msg.textContent='';
  get('titulo-form').textContent='Novo perfil do Coworking';
 }
 function filling(value){
  savingProfile=value;
  for(const button of [menuList,menuNew,menuClicks,cancel,reload])button.disabled=value;
  saving.disabled=value||!ready;
 }
 function edit(row){
  show(true);
  notice.hidden=true;
  selected=row;
  name.value=row.name;
  specialty.value=row.specialty??'';
  bio.value=row.bio??'';
  phone.value=mascaraTelefone(row.phone);
  handle.value=row.instagram?'@'+row.instagram:'';
  published.checked=row.published===true;
  get('titulo-form').textContent='Editar perfil do Coworking';
  msg.textContent='';
  foto.reset(row);
  name.focus();
 }
 async function carregar(){
  const revision=++loadRevision;
  ready=false;
  saving.disabled=true;
  listState.textContent='Consultando cadastros…';
  try{
   const data=await api({action:'site-partner-list'});
   if(revision!==loadRevision)return;
   if(!Array.isArray(data?.rows))throw new Error('Não foi possível consultar os perfis do Coworking.');
   foto.enable(data.photosEnabled===true);
   get('foto-pendente').hidden=data.photosEnabled===true;
   const rows=data.rows.filter(p=>typeof p.name==='string'&&typeof p.id==='string'&&Number.isInteger(p.rev));
   list.replaceChildren(...rows.map(row=>{
    const li=elemento('li','parceiro-registro'), box=elemento('div');
    box.append(elemento('h3','',row.name),elemento('p','',row.specialty??''),elemento('span','parceiro-situacao',row.published?'Visível no site de teste':'Rascunho'));
    const button=elemento('button','','Editar');
    button.type='button';
    button.setAttribute('aria-label','Editar '+row.name);
    button.addEventListener('click',()=>edit(row));
    li.append(thumb(row.name),box,button);
    return li;
   }));
   listState.textContent=rows.length?'':'Nenhum perfil no Coworking ainda.';
   ready=true;
  }catch(err){
   if(revision===loadRevision)listState.textContent=err.message;
  }finally{
   if(revision===loadRevision)saving.disabled=!ready||savingProfile;
  }
 }
 phone.addEventListener('change',()=>{phone.value=mascaraTelefone(phone.value);});
 menuList.addEventListener('click',()=>{show(false);carregar();});
 menuNew.addEventListener('click',()=>{clean();notice.hidden=true;show(true);name.focus();});
 menuClicks.addEventListener('click',()=>{notice.hidden=true;show('cliques');relatorio.carregar();});
 cancel.addEventListener('click',()=>{clean();show(false);menuList.focus();});
 reload.addEventListener('click',carregar);
 form.addEventListener('submit',async event=>{
  event.preventDefault();
  if(!ready||savingProfile)return;
  if(foto.saving()){msg.textContent='Aguarde a prévia da foto ficar pronta.';return;}
  const cleanPhone=numeroWhatsApp(phone.value), instagram=handleInstagram(handle.value);
  if(!cleanPhone){msg.textContent='Informe um WhatsApp válido com DDD.';phone.focus();return;}
  if(!name.value.trim()||!specialty.value.trim()||!bio.value.trim()){
   msg.textContent='Preencha o nome, a especialidade e a descrição.';
   [name,specialty,bio].find(x=>!x.value.trim())?.focus();return;
  }
  if(handle.value.trim()&&!instagram){msg.textContent='Informe apenas o arroba profissional, ou deixe em branco.';handle.focus();return;}
  filling(true);msg.textContent='Salvando…';
  try{
   await api({action:'site-partner-save',name:name.value.trim(),specialty:specialty.value.trim(),bio:bio.value.trim(),phone:cleanPhone,instagram,published:published.checked,...foto.payload(),...(selected?{id:selected.id,rev:selected.rev}:{})});
   notice.textContent=published.checked?'Perfil salvo e visível no site de teste.':'Perfil salvo como rascunho.';
   notice.hidden=false;
   clean();show(false);
   await carregar();
  }catch(err){msg.textContent=err.message;}
  finally{filling(false);if(viewForm.hidden)menuList.focus();}
 });
 clean();show(false);
 return {carregar};
}
