import test from 'node:test';
import assert from 'node:assert/strict';
import { paginar, relacionados, paginaValida } from './catalogo.mjs';
const rows = Array.from({length:23},(_,i)=>({slug:'artigo-'+(i+1),title:'Rotina '+(i+1),publishedAt:'2026-12-'+String(i+1).padStart(2,'0')+'T09:00:00Z'}));
test('10 por página; recém-publicados primeiro; rascunhos e registros inválidos nunca aparecem',()=>{
 const all=rows.concat([{title:'privado',slug:'rascunho',published:false},{title:'inválido',slug:'../x'}]);
 assert.deepEqual([1,2,3].map(page=>paginar(all,page).data.length),[10,10,3]);
 assert.equal(paginar(all,1).data[0].slug,'artigo-23');
 assert.deepEqual(paginar(all,2).pagination,{page:2,totalPages:3,total:23});
 assert.equal(paginar(all,999).pagination.page,3);
 assert.deepEqual(paginar([],1),{data:[],pagination:{page:1,totalPages:1,total:0}});
 for(const value of [null,undefined,1,'0','-1','1.2','abc','9999999999',['1']]) assert.equal(paginaValida(value),false);
});
test('leituras relacionadas priorizam termos comuns, sem repetir artigo atual nem rascunhos',()=>{
 const collection=rows.concat([{slug:'atual',title:'Unhas no inverno',excerpt:'Hidratação'},{slug:'tema',title:'Hidratação das unhas'},{slug:'privado',title:'Hidratação de unhas',published:false}]);
 const suggestions=relacionados(collection,'atual');
 assert.equal(suggestions[0].slug,'tema');
 assert.equal(suggestions.length,3);
 assert.ok(!suggestions.some(x=>['atual','privado'].includes(x.slug)));
 assert.deepEqual(relacionados(collection,'privado'),[]);
});
