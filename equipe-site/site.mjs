import { elemento, thumb, handleInstagram, perfisPorNome } from './visual.mjs?v=3';
import { conteudoPublico, mostrarSecao } from '../scripts/secoes-publicas.mjs';
import { iniciarCarrossel } from '../scripts/carrossel-publico.mjs?v=2';

const grid=document.getElementById('equipe-publicada');
if(grid || document.querySelector('[data-when-section="equipe"]')){
 try{
   const {data}=await conteudoPublico('site-team',{method:'POST',headers:{'Content-Type':'application/json'},body:'{}'});
   const rows=Array.isArray(data)?data.filter(p=>p&&p.published!==false&&typeof p.name==='string'&&p.name.trim()&&Array.isArray(p.services)&&p.services.length):[];
   if(rows.length){
    grid?.replaceChildren(...perfisPorNome(rows).map(p=>{
     const card=elemento('article','people-card equipe-perfil'),box=elemento('div','people-copy');
     box.append(elemento('h3','',p.name),elemento('p','people-area',p.services.join(' · ')));
     const handle=handleInstagram(p.instagram);
     if(handle){
      const link=elemento('a','people-link','@'+handle);
      link.setAttribute('aria-label','Instagram profissional de '+p.name);
      link.href='https://www.instagram.com/'+handle+'/';link.target='_blank';link.rel='noopener noreferrer';
      box.append(link);
     }
     const tile=thumb(p.name);
     if(typeof p.photo==='string'&&/^\/api\/tay-hml\?op=site-team-photo&id=[a-f0-9-]{36}&v=\d{1,8}$/i.test(p.photo)){
      const img=elemento('img');img.alt='';img.decoding='async';img.loading='lazy';
      img.addEventListener('load',()=>tile.replaceChildren(img),{once:true});
      // Keep the initials visible until the private media proxy responds.
      img.loading='eager';img.src=p.photo;
     }
     card.append(tile,box);return card;
    }));
    mostrarSecao('equipe',true);
    const controles=grid?.nextElementSibling;
    if(controles?.matches('.equipe-controles'))iniciarCarrossel(grid,controles);
   }
 }catch{/* Sem dados publicados confiáveis, a seção continua fechada. */}
}
