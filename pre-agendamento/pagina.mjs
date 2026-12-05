import { iniciarPedido } from './pedido.mjs';
window.addEventListener('pageshow', iniciarPedido(document).atualizarResumo);
