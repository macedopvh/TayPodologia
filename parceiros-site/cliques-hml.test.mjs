import test from 'node:test';import assert from 'node:assert/strict';
import {CHAVE_CLIQUES_HML,lerCliques,registrarClique,limparCliques,modoCliquesHml,periodoPortoVelho} from './cliques-hml.mjs';
const mem=()=>{const data=new Map();return {getItem:k=>data.get(k)||null,setItem:(k,v)=>data.set(k,v),removeItem:k=>data.delete(k),data};};
test('preview only; official never tracks, even with teste=1',()=>{
 for(const host of ['www.taypodologia.com.br','taypodologia.com.br'])assert.equal(modoCliquesHml({hostname:host,search:'?teste=1'}),false);
 assert.equal(modoCliquesHml({hostname:'tay-preview.vercel.app'}),true);
 assert.equal(modoCliquesHml({hostname:'localhost',search:'?teste=1'}),true);
 assert.equal(modoCliquesHml({hostname:'localhost'}),false);
 assert.equal(modoCliquesHml({hostname:'vercel.app.other.com',search:'?teste=1'}),false);
});
test('repeated clicks aggregate per professional, specialty and Porto Velho hourly period; never retain customer/phone',()=>{
 const storage=mem(),a={parceiro:'Parceira Fictícia A',servico:'Cílios',telefone:'900000000',cliente:'do-not-store'},b={parceiro:'Parceiro Fictício B',servico:'Cabelos'};
 const t=new Date('2026-12-22T03:30:00Z');assert.equal(periodoPortoVelho(t),'2026-12-21T23');
 registrarClique(storage,a,t);registrarClique(storage,a,t);registrarClique(storage,b,t);
 registrarClique(storage,a,new Date('2026-12-22T04:00:00Z'));
 assert.deepEqual(lerCliques(storage),[{parceiro:a.parceiro,servico:a.servico,periodo:'2026-12-21T23',cliques:2},{parceiro:b.parceiro,servico:b.servico,periodo:'2026-12-21T23',cliques:1},{parceiro:a.parceiro,servico:a.servico,periodo:'2026-12-22T00',cliques:1}]);
 assert.doesNotMatch(storage.data.get(CHAVE_CLIQUES_HML),/telefone|cliente|900000000|do-not-store|wa.me/);
});
test('reset clears only this feature; corrupted rows are ignored',()=>{
 const storage=mem();storage.setItem('other','keep');storage.setItem(CHAVE_CLIQUES_HML,JSON.stringify([{parceiro:'',servico:'x',periodo:'invalid',cliques:1}]));
 assert.deepEqual(lerCliques(storage),[]);registrarClique(storage,{parceiro:'Teste',servico:'Cabelos'},new Date('2026-12-22T15:30Z'));
 limparCliques(storage);assert.deepEqual(lerCliques(storage),[]);assert.equal(storage.getItem('other'),'keep');
});
