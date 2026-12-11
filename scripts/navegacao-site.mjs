const menu = document.getElementById('main-nav');
const toggle = document.getElementById('mobile-menu-toggle');
const syncScroll = () => document.documentElement.classList.toggle('tay-scrolled', scrollY > 8);
addEventListener('scroll', syncScroll, {passive:true});
addEventListener('pageshow', syncScroll);
syncScroll();
if (menu && toggle) {
  const show = value => {
    menu.classList.toggle('mobile-open', value);
    toggle.setAttribute('aria-expanded', String(value));
    toggle.setAttribute('aria-label', value ? 'Fechar menu' : 'Abrir menu');
    toggle.querySelector('path').setAttribute('d', value ? 'M6 6l12 12M18 6L6 18' : 'M4 6h16M4 12h16M4 18h16');
  };
  toggle.addEventListener('click', () => show(!menu.classList.contains('mobile-open')));
  menu.addEventListener('click', e => { if (e.target.closest('a')) show(false); });
  document.addEventListener('click', e => { if (!menu.contains(e.target) && !toggle.contains(e.target)) show(false); });
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape' && menu.classList.contains('mobile-open')) { show(false); toggle.focus(); }
  });
  matchMedia('(max-width:800px)').addEventListener('change', () => show(false));
}
