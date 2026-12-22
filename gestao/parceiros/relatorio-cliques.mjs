// O endpoint real ainda precisa ser implementado e autorizado no servidor.
// A UI é instalada somente no módulo administrativo; nenhum relatório é solicitado antes de abrir a guia.
const profileId=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
const diasAceitos=new Set([7,30]);
const seguro=n=>Number.isSafeInteger(n)&&n>=0;
const dataISO=value=>{
 if(typeof value!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(value))return null;
 const t=Date.parse(value+'T00:00:00Z');
 return Number.isFinite(t)&&new Date(t).toISOString().slice(0,10)===value?t:null;
};
const campo=(v,max=80)=>typeof v==='string'&&v.trim().length>0&&v.length<=max;
// A ponte emite este fallback quando há cliques históricos de um perfil removido.
const especialidadeValida=item=>campo(item.specialty,100)||(item.name==='Perfil indisponível'&&item.specialty===''&&item.clicks>0);
const rejeitar=()=>{throw new Error('Relatório de cliques inválido.')};
export function validarRelatorioCliques(payload,dias){
 if(!diasAceitos.has(dias)||payload?.dias!==dias||!Array.isArray(payload.items)||payload.items.length>1000||!seguro(payload.total))rejeitar();
 const {inicio,fim}=payload.periodo??{};
 const ini=dataISO(inicio),end=dataISO(fim);
 if(ini===null||end===null||end-ini!==(dias-1)*86400000)rejeitar();
 const ids=new Set();let total=0;
 const items=payload.items.map(item=>{
  if(!item||typeof item.id!=='string'||!profileId.test(item.id)||ids.has(item.id.toLowerCase())||!seguro(item.clicks)||!campo(item.name)||!especialidadeValida(item))rejeitar();
  ids.add(item.id.toLowerCase());
  total+=item.clicks;
  if(!seguro(total))rejeitar();
  // Projeta somente as informações autorizadas, ignorando campos extras.
  return {id:item.id,name:item.name.trim(),specialty:item.specialty.trim(),clicks:item.clicks};
 });
 if(total!==payload.total)rejeitar();
 items.sort((a,b)=>b.clicks-a.clicks||a.name.localeCompare(b.name,'pt-BR')||a.id.localeCompare(b.id));
 return {dias,periodo:{inicio,fim},items,total};
}
const formato=new Intl.NumberFormat('pt-BR');
const dataBR=v=>v.split('-').reverse().join('/');
function elemento(tag,text){const el=document.createElement(tag);if(text!==undefined)el.textContent=text;return el}
export function instalarRelatorioCliques(api){
 const get=id=>document.getElementById('parceiro-cliques-'+id);
 const dias=get('dias'),recarregar=get('atualizar'),status=get('status'),resultado=get('resultado');
 const total=get('total'),periodo=get('periodo'),vazio=get('vazio'),tabela=get('tabela'),linhas=get('linhas');
 let revision=0;
 function limpar(){
  resultado.hidden=true;total.textContent='';periodo.textContent='';
  linhas.replaceChildren();vazio.hidden=true;vazio.textContent='';
 }
 function ocultar(){revision++;limpar();status.textContent='';recarregar.disabled=false}
 async function carregar(){
  const selecionado=Number(dias.value),atual=++revision;
  limpar();
  status.textContent='Consultando contagens agregadas…';recarregar.disabled=true;
  try{
   const dados=validarRelatorioCliques(await api({action:'site-partner-clicks-report',dias:selecionado}),selecionado);
   if(atual!==revision)return;
   total.textContent=formato.format(dados.total);
   periodo.textContent=dataBR(dados.periodo.inicio)+' a '+dataBR(dados.periodo.fim)+' · horário de Porto Velho';
   for(const item of dados.items){
    const tr=elemento('tr'),th=elemento('td'),td=elemento('td',formato.format(item.clicks));
    th.append(elemento('strong',item.name));
    if(item.specialty)th.append(elemento('span',item.specialty));
    tr.append(th,td);linhas.append(tr);
   }
   tabela.hidden=!dados.items.length;
   if(!dados.items.length||dados.total===0){
    vazio.textContent=dados.items.length?'Nenhum clique registrado neste período.':'Nenhum perfil disponível no relatório para este período.';
    vazio.hidden=false;
   }
   resultado.hidden=false;status.textContent='Relatório atualizado.';
  }catch(err){
   if(atual!==revision)return;
   status.textContent=[401,403].includes(err?.status)?'Acesso ao relatório indisponível. Entre com um perfil administrativo autorizado.':'Não foi possível carregar o relatório de cliques. Tente novamente mais tarde.';
  }finally{
   if(atual===revision)recarregar.disabled=false;
  }
 }
 dias.addEventListener('change',carregar);recarregar.addEventListener('click',carregar);
 return {carregar,ocultar};
}

