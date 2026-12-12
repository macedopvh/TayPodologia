import test from 'node:test';
import assert from 'node:assert/strict';
import { consultaHorasValida, sugerirHorarios, SERVICOS_PUBLICOS } from './horarios.mjs';
import { montarPedido } from './pedido.mjs';
import { readFileSync } from 'node:fs';
const dia='2026-12-15', agora={data:dia,hora:'08:15'};
const row=(s,times,p=1,duration=30)=>({person:'agenda-'+String(p).repeat(22),services:[s].flat(),times,duration});
const dados=(slots,config={})=>({days:[{day:dia,slots}],configured:2,eligible:2,unavailable:0,...config});
const sugerir=(servicos,slots,cfg)=>sugerirHorarios(dados(slots,cfg),{dia,servicos,agora});
test('a consulta mantém os 11 serviços; intervalo de busca e parâmetros são limitados',()=>{
 const html=readFileSync(new URL('./index.html',import.meta.url),'utf8');
 assert.deepEqual([...html.matchAll(/name="servico" value="([^"]+)"/g)].map(x=>x[1]),SERVICOS_PUBLICOS);
 for(const d of ['2026-12-14','2026-11-31','2027-01-15'])assert.equal(consultaHorasValida(d,['Podologia'],agora),false);
 assert.equal(consultaHorasValida('2027-01-14',['Podologia'],agora),true);
 assert.equal(consultaHorasValida(dia,['Podologia','Podologia'],agora),false);
});
test('filtra horários passados, remove duplicatas e não expõe profissional nem origem',()=>{
 const r=sugerir(['Podologia'],[row('Podologia',['08:00','08:15','09:00']),row('Podologia',['09:00','10:30'],2)]);
 assert.deepEqual(r,{dia,estado:'consultado',horarios:[{hora:'09:00',formato:'servico'},{hora:'10:30',formato:'servico'}]});
 assert.equal(sugerir(['Podologia'],[row('Manicure',['10:00'])]),null);
 assert.equal(sugerir(['Podologia'],[row('Podologia',['99:99'])]),null);
});
test('a sugestão de simultâneo exige exatamente mãos e pés com duas profissionais',()=>{
 const combo=['Manicure','Pedicure'], same=[row('Manicure',['09:00']),row('Pedicure',['09:00'])];
 assert.deepEqual(sugerir(combo,same).horarios,[]);
 const r=sugerir(combo,[...same,row('Pedicure',['09:00'],2)]);
 assert.deepEqual(r.horarios,[{hora:'09:00',formato:'simultaneo'}]);
});
test('só exibe início da sequência se todos os serviços couberem e aceita a ordem invertida',()=>{
 const combo=['Podologia','Manicure','Pedicure'];
 const ok=[row('Manicure',['09:00'],2),row('Podologia',['09:30'],1,40),row('Pedicure',['10:15'],2)];
 assert.deepEqual(sugerir(combo,ok).horarios,[{hora:'09:00',formato:'sequencia'}]);
 assert.deepEqual(sugerir(combo,[...ok.slice(0,2),row('Pedicure',['09:15'],2)]).horarios,[]);
});
test('distingue falta de configuração, falha parcial e dia sem opções',()=>{
 assert.equal(sugerir(['Podologia'],[],{eligible:0,configured:0}).estado,'sem-configuracao');
 assert.equal(sugerir(['Podologia'],[]).estado,'sem-sugestao');
 assert.equal(sugerir(['Podologia'],[],{unavailable:1}).estado,'indisponivel');
 assert.equal(sugerir(['Podologia'],[row('Podologia',['10:00'])],{unavailable:1}).estado,'parcial');
});
test('WhatsApp conserva paciente, contato, profissionais e só adiciona formato como preferência',()=>{
 const dados={servicos:['Manicure','Pedicure'],profissionais:['Aline','Letícia'],data:dia,hora:'10:00',
  nomeAtendido:'Mariana Teste',paraOutraPessoa:true,nomeContato:'Marina Teste',whatsappContato:'(69) 90000-4321',agora,formatoPreferido:'simultaneo'};
 const {mensagem}=montarPedido(dados);
 assert.match(mensagem,/Paciente: Mariana Teste/);
 assert.match(mensagem,/Contato para confirmação: Marina Teste/);
 assert.match(mensagem,/Aline, Letícia/);
 assert.match(mensagem,/ao mesmo tempo, se possível/);
 assert.match(mensagem,/não reserva horário/);
 assert.doesNotMatch(montarPedido({...dados,servicos:['Podologia'],profissionais:[]}).mensagem,/ao mesmo tempo/);
});
