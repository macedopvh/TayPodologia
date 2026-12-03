# Tay | Recepção em homologação

Protótipo de agenda para validar a operação da recepção. Abrir /recepcao/ na implantação protegida da branch recepcao-homologacao. Não promover esta branch para produção. Não usar dados de clientes reais.

- Agenda por dia (Porto Velho), profissional e situação.
- Registrar o atendimento após confirmação com o cliente. Escolher um cliente fictício, uma profissional, um ou mais serviços, a data, o início e a duração. Para profissionais diferentes, registrar um horário para cada.
- Remarcar e cancelar; o horário cancelado é liberado e a linha fica no histórico.
- Alterações persistem somente no navegador. Sem convites, mensagens, sincronização, finanças ou edição do Google Agenda.
- O acesso ao preview é pela proteção do Vercel, não é o login por papel de negócio. Antes de um piloto operacional, implementar login Google e autorização no servidor, usar agendas isoladas de teste, validar regras de disponibilidade e concorrência, registrar autor e alterações e só depois discutir dados reais.

Roteiro: em amanhã, tente agendar a profissional A às 09:15 (conflito com o exemplo 09:00–10:00). Registre a partir de 10:00 ou selecione outra profissional; remarque e cancele. Confira Cancelados e tente reutilizar o horário.
