import { modoLaboratorio, pacienteFicticio, contatoFicticio, telefoneFicticio, guardarPedidoSite } from '../homologacao/dados.mjs';
const RECEPCAO = '5569999993889';

export function agoraEmPortoVelho(agora = new Date()) {
  const partes = Object.fromEntries(new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Porto_Velho', year: 'numeric', month: '2-digit',
    day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
  }).formatToParts(agora).map(({ type, value }) => [type, value]));
  return { data: partes.year + '-' + partes.month + '-' + partes.day, hora: partes.hour + ':' + partes.minute };
}

const combo='Manicure e pedicure';
const avulsos=['Manicure','Pedicure'];
export function limparServicos(servicos, ultimaEscolha){
  const lista=[...new Set(servicos)];
  if(!lista.includes(combo))return lista;
  return avulsos.includes(ultimaEscolha)
    ? lista.filter(servico=>servico!==combo)
    : lista.filter(servico=>!avulsos.includes(servico));
}

function identificarPessoa(valor, campo, mensagem) {
  const nome = typeof valor === 'string' ? valor.trim().replace(/\s+/gu, ' ') : '';
  if (!/\p{L}/u.test(nome) || nome.length > 100) {
    throw Object.assign(new Error(mensagem), { campo });
  }
  return nome;
}

function formatarWhatsAppContato(valor) {
  const entrada = typeof valor === 'string' ? valor.trim() : '';
  const recusar = () => { throw Object.assign(new Error('Informe um número de WhatsApp válido, com DDD.'), { campo: 'whatsapp-contato' }); };
  if (!/^(?:\+55[\s.-]*)?[\d(). -]+$/.test(entrada)) recusar();
  let local = entrada.replace(/\D/g, '');
  if (entrada.startsWith('+55') || (local.startsWith('55') && local.length > 11)) local = local.slice(2);
  if (!/^[1-9]\d(?:9\d{8}|[2-5]\d{7})$/.test(local)) recusar();
  return '(' + local.slice(0, 2) + ') ' + local.slice(2, -4) + '-' + local.slice(-4);
}

export function montarPedido({ servicos, profissionais = [], data = '', hora = '', nomeAtendido = '', paraOutraPessoa = false, nomeContato = '', whatsappContato = '', teste = false, agora = agoraEmPortoVelho() }) {
  servicos=limparServicos(servicos);
  if (!servicos.length) throw new Error('Escolha pelo menos um serviço.');
  profissionais=[...new Set(profissionais.filter(Boolean))];
  if(servicos.length===1&&profissionais.length>1)throw new Error('Para um serviço, indique só uma profissional.');
  if (data && (!/^\d{4}-\d{2}-\d{2}$/.test(data) || data < agora.data)) {
    throw new Error('Escolha a data de hoje ou uma data futura.');
  }
  if (data === agora.data && hora && hora < agora.hora) {
    throw new Error('Escolha um horário que ainda não passou.');
  }
  const paciente = identificarPessoa(nomeAtendido, 'nome-atendido', 'Informe o nome de quem vai ser atendido.');
  const contato = paraOutraPessoa
    ? identificarPessoa(nomeContato, 'nome-contato', 'Informe o seu nome para a recepção saber com quem está falando.')
    : '';
  if (teste) {
    if(!pacienteFicticio(paciente))throw Object.assign(new Error('Use um nome fictício, como Cliente teste Miguel.'),{campo:'nome-atendido'});
    if(!contatoFicticio(contato))throw Object.assign(new Error('Use um contato fictício, como Contato teste Ana.'),{campo:'nome-contato'});
    const telefone=whatsappContato.replace(/\D/g,'');
    if(!telefoneFicticio(telefone))throw Object.assign(new Error('Use o WhatsApp fictício (00) 90000-0051.'),{campo:'whatsapp-contato'});
    return {dadosTeste:{cliente:paciente,contato,telefone:telefone.startsWith('55')?telefone:'55'+telefone,servicos,data,hora,preferencias:[],triagem:'pendente',origem:'site'}};
  }
  const whatsapp = formatarWhatsAppContato(whatsappContato);
  const dataBR = data ? data.split('-').reverse().join('/') : 'flexível';
  const mensagem = [
    'Olá! Gostaria de pedir um pré-agendamento na Tay Podologia e Estética.',
    '',
    'Paciente: ' + paciente,
    ...(contato ? ['Contato para confirmação: ' + contato] : []),
    'WhatsApp para confirmação: ' + whatsapp,
    '',
    'Serviços de interesse:',
    ...servicos.map((servico) => '• ' + servico),
    '',
    profissionais.length > 1 ? 'Profissionais de preferência: ' + profissionais.join(', ') : 'Profissional de preferência: ' + (profissionais[0] || 'sem preferência'),
    'Data de preferência: ' + dataBR,
    'Horário de preferência (Porto Velho): ' + (hora || 'flexível'),
    '',
    'Podem conferir a disponibilidade? Sei que este pedido não reserva horário. Aguardo a confirmação da recepção.',
  ].join('\n');
  const link = new URL('https://wa.me/' + RECEPCAO);
  link.searchParams.set('text', mensagem);
  return { mensagem, url: link.toString() };
}

