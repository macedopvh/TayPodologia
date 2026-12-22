import test from 'node:test';
import assert from 'node:assert/strict';
import { validarRelatorioCliques as validar } from './relatorio-cliques.mjs';
const id1='00000000-0000-4000-8000-000000000001',id2='00000000-0000-4000-8000-000000000002';
const row=(id,name,clicks)=>({id,name,specialty:'QA',clicks});
const payload=(items,total,dias=7)=>({dias,periodo:{inicio:dias===7?'2026-12-16':'2026-11-23',fim:'2026-12-22'},items,total});
test('agregado ordenado e sem dados extras',()=>{
 const dados=payload([row(id1,'Z',1),{...row(id2,'A',4),phone:'redacted',ip:'redacted'}],5);
 const r=validar(dados,7);
 assert.deepEqual(r.items.map(x=>[x.name,x.clicks]),[['A',4],['Z',1]]);
 assert.equal('phone' in r.items[0],false);assert.equal('ip' in r.items[0],false);
});
test('zero, vazio e 30 dias',()=>{
 assert.equal(validar(payload([row(id1,'A',0)],0),7).items[0].clicks,0);
 assert.equal(validar(payload([],0,30),30).total,0);
});
test('dados incoerentes não exibidos',()=>{
 for(const p of [null,payload([row(id1,'A',1)],0),payload([row(id1,'A',1),row(id1,'B',0)],1),payload([row(id1,'A',-1)],0),payload([row(id1,'',0)],0),payload([row('bad','A',1)],1),{...payload([],0),periodo:{inicio:'2026-02-30',fim:'2026-03-08'}},{...payload([],0),periodo:{inicio:'2026-12-17',fim:'2026-12-22'}},payload([],0,30),{...payload([],0),total:'0'}])assert.throws(()=>validar(p,7));
});
test('limite inteiro seguro',()=>{
 assert.throws(()=>validar(payload([row(id1,'A',Number.MAX_SAFE_INTEGER),row(id2,'B',1)],Number.MAX_SAFE_INTEGER),7));
});


test('historical removed partner retains count without inventing specialty',()=>{
 const data=payload([{id:id1,name:'Perfil indisponível',specialty:'',clicks:3},{...row(id2,'Perfil ativo',2),specialty:'C'.repeat(100)}],5);
 const result=validar(data,7);
 assert.deepEqual(result.items[0],{id:id1,name:'Perfil indisponível',specialty:'',clicks:3});
 assert.equal(result.items[1].specialty.length,100);
 assert.equal(result.total,5);
 for(const invalid of [
  {...row(id1,'Perfil ativo',1),specialty:''},
  {...row(id1,'Perfil indisponível',0),specialty:''},
  {...row(id1,'Perfil indisponível',1),specialty:null},
  {...row(id1,'Perfil ativo',1),specialty:'C'.repeat(101)},
 ])assert.throws(()=>validar(payload([invalid],invalid.clicks),7));
});
