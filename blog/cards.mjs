import { el, enderecoArtigo, imagem } from './render.mjs?v=10';

export function card(row, level = 2) {
  const li = el('li');
  const article = el('article', 'blog-card');
  const arte = el('div', 'blog-card-arte');
  const fallback = el('span', '', 'TAY');
  fallback.setAttribute('aria-hidden','true');
  arte.append(fallback);
  const thumbnail = row.thumbnail || {src:row.photo,alt:row.alt,kind:'cover'};
  const kind = thumbnail.kind === 'body' ? ' blog-card-img-interna' : '';
  const foto = imagem(thumbnail.src, thumbnail.alt, 'blog-card-capa' + kind, false, true);
  if (foto) {
    foto.loading = 'lazy';
    arte.append(foto);
  }
  const content = el('div', 'blog-card-conteudo');
  const heading = el('h' + level), link = el('a','',row.title);
  link.href = enderecoArtigo(row.slug);
  heading.append(link);
  content.append(heading, el('p','',row.excerpt));
  article.append(arte,content);
  li.append(article);
  return li;
}
