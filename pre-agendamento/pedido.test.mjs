import test from 'node:test';
import assert from 'node:assert/strict';
import { limparServicos, montarPedido, modoPreAgendamento } from './pedido.mjs';
import { agoraEmPortoVelho, mascararWhatsApp } from './validacao.mjs';
const montar=campos=>montarPedido({agora:{data:'2026-12-05',hora:'08:00'},data:'2026-12-05',hora:'09:30',...campos});
const whatsappContato='(69) 91234-5678';
const combo='Manicure e pedicure';
test('rascunho legado vira dois serviços avulsos sem duplicar nem descartar serviços',()=>{
 assert.deepEqual(limparServicos(['Podologia',combo,'Spa dos pés']),['Podologia','Manicure','Pedicure','Spa dos pés']);
 assert.deepEqual(limparServicos([combo,'Manicure','Pedicure']),['Manicure','Pedicure']);
 assert.deepEqual(limparServicos(['Manicure','Pedicure','Manicure']),['Manicure','Pedicure']);
});
test('pedido do WhatsApp lista Manicure e Pedicure separados e não confirma horário',()=>{
 const agora={data:'2026-12-05',hora:'08:00'};
 const {mensagem,url}=montar({whatsappContato,nomeAtendido:'Clara Souza',servicos:['Manicure','Pedicure',combo],profissionais:['Yasmim'],agora});
 assert.deepEqual(mensagem.split('\n').filter(x=>x.startsWith('• ')),['• Manicure','• Pedicure']);
 assert.match(mensagem,/Profissional de preferência: Yasmim/);
 assert.match(mensagem,/Data de preferência: 05\/12\/2026/);
 assert.match(mensagem,/Horário de preferência \(Porto Velho\): 09:30/);
 assert.match(mensagem,/este pedido não reserva horário/);
 assert.match(mensagem,/Aguardo a confirmação da recepção/);
 assert.equal(new URL(url).searchParams.get('text'),mensagem);
});

test('pedido de Podologia aceita uma profissional opcional, nunca duas',()=>{
 const agora={data:'2026-12-05',hora:'08:00'};
 const base={agora,whatsappContato,nomeAtendido:'Clara Souza',servicos:['Podologia']};
 assert.throws(()=>montar({...base,profissionais:['Aline','Letícia']}),/só uma profissional/);
 assert.match(montar({...base,profissionais:['Letícia']}).mensagem,/Profissional de preferência: Letícia/);
 assert.match(montar(base).mensagem,/sem preferência/);
});
test('com vários serviços, o pedido pode indicar várias profissionais',()=>{
 const req=montar({whatsappContato,nomeAtendido:'Clara Souza',servicos:['Podologia','Manicure'],profissionais:['Aline','Letícia']});
 assert.match(req.mensagem,/Profissionais de preferência: Aline, Letícia/);
});

test('pedido próprio inclui o WhatsApp sem repetir o nome do contato',()=>{
  const { mensagem, url } = montar({
    servicos: ['Podologia'], nomeAtendido: '  Luísa   Souza  ',
    nomeContato: 'Contato antigo descartado', whatsappContato,
  });
  assert.match(mensagem, /^Paciente: Luísa Souza$/m);
  assert.doesNotMatch(mensagem, /Contato para confirmação:|Contato antigo descartado/);
  assert.ok(mensagem.includes('WhatsApp para confirmação: '+whatsappContato));
  assert.equal(new URL(url).pathname, '/5569999993889');
});

