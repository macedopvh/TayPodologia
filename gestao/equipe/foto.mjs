import { elemento, thumb } from '../../equipe-site/visual.mjs';
const MAX_FILE=12*1024*1024, MAX_JPEG=210*1024;
export function instalarFoto(api,nome){
 return criarEditorFoto({prefixo:'equipe',api,nome,acaoPreview:'site-team-photo-preview'});
}
export function criarEditorFoto({prefixo,api,nome,acaoPreview,slot,campo='photo',width:W=720,height:H=540}){
 const id=s=>prefixo+s;
 const get=id=>document.getElementById(id);
 const block=get(id('-foto-bloco')), file=get(id('-foto')), preview=get(id('-amostra'));
 const remove=get(id('-foto-remover')), status=get(id('-foto-status'));
 const adjust=get(id('-foto-ajuste')), px=get(id('-foto-x')), py=get(id('-foto-y'));
 const zoom=get(id('-foto-zoom'));
 const canvas=document.createElement('canvas');canvas.width=W;canvas.height=H;
 let bitmap=null, stored=null, change=null, busy=false, seq=0, on=false, data='';
 const close=()=>{bitmap?.close?.();bitmap=null;};
 const visi=()=>{px.parentElement.hidden=!bitmap||bitmap.width/bitmap.height<=W/H&&Number(zoom?.value||1)===1;py.parentElement.hidden=!bitmap||bitmap.width/bitmap.height>=W/H&&Number(zoom?.value||1)===1;};
 async function decode(blob){
  if(typeof createImageBitmap==='function'){
   try{return await createImageBitmap(blob,{imageOrientation:'from-image'});}catch{}
  }
  const src=URL.createObjectURL(blob);
  try{const img=new Image();img.src=src;await img.decode();
   return img;
  }finally{URL.revokeObjectURL(src);}
 }
 function draw(){
  const tile=thumb(nome.value.trim()||'Profissional TAY');
  if(data){const img=elemento('img');img.src='data:image/jpeg;base64,'+data;img.alt='';tile.replaceChildren(img);}
  preview.replaceChildren(tile);
  remove.hidden=!(data||stored?.hasPhoto)||change==='remove';
 }
 function recorte(){
  if(!bitmap)return;
  visi();
  const scale=Math.max(W/bitmap.width,H/bitmap.height)*Number(zoom?.value||1);
  const dw=bitmap.width*scale,dh=bitmap.height*scale;
  const ctx=canvas.getContext('2d',{alpha:false});
  ctx.fillStyle='#ffffff';ctx.fillRect(0,0,W,H);
  ctx.drawImage(bitmap,(W-dw)*Number(px.value)/100,(H-dh)*Number(py.value)/100,dw,dh);
  let found='';
  for(const quality of [.86,.78,.66,.54,.42]){
   const jpeg=canvas.toDataURL('image/jpeg',quality).split(',')[1];
   if(jpeg&&jpeg.length<=Math.floor(MAX_JPEG/3)*4){found=jpeg;break;}
  }
  if(!found)throw new Error('Não consegui reduzir esta imagem. Tente outra foto.');
  data=found;change='upload';
  status.textContent='Recorte pronto · '+Math.round(data.length*.75/1024)+' KB. A imagem será enviada ao salvar.';
  draw();
 }
 function falha(e){status.textContent=e.message;file.value='';}
 async function reset(record=null){
  const op=++seq;close();stored=record;change=null;data='';busy=false;
  file.value='';px.value=py.value='50';if(zoom)zoom.value='1';adjust.hidden=true;status.textContent='';
  draw();
  if(on&&record?.hasPhoto){
   try{
    const result=await api({action:acaoPreview,id:record.id,...(slot?{slot}:{})});
    if(op!==seq)return;
    if(change===null&&typeof result?.jpeg==='string'&&/^[A-Za-z0-9+/]+={0,2}$/.test(result.jpeg)){
     data=result.jpeg;draw();
    }
   }catch{if(op===seq&&change===null)status.textContent='Não deu para carregar a imagem atual. Você pode substituí-la.';}
  }
 }
 file.addEventListener('change',async()=>{
  const selected=file.files[0];if(!selected)return;
  const op=++seq, hadPhoto=!!data;busy=true;
  status.textContent='Preparando a foto…';
  try{
   if(!['image/jpeg','image/png','image/webp'].includes(selected.type)||selected.size>MAX_FILE)
    throw new Error('Escolha uma foto JPG, PNG ou WebP de até 12 MB.');
   const next=await decode(selected);
   if(op!==seq){next.close?.();return;}
   if(next.width<200||next.height<150||next.width*next.height>45000000){
    next.close?.();throw new Error('Use uma foto nítida de pelo menos 200 × 150 e até 45 megapixels.');
   }
   close();bitmap=next;px.value=py.value='50';if(zoom)zoom.value='1';adjust.hidden=false;
   recorte();
  }catch(e){if(op===seq){falha(e);if(!hadPhoto)draw();}}
  finally{if(op===seq)busy=false;}
 });
 for(const range of [px,py,zoom].filter(Boolean))range.addEventListener('input',()=>{try{recorte();}catch(e){falha(e);}});
 remove.addEventListener('click',()=>{
  seq++;close();data='';busy=false;file.value='';adjust.hidden=true;change=stored?.hasPhoto?'remove':null;
  status.textContent=change?(prefixo==='equipe'?'O perfil voltará a mostrar as iniciais depois de salvar.':'A imagem será removida ao salvar.'):'';draw();
 });
 nome.addEventListener('input',draw);
 return {
  reset,draw,
  enable(flag){
   on=Boolean(flag);block.hidden=!on;
  },
  saving(){return busy;},
  hasPhoto(){return change==='upload'||change!=='remove'&&Boolean(stored?.hasPhoto);},
  previewSrc(){return data?'data:image/jpeg;base64,'+data:'';},
  payload(){return change==='upload'?{[campo]:data}:change==='remove'?{[campo]:null}:{};}
 };
}
