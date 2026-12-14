export function mostrarSecao(id, disponivel) {
  const section = document.getElementById(id);
  if (section) section.hidden = !disponivel;
  document.querySelectorAll('[data-when-section="' + id + '"]').forEach(item => { item.hidden = !disponivel; });
  document.dispatchEvent(new Event('tay:secoes-publicas'));
  if (section && disponivel && (location.hash === '#' + id || id === 'coworking' && location.hash === '#parceiros')) {
    // Fragmento informado antes de a seção ficar visível.
    requestAnimationFrame(() => { if (section.getBoundingClientRect().top >= innerHeight ||
        section.getBoundingClientRect().bottom <= 0) section.scrollIntoView({block:'start',behavior:'instant'}); });
  }
}
// As três listas compartilham a mesma planilha. Uma resposta transitória
// não deve esconder a seção quando a ponte ainda está atendendo outra leitura.
let leituraAnterior = Promise.resolve();
export function conteudoPublico(op, options = {}, query = {}) {
  const params = new URLSearchParams({op,...query});
  const consultar = async () => {
    for (let tentativa = 0; ; tentativa++) {
      const r = await fetch('/api/tay-hml?' + params, {cache:'no-store', ...options});
      if (r.ok) return r.json();
      if (op === 'site-vitrine' || tentativa > 0 || ![429,502,503,504].includes(r.status)) {
        throw Object.assign(new Error('Conteúdo indisponível'), {status:r.status});
      }
      await new Promise(resolver => setTimeout(resolver, 900));
    }
  };
  const atual = leituraAnterior.then(consultar);
  leituraAnterior = atual.catch(() => {});
  return atual;
}

// Equipe, Coworking e a primeira página do Blog usam a mesma resposta.
let vitrine;
export async function conteudoVitrine(op) {
  vitrine ??= conteudoPublico('site-vitrine', {cache:'default'}).catch(() => null);
  const {data} = await vitrine ?? {};
  if (data?.[op]) return data[op];
  // Fallback para a leitura já homologada quando só uma seção falhar.
  if (op === 'site-team') return conteudoPublico(op,{method:'POST',headers:{'Content-Type':'application/json'},body:'{}'});
  if (op === 'site-blog') return conteudoPublico(op,{}, {pagina:'1'});
  return conteudoPublico(op);
}
