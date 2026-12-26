import assert from 'node:assert/strict';
import { selecionarDestaques, criarCartao } from '../scripts/avaliacoes-selecao.mjs';

const review = (n, overrides = {}) => ({
  reviewId: 'fixture-' + n,
  starRating: 'FIVE',
  updateTime: '2026-12-' + String(n).padStart(2,'0') + 'T12:00:00Z',
  createTime: '2026-12-01T12:00:00Z',
  reviewer: {displayName: 'AUTOR FICTÍCIO ' + n},
  comment: 'FIXTURE SINTÉTICA ' + n,
  ...overrides,
});
assert.deepEqual(selecionarDestaques(null), []);
assert.deepEqual(selecionarDestaques([]), []);
assert.deepEqual(selecionarDestaques([review(1)]).map(x=>x.reviewId), ['fixture-1']);
assert.deepEqual(selecionarDestaques([review(1),review(2)]).map(x=>x.reviewId), ['fixture-2','fixture-1']);
const entrada=[review(1),review(5),review(2),review(4),review(3),review(7),review(6),
  review(8,{starRating:'FOUR'}),review(9,{starRating:'ONE'}),review(10,{updateTime:'ruim'}),null];
const snapshot=JSON.stringify(entrada);
assert.deepEqual(selecionarDestaques(entrada).map(x=>x.reviewId),
  ['fixture-7','fixture-6','fixture-5','fixture-4','fixture-3']);
assert.equal(JSON.stringify(entrada),snapshot);
assert.deepEqual(selecionarDestaques([review(1),review(2,{reviewId:'fixture-1',starRating:'ONE'})]),[]);
assert.equal(selecionarDestaques([review(2,{reviewer:{isAnonymous:true}})])[0].autoria,'Avaliação anônima');
assert.deepEqual(selecionarDestaques([review(2,{reviewer:{}})]),[]);
assert.deepEqual(selecionarDestaques([review(2,{comment:{html:'<b>'}})]),[]);
assert.equal(selecionarDestaques([review(2,{comment:null})])[0].comentario,'');
const payload='<img src=x onerror=alert(1)>\ntexto autorizado';
const selected=selecionarDestaques([review(2,{comment:payload,reviewer:{displayName:'<script>fixture</script>'}})])[0];
assert.equal(selected.comentario,payload);
assert.equal(selected.autoria,'<script>fixture</script>');
assert.equal(selected.updateTime,'2026-12-02T12:00:00Z');
class Element {
  constructor(tag) { this.tagName=tag; this.children=[]; this.attributes={}; }
  append(...children) { this.children.push(...children); }
  setAttribute(name,value) { this.attributes[name]=value; }
  set innerHTML(_) { throw Error('Não renderize HTML de terceiros'); }
}
const doc={createElement:tag=>new Element(tag)};
const card=criarCartao(doc,selected);
assert.equal(card.children[0].textContent,payload);
assert.equal(card.children[1].children[0].children[0].textContent,'<script>fixture</script>');
assert.equal(card.children[1].children[0].children[1].attributes['aria-label'],'Avaliação de 5 estrelas');
assert.equal(card.children[1].children[0].children[2].dateTime,selected.updateTime);
assert.equal(criarCartao(doc,selecionarDestaques([review(2,{comment:null})])[0]).children[0].textContent,
  'Avaliação de 5 estrelas, sem comentário.');
console.log('PASS: 19 asserções (0/1/2/5, ordem, duplicata, rating, data, autoria, texto seguro e data original)');
