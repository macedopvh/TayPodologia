import test from 'node:test';
import assert from 'node:assert/strict';
import { agruparAtendimentos } from './agenda.mjs';
const a={grupo:'x',dia:'2026-12-19',hora:'10:00',servicos:['Manicure'],profissional:'A',estado:'confirmado'};
const b={...a,profissional:'B',servicos:['Pedicure']};
const agrupar=(...itens)=>agruparAtendimentos(itens,x=>x).map(x=>x.length);
test('a agenda agrupa apenas os dois atendimentos paralelos ativos e vinculados',()=>{
 assert.deepEqual(agrupar(a,b),[2]);
 assert.deepEqual(agrupar(a,{...b,estado:'cancelado'}),[1,1]);
 assert.deepEqual(agrupar(a,{...b,hora:'10:30'}),[1,1]);
 assert.deepEqual(agrupar(a,{...b,grupo:null,pedido:'x'}),[1,1]);
 assert.deepEqual(agrupar(a,{...b,profissional:'A'}),[1,1]);
});
