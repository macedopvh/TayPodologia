# TAY · validação da agenda de homologação

## Resultado verificado

- **56 testes automatizados** de regras, permissões e integração passaram (`node --test`).
- **Navegador em 390 px e 1440 px:** site institucional → formulário de teste → fila com paciente e responsável separados e DDD preenchido → proposta sem reserva → confirmação sem duplicar → visualização restrita à profissional → bloqueio e aviso de sobreposição → remarcação preservando contato → chegada → início → conclusão → contagem no relatório. O rascunho de atraso deixa de aparecer após o início. Não houve envio pelo WhatsApp.
- **Ponte assinada, Sheets e Calendar simulados:** usuário sem sessão não lê a fila; perfil profissional não acessa dados de outra profissional nem o telefone do responsável; o formulário conectado, exclusivamente fictício, só cria pedidos pendentes; repetir a mesma operação não duplica o pedido; dois operadores confirmando a mesma vaga deixam um único atendimento. Foram cobertos remarcação, cancelamento, indisponibilidade do calendário e atendimento simultâneo.
- **Google Agenda em operação real:** ainda não verificado nesta rodada. O simulador interativo usa o mesmo navegador; ele não representa autenticação Google real ou sincronização entre aparelhos.

## Repetir a jornada visual

Abra `/homologacao/` na prévia e siga as três etapas no mesmo navegador. O painel conectado não usa a demonstração como fonte de dados. Para os testes automatizados do navegador, em um checkout local rode `python -m http.server 9450` na raiz e, com Playwright disponível, `python homologacao/testes/navegador.py`. É possível informar `CHROMIUM` com o caminho do executável e `TAY_TEST_URL` com a URL local.

## Aceite restante: Google real, só com dados fictícios

Ativar a ponte na conta autorizada e separar as agendas de teste. A profissional recebe leitura da agenda de atendimentos e edição apenas da agenda de bloqueios. Ela marca o evento como **Ocupado** na agenda de bloqueios. Repetir com duas identidades: A não abre a agenda de B, não vê a recepção e não edita atendimentos. O bloqueio de A tira a vaga da busca, mas não altera a disponibilidade de B. Se o bloqueio chegar depois da confirmação, a recepção é avisada e o atendimento é mantido.

Sem autorização da conta de teste, não ativar o Google real. Não alterar as 12 agendas de produção, permissões reais ou o site público.
