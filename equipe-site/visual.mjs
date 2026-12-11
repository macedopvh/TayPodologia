export function iniciais(nome){
 const partes=String(nome||'').trim().split(/\s+/u).filter(Boolean);
 return [partes[0],partes.length>1?partes.at(-1):''].filter(Boolean)
  .map(s=>Array.from(s.normalize('NFC'))[0]).join('').toLocaleUpperCase('pt-BR');
}
export function handleInstagram(value){
 const handle=String(value||'').trim().replace(/^@/,'').toLowerCase();
 return handle&&/^[a-z0-9_][a-z0-9._]{0,29}$/.test(handle)&&!handle.endsWith('.')&&!handle.includes('..')?handle:'';
}
export function elemento(tag,classe='',texto=''){
 const n=document.createElement(tag);if(classe)n.className=classe;n.textContent=texto;return n;
}
export function thumb(nome){
 const n=elemento('div','equipe-thumb');
 n.setAttribute('aria-hidden','true');
 n.append(elemento('span','',iniciais(nome)));
 return n;
}

const ordenacaoNomes = new Intl.Collator('pt-BR', { usage: 'sort', sensitivity: 'base' });

export function perfisPorNome(perfis) {
 return [...perfis].sort((a, b) => ordenacaoNomes.compare(String(a?.name ?? '').trim(), String(b?.name ?? '').trim()));
}
