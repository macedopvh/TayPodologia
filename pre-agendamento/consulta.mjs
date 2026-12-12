import { consultaHorasValida, FORMATOS } from './horarios.mjs';

const labels={servico:'',sequencia:'Em sequência',simultaneo:'Ao mesmo tempo'};
const mensagens={
  'consultado':'Opções livres na consulta da agenda, sem considerar a preferência de profissional. Confirme com a recepção.',
  'parcial':'Mostrando opções das agendas que conseguimos consultar. Confirme com a recepção.',
  'sem-configuracao':'Ainda não conseguimos mostrar horários para esses serviços. Indique sua preferência para a recepção conferir.',
  'sem-sugestao':'Nenhuma opção encontrada para essa combinação neste dia. Tente outra data ou indique uma preferência.',
  'indisponivel':'Não foi possível consultar a agenda agora. Você ainda pode indicar uma preferência.'
};

export function instalarConsultaHorarios({raiz,data,hora,servicos,formatoInicial,consultar=fetch,espera=160}){
  const box=raiz.querySelector('#consulta-horarios');
  if(!box)return null;
  const status=raiz.querySelector('#consulta-status'), opcoes=raiz.querySelector('#opcoes-horario');
  const mais=raiz.querySelector('#mais-horarios'), resumo=raiz.querySelector('#horario-escolhido');
  const atualizarBotao=raiz.querySelector('#consultar-novamente');
  let chave='', temporizador, abort, resultado=[], aberto=false, ticket=0;
  let selecao=FORMATOS.includes(formatoInicial)&&hora.value?{hora:hora.value,formato:formatoInicial}:null;
  let aplicando=false, encerrou=false;
  const limpa=()=>{selecao=null;resumo.hidden=true;resumo.textContent='';};
  function cancelar(){
    clearTimeout(temporizador);abort?.abort();abort=null;++ticket;
  }
  function limparOpcoes(){
    aberto=false;resultado=[];opcoes.replaceChildren();opcoes.hidden=true;mais.hidden=true;
    mais.setAttribute('aria-expanded','false');mais.textContent='Ver mais horários';atualizarBotao.hidden=true;
  }
  function marcar(){
    for(const b of opcoes.querySelectorAll('button')){
      b.setAttribute('aria-pressed',String(selecao?.hora===b.dataset.horario&&selecao?.formato===b.dataset.formato));
    }
  }
  function mostrar(){
    const lista=aberto?resultado:resultado.slice(0,6);
    const doc=raiz.ownerDocument??raiz;
    opcoes.replaceChildren();
    for(const item of lista){
      const b=doc.createElement('button');b.type='button';b.className='opcao-horario';
      b.dataset.horario=item.hora;b.dataset.formato=item.formato;
      const h=doc.createElement('strong');h.textContent=item.hora;b.append(h);
      if(labels[item.formato]){
        const small=doc.createElement('span');small.textContent=labels[item.formato];b.append(small);
      }
      b.addEventListener('click',()=>{
        selecao=item;hora.value=item.hora;aplicando=true;
        hora.dispatchEvent(new Event('input',{bubbles:true}));
        hora.dispatchEvent(new Event('change',{bubbles:true}));
        aplicando=false;marcar();
        resumo.hidden=false;resumo.textContent='Preferência selecionada: '+item.hora+
          (labels[item.formato]?' · '+labels[item.formato].toLowerCase():'')+'. A recepção ainda vai confirmar.';
      });
      opcoes.append(b);
    }
    opcoes.hidden=!lista.length;mais.hidden=resultado.length<=6;
    mais.setAttribute('aria-expanded',String(aberto));mais.textContent=aberto?'Mostrar menos':'Ver mais horários';
    marcar();
  }
  async function buscar(dia,ss,vez){
    const c=new AbortController();abort=c;
    const limite=setTimeout(()=>c.abort(),16000);
    try{
      const r=await consultar('/api/tay-hml?op=site-availability',{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json'},body:JSON.stringify({dia,servicos:ss}),signal:c.signal});
      if(r.status===429){if(vez===ticket)status.textContent='Muitas consultas. Aguarde um minuto ou indique um horário de preferência.';return;}
      if(!r.ok)throw Error('consulta');
      const {data:payload}=await r.json();
      if(vez!==ticket||encerrou)return;
      const estado=payload?.estado;
      if(payload?.dia!==dia||!Object.hasOwn(mensagens,estado)||!Array.isArray(payload.horarios)||payload.horarios.length>160)throw Error('resultado');
      resultado=payload.horarios.filter(x=>x&&typeof x.hora==='string'&&/^([01]\d|2[0-3]):[0-5]\d$/.test(x.hora)&&FORMATOS.includes(x.formato));
      if(estado!=='consultado'&&estado!=='parcial')resultado=[];
      status.textContent=mensagens[estado];
      mostrar();
    }catch{
      if(vez===ticket&&!encerrou)status.textContent=mensagens.indisponivel;
    }finally{
      clearTimeout(limite);
      if(vez===ticket&&!encerrou){abort=null;atualizarBotao.hidden=false;}
    }
  }
  function atualizar(mudanca=false,forcar=false){
    if(encerrou)return;
    const ss=servicos(),dia=data.value, nova=JSON.stringify([dia,ss]);
    if(nova===chave&&!forcar)return;
    if(mudanca)limpa();
    chave=nova;cancelar();limparOpcoes();
    if(!ss.length||!dia){status.textContent='Escolha os serviços e a data para ver as opções.';return;}
    if(!consultaHorasValida(dia,ss)){
      status.textContent='A consulta cobre os próximos 30 dias. Para outra data, informe sua preferência.';
      return;
    }
    status.textContent='Consultando horários…';
    const vez=ticket;temporizador=setTimeout(()=>void buscar(dia,ss,vez),espera);
  }
  box.hidden=false;
  mais.addEventListener('click',()=>{aberto=!aberto;mostrar();});
  atualizarBotao.addEventListener('click',()=>atualizar(false,true));
  for(const evt of ['input','change']){
    data.addEventListener(evt,()=>atualizar(true));
    hora.addEventListener(evt,()=>{if(!aplicando){limpa();marcar();}});
  }
  atualizar();
  return {atualizar,formato:()=>selecao?.hora===hora.value?selecao.formato:'',encerrar:()=>{encerrou=true;cancelar();}};
}
