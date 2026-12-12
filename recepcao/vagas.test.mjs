import test from 'node:test';
import assert from 'node:assert/strict';
import { montarOpcoes, textoProposta } from './vagas.mjs';
const a='2026-12-07', b='2026-12-08';
const row=(person,services,duration,times)=>({person,services,duration,times});
test('prioriza profissional e horário, sem esconder outras opções',()=>{
 const r=montarOpcoes([{day:a,slots:[row('A',['Podologia'],45,['09:30','11:00']),row('B',['Podologia'],45,['10:00'])]}],{dia:a,hora:'10:00',preferidas:['A'],servicos:['Podologia']});
 assert.equal(r.sameDay[0].parts[0].time,'09:30');
 assert.ok(r.sameDay.some(x=>x.parts[0].person==='B'));
});
test('mostra o próximo dia com vaga, e não somente o dia seguinte',()=>{
 const r=montarOpcoes([{day:a,slots:[]},{day:b,slots:[]},{day:'2026-12-09',slots:[row('A',['Manicure'],30,['14:30'])]}],{dia:a,servicos:['Manicure']});
 assert.equal(r.next,'2026-12-09');assert.equal(r.alternatives[0].parts[0].time,'14:30');assert.equal(r.sameDay.length,0);
});
test('sugere sequência sem sobreposição nem espera superior a 30 minutos',()=>{
 const r=montarOpcoes([{day:a,slots:[row('A',['Podologia'],45,['10:00']),row('B',['Manicure'],30,['09:45','10:45','11:15','11:30'])]}],{dia:a,servicos:['Podologia','Manicure']});
 assert.deepEqual(r.sameDay.map(x=>x.parts[1].time),['10:45','11:15']);
 assert.equal(r.sameDay[0].parts.length,2);
 assert.equal(r.sameDay[0].gap,0);
 assert.match(textoProposta('Cliente teste Ana',r.sameDay[0],id=>id),/10:45.*Manicure.*\n.*após nossa confirmação/);
});
test('agenda direta não mostra opção dividida sem ação disponível',()=>{
 const r=montarOpcoes([{day:a,slots:[row('A',['Podologia'],45,['10:00']),row('B',['Manicure'],30,['10:45'])]},{day:b,slots:[row('A',['Podologia','Manicure'],75,['09:00'])]}],{dia:a,servicos:['Podologia','Manicure'],permitirDividir:false});
 assert.equal(r.sameDay.length,0);assert.equal(r.next,b);
});
test('sugere mãos e pés juntos só quando há duas profissionais livres no mesmo horário',()=>{
 const r=montarOpcoes([{day:a,slots:[
  row('A',['Manicure'],30,['10:00']),row('A',['Pedicure'],45,['10:00']),
  row('B',['Pedicure'],45,['10:00','10:30']),row('B',['Podologia'],45,['10:00']),
 ]}],{dia:a,servicos:['Manicure','Pedicure']});
 const simultaneo=r.sameDay.filter(x=>x.mode==='parallel');
 assert.equal(simultaneo.length,1);assert.deepEqual(simultaneo[0].parts.map(x=>x.person),['A','B']);
 assert.equal(simultaneo[0].end-simultaneo[0].start,45);
 assert.ok(r.sameDay.some(x=>x.mode==='split'));
 assert.match(textoProposta('Cliente teste',simultaneo[0],id=>id),/mãos e pés ao mesmo tempo/);
});
test('na agenda direta permite simultâneo acionável sem liberar sequências',()=>{
 const r=montarOpcoes([{day:a,slots:[row('A',['Manicure'],30,['10:00']),row('B',['Pedicure'],30,['10:00','10:30'])]}],{
  dia:a,servicos:['Manicure','Pedicure'],permitirDividir:false,permitirParalelo:true
 });
 assert.deepEqual(r.sameDay.map(x=>x.mode),['parallel']);
});
test('encontra a próxima vaga simultânea mesmo quando há uma vaga comum antes',()=>{
 const c='2026-12-09';
 const r=montarOpcoes([{day:a,slots:[]},{day:b,slots:[row('A',['Manicure','Pedicure'],60,['09:00'])]},
  {day:c,slots:[row('A',['Manicure'],30,['11:00']),row('B',['Pedicure'],30,['11:00'])]}],{dia:a,servicos:['Manicure','Pedicure']});
 assert.equal(r.next,b);assert.equal(r.nextParallel.day,c);
 assert.deepEqual(r.nextParallel.parts.map(x=>x.person),['A','B']);
});

test('busca de sequência respeita quem foi escolhido por serviço',()=>{
 const day='2027-01-04', services=['Podologia','Pedicure'];
 const raw=[{day,slots:[
  {person:'a',services:['Podologia'],duration:30,times:['08:00']},
  {person:'b',services:['Podologia'],duration:30,times:['08:00']},
  {person:'c',services:['Pedicure'],duration:30,times:['08:30']},
  {person:'b',services:['Pedicure'],duration:30,times:['08:30']},
  {person:'b',services,duration:60,times:['08:00']}
 ]}];
 const res=montarOpcoes(raw,{dia:day,servicos:services,vinculos:{Podologia:'a',Pedicure:'c'},permitirDividir:true});
 assert.equal(res.sameDay.length,1);
 assert.equal(res.sameDay[0].mode,'split');
 assert.deepEqual(res.sameDay[0].parts.map(x=>x.person),['a','c']);
});
