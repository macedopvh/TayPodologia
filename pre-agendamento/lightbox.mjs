import { iniciarPedido } from './pedido.mjs?v=2';
import './contato.mjs?v=2';

const pagina = new URL('./', import.meta.url);
const estilos = new URL('./pedido.css?v=2', import.meta.url);
const aceitaLightbox = typeof HTMLDialogElement !== 'undefined' &&
  typeof HTMLDialogElement.prototype.showModal === 'function' && HTMLElement.prototype.attachShadow;

function destinoPedido(link) {
  if (!link) return null;
  const url = new URL(link.href, location.href);
  return url.origin === pagina.origin && url.pathname.replace(/\/$/, '') === pagina.pathname.replace(/\/$/, '') ? url : null;
}

if (aceitaLightbox && !document.getElementById('tay-pedido-modal')) {
  const modal = document.createElement('dialog');
  modal.id = 'tay-pedido-modal';
  modal.setAttribute('aria-label', 'Pré-agendamento Tay Podologia');
  modal.innerHTML = `<div class="tay-lightbox-topo">
    <span class="tay-wordmark">TAY<span>Podologia &amp; Estética</span></span>
    <button type="button" class="tay-lightbox-fechar" aria-label="Fechar pré-agendamento" autofocus>×</button>
  </div>
  <div class="tay-lightbox-aviso" hidden><p role="status" aria-live="polite"></p>
    <button class="tay-lightbox-repetir" type="button" hidden>Tentar novamente</button>
  </div>
  <div class="tay-lightbox-conteudo"></div>`;
  document.body.append(modal);
  const fechar = modal.querySelector('.tay-lightbox-fechar');
  const aviso = modal.querySelector('.tay-lightbox-aviso');
  const texto = aviso.querySelector('p');
  const repetir = aviso.querySelector('button');
  const conteudo = modal.querySelector('.tay-lightbox-conteudo').attachShadow({ mode: 'open' });
  let sessão, modelo;
  const rascunhos = new Map();

  for (const link of document.querySelectorAll('a[href]')) {
    if (destinoPedido(link)) {
      link.setAttribute('aria-haspopup', 'dialog');
      link.setAttribute('aria-controls', modal.id);
    }
  }

  function carregarFormulario() {
    if (!modelo) {
      const controller = new AbortController();
      const limite = setTimeout(() => controller.abort(), 7000);
      modelo = fetch(pagina, { signal: controller.signal, cache: 'no-cache' })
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

  function montar(main) {
    const folha = document.createElement('link');
    folha.rel = 'stylesheet';
    folha.href = estilos.href;
    const visual = new Promise((resolve, reject) => {
      const t = setTimeout(() => reject(new Error('Visual indisponível.')), 6500);
      const fim = cb => () => {clearTimeout(t);cb();};
      folha.addEventListener('load', fim(resolve), {once:true});
      folha.addEventListener('error', fim(reject), {once:true});
    });
    conteudo.replaceChildren(folha, main);
    return visual;
  }

  async function abrirFormulario(atual) {
    if (sessão !== atual || atual.busy || !modal.open) return;
    atual.busy = true;
    aviso.hidden = false;
    repetir.hidden = true;
    texto.textContent = 'Carregando o pré-agendamento…';
    try {
      const main = document.importNode(await carregarFormulario(), true);
      if (sessão !== atual || !modal.open) return;
      await montar(main);
      if (sessão !== atual || !modal.open) return;
      atual.controle = iniciarPedido(conteudo, atual.destino.search, rascunhos.get(atual.chave));
      aviso.hidden = true;
      texto.textContent = '';
    } catch {
      if (sessão !== atual || !modal.open) return;
      conteudo.replaceChildren();
      texto.textContent = 'Não foi possível carregar o formulário agora.';
      repetir.hidden = false;
    } finally {
      atual.busy = false;
    }
  }

  repetir.addEventListener('click', () => {
    if (sessão) {
      fechar.focus();
      void abrirFormulario(sessão);
    }
  });
  fechar.addEventListener('click', () => modal.close());
  modal.addEventListener('click', (event) => {
    if (event.target !== modal) return;
    const r = modal.getBoundingClientRect();
    if (event.clientX < r.left || event.clientX >= r.right || event.clientY < r.top || event.clientY >= r.bottom) modal.close();
  });
  modal.addEventListener('close', () => {
    document.documentElement.classList.remove('tay-pedido-aberto');
    if (sessão?.controle) {
      rascunhos.set(sessão.chave, sessão.controle.rascunho());
      sessão.controle.encerrar();
    }
    sessão?.link.focus({ preventScroll: true });
    sessão = undefined;
    conteudo.replaceChildren();
  });

  document.addEventListener('click', (event) => {
    const link = event.target.closest('a[href]');
    if (!link || event.defaultPrevented || event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    const destino = destinoPedido(link);
    if (!destino) return;
    event.preventDefault();
    if (modal.open) return;
    const parametros = destino.searchParams;
    sessão = {link,destino,chave:JSON.stringify([parametros.get('servico')||'',parametros.getAll('profissional').sort()])};
    document.documentElement.classList.add('tay-pedido-aberto');
    modal.showModal();
    modal.scrollTop = 0;
    void abrirFormulario(sessão);
  });
}
