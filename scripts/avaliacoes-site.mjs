import { iniciarCarrossel } from './carrossel-publico.mjs?v=2';

// Por padrão a única fonte pública são os dois destaques editoriais existentes.
// Não há fetch, configuração de OAuth, endpoint, cache ou modo de demonstração
// público nesta versão. Nenhuma seleção automática de dados reais é ativada.
function iniciar() {
  const trilho = document.getElementById('avaliacoes-publicadas');
  const controles = document.getElementById('avaliacoes-controles');
  if (!trilho || !controles || !trilho.children.length ||
      !('ResizeObserver' in window) || !('IntersectionObserver' in window) ||
      !('MutationObserver' in window)) return;
  trilho.classList.add('reviews-trilho');
  trilho.setAttribute('tabindex', '0');
  iniciarCarrossel(trilho, controles, 6000);
}
iniciar();
