import { erroDataHorario } from './validacao.mjs';
const UUID=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
const nomeOk=v=>typeof v==='string'&&v.length>=2&&v.length<=60&&/\p{L}/u.test(v)&&!/\p{C}/u.test(v);
export function referenciaPedido(id){
 return 'TAY-'+id.replace(/-/g,'').slice(0,16).toUpperCase();
}
export function validarPedidoPublico(input, agora){
 if(!input||typeof input!=='object'||!UUID.test(input.op||''))return null;
 const {op,customer,contactName,phone,services,day,time}=input;
 if(![customer,contactName].every(x=>typeof x==='string')||!nomeOk(customer.trim())||(contactName.trim()&&!nomeOk(contactName.trim())))return null;
 if(typeof phone!=='string'||!/^[1-9][1-9](?:[2-5]\d{7}|9\d{8})$/.test(phone))return null;
 if(!Array.isArray(services)||services.length<1||services.length>12||services.some(x=>typeof x!=='string'||!x.trim()||x.length>80)||new Set(services).size!==services.length)return null;
 if(erroDataHorario(day,time,agora))return null;
 return {op,customer:customer.trim(),contactName:contactName.trim(),phone,services,day,time};
}
export async function registrarPedidoPublico(input, enviar=fetch){
 const r=await enviar('/api/tay-hml?op=site-request',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(input),signal:AbortSignal.timeout(9500)});
 if(!r.ok||(await r.json())?.data?.id!==input.op)throw new Error('Registro não confirmado');
}
