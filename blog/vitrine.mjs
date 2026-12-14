import { conteudoVitrine, mostrarSecao } from '../scripts/secoes-publicas.mjs?v=2';
import { maisRecentes } from './catalogo.mjs';
import { card } from './cards.mjs?v=10';

const VITRINE_MAX = 5;
const container = document.getElementById('blog-vitrine-artigos');
if (container) {
  try {
    const {data} = await conteudoVitrine('site-blog');
    const recent = maisRecentes(Array.isArray(data) ? data : []).slice(0,VITRINE_MAX);
    if (recent.length) {
      container.style.setProperty('--blog-vitrine-count', String(recent.length));
      container.replaceChildren(...recent.map(row=>card(row,3)));
      mostrarSecao('blog',true);
    }
  } catch {/* Sem publicações confirmadas, não exibir o blog na página inicial. */}
}
