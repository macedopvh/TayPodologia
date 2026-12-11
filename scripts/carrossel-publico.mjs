const TOLERANCIA = 2;

function ordemCircular(indice, total) {
 return ((indice % total) + total) % total;
}

function posicaoMaisProxima(pontos, atual) {
 let melhor = 0;
 for(let i = 1; i < pontos.length; i++) {
  if(Math.abs(pontos[i] - atual) < Math.abs(pontos[melhor] - atual)) melhor = i;
 }
 return melhor;
}

function copiarVisual(card) {
 const copia = card.cloneNode(true);
 copia.setAttribute('aria-hidden', 'true');
 copia.setAttribute('inert', '');
 copia.setAttribute('data-carrossel-copia', '');
 copia.removeAttribute('id');
 copia.querySelectorAll('[id]').forEach(el => el.removeAttribute('id'));
 return copia;
}

// As duas pontas repetem os mesmos cartões: a rolagem tem um próximo
// passo real, inclusive no último card. Cópias são apenas visuais.
export function iniciarCarrossel(trilho, controles, intervalo = 5000) {
 const anterior = controles.querySelector('[data-carrossel-anterior], [data-equipe-anterior]');
 const proximo = controles.querySelector('[data-carrossel-proximo], [data-equipe-proximo]');
 const pausa = controles.querySelector('[data-carrossel-pausa], [data-equipe-pausa]');
 const reduzir = matchMedia('(prefers-reduced-motion: reduce)');
 const originais = Array.from(trilho.children);
 const total = originais.length;
 const estiloAncoragem = trilho.style.overflowAnchor;
 let slots = [], posicoesOriginais = [], alvo = null;
 let timer, fimRolagem, naTela = false, mouse = false, tocando = false, pausado = reduzir.matches;

 const pontos = () => {
  const base = trilho.getBoundingClientRect().left + trilho.clientLeft;
  const atual = trilho.scrollLeft;
  return slots.map(({card}) => card.getBoundingClientRect().left - base + atual);
 };
 const limite = () => Math.max(0, trilho.scrollWidth - trilho.clientWidth);

 function reagendar() {
  clearTimeout(timer);
  if(slots.length && !pausado && naTela && !document.hidden && !mouse && !tocando &&
     !trilho.contains(document.activeElement) && !controles.contains(document.activeElement)) {
   timer = setTimeout(() => mover(1), intervalo);
  }
 }

 // A cópia no quadro atual dá lugar ao verdadeiro cartão, com seus
 // links, listeners e foco sem duplicatas, sem mudar sua posição visual.
 function tornarVisiveisInterativos(geometria) {
  const esquerda = trilho.scrollLeft, direita = esquerda + trilho.clientWidth;
  const candidatos = new Map();
  slots.forEach(({indice, card}, i) => {
   const inicio = geometria[i], fim = inicio + card.getBoundingClientRect().width;
   const pixels = Math.min(direita, fim) - Math.max(esquerda, inicio);
   if(pixels > TOLERANCIA && pixels > (candidatos.get(indice)?.pixels ?? 0)) {
    candidatos.set(indice, { pixels, i });
   }
  });
  candidatos.forEach(({i}, indice) => {
   const origem = posicoesOriginais[indice];
   const real = originais[indice];
   if(origem === i || real.contains(document.activeElement)) return;
   const copia = copiarVisual(real);
   real.replaceWith(copia);
   slots[origem].card = copia;
   slots[i].card.replaceWith(real);
   slots[i].card = real;
   posicoesOriginais[indice] = i;
  });
 }

 function ajustarFim() {
  clearTimeout(fimRolagem);
  if(!slots.length || tocando) return;
  const p = pontos();
  const i = posicaoMaisProxima(p, trilho.scrollLeft);
  alvo = null;
  // Volta à posição VISUALMENTE idêntica no ciclo central; ao contrário de
  // voltar ao primeiro card, o conteúdo enquadrado não muda de lugar.
  if((i < total || i >= 2 * total) && !trilho.contains(document.activeElement)) {
   const meio = total + slots[i].indice;
   trilho.scrollTo({ left: p[meio] + trilho.scrollLeft - p[i], behavior: 'instant' });
  }
  tornarVisiveisInterativos(p);
  reagendar();
 }

 function mover(direcao) {
  if(!slots.length || tocando) return;
  const p = pontos(), atual = trilho.scrollLeft;
  let proximoIndice;
  if(alvo !== null) proximoIndice = alvo + direcao;
  else if(direcao > 0) proximoIndice = p.findIndex(x => x > atual + TOLERANCIA);
  else proximoIndice = p.findLastIndex(x => x < atual - TOLERANCIA);
  if(proximoIndice < 0 || proximoIndice >= p.length || p[proximoIndice] > limite() + TOLERANCIA) return;
  alvo = proximoIndice;
  trilho.scrollTo({ left: p[proximoIndice], behavior: reduzir.matches ? 'instant' : 'smooth' });
  clearTimeout(timer);
 }

 function atualizar() {
  const gap = Number.parseFloat(getComputedStyle(trilho).columnGap) || 0;
  const larguraCards = originais.reduce((soma, card) => soma + card.getBoundingClientRect().width, 0);
  const precisaRolar = total > 1 && trilho.clientWidth > 0 &&
   larguraCards + gap * Math.max(0, total - 1) - trilho.clientWidth > TOLERANCIA;

  if(!precisaRolar && slots.length) {
   const focado = document.activeElement;
   trilho.replaceChildren(...originais);
   if(focado && trilho.contains(focado)) focado.focus({ preventScroll: true });
   trilho.style.overflowAnchor = estiloAncoragem;
   slots = [];
   posicoesOriginais = [];
   alvo = null;
   trilho.scrollTo({left: 0, behavior: 'instant'});
  } else if(precisaRolar && !slots.length) {
   const focado = document.activeElement;
   trilho.style.overflowAnchor = 'none';
   slots = Array.from({ length: total * 3 }, (_, i) => {
    const indice = ordemCircular(i, total);
    const original = i >= total && i < 2 * total;
    if(original) posicoesOriginais[indice] = i;
    return { indice, card: original ? originais[indice] : copiarVisual(originais[indice]) };
   });
   trilho.replaceChildren(...slots.map(({card}) => card));
   trilho.scrollTo({ left: pontos()[total], behavior: 'instant' });
   if(focado && trilho.contains(focado)) focado.focus({ preventScroll: true });
  } else if(precisaRolar && !tocando && alvo === null) {
   ajustarFim();
  }
  controles.hidden = !precisaRolar;
  pausa.textContent = pausado ? 'Retomar' : 'Pausar';
  pausa.setAttribute('aria-label', pausado ? 'Retomar avanço automático' : 'Pausar avanço automático');
  reagendar();
 }

 // Nos dois módulos as fotos entram depois do card. A cópia tem que exibir
 // a mesma foto pronta, inclusive na primeira passagem pela emenda.
 const fotos = new MutationObserver(registros => {
  if(!slots.length) return;
  const mudou = new Set();
  for(const registro of registros) {
   const i = originais.findIndex(card => card.contains(registro.target));
   if(i >= 0) mudou.add(i);
  }
  slots.forEach((slot, i) => {
   if(!mudou.has(slot.indice) || i === posicoesOriginais[slot.indice]) return;
   const atualizada = copiarVisual(originais[slot.indice]);
   slot.card.replaceWith(atualizada);
   slot.card = atualizada;
  });
 });
 originais.forEach(card => fotos.observe(card, {childList: true, subtree: true, attributes: true, attributeFilter: ['data-pronta']}));

 anterior.addEventListener('click', () => mover(-1));
 proximo.addEventListener('click', () => mover(1));
 pausa.addEventListener('click', () => { pausado = !pausado; atualizar(); });
 trilho.addEventListener('pointerenter', e => { if(e.pointerType === 'mouse') { mouse = true; reagendar(); } });
 trilho.addEventListener('pointerleave', e => { if(e.pointerType === 'mouse') { mouse = false; reagendar(); } });
 trilho.addEventListener('touchstart', () => { tocando = true; alvo = null; clearTimeout(timer); }, {passive: true});
 const soltar = e => {
  if(!e.touches.length) {
   tocando = false;
   clearTimeout(fimRolagem);
   fimRolagem = setTimeout(ajustarFim, 160);
  }
 };
 trilho.addEventListener('touchend', soltar, {passive: true});
 trilho.addEventListener('touchcancel', soltar, {passive: true});
 trilho.addEventListener('scroll', () => {
  clearTimeout(timer);
  clearTimeout(fimRolagem);
  fimRolagem = setTimeout(ajustarFim, 160);
 }, {passive: true});
 trilho.addEventListener('scrollend', () => { if(!tocando) ajustarFim(); });
 for(const area of [trilho, controles]) {
  area.addEventListener('focusin', reagendar);
  area.addEventListener('focusout', () => queueMicrotask(reagendar));
 }
 document.addEventListener('visibilitychange', reagendar);
 reduzir.addEventListener('change', () => { if(reduzir.matches) pausado = true; atualizar(); });
 new ResizeObserver(atualizar).observe(trilho);
 new IntersectionObserver(([entrada]) => {
  naTela = entrada.isIntersecting && entrada.intersectionRatio >= .25;
  reagendar();
 }, {threshold: .25}).observe(trilho);
 atualizar();
}
