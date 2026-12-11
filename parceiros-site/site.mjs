import { elemento, iniciais, handleInstagram } from '../equipe-site/visual.mjs';
import { numeroWhatsApp, chaveNome } from './visual.mjs';

const fotoInterna=/^\/api\/tay-hml\?op=site-partner-photo&id=[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}&v=[1-9]\d{0,7}$/i;
const newTab=link=>{link.target='_blank';link.rel='noopener noreferrer';return link;};
function montarPerfil(p,phone,existing){
 const card=existing??elemento('article','people-card');
 const placeholder=existing?.querySelector('.people-photo span')?.textContent??iniciais(p.name);
 const media=elemento('div','people-photo');
 media.setAttribute('aria-hidden','true');
 media.append(elemento('span','',placeholder));
 if(typeof p.photo==='string'&&fotoInterna.test(p.photo)){
  const img=elemento('img');
  img.alt='';img.decoding='async';img.loading='lazy';
  img.addEventListener('load',()=>{img.dataset.pronta='';},{once:true});
  img.addEventListener('error',()=>img.remove(),{once:true});
  img.src=p.photo;
  media.append(img);
 }
 const copy=elemento('div','people-copy');
 copy.append(elemento('h3','',p.name),elemento('p','people-area',p.specialty),elemento('p','',p.bio));
 const actions=elemento('div','parceiro-publico-acoes');
 const whats=newTab(elemento('a','parceiro-whatsapp-link','Agendar pelo WhatsApp'));
 whats.href='https://wa.me/55'+phone;
 whats.setAttribute('aria-label','Agendar pelo WhatsApp de '+p.name);
 actions.append(whats);
 const instagram=handleInstagram(p.instagram);
 if(instagram){
  const ig=newTab(elemento('a','parceiro-instagram-link','@'+instagram));
  ig.href='https://www.instagram.com/'+instagram+'/';
  ig.setAttribute('aria-label','Instagram de '+p.name);
  actions.append(ig);
 }
 copy.append(actions);
 card.replaceChildren(media,copy);
 return card;
}

const grid=document.getElementById('parceiros-publicados');
if(grid&&new URLSearchParams(location.search).get('teste')==='conectado'){
 try{
  const r=await fetch('/api/tay-hml?op=site-partners',{cache:'no-store'});
  if(r.ok){
   const {data}=await r.json();
   const cards=new Map([...grid.querySelectorAll(':scope > article')].map(card=>[chaveNome(card.querySelector('h3')?.textContent),card]));
   const seen=new Set();
   for(const p of Array.isArray(data)?data:[]){
    if(!p||p.published===false||typeof p.name!=='string'||typeof p.specialty!=='string'||typeof p.bio!=='string')continue;
    const phone=numeroWhatsApp(p.phone), key=chaveNome(p.name);
    if(!key||!p.specialty.trim()||!p.bio.trim()||!phone||seen.has(key))continue;
    seen.add(key);
    const existing=cards.get(key), card=montarPerfil(p,phone,existing);
    if(!existing)grid.append(card);
   }
  }
 }catch{/* Preview offline: keep every approved institutional card. */}
}
