import { conteudoPublico, mostrarSecao } from '../scripts/secoes-publicas.mjs';
import { maisRecentes } from './catalogo.mjs';
import { card } from './cards.mjs';

const container = document.getElementById('blog-vitrine-artigos');
if (container) {
  try {
    const {data} = await conteudoPublico('site-blog',{}, {pagina:'1'});
    const recent = maisRecentes(Array.isArray(data) ? data : []).slice(0,3);
    if (recent.length) {
      container.replaceChildren(...recent.map(row=>card(row,3)));
      mostrarSecao('blog',true);
    }
  } catch {/* Sem publicações confirmadas, não exibir o blog na página inicial. */}
}
