import { api } from '../../homologacao/conexao.mjs';
const nomes=['Domingo','Segunda','Terça','Quarta','Quinta','Sexta','Sábado'];
const make=(tag,text)=>{const e=document.createElement(tag);if(text)e.textContent=text;return e;};
function label(text,field){const node=make('label',text);node.append(field);return node;}
const timing=(value,name)=>{const e=make('input');e.type='time';e.value=value||'';e.setAttribute('aria-label',name);return e;};
export function instalarRegras({getServices,onSaved}){
 const dialog=make('dialog');dialog.id='config-agenda';dialog.setAttribute('aria-labelledby','titulo-config-agenda');
 const top=make('div');top.className='modal-topo';
 const title=make('h2','Horários e serviços');title.id='titulo-config-agenda';
 const close=make('button','Fechar');close.type='button';close.onclick=()=>dialog.close();top.append(title,close);
 const form=make('form'), intro=make('p','Cadastre uma vez a jornada e a duração dos serviços de cada profissional. A busca cruza essa regra com o Google Agenda.');
 intro.className='modal-dica';
 const sel=make('select');sel.required=true;sel.id='config-profissional';
 const wrapSel=label('Profissional',sel);wrapSel.className='campo';
 const times=make('fieldset'),services=make('fieldset'),save=make('button','Salvar horários e serviços');save.className='primario';save.type='submit';
 const status=make('p');status.setAttribute('role','status');status.className='modal-dica';
 form.append(intro,wrapSel,times,services,save);dialog.append(top,status,form);document.body.append(dialog);
 let rows=[], selectedInfo=null, wins=[], ins=[];
 function show(){
  selectedInfo=rows.find(x=>x.id===sel.value);
  times.hidden=services.hidden=save.hidden=!selectedInfo;
  times.replaceChildren(make('legend','Jornada semanal'));services.replaceChildren(make('legend','Duração por serviço (em minutos)'));
  if(!selectedInfo)return;
  const fixed=make('p','Deixe o dia em branco se não trabalha. Use a segunda faixa para o turno após o intervalo.');
  fixed.className='modal-dica'; times.append(fixed);
  wins=[1,2,3,4,5,6].map(d=>{
   const row=make('fieldset');row.className='config-dia';
   row.append(make('legend',nomes[d]));
   const schedule=selectedInfo.hours[d]||[];
   const inputs=[0,1].map(i=>{
    const a=timing(schedule[i]?.[0],nomes[d]+' · início '+(i+1)),b=timing(schedule[i]?.[1],nomes[d]+' · fim '+(i+1));
    row.append(label(i===0?'Início':'Retorno',a),label(i===0?'Fim':'Fim do segundo turno',b));return [a,b];
   });
   times.append(row);return [d,inputs];
  });
  const repeat=make('button','Copiar segunda para terça a sexta');
  repeat.type='button';
  repeat.addEventListener('click',()=>{
   if(!wins[0][1][0][0].value||!wins[0][1][0][1].value){status.textContent='Preencha o horário de segunda-feira primeiro.';return;}
   if(wins.slice(1,5).some(([,day])=>day.some(pair=>pair.some(x=>x.value)))&&!confirm('Substituir, neste formulário, os horários de terça a sexta pelos de segunda?'))return;
   wins.slice(1,5).forEach(([,day])=>day.forEach((pair,i)=>pair.forEach((field,j)=>{field.value=wins[0][1][i][j].value;})));
   status.textContent='Horários copiados. Confira antes de salvar.';
  });
  times.append(repeat);
  const explain=make('p','Preencha somente os serviços que ela atende. Deixe em branco os outros.');explain.className='modal-dica';services.append(explain);
  if(selectedInfo.suggested?.length){const sug=make('p','No perfil do site: '+selectedInfo.suggested.join(', ')+'. Confira antes de configurar.');sug.className='modal-dica';services.append(sug);}
  const grid=make('div');grid.className='config-servicos';services.append(grid);
  ins=getServices().map(s=>{
   const e=make('input');e.type='number';e.min='5';e.max='180';e.step='1';e.inputMode='numeric';e.value=selectedInfo.minutes[s]||'';
   grid.append(label(s,e));return [s,e];
  });
 }
 sel.addEventListener('change',()=>{status.textContent='';show();});
 form.addEventListener('submit',async e=>{
  e.preventDefault();
  if(!selectedInfo)return;
  const hours={},minutes={};
  for(const [d,inputs] of wins){
   const ranges=[];
   for(const [a,b] of inputs){
    if(!a.value&&!b.value)continue;
    if(!a.value||!b.value||b.value<=a.value||ranges.at(-1)?.[1]>a.value){status.textContent='Confira os horários de '+nomes[d]+'.';return;}
    ranges.push([a.value,b.value]);
   }
   if(ranges.length)hours[d]=ranges;
  }
  for(const [s,e] of ins)if(e.value)minutes[s]=Number(e.value);
  if(Boolean(Object.keys(hours).length)!==Boolean(Object.keys(minutes).length)){status.textContent='Preencha a jornada e ao menos um serviço com duração. Para desativar a busca desta profissional, limpe os dois.';return;}
  const who=selectedInfo;save.disabled=sel.disabled=true;status.textContent='Salvando…';
  try{
   const {rev}=await api({action:'agenda-rules-save',person:who.id,rev:who.rev,minutes,hours});
   Object.assign(who,{rev,minutes,hours});status.textContent='Regras de '+who.name+' salvas. A próxima busca usa esta configuração.';onSaved?.();
  }catch(err){status.textContent=(err.status===409?'Esta configuração foi alterada em outra sessão. Feche e reabra pra carregar a versão atual.':err.status===400?'Confira se a jornada está no horário da clínica e se as durações estão entre 5 e 180 minutos.':err.message);}
  finally{save.disabled=sel.disabled=false;}
 });
 return async ()=>{
  if(dialog.open)return;
  form.hidden=true;status.textContent='Carregando profissionais…';dialog.showModal();
  try{
   rows=await api({action:'agenda-rules-list'});
   sel.replaceChildren(new Option('Selecione uma profissional',''),...rows.map(row=>new Option(row.name+(row.rev&&Object.keys(row.minutes).length?' · configurada':''),row.id)));
   show();form.hidden=false;status.textContent='';sel.focus();
  }catch(err){status.textContent=err.message;}
 };
}
