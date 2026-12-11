// Rolagem nativa: não replica cards nem interrompe a navegação por teclado.
export function iniciarCarrossel(trilho, controles, intervalo=5000) {
 const anterior=controles.querySelector('[data-carrossel-anterior]');
 const proximo=controles.querySelector('[data-carrossel-proximo]');
 const pausa=controles.querySelector('[data-carrossel-pausa]');
 const reduzido=matchMedia('(prefers-reduced-motion: reduce)');
 let timer, naTela=false, mouse=false, tocando=false, foco=false, pausado=reduzido.matches;
 const limite=()=>Math.max(0,trilho.scrollWidth-trilho.clientWidth);

 function reagendar() {
  clearTimeout(timer);
  if(!pausado&&naTela&&!document.hidden&&!mouse&&!tocando&&!foco&&limite()>2)
   timer=setTimeout(()=>mover(1),intervalo);
 }

 function mover(direcao) {
  const fim=limite(), atual=trilho.scrollLeft;
  if(fim<=2)return;
  const inicio=trilho.getBoundingClientRect().left+trilho.clientLeft;
  const pontos=[0,...Array.from(trilho.children,card=>Math.max(0,Math.min(fim,card.getBoundingClientRect().left-inicio+atual))),fim];
  const destino=direcao>0?pontos.find(p=>p>atual+2):pontos.findLast(p=>p<atual-2);
  const volta=destino===undefined;
  trilho.scrollTo({left:destino??(direcao>0?0:fim),behavior:reduzido.matches||volta?'instant':'smooth'});
  reagendar();
 }

 function atualizar() {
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
 const soltar=()=>{if(tocando){tocando=false;reagendar();}};
 window.addEventListener('pointerup',soltar,{passive:true});
 window.addEventListener('pointercancel',soltar,{passive:true});
 trilho.addEventListener('focusin',()=>{foco=true;reagendar();});
 trilho.addEventListener('focusout',e=>{foco=trilho.contains(e.relatedTarget);reagendar();});
 trilho.addEventListener('scroll',reagendar,{passive:true});
 document.addEventListener('visibilitychange',reagendar);
 reduzido.addEventListener('change',()=>{if(reduzido.matches)pausado=true;atualizar();});
 new ResizeObserver(atualizar).observe(trilho);
 new IntersectionObserver(([entrada])=>{naTela=entrada.isIntersecting&&entrada.intersectionRatio>=.25;reagendar();},{threshold:.25}).observe(trilho);
 atualizar();
}
