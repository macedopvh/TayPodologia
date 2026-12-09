import { minutos, exibirHora } from './agenda.mjs';

const inteiro=n=>Number.isInteger(n)&&n>=0&&n<=1440;
const normalizar=ranges=>ranges.filter(r=>Array.isArray(r)&&inteiro(r[0])&&inteiro(r[1])&&r[0]<r[1]);
const estados={livre:'Livre',ocupado:'Ocupado',passado:'Já passou',fora:'Fora do expediente'};
const hora=n=>n===1440?'24:00':exibirHora(n);
const el=(tag,txt='',cls='')=>{const e=document.createElement(tag);e.textContent=txt;e.className=cls;return e;};

// Use exact boundaries, including lunch breaks and overlapping Google events.
export function faixasDoDia(expediente, ocupados, agora=0){
 const trabalho=normalizar(expediente), reservado=normalizar(ocupados);
 if(!trabalho.length&&!reservado.length)return [];
 const bordas=[...new Set([...trabalho.flat(),...reservado.flat()])].sort((a,b)=>a-b);
 if(inteiro(agora)&&agora>bordas[0]&&agora<bordas.at(-1))bordas.push(agora);
 bordas.sort((a,b)=>a-b);
 const cobre=(ranges,ini,fim)=>ranges.some(([a,b])=>a<=ini&&b>=fim);
 return bordas.slice(1).reduce((out,fim,i)=>{
  const ini=bordas[i];
  const estado=fim<=agora?'passado':cobre(reservado,ini,fim)?'ocupado':!cobre(trabalho,ini,fim)?'fora':'livre';
  const anterior=out.at(-1);
  if(anterior?.estado===estado)anterior.fim=fim;
  else out.push({ini,fim,estado});
  return out;
 },[]);
}
export function recortarVagas(blocos,{person,day,ini,fim}){
 return blocos.filter(b=>b.day===day).map(b=>({...b,slots:b.slots
  .filter(s=>s.person===person)
  .map(s=>({...s,times:s.times.filter(t=>minutos(t)>=ini&&minutos(t)+s.duration<=fim)}))}));
}
export function mostrarMapa(destino,{people,day,now,escolher,consultavel=true}){
 const limite=day<now.data?1440:day===now.data?minutos(now.hora):0;
 const cards=people.map(({id,name,work,busy,unknown})=>{
  const card=el('section','','mapa-profissional');
  card.append(el('h3',name));
  if(unknown||!Array.isArray(work)||!Array.isArray(busy)){
   card.append(el('p','Não foi possível consultar esta agenda.','mapa-vazio'));return card;
  }
  const faixas=faixasDoDia(work,busy,limite);
  if(!faixas.length){card.append(el('p','Sem expediente neste dia.','mapa-vazio'));return card;}
  const lista=el('ul','','mapa-horas');
  for(const {ini,fim,estado} of faixas){
   const faixa=hora(ini)+' – '+hora(fim);
   const item=el('li','','mapa-faixa '+estado);
   if(estado==='livre'&&consultavel&&escolher){
    const b=el('button');b.type='button';
    b.setAttribute('aria-label','Buscar serviço com '+name+' das '+hora(ini)+' às '+hora(fim));
    b.append(el('strong',faixa),el('span','Livre · Buscar serviço'));
    b.addEventListener('click',()=>escolher({person:id,day,ini,fim}));item.append(b);
   }else item.append(el('strong',faixa),el('span',estados[estado]));
   lista.append(item);
  }
  card.append(lista);return card;
 });
 destino.replaceChildren(...(cards.length?cards:[el('p','Nenhuma profissional para este filtro.','mapa-vazio')]));
}

export function instalarModos(doc=document){
 const legenda=doc.getElementById('legenda-horarios');
 legenda.replaceChildren(...Object.entries(estados).map(([id,rotulo])=>el('li',rotulo,id)));
 const toggle=name=>{
  for(const v of ['horarios','atendimentos']){
   doc.getElementById('modo-'+v).setAttribute('aria-pressed',String(v===name));
   doc.getElementById(v+'-dia').hidden=v!==name;
  }
 };
 for(const v of ['horarios','atendimentos'])doc.getElementById('modo-'+v).addEventListener('click',()=>toggle(v));
 return toggle;
}
