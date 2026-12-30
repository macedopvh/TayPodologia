import { agoraEmPortoVelho, emRecesso } from './validacao.mjs';

export const SERVICOS_PUBLICOS = Object.freeze([
  'Podologia', 'Manicure', 'Pedicure', 'Spa dos pés', 'Esmaltação simples',
  'Esmaltação em gel nas mãos', 'Esmaltação em gel nos pés', 'Blindagem em gel',
  'Alongamento de unhas', 'Manutenção de alongamento', 'Remoção de gel'
]);
export const FORMATOS = Object.freeze(['servico', 'sequencia', 'simultaneo']);
const horaValida = x => typeof x === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(x);
const minutos = t => Number(t.slice(0,2))*60+Number(t.slice(3));
const ord = (a,b) => a<b?-1:a>b?1:0;
const comparar = (a,b) => ord(a.hora,b.hora)||ord(a.formato,b.formato);

export function consultaHorasValida(dia, servicos, agora = agoraEmPortoVelho()) {
  if(emRecesso(dia) || typeof dia !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(dia))return false;
  const t = Date.parse(dia+'T00:00:00Z'), start = Date.parse(agora.data+'T00:00:00Z');
  return Number.isFinite(t) && new Date(t).toISOString().slice(0,10)===dia &&
    t>=start && t-start<=30*86400000 && Array.isArray(servicos) && servicos.length>0 &&
    servicos.length<=SERVICOS_PUBLICOS.length && new Set(servicos).size===servicos.length &&
    servicos.every(s=>SERVICOS_PUBLICOS.includes(s));
}

function ordens(servicos){
  if(servicos.length>3)return [servicos];
  if(servicos.length<=1)return [servicos];
  return servicos.flatMap((s,i)=>ordens(servicos.filter((_,j)=>i!==j)).map(r=>[s,...r]));
}

// A ponte é autenticada; só projete início e modalidade. Nenhuma pessoa, agenda,
// duração, expediente ou evento entra na resposta do site.
export function sugerirHorarios(dados,{dia,servicos,agora=agoraEmPortoVelho()}){
  if(!consultaHorasValida(dia,servicos,agora))return null;
  const {days,eligible,configured,unavailable:suspensas}=dados??{};
  if(![eligible,configured,suspensas].every(v=>Number.isInteger(v)&&v>=0&&v<=20)||
     suspensas>eligible||eligible>configured||!Array.isArray(days)||days.length!==1||
     days[0]?.day!==dia||!Array.isArray(days[0].slots)||days[0].slots.length>240)return null;
  const algum=new Map(), sugestoes = new Map();
  const adiciona=(hora,formato)=>sugestoes.set(hora+':'+formato,{hora,formato});
  const singles = new Map(servicos.map(s=>[s,new Map()]));
  const validTime = t=>horaValida(t)&&(dia!==agora.data||t>agora.hora);
  for(const slot of days[0].slots){
    const {person,services,duration,times}=slot??{};
    if(typeof person!=='string'||!/^agenda-[-\w]{22}$/.test(person)||!Array.isArray(services)||
       services.length<1||new Set(services).size!==services.length||!services.every(s=>singles.has(s))||
       !Number.isInteger(duration)||duration<5||duration>240||!Array.isArray(times)||times.length>96||times.some(t=>!horaValida(t)))return null;
    if(services.length>1&&services.length!==servicos.length)return null;
    for(const time of times){
      if(!validTime(time))continue;
      const m=minutos(time);
      if(m+duration>1440)return null;
      if(services.length===servicos.length)adiciona(time,servicos.length===1?'servico':'sequencia');
      if(services.length!==1)continue;
      const ledger=singles.get(services[0]);
      if(!ledger.has(m))ledger.set(m,new Map());
      ledger.get(m).set(person,duration);
      algum.set(m,time);
    }
  }
  if(servicos.length>1&&[...singles.values()].every(s=>s.size)){
    for(const ordem of ordens(servicos)){
      const starts=ordem.map(name=>singles.get(name));
      const memo=new Map();
      const segue=(i,end)=>{
        if(i===starts.length)return true;
        const k=i+':'+end;
        if(memo.has(k))return memo.get(k);
        for(let start=end;start<=end+30;start++){
          if([...new Set(starts[i].get(start)?.values()??[])].some(dur=>segue(i+1,start+dur))){
            memo.set(k,true);return true;
          }
        }
        memo.set(k,false);return false;
      };
      for(const [start,durations] of starts[0]){
        if([...new Set(durations.values())].some(dur=>segue(1,start+dur)))adiciona(algum.get(start),'sequencia');
      }
    }
  }
  if(servicos.length===2&&singles.has('Manicure')&&singles.has('Pedicure')){
    for(const [start,maos] of singles.get('Manicure')){
      const pes=singles.get('Pedicure').get(start);
      if(pes&&[...maos.keys()].some(a=>[...pes.keys()].some(b=>a!==b)))adiciona(algum.get(start),'simultaneo');
    }
  }
  const horarios=[...sugestoes.values()].sort(comparar);
  const estado=horarios.length?(suspensas?'parcial':'consultado'):
    suspensas?'indisponivel':!eligible?'sem-configuracao':'sem-sugestao';
  return {dia,estado,horarios};
}
