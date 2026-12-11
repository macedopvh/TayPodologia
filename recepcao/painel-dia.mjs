import { minutos, exibirHora } from './agenda.mjs';

const inteiro=n=>Number.isInteger(n)&&n>=0&&n<=1440;
const normalizar=ranges=>ranges.filter(r=>Array.isArray(r)&&inteiro(r[0])&&inteiro(r[1])&&r[0]<r[1]);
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
export const faixasLivres=(expediente,ocupados,agora=0)=>
 faixasDoDia(expediente,ocupados,agora).filter(f=>f.estado==='livre');

export function mostrarMapa(destino,{people,day,now,escolher,consultavel=true,real=false}){
 if(day<now.data){
  destino.replaceChildren(el('p',real?'Esta data já passou. Escolha hoje ou uma data futura.':'Esta data já passou. Consulte os registros na aba Atendimentos.','mapa-vazio'));
  return;
 }
 const limite=day===now.data?minutos(now.hora):0;
 const cards=[],naoConsultadas=[];
 for(const {id,name,work,busy,unknown} of people){
  if(unknown||!Array.isArray(work)||!Array.isArray(busy)){
   naoConsultadas.push(name);continue;
  }
  const livres=faixasLivres(work,busy,limite);
  if(!livres.length)continue;
  const card=el('section','','mapa-profissional');
  card.append(el('h3',name));
  const lista=el('ul','','mapa-horas');
  for(const {ini,fim} of livres){
   const faixa=hora(ini)+' – '+hora(fim);
   const item=el('li','','mapa-faixa livre');
   if(consultavel&&escolher){
    const b=el('button');b.type='button';
    b.setAttribute('aria-label','Buscar serviço com '+name+' das '+hora(ini)+' às '+hora(fim));
    b.append(el('strong',faixa),el('span','Buscar serviço'));
    b.addEventListener('click',()=>escolher({person:id,day,ini,fim}));item.append(b);
   }else item.append(el('strong',faixa));
   lista.append(item);
  }
  card.append(lista);cards.push(card);
 }
 const notas=[];
 if(!cards.length&&people.length>naoConsultadas.length&&real){
  notas.push(el('p','Não há intervalos sem eventos no horário da clínica para esta consulta.','mapa-vazio'));
 }else if(!cards.length&&people.length>naoConsultadas.length){
  notas.push(el('p',people.length===1&&naoConsultadas.length===0
    ?people[0].name+' não tem horários livres nesta data. Escolha outro dia ou profissional.'
    :'Sem horários livres nas agendas consultadas. Escolha outro dia.','mapa-vazio'));
 }
 if(naoConsultadas.length){
  notas.push(el('p','Não foi possível consultar: '+naoConsultadas.join(', ')+'.','mapa-vazio'));
 }
 if(!people.length)notas.push(el('p','Nenhuma profissional para este filtro.','mapa-vazio'));
 destino.replaceChildren(...cards,...notas);
}

export function instalarModos(doc=document){
 const toggle=name=>{
  for(const v of ['horarios','atendimentos']){
   doc.getElementById('modo-'+v).setAttribute('aria-pressed',String(v===name));
   doc.getElementById(v+'-dia').hidden=v!==name;
  }
 };
 for(const v of ['horarios','atendimentos'])doc.getElementById('modo-'+v).addEventListener('click',()=>toggle(v));
 return toggle;
}
