import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { test } from 'node:test';

const read = path => readFileSync(new URL('../../'+path, import.meta.url),'utf8');
const home=read('index.html');
const blog=read('blog/index.html');
const localizacao=home.match(/<section id="localizacao"[\s\S]*?<\/section>/)?.[0];
const mapa=(href)=>new URL(href.replaceAll('&amp;','&'));

test('endereço e acesso consistentes na home, FAQ, rodapés e especialidades',()=>{
  for(const [name,html] of [['home',home],['Blog',blog],['Podologia',read('podologia.html')],['Mãos e Pés',read('maos-e-pes.html')]]){
    assert.match(html,/(?:Avenida|Av\.) Amazonas, 1281/,name);
    assert.match(html,/Rua Guanabara/,name);
    assert.match(html,/pavimento superior/i,name);
    assert.match(html,/Nossa Senhora das Graças/,name);
    assert.match(html,/76804-171/,name);
    assert.doesNotMatch(html,/Paulo Leal|76804-128/,name);
  }
  assert.match(home,/<summary>Onde fica a Tay Podologia\?<\/summary><p>Avenida Amazonas, 1281[^<]+Rua Guanabara/);
  const business=JSON.parse(home.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1]);
  assert.match(business.address.streetAddress,/Avenida Amazonas, 1281/);
  assert.equal(business.address.postalCode,'76804-171');
});

test('mapa, rota e rodapés usam o mesmo ponto da entrada pela Guanabara',()=>{
  const info=localizacao.match(/<iframe src="([^"]+)"/);
  const route=localizacao.match(/href="([^"]+)"[^>]*>Traçar rota/);
  assert.ok(info && route);
  const end=mapa(info[1]);
  const rota=mapa(route[1]);
  const pin='-8.765888,-63.889625';
  assert.equal(end.searchParams.get('q'),pin);
  assert.equal(end.hostname,'www.google.com');
  assert.equal(end.searchParams.get('z'),'19');
  const business=JSON.parse(home.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1]);
  assert.equal(mapa(business.hasMap).searchParams.get('query'),pin);
  assert.match(localizacao,/Traçar rota pela Guanabara/);
  assert.equal(end.searchParams.get('output'),'embed');
  assert.equal(rota.searchParams.get('destination'),end.searchParams.get('q'));
  assert.equal(rota.pathname,'/maps/dir/');
  assert.equal(rota.hostname,'www.google.com');
  assert.equal(rota.searchParams.get('api'),'1');
  assert.equal(rota.searchParams.has('origin'),false);
  assert.equal(rota.searchParams.has('destination_place_id'),false);
  for(const html of [home,blog]){
    const footer=html.match(/<footer>[\s\S]*?<\/footer>/)[0];
    assert.ok(footer.includes(route[1]));
    assert.doesNotMatch(footer,/neyAsjUA2BZUaAyE7/);
  }
  assert.equal((home.match(/neyAsjUA2BZUaAyE7/g)||[]).length,1);
  assert.match(home,/neyAsjUA2BZUaAyE7"[^>]+data-google-avaliacoes[^>]*>Ver avaliações no Google/);
});
