const mq = matchMedia('(min-width:901px) and (min-aspect-ratio:4/5) and (pointer:fine) and (prefers-reduced-motion:no-preference)');
const nav = document.createElement('nav');
nav.className = 'tay-section-nav';
nav.setAttribute('aria-label', 'Navegação por seções');
let sections = [], dots = [], active = 0;
const go = i => sections[Math.max(0, Math.min(sections.length-1, i))]?.scrollIntoView({behavior:'smooth',block:'start'});
function button(label, click, className, text = '') {
  const b = document.createElement('button');
  b.type = 'button'; b.className = className; b.title = label;
  b.setAttribute('aria-label', label); b.textContent = text;
  b.addEventListener('click', click);
  return b;
}
function update() {
  if (!mq.matches || !sections.length) return;
  const top = document.querySelector('header')?.getBoundingClientRect().bottom || 0;
  let best = 0;
  sections.forEach((s,i) => { if(s.getBoundingClientRect().top <= top+30) best = i; });
  active = best;
  dots.forEach((d,i) => d.setAttribute('aria-current', String(i===active)));
}
function refresh() {
  sections = [...document.querySelectorAll('.tay-home > section[id]:not([hidden])')];
  dots = sections.map((s,i) => button(s.querySelector('h1,h2,h3')?.textContent || s.id, () => go(i), 'dot'));
  nav.replaceChildren(button('Seção anterior', () => go(active-1), 'arrow', '↑'), ...dots,
    button('Próxima seção', () => go(active+1), 'arrow', '↓'));
  update();
}
function mode() { document.documentElement.classList.toggle('tay-snap', mq.matches); nav.hidden = !mq.matches; update(); }
document.body.append(nav);
mq.addEventListener('change', mode);
addEventListener('scroll', update, {passive:true});
document.addEventListener('tay:secoes-publicas', refresh);
document.addEventListener('keydown', e => {
  if (!mq.matches || e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey ||
      e.target.closest?.('input,textarea,select,button,a,[contenteditable],[role=dialog]')) return;
  if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
  const r = sections[active]?.getBoundingClientRect();
  const header = document.querySelector('header')?.getBoundingClientRect().bottom || 0;
  if (!r || (e.key === 'ArrowDown' && (r.bottom > innerHeight+35 || active === sections.length-1)) ||
      (e.key === 'ArrowUp' && (r.top < header-35 || active === 0))) return;
  e.preventDefault(); go(active + (e.key === 'ArrowDown' ? 1 : -1));
});
refresh(); mode();
