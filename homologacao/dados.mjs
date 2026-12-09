export const URL_PREVIA='taypodologia-git-rece-5f4018-cristianomendes1989-4608s-projects.vercel.app';
export const PEDIDOS_SITE='tay-hml-pedidos-site-v1';
export const DEMO_AGENDA='tay-recepcao-hml-v1';
export const BLOQUEIOS='tay-hml-bloqueios-v1';

export function hostDeTeste(host){
 return host===URL_PREVIA||host==='localhost'||host==='127.0.0.1';
}
export function modoLaboratorio(busca,local=window.location){
 return hostDeTeste(local.hostname)&&['1','conectado'].includes(new URLSearchParams(busca).get('teste'));
}
export const pacienteFicticio=nome=>/^Cliente teste [\p{L}\d -]{1,45}$/u.test(nome);
export const contatoFicticio=nome=>!nome||/^Contato teste [\p{L}\d -]{1,45}$/u.test(nome);
export const telefoneFicticio=fone=>/^(?:55)?009\d{8}$/.test(fone);
const valores=(chave,storage)=>{
 const dados=JSON.parse(storage.getItem(chave)||'[]');
 if(!Array.isArray(dados))throw Error('Dados de teste indisponíveis neste navegador.');
 return dados;
};
export function guardarPedidoSite(pedido,storage=localStorage){
 if(!pacienteFicticio(pedido.cliente)||!contatoFicticio(pedido.contato)||!telefoneFicticio(pedido.telefone))throw Error('Este teste aceita apenas nome e telefone fictícios.');
 const pedidos=valores(PEDIDOS_SITE,storage);
 if(pedidos.some(p=>p.id===pedido.id))return;
 if(pedidos.length>=100)throw Error('O limite de pedidos deste navegador foi atingido.');
 storage.setItem(PEDIDOS_SITE,JSON.stringify([...pedidos,pedido]));
}
export function importarPedidosSite(pedidos,storage=localStorage){
 const inseridos=new Set(pedidos.map(p=>p.id));
 return [...valores(PEDIDOS_SITE,storage).filter(p=>!inseridos.has(p.id)).reverse(),...pedidos];
}
export function lerBloqueios(storage=localStorage){return valores(BLOQUEIOS,storage);}
export function calendarioSimulado(profissional,data,banco,bloqueios){
 const agenda=Array.isArray(banco?.agenda)?banco.agenda:[];
 return agenda.filter(a=>a.profissional===profissional&&a.data===data&&!['cancelado','falta'].includes(a.estado))
  .map(a=>({hora:a.hora,duracao:a.duracao,titulo:'Atendimento TAY'}))
  .concat(bloqueios.filter(x=>x.profissional===profissional&&x.data===data).map(a=>({id:a.id,hora:a.hora,duracao:a.duracao,titulo:'Indisponível'})))
  .sort((a,b)=>a.hora.localeCompare(b.hora));
}
export function guardarBloqueio(b,storage=localStorage){
 const atuais=lerBloqueios(storage);
 if(atuais.length>=100)throw Error('O limite de bloqueios de teste foi atingido.');
 storage.setItem(BLOQUEIOS,JSON.stringify([...atuais,b]));
}
export function retirarBloqueio(id,profissional,storage=localStorage){
 storage.setItem(BLOQUEIOS,JSON.stringify(lerBloqueios(storage).filter(x=>x.id!==id||x.profissional!==profissional)));
}
