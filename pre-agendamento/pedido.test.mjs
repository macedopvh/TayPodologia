import test from 'node:test';
import assert from 'node:assert/strict';
import { limparServicos, montarPedido } from './pedido.mjs';
const whatsappContato='(69) 91234-5678';
const combo='Manicure e pedicure';
test('rascunho legado vira dois serviços avulsos sem duplicar nem descartar serviços',()=>{
 assert.deepEqual(limparServicos(['Podologia',combo,'Spa dos pés']),['Podologia','Manicure','Pedicure','Spa dos pés']);
 assert.deepEqual(limparServicos([combo,'Manicure','Pedicure']),['Manicure','Pedicure']);
 assert.deepEqual(limparServicos(['Manicure','Pedicure','Manicure']),['Manicure','Pedicure']);
});
test('pedido do WhatsApp lista Manicure e Pedicure separados e não confirma horário',()=>{
 const agora={data:'2026-12-05',hora:'08:00'};
 const {mensagem,url}=montarPedido({whatsappContato,nomeAtendido:'Clara Souza',servicos:['Manicure','Pedicure',combo],profissionais:['Yasmim'],agora});
 assert.deepEqual(mensagem.split('\n').filter(x=>x.startsWith('• ')),['• Manicure','• Pedicure']);
 assert.match(mensagem,/Profissional de preferência: Yasmim/);
 assert.match(mensagem,/este pedido não reserva horário/);
 assert.match(mensagem,/Aguardo a confirmação da recepção/);
 assert.equal(new URL(url).searchParams.get('text'),mensagem);
});

test('pedido de Podologia aceita uma profissional opcional, nunca duas',()=>{
 const agora={data:'2026-12-05',hora:'08:00'};
 const base={agora,whatsappContato,nomeAtendido:'Clara Souza',servicos:['Podologia']};
 assert.throws(()=>montarPedido({...base,profissionais:['Aline','Letícia']}),/só uma profissional/);
 assert.match(montarPedido({...base,profissionais:['Letícia']}).mensagem,/Profissional de preferência: Letícia/);
 assert.match(montarPedido(base).mensagem,/sem preferência/);
});
test('com vários serviços, o pedido pode indicar várias profissionais',()=>{
 const req=montarPedido({whatsappContato,nomeAtendido:'Clara Souza',servicos:['Podologia','Manicure'],profissionais:['Aline','Letícia']});
 assert.match(req.mensagem,/Profissionais de preferência: Aline, Letícia/);
});

test('pedido próprio inclui o WhatsApp sem repetir o nome do contato',()=>{
  const { mensagem, url } = montarPedido({
    servicos: ['Podologia'], nomeAtendido: '  Luísa   Souza  ',
    nomeContato: 'Contato antigo descartado', whatsappContato,
  });
  assert.match(mensagem, /^Paciente: Luísa Souza$/m);
  assert.doesNotMatch(mensagem, /Contato para confirmação:|Contato antigo descartado/);
  assert.ok(mensagem.includes('WhatsApp para confirmação: '+whatsappContato));
  assert.equal(new URL(url).pathname, '/5569999993889');
});

test('mãe fica como contato e o filho fica como a pessoa atendida no rascunho',()=>{
  const { mensagem, url } = montarPedido({
    servicos: ['Podologia'], nomeAtendido: 'Miguel Souza', paraOutraPessoa: true,
    nomeContato: '  Ana\nSouza ', whatsappContato: '+55 69 91234-5678',
  });
  assert.match(mensagem, /^Paciente: Miguel Souza$/m);
  assert.match(mensagem, /^Contato para confirmação: Ana Souza$/m);
  assert.ok(mensagem.includes('WhatsApp para confirmação: '+whatsappContato));
  assert.equal(new URL(url).searchParams.get('text'), mensagem);
  assert.match(mensagem, /este pedido não reserva horário/);
});

test('exige o nome da pessoa atendida e do contato apenas para pedido de terceiros',()=>{
  const base = { servicos: ['Podologia'], nomeAtendido: 'Miguel Souza', whatsappContato };
  assert.throws(() => montarPedido({ ...base, nomeAtendido: '   ' }), { campo: 'nome-atendido' });
  assert.throws(() => montarPedido({ ...base, nomeAtendido: '123' }), { campo: 'nome-atendido' });
  assert.throws(() => montarPedido({ ...base, paraOutraPessoa: true }), { campo: 'nome-contato' });
  assert.doesNotThrow(() => montarPedido(base));
});

test('WhatsApp exige DDD, aceita número digitado ou colado com +55 e não altera o destino',()=>{
  const base={servicos:['Podologia'],nomeAtendido:'Cliente de teste'};
  for(const fone of ['', '91234-5678', '(00) 91234-5678', '+55 91234-5678', '+1 (69) 91234-5678', 'abc69912345678']){
    assert.throws(()=>montarPedido({...base,whatsappContato:fone}),{campo:'whatsapp-contato'});
  }
  for(const fone of ['69912345678', '+55 (69) 91234-5678', '(69) 91234-5678']){
    const {mensagem,url}=montarPedido({...base,whatsappContato:fone});
    assert.ok(mensagem.includes('WhatsApp para confirmação: '+whatsappContato));
    assert.equal(new URL(url).pathname,'/5569999993889');
    assert.equal(new URL(url).searchParams.get('text'),mensagem);
  }
  assert.match(montarPedido({...base,whatsappContato:'(69) 3123-4567'}).mensagem,/3123-4567/);
});
