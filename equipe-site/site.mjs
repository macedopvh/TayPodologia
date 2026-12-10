import { elemento, thumb, handleInstagram } from './visual.mjs';
const grid=document.getElementById('equipe-publicada');
if(grid&&new URLSearchParams(location.search).get('teste')==='conectado'){
 try{
  const res=await fetch('/api/tay-hml?op=site-team',{method:'POST',headers:{'Content-Type':'application/json'},body:'{}'});
  if(res.ok){
   const {data}=await res.json();
   const rows=Array.isArray(data)?data.filter(p=>typeof p.name==='string'&&Array.isArray(p.services)&&p.services.length):[];
   if(rows.length){
    grid.replaceChildren(...rows.map(p=>{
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
    grid.closest('#equipe').querySelectorAll('[data-equipe-generica]').forEach(card=>{card.hidden=true;});
    grid.hidden=false;
   }
  }
 }catch{/* Keep the current institutional team visible if the preview is unavailable. */}
}
