import { elemento, thumb, handleInstagram } from '../../equipe-site/visual.mjs';
export function instalarEquipe(api){
 const get=id=>document.getElementById(id);
 const form=get('equipe-form'), name=get('equipe-nome'), handle=get('equipe-instagram'), mounted=get('equipe-servicos');
 const published=get('equipe-publicar'), msg=get('equipe-msg'), list=get('equipe-lista'), saving=get('equipe-salvar');
 const preview=get('equipe-amostra'), cancel=get('equipe-limpar');
 let selected=null,services=[],ready=false;
 const clean=()=>{selected=null;form.reset();preview.replaceChildren(thumb('Profissional TAY'));cancel.hidden=true;get('equipe-titulo-form').textContent='Nova profissional';};
 function renderOptions(){
  mounted.replaceChildren(...services.map(value=>{
   const label=elemento('label','equipe-opcao');
   const cb=elemento('input');cb.type='checkbox';cb.value=value;cb.name='equipe-servico';
   label.append(cb,elemento('span','',value));return label;
  }));
 }
 function edit(p){
  selected=p;name.value=p.name;handle.value=p.instagram?'@'+p.instagram:'';
  published.checked=p.published;cancel.hidden=false;
  get('equipe-titulo-form').textContent='Editar profissional';
  for(const input of mounted.querySelectorAll('input'))input.checked=p.services.includes(input.value);
  preview.replaceChildren(thumb(p.name));msg.textContent='';name.focus();
 }
 async function carregar(){
  get('equipe-carregando').textContent='Consultando cadastros…';saving.disabled=true;
  try{
   const d=await api({action:'site-team-list'});
   if(!Array.isArray(d?.services)||!Array.isArray(d?.rows))throw new Error('Não foi possível consultar a equipe.');
   const changed=JSON.stringify(d.services)!==JSON.stringify(services);
   services=d.services;
   if(changed){
    const checked=new Set([...mounted.querySelectorAll('input:checked')].map(x=>x.value));
    renderOptions();
    for(const input of mounted.querySelectorAll('input'))input.checked=checked.has(input.value);
   }
   list.replaceChildren(...d.rows.map(p=>{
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
 clean();
 name.addEventListener('input',()=>preview.replaceChildren(thumb(name.value.trim()||'Profissional TAY')));
 cancel.addEventListener('click',()=>{clean();msg.textContent='';name.focus();});
 get('equipe-recarregar').addEventListener('click',carregar);
 form.addEventListener('submit',async event=>{
  event.preventDefault();if(!ready||saving.disabled)return;
  const chosen=[...mounted.querySelectorAll('input:checked')].map(x=>x.value);
  if(!chosen.length){msg.textContent='Selecione pelo menos um serviço.';mounted.querySelector('input')?.focus();return;}
  const instagram=handleInstagram(handle.value);
  if(handle.value.trim()&&!instagram){msg.textContent='Informe só o arroba profissional, por exemplo @perfil, ou deixe em branco.';handle.focus();return;}
  saving.disabled=true;msg.textContent='Salvando…';
  try{
   await api({action:'site-team-save',name:name.value,services:chosen,instagram,published:published.checked,...(selected?{id:selected.id,rev:selected.rev}:{})});
   msg.textContent=published.checked?'Perfil salvo e visível no site de teste.':'Perfil salvo como rascunho.';
   clean();await carregar();
  }catch(e){msg.textContent=e.message;saving.disabled=false;}
 });
 return {carregar};
}
