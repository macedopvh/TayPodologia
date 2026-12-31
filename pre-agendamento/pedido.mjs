import { modoLaboratorio, pacienteFicticio, contatoFicticio, telefoneFicticio, guardarPedidoSite } from '../homologacao/dados.mjs';
import { retorno, avisoRecesso, agoraEmPortoVelho, erroDataHorario, mascararWhatsApp } from './validacao.mjs';
import { registrarPedidoPublico, referenciaPedido } from './pedido-publico.mjs';
import { instalarConsultaHorarios } from './consulta.mjs';
export { agoraEmPortoVelho };
const RECEPCAO = '5569999993889';

export function limparServicos(servicos){
  // Rascunhos anteriores podem conter a opção antiga; preserve ambos os serviços.
  return [...new Set(servicos.flatMap(s=>s==='Manicure e pedicure'?['Manicure','Pedicure']:[s]))];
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
  const recusar = () => { throw Object.assign(new Error('Informe o DDD de dois dígitos e o número completo do WhatsApp.'), { campo: 'whatsapp-contato' }); };
  if (!/^(?:\+55[\s.-]*)?[\d(). -]+$/.test(entrada)) recusar();
  let local = entrada.replace(/\D/g, '');
  if (entrada.startsWith('+55') || (local.startsWith('55') && local.length > 11)) local = local.slice(2);
  if (!/^[1-9]\d(?:9\d{8}|[2-5]\d{7})$/.test(local)) recusar();
  return '(' + local.slice(0, 2) + ') ' + local.slice(2, -4) + '-' + local.slice(-4);
}

export function montarPedido({ servicos, profissionais = [], data = '', hora = '', nomeAtendido = '', paraOutraPessoa = false, nomeContato = '', whatsappContato = '', formatoPreferido = '', origem = '', teste = false, agora = agoraEmPortoVelho() }) {
  servicos=limparServicos(servicos);
  if (!servicos.length) throw new Error('Escolha pelo menos um serviço.');
  profissionais=[...new Set(profissionais.filter(Boolean))];
  if(servicos.length===1&&profissionais.length>1)throw new Error('Para um serviço, indique só uma profissional.');
  const erroHorario=erroDataHorario(data,hora,agora);
  if(erroHorario)throw Object.assign(new Error(erroHorario.mensagem),{campo:erroHorario.campo});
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
  const dataBR = data.split('-').reverse().join('/');
  const mensagem = [
    'Olá! Gostaria de pedir um pré-agendamento na Tay Podologia e Estética.',
    ...(origem === 'cartao-virtual' ? ['Origem: cartão virtual da Tay.'] : []),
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
    'Horário de preferência (Porto Velho): ' + hora,
    ...(formatoPreferido==='simultaneo'&&servicos.length===2&&servicos.includes('Manicure')&&servicos.includes('Pedicure')
      ? ['Preferência: fazer Manicure e Pedicure ao mesmo tempo, se possível.']
      : formatoPreferido==='sequencia'&&servicos.length>1?['Preferência: fazer os serviços em sequência, se possível.']:[]),
    '',
    'Podem conferir a disponibilidade? Sei que este pedido não reserva horário. Aguardo a confirmação da recepção.',
  ].join('\n');
  const link = new URL('https://wa.me/' + RECEPCAO);
  link.searchParams.set('text', mensagem);
  return { mensagem, url: link.toString(), dadosPublicos:{customer:paciente,contactName:contato,phone:whatsapp.replace(/\D/g,''),services:servicos,day:data,time:hora} };
}

export function modoPreAgendamento(busca, local, modoPublico) {
  const oficial = ['taypodologia.com.br', 'www.taypodologia.com.br'].includes(local.hostname);
  const parametros = [busca, local.search];
  // Preview nunca envia mensagens reais ou consulta a agenda compartilhada.
  // O laboratório conectado continua disponível apenas nos testes locais.
  const previa = !oficial && /\.vercel\.app$/i.test(local.hostname);
  const teste = previa || !oficial && parametros.some(q => modoLaboratorio(q, local));
  const conectado = !previa && teste && parametros.some(q => new URLSearchParams(q).get('teste') === 'conectado');
  return { teste, conectado, consultarAgenda: !oficial && !teste && modoPublico !== 'whatsapp' };
}

