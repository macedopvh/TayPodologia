import { hostDeTeste, DEMO_AGENDA, BLOQUEIOS, lerBloqueios, calendarioSimulado, guardarBloqueio, retirarBloqueio } from '../../homologacao/dados.mjs';
import { PROFISSIONAIS, agoraEmPortoVelho, mudarDia, dataValida, minutos, exibirHora } from '../agenda.mjs';

const $=id=>document.getElementById(id);
const perfil={'a':PROFISSIONAIS[0],'b':PROFISSIONAIS[1]}[new URLSearchParams(location.search).get('prof')];
const elemento=(tag,txt)=>{const n=document.createElement(tag);n.textContent=txt;return n;};
const estado=msg=>{$('retorno').textContent=msg;};
function render(){
 const dia=$('dia').value;
 try {
  const banco=JSON.parse(localStorage.getItem(DEMO_AGENDA)||'null');
  const items=calendarioSimulado(perfil,dia,banco,lerBloqueios());
  $('eventos').replaceChildren(...(items.length?items.map(e=>{
   const item=elemento('li','');item.className='lab-evento';
   const linha=elemento('div','');
   linha.append(elemento('strong',e.titulo),elemento('span',e.hora+' a '+exibirHora(minutos(e.hora)+e.duracao)));
   item.append(linha);
   if(e.id){
    const remover=elemento('button','Remover bloqueio');remover.type='button';
    remover.addEventListener('click',()=>{try{retirarBloqueio(e.id,perfil);render();estado('Bloqueio removido.');}catch(_){estado('Não foi possível remover o bloqueio.');}});
    item.append(remover);
   }
   return item;
  }):[elemento('li','Nenhum atendimento ou bloqueio neste dia.')]));
 } catch(e) {estado('Não foi possível abrir a agenda simulada.');}
}
if(hostDeTeste(location.hostname)&&[PROFISSIONAIS[0],PROFISSIONAIS[1]].includes(perfil)){
 $('painel-profissional').hidden=false;
 $('nome-profissional').textContent=perfil+' · só a sua agenda';
 $('dia').value=mudarDia(agoraEmPortoVelho().data,1);
 $('dia').addEventListener('change',()=>{estado('');render();});
 $('bloquear').addEventListener('submit',e=>{
  e.preventDefault();
  const data=$('dia').value, hora=$('inicio').value,a=minutos(hora),b=minutos($('fim').value),agora=agoraEmPortoVelho();
  if(!dataValida(data)||data<agora.data||(data===agora.data&&hora<=agora.hora)||!(a<b)){
   estado('Escolha uma data futura ou um horário que ainda não passou. O fim precisa ser depois do início.');return;
  }
  try{
   const bloqueios=lerBloqueios();
   if(bloqueios.some(x=>x.profissional===perfil&&x.data===data&&a<minutos(x.hora)+x.duracao&&minutos(x.hora)<b)){
    estado('Este período já tem um bloqueio. Ajuste o intervalo.');return;
   }
   guardarBloqueio({id:crypto.randomUUID(),profissional:perfil,data,hora,duracao:b-a});
   render();estado('Bloqueio salvo na simulação. Atualize ou abra a recepção para conferir a disponibilidade.');
  }catch(e){estado(e.message);}
 });
 window.addEventListener('storage',e=>{if([DEMO_AGENDA,BLOQUEIOS].includes(e.key))render();});
 render();
}else $('erro-ambiente').hidden=false;
