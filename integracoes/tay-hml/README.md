# Tay: piloto conectado, isolado da operação
A demonstração local permanece em `/recepcao/`. A versão Google vive em `/recepcao/conectada/` e nunca recorre a dados locais quando a integração cai. A API retorna indisponível até que o ambiente esteja configurado, inclusive se executada como Production na Vercel.

## Topologia
- Vercel Preview: usuário e código aleatório próprio, cookie HttpOnly de uma hora e comunicação assinada com Apps Script. O visitante não recebe a chave do Script.
- Apps Script: revalida a conta ativa e o perfil da aba Usuarios em cada ação. Trocar o código ou desativar a conta invalida a sessão. Recepção/admin operam, profissional lê só sua agenda do painel sem telefone, financeiro lê relatório agregado. Sem autoenvio de mensagens ou acesso aos repasses.
- Calendar: horários da profissional e duração dos serviços cruzados com eventos ocupados. Sheets: fila e trilha de operações compartilhadas. Agenda Google é a referência de ocupação; Sheets contém contatos fictícios, autoria e status. A coluna A guarda JSON por operação, sem fórmulas. Não compartilhar a planilha.
- A janela de reserva é de até 90 dias. Mudança de profissional ainda exige cancelar e criar outro atendimento; horário na mesma profissional pode ser remarcado. Múltiplos serviços de um pedido podem ser confirmados separadamente.
- O lock serializa somente gravações do painel. Edições diretas no Calendar e ações de outros aplicativos não obedecem ao lock. No piloto, as agendas de teste devem ter um só caminho de edição. O painel detecta divergência nos confirmados exibidos, não reconcilia sozinho. Uma operação pendente após falha de escrita bloqueia novas confirmações até conferência do responsável; não apague a trilha nem repita a reserva às cegas.

## Ativação sem tocar na clínica
1. Use uma conta Google exclusiva de teste, sem acesso às agendas reais. Ela autoriza apenas a instalação da ponte; a equipe do painel não usa login Google, Google Groups nem precisa abrir a planilha. Crie um projeto Apps Script nessa conta e adicione `Code.gs`, `Configurar.gs` e `appsscript.json`.
2. Gere a credencial de primeiro acesso com `node scripts/tay-hml-acesso.mjs`. Esse comando dá um código aleatório de 192 bits e um verificador. Guarde o código em local seguro, entregue-o apenas ao titular e não o guarde no Sheets. Não use senha comum. Gere separadamente duas chaves de pelo menos 32 bytes aleatórios (ponte e sessão).
3. Em Propriedades do script, adicione `TAY_HML_BRIDGE_SECRET` (chave da ponte), `TAY_HML_PRIMEIRO_ADMIN` (login como `admin-teste`) e `TAY_HML_PRIMEIRO_VERIFICADOR` (a segunda saída do gerador). Execute `prepararTayHml` pelo editor. Ela cria a planilha privada **TAY HML | Operação**, com `Usuarios` e `Operacoes`, e duas agendas novas de teste. Não compartilhe os recursos da clínica real com a conta.
4. Implante o script como app da Web, executando como a conta isolada, com acesso técnico para o POST da Vercel, conforme a política da conta. A ponte só aceita mensagens assinadas e não expõe dados sem autenticação. Se a política não permitir esse modo de implantação, use uma ponte autenticada em vez de reduzir permissões.
5. Cadastre na Vercel **somente na branch `recepcao-acesso-hml`, ambiente Preview**: `TAY_HML_ENABLED=1`, `TAY_HML_ORIGIN=https://HOST` sem barra final (alias estável dessa branch), `TAY_SESSION_SECRET` (chave de sessão), `TAY_HML_BRIDGE_URL` (HTTPS oficial, sufixo `/exec`) e `TAY_HML_BRIDGE_SECRET` (mesma chave de ponte do script). Gere novo Preview e teste pelo alias. Não copie essas variáveis para Production. Preserve a proteção de Preview existente.
6. Na aba `Usuarios`, somente quem administra o Drive cadastra contas. Cada linha tem Usuário, Perfil (`admin`, `recepcao`, `profissional` ou `financeiro`), Ativo (`SIM` ou `NÃO`), Profissional (ID, só para este perfil) e Verificador (segunda saída do gerador). Para desligar, use `NÃO`. Para trocar o código, substitua o verificador. Não há cadastro público nem código padrão.
7. No painel, use nomes como `Cliente teste Ana` e números como `(00) 90000-1234`. Em duas sessões, teste acesso autorizado e negado, fila compartilhada, conflito, atendimento simultâneo, cancelamento e perda de acesso após desativar. A homologação conectada só pode ser considerada completa depois do teste com o Apps Script real apontando para os recursos fictícios. Não teste no domínio público.


### Busca e propostas
`availability-search` consulta a ocupação em lote em até sete dias. Configuração opcional `services` em cada item de `TAY_HML_PEOPLE` limita os serviços elegíveis; sem atribuição, todos do catálogo de teste são aceitos. A ação `proposal` revalida a opção e salva só uma proposta na fila, sem criar eventos. A confirmação posterior confere horário, duração por serviço e conflito outra vez. A recepção pode copiar a proposta para o WhatsApp; nada é enviado pelo aplicativo.

Em **Agenda → Horários livres**, aparecem só profissionais com faixas livres.
Eventos externos bloqueiam as vagas sem ter seus títulos expostos. Ao tocar
numa faixa livre, a busca limita os resultados àquela profissional e faixa;
a duração do serviço precisa caber. A disponibilidade ainda é conferida ao
confirmar. Use **Atendimentos** para acompanhar a operação do dia.
