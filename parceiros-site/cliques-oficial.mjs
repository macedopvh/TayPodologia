/** Contrato futuro; inativo sem sinal explícito do DTO público da ponte. */
const hosts=new Set(['taypodologia.com.br','www.taypodologia.com.br']);
const uuid=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
export function podeMedirClique(perfil,local){
 return hosts.has(local?.hostname)&&perfil?.clickTrackingEnabled===true&&typeof perfil.id==='string'&&uuid.test(perfil.id);
}
export function enviarCliqueOficial(perfil,local,{fetcher=globalThis.fetch,randomUUID=()=>globalThis.crypto.randomUUID()}={}){
 if(!podeMedirClique(perfil,local))return;
 try{
  const eventId=randomUUID();if(!uuid.test(eventId))return;
  // Best-effort; never await or prevent the original WhatsApp navigation.
  void Promise.resolve(fetcher('/api/tay-hml?op=site-partner-click',{
   method:'POST',headers:{'Content-Type':'application/json'},keepalive:true,credentials:'omit',cache:'no-store',referrerPolicy:'no-referrer',
   body:JSON.stringify({partnerId:perfil.id,eventId})
  })).catch(()=>{});
 }catch{/* The user can still open WhatsApp if measurement is unavailable. */}
}
export function ligarCliqueOficial(link,perfil,local){
 if(!podeMedirClique(perfil,local))return;
 link.addEventListener('click',()=>enviarCliqueOficial(perfil,local));
 link.addEventListener('auxclick',event=>{if(event.button===1)enviarCliqueOficial(perfil,local);});
}
