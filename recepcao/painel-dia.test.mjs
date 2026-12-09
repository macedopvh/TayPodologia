import { test } from 'node:test';
import assert from 'node:assert/strict';
import { faixasDoDia, faixasLivres, recortarVagas } from './painel-dia.mjs';
test('mapa separa ocupado, livre, almoço e passado com limites exatos',()=>{
 assert.deepEqual(faixasDoDia([[480,720],[780,960]],[[495,550],[525,555],[930,975]],510),[
  {ini:480,fim:510,estado:'passado'},{ini:510,fim:555,estado:'ocupado'},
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

test('horários ocupados que já terminaram aparecem só como passado',()=>{
 const expediente=[[450,1080]],ocupados=[[540,585],[840,900]];
 assert.deepEqual(faixasDoDia(expediente,ocupados,950),[
  {ini:450,fim:950,estado:'passado'},{ini:950,fim:1080,estado:'livre'}
 ]);
 assert.deepEqual(faixasDoDia(expediente,ocupados,1440),[{ini:450,fim:1080,estado:'passado'}]);
});
test('intervalo ocupado que ainda está em andamento continua vermelho só daqui para frente',()=>{
 assert.deepEqual(faixasDoDia([[450,1080]],[[900,960]],950),[
  {ini:450,fim:950,estado:'passado'},{ini:950,fim:960,estado:'ocupado'},{ini:960,fim:1080,estado:'livre'}
 ]);
});

test('disponibilidade exibe só faixas futuras livres; remove blocos ocupados e expediente fechado',()=>{
 const agora=950,turno=[[450,720],[780,1080]];
 assert.deepEqual(faixasLivres(turno,[[540,585],[960,990]],agora),[
  {ini:950,fim:960,estado:'livre'},{ini:990,fim:1080,estado:'livre'}
 ]);
 assert.deepEqual(faixasLivres(turno,[[950,1080]],agora),[]);
 assert.deepEqual(faixasLivres([[480,720],[780,1020]],[],0),[
  {ini:480,fim:720,estado:'livre'},{ini:780,fim:1020,estado:'livre'}
 ]);
});
