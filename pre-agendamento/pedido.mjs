const RECEPCAO = '556999993889';

export function agoraEmPortoVelho(agora = new Date()) {
  const partes = Object.fromEntries(new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Porto_Velho', year: 'numeric', month: '2-digit',
    day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
  }).formatToParts(agora).map(({ type, value }) => [type, value]));
  return { data: partes.year + '-' + partes.month + '-' + partes.day, hora: partes.hour + ':' + partes.minute };
}

export function montarPedido({ servicos, profissional = '', data = '', hora = '', agora = agoraEmPortoVelho() }) {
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
    'Profissional de preferência: ' + (profissional || 'sem preferência'),
    'Data de preferência: ' + dataBR,
    'Horário de preferência (Porto Velho): ' + (hora || 'flexível'),
    '',
    'Podem verificar a disponibilidade? Aguardo a confirmação da recepção.',
  ].join('\n');
  const link = new URL('https://wa.me/' + RECEPCAO);
  link.searchParams.set('text', mensagem);
  return { mensagem, url: link.toString() };
}

if (typeof document !== 'undefined') {
  const form = document.querySelector('#pedido');
  const data = document.querySelector('#data');
  const hora = document.querySelector('#hora');
  const profissional = document.querySelector('#profissional');
  const erro = document.querySelector('#erro');
  const opcoes = [...form.querySelectorAll('input[name="servico"]')];
  data.min = agoraEmPortoVelho().data;

  const escolha = new URLSearchParams(window.location.search).get('servico');
  const inicial = opcoes.find((opcao) => opcao.dataset.chave === escolha);
  if (inicial) inicial.checked = true;
  if (escolha === 'maos-e-pes') {
    document.querySelector('#dica-servicos').textContent = 'Escolha os cuidados de mãos e pés que deseja. Você também pode combinar com outros serviços.';
  }
  form.addEventListener('change', () => { erro.hidden = true; erro.textContent = ''; });
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    const selecionados = opcoes.filter((opcao) => opcao.checked);
    try {
      const pedido = montarPedido({ servicos: selecionados.map((opcao) => opcao.value), profissional: profissional.value, data: data.value, hora: hora.value });
      window.location.assign(pedido.url);
    } catch (falha) {
      erro.textContent = falha.message;
      erro.hidden = false;
      (selecionados.length ? data.value === agoraEmPortoVelho().data && hora.value ? hora : data : opcoes[0]).focus();
    }
  });
}
