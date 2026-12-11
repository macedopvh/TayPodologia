import test from 'node:test';
import assert from 'node:assert/strict';
import { perfisPorNome } from '../../equipe-site/visual.mjs';

test('ordena profissionais pelo nome em pt-BR, independentemente da ordem de cadastro', () => {
 const originais = ['Zoé', 'Érica', 'Aline Aguiar', 'Beatriz', ' águeda '].map(name => ({name}));
 const lista = perfisPorNome(originais);
 assert.deepEqual(lista.map(x => x.name), [' águeda ', 'Aline Aguiar', 'Beatriz', 'Érica', 'Zoé']);
 assert.deepEqual(originais.map(x => x.name), ['Zoé', 'Érica', 'Aline Aguiar', 'Beatriz', ' águeda ']);
 assert.deepEqual(perfisPorNome([]), []);
});
