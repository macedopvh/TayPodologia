export async function api(data={},op=''){
 const r=await fetch('/api/tay-hml'+(op?'?op='+op:''),{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)});
 const j=await r.json().catch(()=>null);
 if(!r.ok){const e=new Error(j?.error||'Integração de homologação indisponível.');e.status=r.status;throw e;}
 return j.data;
}
