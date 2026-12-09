import test from 'node:test';
import assert from 'node:assert/strict';
import { acoesWhatsapp, textoWhatsapp, linkWhatsapp, podeAvisarAtraso } from './agenda.mjs';

const atendimento=estado=>({cliente:'Cliente teste Ana',data:'2026-12-09',hora:'10:00',telefone:'(00) 90000-1234',estado});
test('atendimento em andamento abre conversa sem rascunho de atraso',()=>{
 const a=atendimento('em_atendimento');
 assert.deepEqual(acoesWhatsapp(a,'agenda').map(([id])=>id),['conversar']);
 assert.equal(textoWhatsapp(a,'conversar'),'');
 assert.equal(textoWhatsapp(a,'atraso'),'');
 assert.equal(linkWhatsapp(a.telefone,textoWhatsapp(a,'conversar')),'');
});
test('aviso de atraso só existe enquanto o atendimento não começou',()=>{
 for(const estado of ['confirmado','chegou']){
  assert.equal(podeAvisarAtraso(estado),true);
  assert.ok(acoesWhatsapp(atendimento(estado),'agenda').some(([id])=>id==='atraso'));
  assert.match(textoWhatsapp(atendimento(estado),'atraso'),/atraso/);
 }
 for(const estado of ['em_atendimento','concluido','cancelado','falta','']){
  assert.equal(podeAvisarAtraso(estado),false);
  assert.ok(!acoesWhatsapp(atendimento(estado),'agenda').some(([id])=>id==='atraso'));
  assert.equal(textoWhatsapp(atendimento(estado),'atraso'),'');
 }
});
