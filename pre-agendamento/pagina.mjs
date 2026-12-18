import { iniciarPedido } from './pedido.mjs?v=4';
window.addEventListener('pageshow', iniciarPedido(document).atualizarResumo);