test('mãe fica como contato e o filho fica como a pessoa atendida no rascunho',()=>{
  const { mensagem, url } = montar({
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
  assert.throws(() => montar({ ...base, nomeAtendido: '   ' }), { campo: 'nome-atendido' });
  assert.throws(() => montar({ ...base, nomeAtendido: '123' }), { campo: 'nome-atendido' });
  assert.throws(() => montar({ ...base, paraOutraPessoa: true }), { campo: 'nome-contato' });
  assert.doesNotThrow(() => montar(base));
});

test('WhatsApp exige DDD, aceita número digitado ou colado com +55 e não altera o destino',()=>{
  const base={servicos:['Podologia'],nomeAtendido:'Cliente de teste'};
  for(const fone of ['', '91234-5678', '(00) 91234-5678', '+55 91234-5678', '+1 (69) 91234-5678', 'abc69912345678']){
    assert.throws(()=>montar({...base,whatsappContato:fone}),{campo:'whatsapp-contato'});
  }
  for(const fone of ['69912345678', '+55 (69) 91234-5678', '(69) 91234-5678']){
    const {mensagem,url}=montar({...base,whatsappContato:fone});
    assert.ok(mensagem.includes('WhatsApp para confirmação: '+whatsappContato));
    assert.equal(new URL(url).pathname,'/5569999993889');
    assert.equal(new URL(url).searchParams.get('text'),mensagem);
  }
  assert.match(montar({...base,whatsappContato:'(69) 3123-4567'}).mensagem,/3123-4567/);
});

test('pré-agendamento exige data e horário válidos em Porto Velho, inclusive perto da meia-noite UTC',()=>{
 const base={servicos:['Podologia'],nomeAtendido:'Clara Souza',whatsappContato};
 assert.throws(()=>montar({...base,data:''}),{campo:'data'});
 assert.throws(()=>montar({...base,data:'2026-02-30'}),{campo:'data'});
 assert.throws(()=>montar({...base,data:'2026-12-04'}),{campo:'data'});
 for(const hora of ['', '24:15', '8:00', '07:59']){
  assert.throws(()=>montar({...base,hora}),{campo:'hora'});
 }
 assert.deepEqual(agoraEmPortoVelho(new Date('2026-12-06T01:00:00Z')),{data:'2026-12-05',hora:'21:00'});
 assert.throws(()=>montar({...base,hora:'20:00',agora:{data:'2026-12-05',hora:'21:00'}}),{campo:'hora'});
 assert.doesNotThrow(()=>montar({...base,data:'2026-12-06',hora:'08:00',agora:{data:'2026-12-05',hora:'21:00'}}));
});

test('máscara formata celular, fixo, colagem internacional e o DDD fictício sem inventar DDD',()=>{
 assert.equal(mascararWhatsApp('69'),'(69');
 assert.equal(mascararWhatsApp('69912345678'),'(69) 91234-5678');
 assert.equal(mascararWhatsApp('+55 (69) 91234-5678'),'(69) 91234-5678');
 assert.equal(mascararWhatsApp('5569912345678'),'(69) 91234-5678');
 assert.equal(mascararWhatsApp('6931234567'),'(69) 3123-4567');
 assert.equal(mascararWhatsApp('00900000051'),'(00) 90000-0051');
 assert.equal(mascararWhatsApp('55912345678'),'(55) 91234-5678');
 assert.throws(()=>montar({servicos:['Podologia'],nomeAtendido:'Clara Souza',whatsappContato:mascararWhatsApp('912345678')}),{campo:'whatsapp-contato'});
});

test('domínio oficial mantém WhatsApp e não consulta agenda, nem em URL de teste',()=>{
 for(const hostname of ['taypodologia.com.br','www.taypodologia.com.br']){
  for(const search of ['', '?teste=1','?teste=conectado']){
   assert.deepEqual(modoPreAgendamento(search,{hostname,search}),{
    teste:false,conectado:false,consultarAgenda:false
   });
  }
 }
});
test('prévia canônica mantém apenas fila fictícia local; modo conectado não consulta a ponte',()=>{
 const hostname='taypodologia-git-rece-5f4018-cristianomendes1989-4608s-projects.vercel.app';
 assert.deepEqual(modoPreAgendamento('',{hostname,search:''}),{teste:true,conectado:false,consultarAgenda:false});
 assert.deepEqual(modoPreAgendamento('',{hostname,search:'?teste=conectado'}),{teste:true,conectado:false,consultarAgenda:false});
 assert.deepEqual(modoPreAgendamento('',{hostname:'localhost',search:'?teste=conectado'}),{teste:true,conectado:true,consultarAgenda:false});
});
test('prévia única da candidata nunca envia WhatsApp real nem consulta a agenda',()=>{
 const local={hostname:'taypodologia-git-lancamento-tay.vercel.app',search:''};
 assert.deepEqual(modoPreAgendamento('',local,'whatsapp'),{teste:true,conectado:false,consultarAgenda:false});
});

test('o pedido identifica o cartão virtual sem alterar os pedidos de outras origens',()=>{
 const base={servicos:['Podologia'],nomeAtendido:'Cliente de teste',whatsappContato};
 const origem=montar({...base,origem:'cartao-virtual'});
 assert.match(origem.mensagem,/^Origem: cartão virtual da Tay\.$/m);
 assert.equal(new URL(origem.url).searchParams.get('text'),origem.mensagem);
 assert.doesNotMatch(montar(base).mensagem,/Origem:/);
 assert.doesNotMatch(montar({...base,origem:'perfil'}).mensagem,/Origem:/);
});
