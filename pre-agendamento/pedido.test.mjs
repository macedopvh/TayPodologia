import test from 'node:test';
import assert from 'node:assert/strict';
import { limparServicos, montarPedido } from './pedido.mjs';
const combo='Manicure e pedicure';
test('combo e serviços avulsos são mutuamente exclusivos, preservando outros serviços',()=>{
 assert.deepEqual(limparServicos(['Podologia','Manicure','Pedicure',combo],combo),['Podologia',combo]);
 assert.deepEqual(limparServicos([combo,'Manicure','Pedicure'],'Pedicure'),['Manicure','Pedicure']);
 assert.deepEqual(limparServicos(['Manicure','Pedicure','Manicure']),['Manicure','Pedicure']);
});
test('pedido do WhatsApp não duplica o combo nem vira confirmação',()=>{
 const agora={data:'2026-12-05',hora:'08:00'};
 const {mensagem,url}=montarPedido({servicos:['Manicure','Pedicure',combo],profissionais:['Yasmim'],agora});
 assert.deepEqual(mensagem.split('\n').filter(x=>x.startsWith('• ')),[ '• '+combo ]);
 assert.match(mensagem,/Profissional de preferência: Yasmim/);
 assert.match(mensagem,/este pedido não reserva horário/);
 assert.match(mensagem,/Aguardo a confirmação da recepção/);
 assert.equal(new URL(url).searchParams.get('text'),mensagem);
});

test('pedido de Podologia aceita uma profissional opcional, nunca duas',()=>{
 const agora={data:'2026-12-05',hora:'08:00'};
 const base={agora,servicos:['Podologia']};
 assert.throws(()=>montarPedido({...base,profissionais:['Aline','Letícia']}),/só uma profissional/);
 assert.match(montarPedido({...base,profissionais:['Letícia']}).mensagem,/Profissional de preferência: Letícia/);
 assert.match(montarPedido(base).mensagem,/sem preferência/);
});
test('com vários serviços, o pedido pode indicar várias profissionais',()=>{
 const req=montarPedido({servicos:['Podologia','Manicure'],profissionais:['Aline','Letícia']});
 assert.match(req.mensagem,/Profissionais de preferência: Aline, Letícia/);
});
