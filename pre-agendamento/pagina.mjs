import { iniciarPedido } from './pedido.mjs?v=2';
window.addEventListener('pageshow', iniciarPedido(document).atualizarResumo);