export function iniciarPedido(raiz, busca = window.location.search, rascunho = null) {
  const form = raiz.querySelector('#pedido');
  const { teste, conectado, consultarAgenda } = modoPreAgendamento(busca, window.location, form.dataset.modoPublico);
  let statusTeste=null;
  let idTeste=null,enviando=false,idPublico=null,chavePublica=null;
  if(teste){
    // Somente um endereço/parametro explicitamente de laboratório monta as
    // mensagens e a fila fictícia. O HTML público nunca contém esses textos.
    const nota=document.createElement('p');
    nota.id='modo-teste-publico';nota.className='confirmacao';
    const rotulo=document.createElement('strong');rotulo.textContent='Homologação.';
    nota.append(rotulo,document.createTextNode(' Use Cliente teste Miguel, Contato teste Ana e (00) 90000-0051. Nenhuma mensagem será enviada.'));
    form.prepend(nota);
    statusTeste=document.createElement('section');
    statusTeste.id='resultado-teste';statusTeste.className='confirmacao';statusTeste.hidden=true;
    const resultado=document.createElement('p');resultado.setAttribute('role','status');
    const confirmado=document.createElement('strong');confirmado.textContent='Pedido recebido na fila de teste.';
    resultado.append(confirmado,document.createTextNode(' Nenhum horário foi reservado.'));
    const acesso=document.createElement('p');const fila=document.createElement('a');
    fila.href='/recepcao/?teste=1#pedidos';fila.textContent='Abrir a fila na recepção';acesso.append(fila);
    statusTeste.append(resultado,acesso);form.after(statusTeste);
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
  const opcoes=[...form.querySelectorAll('input[name="servico"]')];
  const selecionados = () => opcoes.filter((opcao) => opcao.checked);
  const resumir=(lista,vazio)=>!lista.length?vazio:lista.length<=2?lista.join(' + '):lista.slice(0,2).join(' + ')+' e mais '+(lista.length-2);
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
  whatsappContato.addEventListener('input',()=>{
    const valor=whatsappContato.value, pos=whatsappContato.selectionStart;
    const formatado=mascararWhatsApp(valor);
    if(valor===formatado)return;
    whatsappContato.value=formatado;
    if(pos===null||pos===valor.length)return;
    const digitos=v=>v.replace(/\D/g,'').length;
    const alvo=Math.max(0,digitos(valor.slice(0,pos))-(digitos(valor)-digitos(formatado)));
    let i=0;
    while(i<formatado.length&&digitos(formatado.slice(0,i))<alvo)i++;
    whatsappContato.setSelectionRange(i,i);
  });
  for (const campo of [data, hora, nomeAtendido, nomeContato, whatsappContato]) {
    campo.addEventListener('input', () => {
      campo.removeAttribute('aria-invalid');
      limparErro(erro);
    });
  }
  const hoje = agoraEmPortoVelho().data;
  data.min = hoje < retorno ? retorno : hoje;
  if (hoje < retorno) {
    const dica = raiz.querySelector('#dica-horario');
    const aviso = document.createElement('strong');
    aviso.textContent = avisoRecesso;
    aviso.style.cssText = 'display:block;color:#540114;background:#f5f4f0;border-left:3px solid #e5bc76;padding:10px;margin-bottom:8px';
    dica.prepend(aviso);
    if (hoje === '2026-12-30') {
      const alternar = document.createElement('button');
      alternar.type = 'button';
      const ajustar = (hojeApenas) => {
        data.min = hojeApenas ? hoje : retorno;
        data.max = hojeApenas ? hoje : '';
        data.value = hojeApenas ? hoje : '';
        alternar.textContent = hojeApenas ? 'Escolher data em janeiro' : 'Solicitar para hoje, 30/12';
      };
      ajustar(rascunho?.data === hoje);
      alternar.addEventListener('click', () => {
        ajustar(data.min !== hoje);
        hora.value = '';
        data.dispatchEvent(new Event('change', { bubbles: true }));
      });
      aviso.after(alternar);
    }
  }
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
    const restaurados=limparServicos(rascunho.servicos);
    for(const opcao of opcoes)opcao.checked=restaurados.includes(opcao.value);
    for(const opcao of opcoesProfissionais)opcao.checked=rascunho.profissionais.includes(opcao.value);
    data.value=rascunho.data>=data.min && (!data.max || rascunho.data<=data.max)?rascunho.data:'';
    hora.value=rascunho.data&&!data.value?'':rascunho.hora;
  }
  if (!rascunho && escolha === 'maos-e-pes') seletor.open = true;
  atualizarResumo(limitarProfissionais());
  const consulta = consultarAgenda?instalarConsultaHorarios({
    raiz, data, hora, servicos:()=>selecionados().map(o=>o.value),
    formatoInicial:rascunho?.formatoPreferido
  }):null;


  form.addEventListener('change', (event) => {
    if(!enviando)idTeste=null;
    const opcao=event.target;
    if(opcao.name==='servico')consulta?.atualizar(true);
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
        whatsappContato: whatsappContato.value, formatoPreferido:consulta?.formato(),
        origem: parametros.get('origem'), teste,
      });
      if(teste){
        idTeste??=crypto.randomUUID();
        if(conectado){
          enviando=true;raiz.querySelector('#abrir-whatsapp').disabled=true;
          const d=pedido.dadosTeste;
          const r=await fetch('/api/tay-hml?op=intake',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({op:idTeste,customer:d.cliente,thirdParty:paraOutraPessoa.checked,contactName:d.contato,phone:d.telefone,services:d.servicos,day:d.data,time:d.hora})});
          const j=await r.json().catch(()=>null);
          if(!r.ok||!j?.data?.id)throw Object.assign(new Error(j?.error||'Fila conectada indisponível. Nada foi enviado pelo WhatsApp.'),{campo:j?.field||'envio'});
        }else guardarPedidoSite({id:idTeste,...pedido.dadosTeste});
        statusTeste.hidden=false;form.hidden=true;
        statusTeste.querySelector('a').focus();
      }else if(window.location.hostname==='www.taypodologia.com.br'){
        const chave=JSON.stringify(pedido.dadosPublicos);
        if(chavePublica!==chave){idPublico=crypto.randomUUID();chavePublica=chave;}
        enviando=true;
        const enviar=raiz.querySelector('#abrir-whatsapp');
        enviar.disabled=true;
        const url=new URL(pedido.url);
        url.searchParams.set('text',pedido.mensagem+'\nReferência do pedido: '+referenciaPedido(idPublico));
        try{
          await registrarPedidoPublico({...pedido.dadosPublicos,op:idPublico});
        }catch{
          // Não diga que falhou de vez: o servidor pode ter gravado antes de cair a conexão.
          const mensagem=document.createElement('span');
          mensagem.textContent='Não deu para confirmar o registro no painel. Você pode tentar novamente ou ';
          const continuar=document.createElement('a');
          continuar.href=url.toString();continuar.textContent='continuar pelo WhatsApp';
          erro.replaceChildren(mensagem,continuar,document.createTextNode('. Nenhum horário foi reservado.'));
          erro.hidden=false;
          continuar.focus();
          return;
        }
        window.location.assign(url.toString());
      }else window.location.assign(pedido.url);
    } catch (falha) {
      erro.hidden = false;
      erro.textContent = falha.message;
      const campos={data,hora,'nome-atendido':nomeAtendido,'nome-contato':nomeContato,'whatsapp-contato':whatsappContato};
      const campo=Object.hasOwn(campos,falha.campo)?campos[falha.campo]:null;
      if (campo) campo.setAttribute('aria-invalid', 'true');
      const enviar=raiz.querySelector('#abrir-whatsapp');
      enviar.disabled=false;
      (campo||enviar).focus();
    }finally{
      enviando=false;raiz.querySelector('#abrir-whatsapp').disabled=false;
    }
  });
  return { atualizarResumo, encerrar:()=>consulta?.encerrar(), rascunho:()=>({
    servicos:selecionados().map(x=>x.value),profissionais:profissionaisMarcadas(),data:data.value,hora:hora.value,formatoPreferido:consulta?.formato()
  }) };
}
