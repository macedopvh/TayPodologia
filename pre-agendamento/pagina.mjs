import { iniciarPedido } from './pedido.mjs?v=3';
window.addEventListener('pageshow', iniciarPedido(document).atualizarResumo);
