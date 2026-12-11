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
export async function conteudoPublico(op, options = {}, query = {}) {
  const params = new URLSearchParams({op,...query});
  const response = await fetch('/api/tay-hml?' + params, {cache:'no-store', ...options});
  if (!response.ok) throw Object.assign(new Error('Conteúdo indisponível'), {status:response.status});
  return response.json();
}
