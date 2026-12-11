import { elemento, thumb, handleInstagram, perfisPorNome } from '../../equipe-site/visual.mjs?v=3';
import { instalarFoto } from './foto.mjs';
export function instalarEquipe(api){
 const get=id=>document.getElementById(id);
 const form=get('equipe-form'), name=get('equipe-nome'), handle=get('equipe-instagram'), mounted=get('equipe-servicos');
 const published=get('equipe-publicar'), msg=get('equipe-msg'), list=get('equipe-lista'), saving=get('equipe-salvar');
 const cancel=get('equipe-limpar'), foto=instalarFoto(api,name);
 const viewList=get('equipe-tela-lista'),viewForm=get('equipe-tela-form'),menuList=get('equipe-menu-lista'),menuNew=get('equipe-menu-novo'),retorno=get('equipe-retorno');
 let selected=null,services=[],ready=false;
 function tela(editor){
  viewList.hidden=editor;viewForm.hidden=!editor;
  menuList.setAttribute('aria-pressed',String(!editor));menuNew.setAttribute('aria-pressed',String(editor));
 }
 const clean=()=>{selected=null;form.reset();foto.reset();get('equipe-titulo-form').textContent='Nova profissional';};
 function renderOptions(){
  mounted.replaceChildren(...services.map(value=>{
   const label=elemento('label','equipe-opcao');
   const cb=elemento('input');cb.type='checkbox';cb.value=value;cb.name='equipe-servico';
   label.append(cb,elemento('span','',value));return label;
  }));
 }
 function edit(p){
  tela(true);retorno.hidden=true;selected=p;name.value=p.name;handle.value=p.instagram?'@'+p.instagram:'';
  published.checked=p.published;
  get('equipe-titulo-form').textContent='Editar profissional';
  for(const input of mounted.querySelectorAll('input'))input.checked=p.services.includes(input.value);
  foto.reset(p);msg.textContent='';name.focus();
 }
 async function carregar(){
  get('equipe-carregando').textContent='Consultando cadastros…';saving.disabled=true;
  try{
   const d=await api({action:'site-team-list'});
   if(!Array.isArray(d?.services)||!Array.isArray(d?.rows))throw new Error('Não foi possível consultar a equipe.');
   const changed=JSON.stringify(d.services)!==JSON.stringify(services);
   services=d.services;foto.enable(d.photosEnabled===true);
   if(changed){
    const checked=new Set([...mounted.querySelectorAll('input:checked')].map(x=>x.value));
    renderOptions();
    for(const input of mounted.querySelectorAll('input'))input.checked=checked.has(input.value);
   }
   list.replaceChildren(...perfisPorNome(d.rows).map(p=>{
    const li=elemento('li','equipe-registro');
    const box=elemento('div','equipe-registro-info');
    box.append(elemento('h3','',p.name),elemento('p','',p.services.join(' · ')),elemento('span','equipe-situacao',p.published?'Visível no site de teste':'Rascunho'));
    const button=elemento('button','', 'Editar');button.type='button';button.setAttribute('aria-label','Editar '+p.name);
    button.addEventListener('click',()=>edit(p));li.append(thumb(p.name),box,button);return li;
   }));
   get('equipe-carregando').textContent=d.rows.length?'':'Nenhum perfil cadastrado.';
   ready=services.length>0;saving.disabled=!ready;
  }catch(e){get('equipe-carregando').textContent=e.message;ready=false;}
 }
 clean();tela(false);
 menuList.addEventListener('click',()=>{tela(false);carregar();});
 menuNew.addEventListener('click',()=>{clean();retorno.hidden=true;tela(true);msg.textContent='';name.focus();});
 cancel.addEventListener('click',()=>{clean();msg.textContent='';tela(false);menuList.focus();});
 get('equipe-recarregar').addEventListener('click',carregar);
 form.addEventListener('submit',async event=>{
  event.preventDefault();if(!ready||saving.disabled)return;
  const chosen=[...mounted.querySelectorAll('input:checked')].map(x=>x.value);
  if(foto.saving()){msg.textContent='Aguarde a prévia da foto ficar pronta.';return;}
  if(!chosen.length){msg.textContent='Selecione pelo menos um serviço.';mounted.querySelector('input')?.focus();return;}
  const instagram=handleInstagram(handle.value);
  if(handle.value.trim()&&!instagram){msg.textContent='Informe só o arroba profissional, por exemplo @perfil, ou deixe em branco.';handle.focus();return;}
  saving.disabled=menuNew.disabled=menuList.disabled=cancel.disabled=true;msg.textContent='Salvando…';
  try{
   await api({action:'site-team-save',name:name.value,services:chosen,instagram,published:published.checked,...foto.payload(),...(selected?{id:selected.id,rev:selected.rev}:{})});
   retorno.textContent=published.checked?'Perfil salvo e visível no site de teste.':'Perfil salvo como rascunho.';
   retorno.hidden=false;msg.textContent='';
   clean();tela(false);await carregar();
  }catch(e){msg.textContent=e.message;saving.disabled=false;}
  finally{menuNew.disabled=menuList.disabled=cancel.disabled=false;if(viewForm.hidden)menuList.focus();}
 });
 return {carregar};
}
