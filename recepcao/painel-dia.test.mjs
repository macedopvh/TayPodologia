import { test } from 'node:test';
import assert from 'node:assert/strict';
import { faixasDoDia, recortarVagas } from './painel-dia.mjs';
test('mapa separa ocupado, livre, almoço e passado com limites exatos',()=>{
 assert.deepEqual(faixasDoDia([[480,720],[780,960]],[[495,550],[525,555],[930,975]],510),[
  {ini:480,fim:495,estado:'passado'},{ini:495,fim:555,estado:'ocupado'},
  {ini:555,fim:720,estado:'livre'},{ini:720,fim:780,estado:'fora'},
  {ini:780,fim:930,estado:'livre'},{ini:930,fim:975,estado:'ocupado'}
 ]);
 assert.deepEqual(faixasDoDia([],[]),[]);
 assert.deepEqual(faixasDoDia([[480,720]],[[0,1440]],0),[{ini:0,fim:1440,estado:'ocupado'}]);
});
test('buscar da faixa mantém dia, profissional e duração inteira na janela escolhida',()=>{
 const t={person:'a',services:['Podologia'],duration:45,times:['08:45','09:00','09:15','09:30']};
 const raw=[{day:'2026-12-12',slots:[t,{...t,person:'b'}]},{day:'2026-12-13',slots:[t]}];
 assert.deepEqual(recortarVagas(raw,{person:'a',day:'2026-12-12',ini:540,fim:600}),[
  {day:'2026-12-12',slots:[{...t,times:['09:00','09:15']}]}
 ]);
});
