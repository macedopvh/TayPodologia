export const ARTIGOS_POR_PAGINA = 10;
export const slugValido = slug => typeof slug === 'string' && slug.length <= 70 && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug);
export const paginaValida = value => typeof value === 'string' && /^[1-9]\d{0,8}$/.test(value);
export const paginaUrl = n => '/blog/' + (n > 1 ? '?pagina=' + n : '');
const valid = row => row && typeof row.title === 'string' && row.title.trim() && row.published !== false && slugValido(row.slug);
export const maisRecentes = rows => rows.filter(valid).sort((a,b) =>
  (Date.parse(b.publishedAt) || 0) - (Date.parse(a.publishedAt) || 0) || a.slug.localeCompare(b.slug, 'pt-BR'));
export function paginar(rows, page) {
  const recent = maisRecentes(rows);
  const totalPages = Math.max(1, Math.ceil(recent.length / ARTIGOS_POR_PAGINA));
  const current = Math.max(1, Math.min(totalPages, page));
  const start = (current - 1) * ARTIGOS_POR_PAGINA;
  return {data:recent.slice(start, start + ARTIGOS_POR_PAGINA), pagination:{page:current,totalPages,total:recent.length}};
}
const comuns = new Set('algo como para pela pelo mais você voce nosso nossa seus suas essa esse este esta sobre entre quando porque alguns também tambem pode tudo cada quais qual onde antes depois cuidado cuidados atenção atencao'.split(' '));
const termos = text => new Set(String(text || '').normalize('NFD').replace(/\p{Diacritic}/gu,'')
  .toLowerCase().split(/[^a-z0-9]+/).filter(word => word.length >= 4 && !comuns.has(word)));
export function relacionados(rows, slug) {
  const recent = maisRecentes(rows);
  const current = recent.find(x=>x.slug===slug);
  if (!current) return [];
  const title = termos(current.title), topics = termos(current.excerpt);
  return recent.filter(x=>x.slug!==slug).map(x=>{
    const otherTitle = termos(x.title), otherTopics = termos(x.excerpt);
    const score = [...title].reduce((n,w)=>n+(otherTitle.has(w)?3:otherTopics.has(w)?2:0),0)
      + [...topics].reduce((n,w)=>n+(otherTitle.has(w)?2:otherTopics.has(w)?1:0),0);
    return {x,score};
  }).sort((a,b)=>b.score-a.score).slice(0,3).map(y=>y.x);
}
