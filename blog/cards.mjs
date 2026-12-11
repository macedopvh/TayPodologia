import { el, enderecoArtigo, imagem, dataPublicacao } from './render.mjs';

export function card(row, level = 2) {
  const li = el('li');
  const article = el('article', 'blog-card');
  const arte = el('div', 'blog-card-arte');
  const fallback = el('span', '', 'TAY');
  fallback.setAttribute('aria-hidden','true');
  arte.append(fallback);
  const cover = imagem(row.photo, row.alt, 'blog-card-capa');
  if (cover) {
    cover.loading = 'lazy';
    arte.append(cover);
  }
  const content = el('div', 'blog-card-conteudo');
  const heading = el('h' + level), link = el('a','',row.title);
  link.href = enderecoArtigo(row.slug);
  heading.append(link);
  const time = dataPublicacao(row.publishedAt);
  if (time) content.append(time);
  content.append(heading, el('p','',row.excerpt), el('span','blog-card-ler','Ler artigo →'));
  content.lastElementChild.setAttribute('aria-hidden','true');
  article.append(arte,content);
  li.append(article);
  return li;
}
