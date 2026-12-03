const RECEPCAO = '5569999993889';

export function agoraEmPortoVelho(agora = new Date()) {
  const partes = Object.fromEntries(new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Porto_Velho', year: 'numeric', month: '2-digit',
    day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
  }).formatToParts(agora).map(({ type, value }) => [type, value]));
  return { data: partes.year + '-' + partes.month + '-' + partes.day, hora: partes.hour + ':' + partes.minute };
}

export function montarPedido({ servicos, profissionais = [], data = '', hora = '', agora = agoraEmPortoVelho() }) {
  if (!servicos.length) throw new Error('Escolha pelo menos um serviço.');
  if (data && (!/^\d{4}-\d{2}-\d{2}$/.test(data) || data < agora.data)) {
    throw new Error('Escolha a data de hoje ou uma data futura.');
  }
  if (data === agora.data && hora && hora < agora.hora) {
    throw new Error('Escolha um horário que ainda não passou.');
  }
  const dataBR = data ? data.split('-').reverse().join('/') : 'flexível';
  const mensagem = [
    'Olá! Gostaria de pedir um pré-agendamento na Tay Podologia e Estética.',
    '',
    'Serviços de interesse:',
    ...servicos.map((servico) => '• ' + servico),
    '',
    profissionais.length > 1 ? 'Profissionais de preferência: ' + profissionais.join(', ') : 'Profissional de preferência: ' + (profissionais[0] || 'sem preferência'),
    'Data de preferência: ' + dataBR,
    'Horário de preferência (Porto Velho): ' + (hora || 'flexível'),
    '',
    'Podem confirmar quem atende cada serviço e os horários disponíveis? Aguardo a confirmação da recepção.',
  ].join('\n');
  const link = new URL('https://wa.me/' + RECEPCAO);
  link.searchParams.set('text', mensagem);
  return { mensagem, url: link.toString() };
}

export function iniciarPedido(raiz, busca = window.location.search) {
  const form = raiz.querySelector('#pedido');
  const data = raiz.querySelector('#data');
  const hora = raiz.querySelector('#hora');
  const caixaProfissionais = raiz.querySelector('#seletor-profissionais');
  const resumoProfissionais = raiz.querySelector('#resumo-profissionais');
  const fecharProfissionais = raiz.querySelector('#fechar-profissionais');
  const notaPedicure = raiz.querySelector('#nota-pedicure');
  const resumoPodologia = raiz.querySelector('#resumo-podologia');
  const opcoesProfissionais = [...form.querySelectorAll('input[name="profissional"]')];
  const profissionaisMarcadas = () => opcoesProfissionais.filter((opcao) => opcao.checked).map((opcao) => opcao.value);
  const erro = raiz.querySelector('#erro');
  const seletor = raiz.querySelector('#seletor-servicos');
  const resumo = raiz.querySelector('#resumo-servicos');
  const fechar = raiz.querySelector('#fechar-servicos');
  const erroServicos = raiz.querySelector('#erro-servicos');
  const opcoes = [...form.querySelectorAll('input[name="servico"]')];
  const selecionados = () => opcoes.filter((opcao) => opcao.checked);
  const atualizarResumo = () => {
    const quantidade = selecionados().length;
    resumo.textContent = quantidade === 1 ? '1 serviço selecionado' : quantidade > 1 ? quantidade + ' serviços selecionados' : 'Selecionar serviços';
    const especificos = selecionados().filter((opcao) => opcao.hasAttribute('data-podologia')).length;
    resumoPodologia.textContent = especificos ? ' (' + especificos + ')' : '';
    const profissionais = profissionaisMarcadas();
    resumoProfissionais.textContent = profissionais.length > 1 ? profissionais.length + ' profissionais selecionadas' : profissionais[0] || 'Sem preferência';
    notaPedicure.hidden = !profissionais.includes('Taynane') || !selecionados().some((opcao) => opcao.hasAttribute('data-pedicure'));
  };
  const limparErro = (campo) => { campo.hidden = true; campo.textContent = ''; };
  data.min = agoraEmPortoVelho().data;
  for (const [botao, caixa] of [[fechar, seletor], [fecharProfissionais, caixaProfissionais]]) {
    botao.hidden = false;
    botao.addEventListener('click', () => {
      caixa.open = false;
      caixa.querySelector('summary').focus();
    });
  }
  // Abre apenas um seletor grande por vez, sem apagar as escolhas.
  for (const [caixa, outra] of [[seletor, caixaProfissionais], [caixaProfissionais, seletor]]) {
    caixa.addEventListener('toggle', () => { if (caixa.open) outra.open = false; });
  }

  const parametros = new URLSearchParams(busca);
  const escolha = parametros.get('servico');
  const nomes = new Set(parametros.getAll('profissional'));
  for (const opcao of opcoesProfissionais) if (nomes.has(opcao.value)) opcao.checked = true;
  const inicial = opcoes.find((opcao) => opcao.dataset.chave === escolha);
  if (inicial) inicial.checked = true;
  if (escolha === 'maos-e-pes') seletor.open = true;
  atualizarResumo();


  form.addEventListener('change', (evento) => {
    const opcao = evento.target;
    if (opcao.checked && opcao.name === 'servico') {
      const geral = opcoes.find((item) => item.dataset.chave === 'podologia');
      if (opcao === geral) {
        for (const item of opcoes) if (item.hasAttribute('data-podologia')) item.checked = false;
      } else if (opcao.hasAttribute('data-podologia')) {
        geral.checked = false;
      }
    }
    atualizarResumo();
    if (selecionados().length) limparErro(erroServicos);
    limparErro(erro);
  });
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    const servicos = selecionados().map((opcao) => (opcao.hasAttribute('data-podologia') ? 'Podologia: ' : '') + opcao.value);
    if (!servicos.length) {
      seletor.open = true;
      erroServicos.hidden = false;
      erroServicos.textContent = 'Escolha pelo menos um serviço.';
      opcoes[0].focus();
      return;
    }
    try {
      const pedido = montarPedido({ servicos, profissionais: profissionaisMarcadas(), data: data.value, hora: hora.value });
      window.location.assign(pedido.url);
    } catch (falha) {
      erro.hidden = false;
      erro.textContent = falha.message;
      (data.value === agoraEmPortoVelho().data && hora.value ? hora : data).focus();
    }
  });
  return atualizarResumo;
}
