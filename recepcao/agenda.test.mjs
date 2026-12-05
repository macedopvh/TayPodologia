import test from 'node:test';
import assert from 'node:assert/strict';
import { buscaCombina, semanaDe, horariosLivres, validarMarcacao, consultarPedido, PROFISSIONAIS, linkWhatsapp } from './agenda.mjs';

const [profissional, outra]=PROFISSIONAIS;
const agora={data:'2026-12-04',hora:'08:00'};
const item={id:'teste',cliente:'João Fictício',telefone:'5500900000001',profissional,servicos:['Podologia'],data:agora.data,hora:'09:00',duracao:45,estado:'confirmado'};
test('a semana começa na segunda e cruza o mês',()=>{
 assert.deepEqual(semanaDe('2026-12-06'),['2026-11-30','2026-12-01','2026-12-02','2026-12-03','2026-12-04','2026-12-05','2026-12-06']);
 assert.deepEqual(semanaDe('2026-02-31'),[]);
});
test('busca combina nome sem acento, serviço e dígitos do contato',()=>{
 for(const q of ['joao','FICTÍCIO podologia','(00) 90000',''])assert.ok(buscaCombina(item,q),q);
 assert.ok(!buscaCombina(item,'manicure'));
});
test('horários excluem passado e conflito sem bloquear horários adjacentes',()=>{
 const vagas=horariosLivres({...item,id:null,duracao:30},[item],agora);
 for(const h of ['07:45','08:45','09:00','09:30','17:45'])assert.ok(!vagas.includes(h),h);
 for(const h of ['08:00','08:30','09:45','17:30'])assert.ok(vagas.includes(h),h);
 for(const hora of vagas)assert.doesNotThrow(()=>validarMarcacao({...item,id:'novo',hora,duracao:30},[item],agora));
});
test('horários aceitam remarcação, outra profissional e vaga cancelada',()=>{
 assert.ok(horariosLivres(item,[item],agora).includes('09:00'));
 assert.ok(horariosLivres({...item,profissional:outra,id:null},[item],agora).includes('09:00'));
 assert.ok(horariosLivres({...item,id:null},[{...item,estado:'cancelado'}],agora).includes('09:00'));
});
test('sábado encerra às 15h e domingo não tem sugestão',()=>{
 const sabado=horariosLivres({...item,data:'2026-12-05'},[],agora);
 assert.equal(sabado.at(-1),'14:15');
 assert.deepEqual(horariosLivres({...item,data:'2026-12-06'},[],agora),[]);
});
test('fila marca parcial e retorna a pendente quando agenda cancela',()=>{
 const p={id:'p',servicos:['Podologia','Manicure'],triagem:'pendente'};
 const a={...item,pedidoId:'p'};
 assert.equal(consultarPedido(p,[a]).estado,'parcial');
 assert.equal(consultarPedido(p,[{...a,estado:'cancelado'}]).estado,'pendente');
});
test('WhatsApp fictício não abre conversa',()=>assert.equal(linkWhatsapp(item.telefone),''));

import { resumoRealizados, csvRealizados } from './agenda.mjs';
test('relatório filtra período, status e profissional; CSV não inclui nome ou contato',()=>{
 const a={...item,estado:'concluido',servicos:['Manicure','Pedicure']};
 const r=resumoRealizados([a,item,{...a,profissional:outra},{...a,data:'2026-11-02'}],'2026-12-01','2026-12-04',profissional);
 assert.deepEqual(r,[{profissional,atendimentos:1,servicos:[['Manicure',1],['Pedicure',1]]}]);
 const csv=csvRealizados(r);
 assert.match(csv,/Manicure/);
 assert.ok(!csv.includes(item.cliente)&&!csv.includes(item.telefone));
 assert.match(csvRealizados([{profissional:'=2+2',atendimentos:1,servicos:[['Podologia',1]]}]),/'=2\+2/);
 assert.throws(()=>resumoRealizados([], '2026-12-05','2026-12-04'));
});

import { validarMesmoPedido } from './agenda.mjs';
test('aceita simultâneo no mesmo pedido somente para Manicure e Pedicure com profissionais distintas',()=>{
 const a={...item,pedidoId:'p',servicos:['Manicure']},b={...a,id:'b',profissional:outra,servicos:['Pedicure']};
 assert.doesNotThrow(()=>validarMesmoPedido(b,[a]));
 assert.throws(()=>validarMesmoPedido({...b,profissional:a.profissional},[a]),/não podem/);
 assert.throws(()=>validarMesmoPedido({...b,hora:'09:15'},[a]),/não podem/);
 assert.throws(()=>validarMesmoPedido({...b,servicos:['Podologia']},[a]),/não podem/);
});