export function iniciarPedido(raiz, busca = window.location.search, rascunho = null) {
  const form = raiz.querySelector('#pedido');
  const teste=modoLaboratorio(busca)||modoLaboratorio(window.location.search);
  const conectado=teste&&[busca,window.location.search].some(q=>new URLSearchParams(q).get('teste')==='conectado');
  const statusTeste=raiz.querySelector('#resultado-teste');
  let idTeste=null,enviando=false;
  if(teste){
    raiz.querySelector('#modo-teste-publico').hidden=false;
    raiz.querySelector('#aviso').replaceChildren('O pedido aparece na fila de teste. Nenhum horário será reservado e nada será enviado pelo WhatsApp.');
    raiz.querySelector('#abrir-whatsapp').textContent='Enviar pedido de teste';
    raiz.querySelector('#seletor-profissionais').closest('fieldset').hidden=true;
    if(conectado)statusTeste.querySelector('a').href='/recepcao/conectada/';
    raiz.querySelector('#whatsapp-contato').placeholder='(00) 90000-0051';
    raiz.querySelector('#dica-whatsapp-contato').textContent='Use (00) 90000-0051 para simular o contato.';
  }
  const data = raiz.querySelector('#data');
  const hora = raiz.querySelector('#hora');
  const nomeAtendido = raiz.querySelector('#nome-atendido');
  const paraOutraPessoa = raiz.querySelector('#para-outra-pessoa');
  const dadosContato = raiz.querySelector('#dados-contato');
  const nomeContato = raiz.querySelector('#nome-contato');
  const whatsappContato = raiz.querySelector('#whatsapp-contato');
  const caixaProfissionais = raiz.querySelector('#seletor-profissionais');
  const resumoProfissionais = raiz.querySelector('#resumo-profissionais');
  const fecharProfissionais = raiz.querySelector('#fechar-profissionais');
  const notaPedicure = raiz.querySelector('#nota-pedicure');
  const dicaProfissionais = raiz.querySelector('#dica-profissionais');
  const opcoesProfissionais = [...form.querySelectorAll('input[name="profissional"]')];
  const profissionaisMarcadas = () => opcoesProfissionais.filter((opcao) => opcao.checked).map((opcao) => opcao.value);
  const erro = raiz.querySelector('#erro');
  const seletor = raiz.querySelector('#seletor-servicos');
  const resumo = raiz.querySelector('#resumo-servicos');
  const fechar = raiz.querySelector('#fechar-servicos');
  const erroServicos = raiz.querySelector('#erro-servicos');
  const todasOpcoes=[...form.querySelectorAll('input[name="servico"]')];
  const opcoes=conectado?todasOpcoes.filter(x=>['Podologia','Manicure','Pedicure'].includes(x.value)):todasOpcoes;
  for(const x of todasOpcoes)if(!opcoes.includes(x)){x.closest('label').hidden=true;x.disabled=true;}
  const selecionados = () => opcoes.filter((opcao) => opcao.checked);
  const resumir=(lista,vazio)=>!lista.length?vazio:lista.length<=2?lista.join(' + '):lista.slice(0,2).join(' + ')+' e mais '+(lista.length-2);
  const sincronizarServicos=(ultimaEscolha)=>{
    const corrigidos=new Set(limparServicos(selecionados().map(x=>x.value),ultimaEscolha));
    for(const x of opcoes)x.checked=corrigidos.has(x.value);
  };
  const limitarProfissionais=(ultima)=>{
    if(selecionados().length>=2)return false;
    const marcadas=opcoesProfissionais.filter(x=>x.checked);
    if(marcadas.length<=1)return false;
    for(const x of marcadas)x.checked=x===ultima;
    return !ultima;
  };
  const atualizarResumo = (preferenciaLimpa=false) => {
    resumo.textContent = resumir(selecionados().map(x=>x.value),'Selecionar serviços');
    const profissionais = profissionaisMarcadas();
    dicaProfissionais.textContent=selecionados().length>=2?'Pode indicar mais de uma profissional ou deixar sem preferência.':preferenciaLimpa===true?'Agora há só um serviço. Escolha uma profissional ou deixe sem preferência.':'Para um serviço, escolha só uma profissional ou deixe sem preferência.';
    resumoProfissionais.textContent = resumir(profissionais,'Sem preferência');
    notaPedicure.hidden = !profissionais.includes('Taynane') || !selecionados().some((opcao) => opcao.hasAttribute('data-pedicure'));
  };
  const limparErro = (campo) => { campo.hidden = true; campo.textContent = ''; };
  const atualizarContato = () => {
    const mostrar = paraOutraPessoa.checked;
    dadosContato.hidden = !mostrar;
    nomeContato.disabled = !mostrar;
    nomeContato.required = mostrar;
    if (!mostrar) {
      nomeContato.value = '';
      nomeContato.removeAttribute('aria-invalid');
    }
  };
  atualizarContato();
  paraOutraPessoa.addEventListener('change', atualizarContato);
  for (const campo of [nomeAtendido, nomeContato, whatsappContato]) {
    campo.addEventListener('input', () => {
      campo.removeAttribute('aria-invalid');
      limparErro(erro);
    });
  }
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
  if(rascunho){
    for(const opcao of opcoes)opcao.checked=rascunho.servicos.includes(opcao.value);
    for(const opcao of opcoesProfissionais)opcao.checked=rascunho.profissionais.includes(opcao.value);
    data.value=rascunho.data>=data.min?rascunho.data:'';
    hora.value=rascunho.data&&!data.value?'':rascunho.hora;
  }
  if (!rascunho && escolha === 'maos-e-pes') seletor.open = true;
  sincronizarServicos();
  atualizarResumo(limitarProfissionais());


  form.addEventListener('change', (event) => {
    if(!enviando)idTeste=null;
    const opcao=event.target;
    if(opcao.name==='servico'&&opcao.checked)sincronizarServicos(opcao.value);
    atualizarResumo(limitarProfissionais(opcao.name==='profissional'&&opcao.checked?opcao:null));
    if (selecionados().length) limparErro(erroServicos);
    limparErro(erro);
  });
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    if(enviando)return;
    const servicos = selecionados().map((opcao) => opcao.value);
    if (!servicos.length) {
      seletor.open = true;
      erroServicos.hidden = false;
      erroServicos.textContent = 'Escolha pelo menos um serviço.';
      opcoes[0].focus();
      return;
    }
    if(servicos.length===1&&profissionaisMarcadas().length>1){
      caixaProfissionais.open=true;
      erro.hidden=false;erro.textContent='Para um serviço, indique só uma profissional.';
      (opcoesProfissionais.find(x=>x.checked)||opcoesProfissionais[0]).focus();
      return;
    }
    try {
      const pedido = montarPedido({
        servicos, profissionais: profissionaisMarcadas(), data: data.value, hora: hora.value,
        nomeAtendido: nomeAtendido.value, paraOutraPessoa: paraOutraPessoa.checked, nomeContato: nomeContato.value,
        whatsappContato: whatsappContato.value, teste,
      });
      if(teste){
        idTeste??=crypto.randomUUID();
        if(conectado){
          enviando=true;raiz.querySelector('#abrir-whatsapp').disabled=true;
          const d=pedido.dadosTeste;
          const r=await fetch('/api/tay-hml?op=intake',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({op:idTeste,customer:d.cliente,contactName:d.contato,phone:d.telefone,services:d.servicos,day:d.data,time:d.hora})});
          const j=await r.json().catch(()=>null);
          if(!r.ok||!j?.data?.id)throw Object.assign(new Error(j?.error||'Fila conectada indisponível. Nada foi enviado pelo WhatsApp.'),{campo:'envio'});
        }else guardarPedidoSite({id:idTeste,...pedido.dadosTeste});
        statusTeste.hidden=false;form.hidden=true;
        statusTeste.querySelector('a').focus();
      }else window.location.assign(pedido.url);
    } catch (falha) {
      erro.hidden = false;
      erro.textContent = falha.message;
      const campo = falha.campo === 'nome-atendido' ? nomeAtendido
        : falha.campo === 'nome-contato' ? nomeContato
        : falha.campo === 'whatsapp-contato' ? whatsappContato : null;
      if (campo) campo.setAttribute('aria-invalid', 'true');
      if(falha.campo==='envio')raiz.querySelector('#abrir-whatsapp').disabled=false;
      (campo || (falha.campo==='envio'?raiz.querySelector('#abrir-whatsapp'):(data.value === agoraEmPortoVelho().data && hora.value ? hora : data))).focus();
    }finally{
      enviando=false;raiz.querySelector('#abrir-whatsapp').disabled=false;
    }
  });
  return { atualizarResumo, rascunho:()=>({
    servicos:selecionados().map(x=>x.value),profissionais:profissionaisMarcadas(),data:data.value,hora:hora.value
  }) };
}
