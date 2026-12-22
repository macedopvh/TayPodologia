import { elemento, iniciais, handleInstagram } from '../equipe-site/visual.mjs';
import { numeroWhatsApp, chaveNome } from './visual.mjs';
import { modoCliquesHml, painelCliquesHml, linkCliqueHml } from './cliques-hml.mjs';
import { ligarCliqueOficial } from './cliques-oficial.mjs';
import { conteudoVitrine, mostrarSecao } from '../scripts/secoes-publicas.mjs?v=2';

import { iniciarCarrossel } from '../scripts/carrossel-publico.mjs?v=2';

const fotoInterna=/^\/api\/tay-hml\?op=site-partner-photo&id=[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}&v=[1-9]\d{0,7}$/i;
const mensagemCoworking="Olá, conheci seu trabalho através do site da TAY Podologia & Estética e gostaria de saber mais sobre seus serviços e horários disponíveis.";
const newTab=link=>{link.target='_blank';link.rel='noopener noreferrer';return link;};
function montarPerfil(p,phone,monitor){
 const card=elemento('article','people-card');
 const placeholder=iniciais(p.name);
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
 if(monitor)linkCliqueHml(whats,{parceiro:p.name,servico:p.specialty},monitor.registrar);
 else{
  whats.href='https://wa.me/55'+phone+'?text='+encodeURIComponent(mensagemCoworking);
  whats.setAttribute('aria-label','Agendar pelo WhatsApp de '+p.name);
  ligarCliqueOficial(whats,p,location);
 }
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
if(grid || document.querySelector('[data-when-section="coworking"]')){
 try{
  const {data}=await conteudoVitrine('site-partners');
  const seen=new Set(), cards=[];
  const monitor=grid&&modoCliquesHml(location)?painelCliquesHml():null;
  for(const p of Array.isArray(data)?data:[]){
   if(!p||p.published===false||typeof p.name!=='string'||typeof p.specialty!=='string'||typeof p.bio!=='string')continue;
   const phone=numeroWhatsApp(p.phone), key=chaveNome(p.name);
   if(!key||!p.specialty.trim()||!p.bio.trim()||!phone||seen.has(key))continue;
   seen.add(key);
   if(grid)cards.push(montarPerfil(p,phone,monitor));
  }
  if(grid)grid.replaceChildren(...cards);
  mostrarSecao('coworking',seen.size>0);
  const controles=grid?.nextElementSibling;
  if(cards.length&&controles?.matches('.coworking-controles'))iniciarCarrossel(grid,controles);
  if(monitor&&cards.length)(controles||grid).after(monitor.box);
 }catch{/* Sem perfis publicados, não mostramos a seção nem seus atalhos. */}
}
