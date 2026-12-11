/** A home é a fonte única do cabeçalho e do rodapé do blog. */
import { readFileSync, writeFileSync } from 'node:fs';
const home = readFileSync(new URL('../index.html', import.meta.url),'utf8');
const file = new URL('../blog/index.html', import.meta.url);
const old = readFileSync(file,'utf8');
let html = old;
for (const tag of ['header','footer']) {
  const match = home.match(new RegExp('<'+tag+'(?:\\s[^>]*)?>[\\s\\S]*?</'+tag+'>'));
  const pattern = new RegExp('(<!-- layout-site:'+tag+':start -->)[\\s\\S]*?(<!-- layout-site:'+tag+':end -->)');
  if (!match || !pattern.test(html)) throw new Error('Estrutura ausente: '+tag);
  const shell = match[0].replace(/href="#([\w-]+)"/g,'href="/#$1"')
    .replace(/href="pre-agendamento\//g,'href="/pre-agendamento/')
    .replace(/(<a href="\/blog\/" hidden data-when-section="blog")>/,'$1 aria-current="page">');
  html = html.replace(pattern,(_m,start,end)=>start+'\n'+shell+'\n'+end);
}
if (process.argv.includes('--check')) {
  if (html!==old) throw new Error('Layout do Blog desatualizado; execute este script após editar a home.');
} else if (html!==old) writeFileSync(file,html);
