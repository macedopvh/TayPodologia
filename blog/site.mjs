import { el, slugValido, enderecoArtigo, imagem, dataPublicacao, preencherArtigo } from './render.mjs';

const get = id => document.getElementById(id);
const status = get('blog-status'), lista = get('blog-artigos'), artigo = get('blog-artigo'), intro = get('blog-abertura'), voltar = get('blog-voltar');
const slug = new URLSearchParams(location.search).get('artigo');
const vazio = mensagem => { status.textContent = mensagem; status.hidden = !mensagem; };
function card(row) {
  const li = el('li');
  const article = el('article', 'blog-card');
  const arte = el('div', 'blog-card-arte');
  const fallback = el('span', '', 'TAY');
  fallback.setAttribute('aria-hidden', 'true');
  arte.append(fallback);
  const cover = imagem(row.photo, row.alt, 'blog-card-capa');
  if (cover) {
    cover.loading = 'lazy';
    arte.append(cover);
  }
  const content = el('div', 'blog-card-conteudo');
  const titulo = el('h2'), link = el('a', '', row.title);
  link.href = enderecoArtigo(row.slug);
  titulo.append(link);
  const time = dataPublicacao(row.publishedAt);
  if (time) content.append(time);
  content.append(titulo, el('p', '', row.excerpt));
  article.append(arte, content);
  li.append(article);
  return li;
}
async function carregar() {
  if (slug !== null) { intro.hidden = true; voltar.hidden = false; }
  if (slug !== null && !slugValido(slug)) { vazio('Artigo não encontrado.'); return; }
  const busca = new URLSearchParams({ op: 'site-blog' });
  if (slug !== null) busca.set('slug', slug);
  try {
    const res = await fetch('/api/tay-hml?' + busca.toString(), { headers: { Accept: 'application/json' }, cache: 'no-store' });
    if (res.status === 404 && slug !== null) { vazio('Artigo não encontrado. Ele pode ter sido retirado do ar.'); return; }
    if (!res.ok) throw new Error();
    const { data } = await res.json();
    const valido = row => row && typeof row.title === 'string' && slugValido(row.slug);
    if (slug !== null) {
      if (!valido(data) || data.slug !== slug || typeof data.body !== 'string') { vazio('Artigo não encontrado.'); return; }
      document.title = data.title + ' | Blog TAY';
      preencherArtigo(artigo, data);
      artigo.hidden = false;
      vazio('');
    } else {
      if (!Array.isArray(data)) throw new Error();
      const rows = data.filter(valido);
      if (!rows.length) { vazio('Ainda não há artigos publicados.'); return; }
      lista.replaceChildren(...rows.map(card));
      lista.hidden = false;
      vazio('');
    }
  } catch {
    vazio('Não foi possível carregar o blog de homologação agora. Atualize a página para tentar novamente.');
  }
}
void carregar();
