import { iniciarPedido } from './pedido.mjs';

const pagina = new URL('./', import.meta.url);
const estilos = new URL('./pedido.css', import.meta.url);

if (typeof HTMLDialogElement !== 'undefined' && typeof HTMLDialogElement.prototype.showModal === 'function' && HTMLElement.prototype.attachShadow) {
  const modal = document.createElement('dialog');
  modal.id = 'tay-pedido-modal';
  modal.setAttribute('aria-label', 'Pré-agendamento Tay Podologia');
  modal.innerHTML = `<div class="tay-lightbox-topo">
    <span class="tay-wordmark">TAY<span>Podologia &amp; Estética</span></span>
    <button type="button" class="tay-lightbox-fechar" aria-label="Fechar pré-agendamento" autofocus>×</button>
  </div><div class="tay-lightbox-conteudo"></div>`;
  document.body.append(modal);
  const fechar = modal.querySelector('button');
  const conteudo = modal.querySelector('.tay-lightbox-conteudo').attachShadow({ mode: 'open' });
  let gatilho;
  let carregando = false;
  let modelo, controle, chaveAtiva;
  const rascunhos=new Map();

  function carregarFormulario() {
    if (!modelo) {
      const controller = new AbortController();
      const limite = setTimeout(() => controller.abort(), 7000);
      modelo = fetch(pagina, { signal: controller.signal })
        .then((res) => {
          if (!res.ok) throw new Error('Página indisponível.');
          return res.text();
        })
        .then((html) => {
          const doc = new DOMParser().parseFromString(html, 'text/html');
          const main = doc.querySelector('main.wrap');
          if (!main?.querySelector('#pedido')) throw new Error('Formulário indisponível.');
          return main;
        })
        .catch((err) => { modelo = undefined; throw err; })
        .finally(() => clearTimeout(limite));
    }
    return modelo;
  }

  fechar.addEventListener('click', () => modal.close());
  modal.addEventListener('click', (event) => {
    if (event.target !== modal) return;
    const r = modal.getBoundingClientRect();
    if (event.clientX < r.left || event.clientX >= r.right || event.clientY < r.top || event.clientY >= r.bottom) modal.close();
  });
  modal.addEventListener('close', () => {
    document.documentElement.classList.remove('tay-pedido-aberto');
    if(controle)rascunhos.set(chaveAtiva,controle.rascunho());
    controle=undefined;
    gatilho?.focus({ preventScroll: true });
    gatilho = undefined;
  });

  document.addEventListener('click', async (event) => {
    const link = event.target.closest('a[href]');
    if (!link || event.defaultPrevented || event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    const destino = new URL(link.href, location.href);
    if (destino.origin !== pagina.origin || destino.pathname.replace(/\/$/, '') !== pagina.pathname.replace(/\/$/, '')) return;
    event.preventDefault();
    if (carregando || modal.open) return;
    carregando = true;
    link.setAttribute('aria-busy', 'true');
    try {
      const main = document.importNode(await carregarFormulario(), true);
      const folha = document.createElement('link');
      folha.rel = 'stylesheet';
      folha.href = estilos.href;
      const visual = new Promise((resolve, reject) => {
        folha.addEventListener('load', resolve, { once: true });
        folha.addEventListener('error', reject, { once: true });
      });
      conteudo.replaceChildren(folha, main);
      await visual;
      const parametros=new URLSearchParams(destino.search);
      chaveAtiva=JSON.stringify([parametros.get('servico')||'',parametros.getAll('profissional').sort()]);
      controle=iniciarPedido(conteudo,destino.search,rascunhos.get(chaveAtiva));
      gatilho = link;
      modal.showModal();
      document.documentElement.classList.add('tay-pedido-aberto');
      modal.scrollTop = 0;
    } catch {
      window.location.assign(destino.href);
    } finally {
      carregando = false;
      link.removeAttribute('aria-busy');
    }
  });
}
