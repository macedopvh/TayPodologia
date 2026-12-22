import { iniciarPedido } from './pedido.mjs?v=5';
window.addEventListener('pageshow', iniciarPedido(document).atualizarResumo);
