# Tay | Recepção em homologação

Abrir /recepcao/ na implantação protegida da branch recepcao-homologacao. Não promover essa branch para produção.

- Registre pedidos do WhatsApp manualmente na fila fictícia. As preferências do pedido não reservam horário. Confirme os serviços em um ou mais horários; o pedido permanece parcial enquanto faltar um serviço.
- Use Agenda do dia para registrar um atendimento direto, remarcar, cancelar ou acompanhar chegada, início, conclusão e não comparecimento. Cancelar libera o horário e mantém o histórico.
- O teste usa clientes e profissionais fictícios e persiste só no navegador. Não há mensagens, integração com Google Agenda ou atribuição de papéis por login Google. Antes de uso pela equipe, validar autenticação e permissões no servidor e testar com agendas Google separadas.

Roteiro: abra Pré-agendamentos, confirme Podologia do primeiro pedido com a profissional A às 10h de amanhã, depois agende Manicure com a profissional B. Veja o estado mudar de parcial para agendado. Em Hoje, use um atendimento fictício para testar chegada, início e conclusão.

## WhatsApp
Nome e WhatsApp são fictícios neste preview. Há previsão local para 24 h e 2 h antes do horário confirmado e um rascunho de atraso para revisar e copiar. Não há envio nem temporizador no navegador.

Para ativar de verdade: usar conta e número autorizados na WhatsApp Business Platform, registrar autorização do cliente, aprovar modelos utilitários, reservar o envio em fila no servidor por atendimento/revisão/antecedência, invalidar ao remarcar ou cancelar, checar o status no envio e registrar sucesso/falha com proteção contra duplicidade. O aviso manual só deve ser enviado após revisão pela recepção. Evitar detalhes de saúde nas mensagens.

O botão WhatsApp nas duas listas oferece ações conforme o status, com texto editável. Abre a conversa em outra aba ou aplicativo, sem enviar. No preview, números fictícios com DDD 00 são bloqueados; para validar a abertura, digite um número próprio autorizado no diálogo de WhatsApp. Esse número alternativo não é salvo.

## Fluxo para testar em cinco minutos

1. Na Agenda do dia, use a semana para navegar. Selecione uma profissional e busque por nome, WhatsApp ou serviço.
2. Abra Novo agendamento, selecione profissional, data futura e duração. Em **Ver horários livres**, toque numa sugestão. As sugestões usam o horário geral de teste da Tay (seg–sex 07h30–18h, sáb 07h30–15h), não a disponibilidade real de cada profissional. A agenda recusa sobreposição ao salvar.
3. Na fila, filtre um pedido e confirme os serviços em horários separados, se necessário.
4. Num atendimento fictício do dia, faça chegada → iniciar → concluir e confira a aba **Serviços realizados**. O CSV leva apenas contagens agregadas por profissional e serviço, sem cliente ou WhatsApp. Não serve como folha de repasses.

Execute os testes de regras com `node --test recepcao/agenda.test.mjs`. Antes de liberar uso real, habilitar login Google com lista de pessoas autorizadas e papéis verificados no servidor; validar leitura e escrita em calendários Google de teste separados, com registro de autoria e proteção contra confirmações simultâneas; só depois ativar relatórios financeiros e automação de avisos. Nenhum dado de cliente deve entrar neste preview.

### Buscar vagas antes de cadastrar
- **Agenda → Encontrar horário:** escolha o dia, serviço(s) e, se quiser, priorize uma profissional ou horário. Se não houver vaga no dia, consulte o próximo dia com resultado dentro da busca de sete dias. Ao escolher, o cadastro recebe a vaga preenchida.
- **Fila → Buscar horários para este pedido:** vêm escolhidos os serviços pendentes e as preferências já anotadas. Até três serviços podem ser sugeridos em sequência com profissionais diferentes, com intervalo de até 30 min entre eles. Também é possível desmarcar serviços para buscá-los separadamente.
- **Guardar proposta** não ocupa a vaga nem envia mensagem. O cartão passa a mostrar a proposta e permite revisá-la no WhatsApp. Após o cliente aceitar, confirme os serviços individualmente; a disponibilidade é validada novamente e o cartão fica Parcial enquanto houver serviços pendentes.
- Nesta demonstração, durações e profissionais são fictícios; os dados só ficam no navegador. A página conectada não usa a demonstração como fallback.

Para testar **atendimentos simultâneos**, registre um pré-agendamento com Manicure e Pedicure separados. Busque os dois juntos. Se duas profissionais diferentes estiverem livres no mesmo horário, o cartão **Atendimentos simultâneos** aparece ao lado das opções em sequência e com uma única profissional. Guarde a proposta e confirme cada serviço separadamente. Podologia e demais serviços não são oferecidos em paralelo neste piloto.
