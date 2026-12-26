// Seleção pura para fixtures e uma futura fonte autorizada. Sem I/O.
const LIMITE = 5;

function dataValida(value) {
  return typeof value === 'string' &&
    /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/.test(value) &&
    Number.isFinite(Date.parse(value));
}

export function selecionarDestaques(avaliacoes) {
  if (!Array.isArray(avaliacoes)) return [];
  const recentes = avaliacoes
    .filter(item => item && typeof item.reviewId === 'string' && item.reviewId.trim() && dataValida(item.updateTime))
    .slice()
    .sort((a,b) => Date.parse(b.updateTime) - Date.parse(a.updateTime) ||
      (a.reviewId < b.reviewId ? -1 : a.reviewId > b.reviewId ? 1 : 0));
  const vistos = new Set();
  const destaques = [];
  for (const item of recentes) {
    if (vistos.has(item.reviewId)) continue;
    vistos.add(item.reviewId);
    if (item.starRating !== 'FIVE') continue;
    const autoria = item.reviewer?.isAnonymous === true ? 'Avaliação anônima' : item.reviewer?.displayName;
    if (typeof autoria !== 'string' || !autoria.trim()) continue;
    if (item.comment != null && typeof item.comment !== 'string') continue;
    destaques.push({
      reviewId: item.reviewId,
      autoria,
      comentario: item.comment ?? '',
      updateTime: item.updateTime,
      createTime: dataValida(item.createTime) ? item.createTime : null,
      estrelas: 5,
    });
    if (destaques.length === LIMITE) break;
  }
  return destaques;
}

// A marcação só recebe dados já selecionados e autorizados. Nunca interpreta
// texto de terceiros como HTML, nunca insere foto ou URL arbitrária.
export function criarCartao(doc, destaque) {
  const card = doc.createElement('article');
  card.className = 'review-card';
  const texto = doc.createElement('p');
  texto.className = 'text';
  texto.textContent = destaque.comentario.trim() ? destaque.comentario : 'Avaliação de 5 estrelas, sem comentário.';
  const autor = doc.createElement('div');
  autor.className = 'review-who';
  const info = doc.createElement('div');
  const nome = doc.createElement('div');
  nome.className = 'review-name';
  nome.textContent = destaque.autoria;
  const estrelas = doc.createElement('span');
  estrelas.className = 'review-stars-text';
  estrelas.setAttribute('role', 'img');
  estrelas.setAttribute('aria-label', 'Avaliação de 5 estrelas');
  estrelas.textContent = '★★★★★';
  const data = doc.createElement('time');
  data.className = 'review-data';
  data.dateTime = destaque.updateTime;
  data.textContent = 'Atualizada em ' + new Intl.DateTimeFormat('pt-BR', {
    dateStyle: 'short', timeZone: 'America/Porto_Velho',
  }).format(new Date(destaque.updateTime));
  info.append(nome, estrelas, data);
  autor.append(info);
  card.append(texto, autor);
  return card;
}
