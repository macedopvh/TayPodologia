// Este atalho é para dúvidas. Agendamentos da clínica usam /pre-agendamento/.
if (!document.getElementById('tay-contato-duvidas')) {
  const css = document.createElement('link');
  css.rel = 'stylesheet';
  css.href = new URL('./contato.css?v=2',import.meta.url).href;
  document.head.append(css);

  const link = document.createElement('a');
  link.id = 'tay-contato-duvidas';
  link.className = 'tay-duvidas';
  const whats = new URL('https://wa.me/5569999993889');
  whats.searchParams.set('text','Olá! Estou no site da TAY e fiquei com uma dúvida.');
  document.querySelectorAll('[data-tay-duvidas]').forEach(a=>{a.href=whats.href;});
  link.href = whats.href;
  link.target = '_blank';
  link.rel = 'noopener noreferrer';
  link.setAttribute('aria-label','Tire suas dúvidas pelo WhatsApp da TAY');
  link.innerHTML = '<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M20.4 11.7a8.4 8.4 0 0 1-12.6 7.3L4 20l1.1-3.6a8.4 8.4 0 1 1 15.3-4.7Z" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/><path d="M9 7.6c-.8 0-1.4.8-1.4 1.7 0 2.8 3.5 6.1 6.4 6.1.9 0 1.6-.5 1.8-1.2.1-.3 0-.6-.3-.7l-1.6-.8c-.3-.2-.5-.1-.7.1l-.5.6c-1.3-.5-2.4-1.5-2.9-2.7l.5-.6c.2-.2.2-.4.1-.7l-.7-1.5c-.1-.2-.4-.3-.7-.3Z" fill="currentColor"/></svg><span class="tay-duvidas-texto" aria-hidden="true">Tire suas dúvidas</span>';
  document.body.append(link);
}
