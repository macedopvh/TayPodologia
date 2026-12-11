import { elemento, thumb, handleInstagram, perfisPorNome } from './visual.mjs?v=3';
import { conteudoPublico, mostrarSecao } from '../scripts/secoes-publicas.mjs';
const PROXIMO_EM = 5000;

function iniciarCarrossel(trilho) {
 const secao=trilho.closest('.equipe-carrossel');
 const controles=secao?.querySelector('.equipe-controles');
 if(!controles)return;
 const pausa=controles.querySelector('[data-equipe-pausa]');
 const anterior=controles.querySelector('[data-equipe-anterior]');
 const proximo=controles.querySelector('[data-equipe-proximo]');
 const reduzido=matchMedia('(prefers-reduced-motion: reduce)');
 let timer, visivel=false, tocando=false, mouse=false, foco=false, pausado=reduzido.matches;
 const limite=()=>Math.max(0,trilho.scrollWidth-trilho.clientWidth);
 function reagendar(){
  clearTimeout(timer);
  if(!pausado&&visivel&&!document.hidden&&!tocando&&!mouse&&!foco&&limite()>2){
   timer=setTimeout(()=>{mover(1);},PROXIMO_EM);
  }
 }
 function mover(direcao){
  const fim=limite(), atual=trilho.scrollLeft;
  if(fim<=2)return;
  const pontos=[0,...Array.from(trilho.children,card=>Math.min(fim,card.offsetLeft)),fim].sort((a,b)=>a-b);
  const destino=direcao>0
    ? (pontos.find(p=>p>atual+2)??0)
    : (pontos.findLast(p=>p<atual-2)??fim);
  trilho.scrollTo({left:destino,behavior:reduzido.matches?'instant':'smooth'});
  reagendar();
 }
 function atualizar(){
  controles.hidden=limite()<=2;
  pausa.textContent=pausado?'Retomar':'Pausar';
  pausa.setAttribute('aria-label',pausado?'Retomar avanço automático':'Pausar avanço automático');
  reagendar();
 }
 anterior.addEventListener('click',()=>mover(-1));
 proximo.addEventListener('click',()=>mover(1));
 pausa.addEventListener('click',()=>{pausado=!pausado;atualizar();});
 trilho.addEventListener('pointerenter',e=>{if(e.pointerType==='mouse'){mouse=true;reagendar();}});
 trilho.addEventListener('pointerleave',e=>{if(e.pointerType==='mouse'){mouse=false;reagendar();}});
 trilho.addEventListener('pointerdown',()=>{tocando=true;reagendar();},{passive:true});
 const liberar=()=>{if(tocando){tocando=false;reagendar();}};
 window.addEventListener('pointerup',liberar,{passive:true});
 window.addEventListener('pointercancel',liberar,{passive:true});
 trilho.addEventListener('focusin',()=>{foco=true;reagendar();});
 trilho.addEventListener('focusout',e=>{foco=trilho.contains(e.relatedTarget);reagendar();});
 trilho.addEventListener('scroll',reagendar,{passive:true});
 document.addEventListener('visibilitychange',reagendar);
 reduzido.addEventListener('change',()=>{if(reduzido.matches)pausado=true;atualizar();});
 new ResizeObserver(atualizar).observe(trilho);
 new IntersectionObserver(([entrada])=>{visivel=entrada.isIntersecting&&entrada.intersectionRatio>=.25;reagendar();},{threshold:.25}).observe(trilho);
 atualizar();
}

const grid=document.getElementById('equipe-publicada');
if(grid){
 try{
   const {data}=await conteudoPublico('site-team',{method:'POST',headers:{'Content-Type':'application/json'},body:'{}'});
   const rows=Array.isArray(data)?data.filter(p=>p&&p.published!==false&&typeof p.name==='string'&&p.name.trim()&&Array.isArray(p.services)&&p.services.length):[];
   if(rows.length){
    grid.replaceChildren(...perfisPorNome(rows).map(p=>{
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
    iniciarCarrossel(grid);
   }
 }catch{/* Sem dados publicados confiáveis, a seção continua fechada. */}
}
