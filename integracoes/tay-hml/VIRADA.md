# TAY: virada do mesmo ambiente
- Manter o projeto Vercel, a planilha, as pastas do Drive e a URL da implantação do Apps Script. Nenhuma cópia de cadastros é necessária. Reaproveitar os mesmos IDs, sem salvar chaves ou usuários de operação no repositório.
- O endereço interno continua protegido. Os acessos reais de Gestão têm as mesmas telas e permissões. A agenda só usa os calendários autorizados na planilha privada; os novos atendimentos e pedidos ficam em uma aba operacional separada da simulação. Eventos preexistentes ficam como ocupação, sem expor seus títulos ou pacientes. Os eventos criados pelo painel não incluem telefone nem nome do paciente no Google Agenda.
- A consulta real é dos intervalos sem eventos dentro do horário publicado da clínica. Não representa validação da jornada individual ou dos serviços. Antes de habilitar a gravação, recuperar/confirmar jornadas, pausas, serviços, durações e o vínculo exato de cada profissional com a agenda. Nunca usar os padrões fictícios ou migrar registros de teste.
- Para o lançamento, configurar TAY_OFFICIAL_SITE_ENABLED=1 apenas no ambiente Production do mesmo projeto, vincular a mesma ponte e configurar chave de sessão de produção independente. Antes disso, implantar nesta mesma ponte a versão de Apps Script com escopo official. O host aceito em Production é sempre www.taypodologia.com.br, com a raiz redirecionando para www. As sessões de simulação e o coletor de pedidos fictícios não funcionam nesse host.
- Montar a versão de lançamento sem associar o domínio público. Conferir Equipe, Coworking, Blog, imagens e pré-agendamento no endereço interno e validar as regras de domínio/operação em teste; não fazer promoção automática nem mudar a sede publicada. Mudar o domínio oficial apenas com autorização explícita de lançamento e registrar a versão anterior para rollback.

## Operação da agenda
- A gestão informa a duração e confere a jornada e o serviço com a profissional antes de confirmar. A pesquisa e a confirmação conferem os conflitos no Google Agenda; não usam jornadas individuais ou durações da simulação.
- Pedidos registrados pela gestão não reservam horário. Relatórios contam somente serviços concluídos no painel. Histórico de calendário, preços e repasses não são importados.
- A entrada pública de simulação continua separada. A implantação não deve ser promovida ao domínio oficial nessa etapa.

## Busca por serviço na agenda real
- Gestão → Agenda → Horários e serviços: configure a jornada e as durações de cada profissional, uma vez. Dias e serviços em branco não entram na busca. Os vínculos usam a lista autorizada de agendas. Não há valores de teste ou importação automática.
- Gestão → Agenda → Buscar por serviço: mostra as profissionais aptas e as vagas do dia dentro da jornada, confrontadas com os eventos atuais do Google Agenda. A confirmação consulta a agenda novamente e rejeita uma regra alterada. Agendamento manual e Pedidos continuam disponíveis.

## Agendamentos com mais de um serviço
- Na busca, pode-se escolher a profissional por serviço; a escolha é obrigatória ao confirmar a vaga. A gestão confirma as etapas juntas: em sequência ou, na combinação já aprovada de Manicure e Pedicure, simultaneamente com profissionais distintas.
- No manual, cada serviço tem profissional, início e duração, ou a gestão pode escolher uma profissional para todos. Não há reservas parciais intencionais: conflitos são validados antes de gravar; falhas durante a gravação deixam registro de conciliação.
