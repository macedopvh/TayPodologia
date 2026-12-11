import { slugValido } from './catalogo.mjs';
export { slugValido };
export const slugDeTitulo = titulo => titulo.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase()
  .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 70).replace(/-+$/g, '');
export const enderecoArtigo = slug => '/blog/?artigo=' + encodeURIComponent(slug);
export function el(tag, className = '', text = '') {
  const item = document.createElement(tag);
  if (className) item.className = className;
  if (text) item.textContent = text;
  return item;
}
function enderecoImagem(value, preview, thumbnail) {
  if (typeof value !== 'string') return '';
  if (preview && /^data:image\/jpeg;base64,\/9j\/[A-Za-z0-9+/]*={0,2}$/.test(value)) return value;
  try {
    const u = new URL(value, location.origin);
    if (u.origin !== location.origin || u.pathname !== '/api/tay-hml') return '';
    const op = u.searchParams.get('op');
    if (op !== 'site-blog-photo' && !(thumbnail && op === 'site-blog-thumb' && slugValido(u.searchParams.get('slug')))) return '';
    return u.pathname + u.search;
  } catch { return ''; }
}
export function imagem(value, alt, className, preview = false, thumbnail = false) {
  const src = enderecoImagem(value, preview, thumbnail);
  if (!src) return null;
  const img = el('img', className);
  img.src = src;
  img.alt = typeof alt === 'string' ? alt : '';
  img.decoding = 'async';
  if (!preview && !className.includes('capa')) img.loading = 'lazy';
  img.addEventListener('error', () => img.remove(), { once: true });
  return img;
}
export function dataPublicacao(iso) {
  if (typeof iso !== 'string' || !/^\d{4}-\d{2}-\d{2}T/.test(iso)) return null;
  const d = new Date(iso);
  if (!Number.isFinite(d.getTime())) return null;
  const time = el('time', 'blog-data', new Intl.DateTimeFormat('pt-BR', {
    day: 'numeric', month: 'long', year: 'numeric', timeZone: 'America/Porto_Velho'
  }).format(d));
  time.dateTime = iso;
  return time;
}
export function preencherArtigo(container, item, preview = false) {
  const heading = el(preview ? 'h3' : 'h1', '', item.title || 'Artigo sem título');
  const intro = item.excerpt && el('p', 'blog-chamada', item.excerpt);
  const when = !preview && dataPublicacao(item.publishedAt);
  const capa = imagem(item.photo, item.alt, 'blog-leitura-capa', preview);
  const editorial = imagem(item.bodyPhoto, item.bodyAlt, 'blog-leitura-editorial', preview);
  const parts = typeof item.body === 'string'
    ? item.body.trim().split(/\r?\n[\t ]*\r?\n(?:[\t ]*\r?\n)*/).map(item => item.trim()).filter(Boolean)
    : [];
  const content = el('div', 'blog-corpo');
  for (let i = 0; i < parts.length; i++) {
    content.append(el('p', '', parts[i]));
    if (i === 0 && editorial) content.append(editorial);
  }
  if (preview && !parts.length) {
    if (editorial) content.append(editorial);
    content.append(el('p', '', 'O texto aparecerá aqui.'));
  }
  container.replaceChildren(...[heading, intro, when, capa, content].filter(Boolean));
}
