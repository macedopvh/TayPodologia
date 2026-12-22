/** Apenas teste em navegador: agregados, sem rede ou cadastro de clientes. */
export const CHAVE_CLIQUES_HML='tay-hml-cliques-coworking-v1';
const MAX=500;
const official=new Set(['taypodologia.com.br','www.taypodologia.com.br']);
export function modoCliquesHml(local){
 const host=String(local?.hostname||'').toLowerCase();
 return !official.has(host)&&(/\.vercel\.app$/.test(host)||(['localhost','127.0.0.1'].includes(host)&&new URLSearchParams(local?.search||'').get('teste')==='1'));
}
const label=(v,n)=>typeof v==='string'?v.trim().replace(/\s+/g,' ').slice(0,n):'';
export function periodoPortoVelho(date=new Date()){
 const p=Object.fromEntries(new Intl.DateTimeFormat('en-CA',{year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',hourCycle:'h23',timeZone:'America/Porto_Velho'}).formatToParts(date).map(p=>[p.type,p.value]));
 return p.year+'-'+p.month+'-'+p.day+'T'+p.hour;
}
const valido=r=>r&&typeof r==='object'&&label(r.parceiro,80)===r.parceiro&&r.parceiro&&label(r.servico,100)===r.servico&&r.servico&&/^\d{4}-\d{2}-\d{2}T(?:[01]\d|2[0-3])$/.test(r.periodo)&&Number.isSafeInteger(r.cliques)&&r.cliques>0;
export function lerCliques(storage){
 const raw=storage.getItem(CHAVE_CLIQUES_HML);
 if(!raw)return [];
 if(raw.length>250000)throw Error('Limite local atingido.');
 const rows=JSON.parse(raw);
 if(!Array.isArray(rows))throw Error('Contagem local indisponível.');
 return rows.filter(valido).map(({parceiro,servico,periodo,cliques})=>({parceiro,servico,periodo,cliques})).slice(0,MAX);
}
export function registrarClique(storage,{parceiro,servico},date=new Date()){
 const registro={parceiro:label(parceiro,80),servico:label(servico,100),periodo:periodoPortoVelho(date),cliques:1};
 if(!valido(registro))throw Error('Perfil inválido.');
 const rows=lerCliques(storage);
 const same=rows.find(r=>r.parceiro===registro.parceiro&&r.servico===registro.servico&&r.periodo===registro.periodo);
 if(same){if(same.cliques>=Number.MAX_SAFE_INTEGER)throw Error('Limite local atingido.');same.cliques++;}
 else{if(rows.length>=MAX)throw Error('Limite local atingido.');rows.push(registro);}
 storage.setItem(CHAVE_CLIQUES_HML,JSON.stringify(rows));return rows;
}
export function limparCliques(storage){storage.removeItem(CHAVE_CLIQUES_HML);}
const el=(tag,text='')=>{const e=document.createElement(tag);e.textContent=text;return e;};
const legivel=v=>v.slice(8,10)+'/'+v.slice(5,7)+'/'+v.slice(0,4)+' · '+v.slice(11)+'h';
export function painelCliquesHml(storageProvider=()=>window.localStorage){
 const box=el('details');box.id='coworking-cliques-hml';box.className='coworking-cliques-hml';
 const summary=el('summary','Homologação · cliques de teste: 0');
 const status=el('p');status.setAttribute('role','status');status.setAttribute('aria-live','polite');status.className='coworking-cliques-status';
 const notice=el('p','Somente neste navegador. Cliques de teste não são mensagens enviadas, atendimentos ou agendamentos. Horários de Porto Velho. Nenhum dado de cliente é coletado.');
 const table=el('table');table.className='coworking-cliques-tabela';table.setAttribute('aria-label','Cliques de teste por profissional e horário');
 const head=el('thead'),tr=el('tr');
 for(const t of ['Profissional','Especialidade','Período','Cliques']){const th=el('th',t);th.scope='col';tr.append(th);}
 head.append(tr);const body=el('tbody');table.append(head,body);
 const empty=el('p','Nenhum clique de teste neste navegador.');
 const reset=el('button','Zerar contagem de teste');reset.type='button';reset.className='coworking-cliques-reset';box.append(summary,notice,status,empty,table,reset);
 const render=()=>{
  try{
   const rows=lerCliques(storageProvider()).sort((a,b)=>b.periodo.localeCompare(a.periodo)||a.parceiro.localeCompare(b.parceiro,'pt-BR'));
   summary.textContent='Homologação · cliques de teste: '+rows.reduce((s,r)=>s+r.cliques,0);
   empty.hidden=rows.length>0;table.hidden=!rows.length;reset.disabled=!rows.length;
   body.replaceChildren(...rows.map(row=>{const tr=el('tr');for(const t of [row.parceiro,row.servico,legivel(row.periodo),String(row.cliques)])tr.append(el('td',t));return tr;}));
  }catch{summary.textContent='Homologação · contagem indisponível';table.hidden=true;empty.hidden=true;reset.disabled=false;status.textContent='Não foi possível acessar a contagem neste navegador.';}
 };
 reset.addEventListener('click',()=>{if(!window.confirm('Zerar somente os cliques de homologação deste navegador?'))return;try{limparCliques(storageProvider());render();status.textContent='Contagem de teste zerada.';}catch{status.textContent='Não foi possível zerar a contagem local.';}});
 render();window.addEventListener('storage',e=>{if(e.key===CHAVE_CLIQUES_HML||e.key===null)render();});
 return {box,registrar(perfil){
  try{registrarClique(storageProvider(),perfil);render();status.textContent='Clique fictício registrado para '+label(perfil.parceiro,80)+'. Nenhuma mensagem foi aberta.';}
  catch{status.textContent='Não foi possível registrar o clique de teste. Nenhuma mensagem foi aberta.';}
  box.open=true;
 }};
}
export function linkCliqueHml(link,perfil,registrar){
 link.href='#coworking-cliques-hml';link.removeAttribute('target');link.removeAttribute('rel');
 link.setAttribute('aria-label','Simular clique em Agendar pelo WhatsApp de '+perfil.parceiro);link.title='Homologação: não abre WhatsApp';
 link.addEventListener('click',e=>{e.preventDefault();registrar(perfil);});
 link.addEventListener('auxclick',e=>{if(e.button===1){e.preventDefault();registrar(perfil);}});
}
