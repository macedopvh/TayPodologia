import test from 'node:test';
import assert from 'node:assert/strict';
import { hostDeTeste,modoLaboratorio,guardarPedidoSite,importarPedidosSite,calendarioSimulado,guardarBloqueio,lerBloqueios,retirarBloqueio,URL_PREVIA } from './dados.mjs';
import { montarPedido } from '../pre-agendamento/pedido.mjs';
import { textoWhatsapp } from '../recepcao/agenda.mjs';
function storage(){
 const raw=new Map();
 return {getItem:k=>raw.get(k)||null,setItem:(k,v)=>raw.set(k,v)};
}

test('modo fictício só ativa na prévia autorizada e nunca em produção',()=>{
 assert.equal(modoLaboratorio('?teste=1',{hostname:URL_PREVIA}),true);
 assert.equal(modoLaboratorio('',{hostname:URL_PREVIA}),false);
 assert.equal(modoLaboratorio('?teste=1',{hostname:'www.taypodologia.com.br'}),false);
 assert.equal(hostDeTeste('taypodologia.vercel.app'),false);
});

test('site coloca contato fictício e paciente distintos na fila uma vez, sem URL do WhatsApp',()=>{
 const form={teste:true,data:'2026-12-10',hora:'10:30',agora:{data:'2026-12-09',hora:'13:00'},servicos:['Podologia'],nomeAtendido:'Cliente teste Miguel',paraOutraPessoa:true,nomeContato:'Contato teste Ana',whatsappContato:'(00) 90000-0051'};
 const r=montarPedido(form), banco=storage();
 assert.equal(r.url,undefined);
 assert.throws(()=>montarPedido({...form,whatsappContato:'(69) 91234-5678'}),{campo:'whatsapp-contato'});
 assert.throws(()=>montarPedido({...form,nomeAtendido:'Nome real'}),{campo:'nome-atendido'});
 guardarPedidoSite({id:'pedido',...r.dadosTeste},banco);
 guardarPedidoSite({id:'pedido',...r.dadosTeste},banco);
 const ps=importarPedidosSite([],banco);
 assert.deepEqual(ps.map(p=>[p.cliente,p.contato,p.telefone,p.triagem]),[['Cliente teste Miguel','Contato teste Ana','5500900000051','pendente']]);
 assert.equal(importarPedidosSite([{...ps[0],triagem:'encerrado'}],banco)[0].triagem,'encerrado');
 assert.match(textoWhatsapp({...ps[0],estado:'confirmado'},'confirmar'),/Olá, Contato teste Ana.+atendimento de Cliente teste Miguel/);
});

test('a agenda simulada filtra a profissional e não projeta nome, telefone ou procedimento',()=>{
 const a={id:'a',profissional:'A',data:'2026-12-10',hora:'09:00',duracao:30,cliente:'Paciente reservado',telefone:'fictício',servicos:['Podologia'],estado:'confirmado'};
 const banco={agenda:[a,{...a,profissional:'B',hora:'10:00'},{...a,estado:'cancelado',hora:'11:00'}]};
 const storageDemo=storage();
 guardarBloqueio({id:'1',profissional:'A',data:a.data,hora:'10:30',duracao:60},storageDemo);
 retirarBloqueio('1','B',storageDemo);
 assert.deepEqual(calendarioSimulado('A',a.data,banco,lerBloqueios(storageDemo)),[
  {hora:'09:00',duracao:30,titulo:'Atendimento TAY'},
  {id:'1',hora:'10:30',duracao:60,titulo:'Indisponível'}
 ]);
 retirarBloqueio('1','A',storageDemo);
 assert.equal(lerBloqueios(storageDemo).length,0);
});
