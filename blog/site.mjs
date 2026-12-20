import { el, preencherArtigo } from './render.mjs?v=10';
import { ARTIGOS_POR_PAGINA, paginaValida, paginaUrl, slugValido, maisRecentes } from './catalogo.mjs';
import { card } from './cards.mjs?v=10';
import { conteudoPublico, conteudoVitrine, mostrarSecao } from '../scripts/secoes-publicas.mjs?v=2';

const get = id => document.getElementById(id);
const status = get('blog-status'), lista = get('blog-artigos'), artigo = get('blog-artigo'),
  intro = get('blog-abertura'), voltar = get('blog-voltar'), paginacao = get('blog-paginacao'),
  mais = get('blog-continue'), outros = get('blog-outros');
const params = new URLSearchParams(location.search), slug = params.get('artigo');
const materiaNova = get('blog-materia-nova');
if (materiaNova) materiaNova.hidden = slug !== null || Number(params.get('pagina') || '1') > 1;
const vazio = mensagem => { status.textContent = mensagem; status.hidden = !mensagem; };
const tituloStatus = text => { get('blog-aviso-titulo').textContent = text; get('blog-aviso-titulo').hidden = !text; };
function links({page,totalPages,total}) {
  if (totalPages <= 1) return;
  const info = get('blog-contagem'), numbers = get('blog-paginas');
  const first = (page-1)*ARTIGOS_POR_PAGINA + 1;
  info.textContent = 'Artigos ' + first + ' a ' + Math.min(total, first+ARTIGOS_POR_PAGINA-1) + ' de ' + total;
  const item = (label, n, options = {}) => {
    const node = el(n === page || n === null ? 'span' : 'a','blog-pagina',label);
    if (n === page) { node.setAttribute('aria-current','page'); node.setAttribute('aria-label','Página ' + n + ', atual'); }
    if (n === null) node.setAttribute('aria-hidden','true');
    if (node.tagName === 'A') {
      node.href = paginaUrl(n);
      node.setAttribute('aria-label',options.label || 'Página ' + n);
      if (options.rel) node.rel = options.rel;
    }
    numbers.append(node);
  };
  if (page > 1) item('←',page-1,{label:'Página anterior',rel:'prev'});
  const window = [...new Set([1,page-1,page,page+1,totalPages])].filter(n=>n>=1&&n<=totalPages).sort((a,b)=>a-b);
  window.forEach((n,i) => {
    if (i && n - window[i-1] > 1) item('…',null);
    item(String(n),n);
  });
  if (page<totalPages) item('→',page+1,{label:'Próxima página',rel:'next'});
  paginacao.hidden = false;
}
async function leitura() {
  intro.hidden = true; voltar.hidden = false;
  if (!slugValido(slug)) { tituloStatus('Artigo não encontrado'); vazio('Este endereço não corresponde a um artigo do blog.'); return; }
  try {
    const {data} = await conteudoPublico('site-blog',{}, {slug});
    if (!data || data.slug !== slug || typeof data.title !== 'string' || typeof data.body !== 'string') throw Object.assign(new Error(),{status:404});
    document.title = data.title + ' | Blog TAY';
    preencherArtigo(artigo,data);
    artigo.hidden = false;
    get('blog-agendamento').hidden = false;
    mostrarSecao('blog',true);
    vazio('');
  } catch (error) {
    tituloStatus(error.status===404?'Artigo não encontrado':'Artigo indisponível');
    vazio(error.status===404?'Ele pode ter sido retirado do ar.':'Não foi possível carregar o artigo agora. Atualize a página para tentar novamente.');
    return;
  }
  try {
    const {data} = await conteudoPublico('site-blog',{}, {sugestoes:slug});
    const suggestions = Array.isArray(data) ? data.filter(row=>row && row.slug!==slug && slugValido(row.slug) && typeof row.title==='string').slice(0,3) : [];
    if (suggestions.length) {
      outros.replaceChildren(...suggestions.map(row=>card(row,3)));
      mais.hidden = false;
    }
  } catch {/* Uma falha nas sugestões não interrompe a leitura. */}
}
async function indice() {
  const request = params.get('pagina');
  const pagina = paginaValida(request) ? request : '1';
  try {
    const {data,pagination} = await (pagina==='1'?conteudoVitrine('site-blog'):conteudoPublico('site-blog',{}, {pagina}));
    if (!Array.isArray(data)) throw new Error();
    const rows = maisRecentes(data);
    if (!rows.length) { vazio('Ainda não há artigos publicados.'); return; }
    lista.replaceChildren(...rows.map(row=>card(row)));
    lista.hidden = false;
    mostrarSecao('blog',true);
    vazio('');
    if (Number.isInteger(pagination?.page) && Number.isInteger(pagination?.totalPages) && Number.isInteger(pagination?.total)) {
      links(pagination);
      if (pagination.page > 1) document.title = 'Blog TAY · Página ' + pagination.page + ' | TAY Podologia & Estética';
      if (request !== null && (String(pagination.page)!==request || pagination.page===1)) history.replaceState(null,'',paginaUrl(pagination.page));
    }
  } catch {
    vazio('Não foi possível carregar o blog agora. Atualize a página para tentar novamente.');
  }
}
void (slug===null ? indice() : leitura());
