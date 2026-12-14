# Tay: piloto conectado, isolado da operação
A demonstração local permanece em `/recepcao/`. A versão Google vive em `/recepcao/conectada/` e nunca recorre a dados locais quando a integração cai. A API retorna indisponível até que o ambiente esteja configurado, inclusive se executada como Production na Vercel.

## Topologia
- Vercel Preview: usuário e código aleatório próprio, cookie HttpOnly de uma hora e comunicação assinada com Apps Script. O visitante não recebe a chave do Script.
- Apps Script: revalida a conta ativa e o perfil da aba Usuarios em cada ação. Trocar o código ou desativar a conta invalida a sessão. Recepção/admin operam, profissional lê só sua agenda do painel sem telefone, financeiro lê relatório agregado. Sem autoenvio de mensagens ou acesso aos repasses.
- Calendar: horários e duração dos serviços são cruzados com a agenda de atendimentos e uma agenda separada de bloqueios da mesma profissional. O painel recebe somente os intervalos ocupados; não lê nem publica os títulos ou motivos dos bloqueios. O nome do contato, telefone fictício, autoria e status ficam na fila e na trilha do Sheets. A coluna A guarda JSON por operação, sem fórmulas. Não compartilhar a planilha com as profissionais.
- A janela de reserva é de até 90 dias. Mudança de profissional ainda exige cancelar e criar outro atendimento; horário na mesma profissional pode ser remarcado. Múltiplos serviços de um pedido podem ser confirmados separadamente.
- O lock serializa as gravações do painel, não uma alteração direta no Google simultânea à confirmação. Não edite a agenda de atendimentos fora do painel. Se um bloqueio novo se sobrepuser a um atendimento já registrado, o registro permanece e a resposta do dia sinaliza `blockConflict`; a recepção confere com a profissional antes de qualquer remarcação. Se a escrita ficar pendente por falha, novas confirmações ficam bloqueadas até conferência. Não apague a trilha nem repita a reserva às cegas.

## Ativação sem tocar na clínica
1. Use uma conta Google exclusiva de teste, sem acesso às agendas reais. Ela autoriza apenas a instalação da ponte; a equipe do painel não usa login Google, Google Groups nem precisa abrir a planilha. Crie um projeto Apps Script nessa conta e adicione `Code.gs`, `Configurar.gs` e `appsscript.json`.
2. Gere a credencial de primeiro acesso com `node scripts/tay-hml-acesso.mjs`. Esse comando dá um código aleatório de 192 bits e um verificador. Guarde o código em local seguro, entregue-o apenas ao titular e não o guarde no Sheets. Não use senha comum. Gere separadamente duas chaves de pelo menos 32 bytes aleatórios (ponte e sessão).
3. Em Propriedades do script, adicione `TAY_HML_BRIDGE_SECRET` (chave da ponte), `TAY_HML_PRIMEIRO_ADMIN` (login como `admin-teste`) e `TAY_HML_PRIMEIRO_VERIFICADOR` (a segunda saída do gerador). Execute `prepararTayHml` pelo editor. Ela cria a planilha privada **TAY HML | Operação**, com `Usuarios` e `Operacoes`, e quatro agendas de teste: uma de atendimentos e uma de bloqueios para cada uma das duas profissionais fictícias. Em uma configuração fictícia anterior, a mesma rotina reaproveita os IDs de atendimentos e acrescenta os de bloqueios; informe de novo a conta admin já ativa e um verificador inicial para cumprir a validação de configuração, sem alterar o verificador cadastrado. Não compartilhe os recursos da clínica real com a conta.
4. Implante o script como app da Web, executando como a conta isolada, com acesso técnico para o POST da Vercel, conforme a política da conta. A ponte só aceita mensagens assinadas e não expõe dados sem autenticação. Se a política não permitir esse modo de implantação, use uma ponte autenticada em vez de reduzir permissões.
5. Cadastre na Vercel **somente na branch `recepcao-acesso-hml`, ambiente Preview**: `TAY_HML_ENABLED=1`, `TAY_HML_ORIGIN=https://HOST` sem barra final (alias estável dessa branch), `TAY_SESSION_SECRET` (chave de sessão), `TAY_HML_BRIDGE_URL` (HTTPS oficial, sufixo `/exec`) e `TAY_HML_BRIDGE_SECRET` (mesma chave de ponte do script). Gere novo Preview e teste pelo alias. Não copie essas variáveis para Production. Preserve a proteção de Preview existente.
6. Na aba `Usuarios`, somente quem administra o Drive cadastra contas. Cada linha tem Usuário, Perfil (`admin`, `recepcao`, `profissional` ou `financeiro`), Ativo (`SIM` ou `NÃO`), Profissional (ID, só para este perfil) e Verificador (segunda saída do gerador). Para desligar, use `NÃO`. Para trocar o código, substitua o verificador. Não há cadastro público nem código padrão.
7. No painel, use nomes como `Cliente teste Ana` e números como `(00) 90000-1234`. Em duas sessões, teste acesso autorizado e negado, fila compartilhada, conflito, atendimento simultâneo, cancelamento e perda de acesso após desativar. A homologação conectada só pode ser considerada completa depois do teste com o Apps Script real apontando para os recursos fictícios. Não teste no domínio público.


### O que a profissional faz no Google Agenda, sem acesso ao admin

- Na **TAY HML | Profissional teste A**, a conta de teste A recebe **Ver detalhes do evento**, sem permissão de edição. O título é neutro: **Atendimento TAY | Teste**, sem paciente, procedimento, telefone ou conta da recepção. A conta B não recebe esse calendário. Faça o equivalente para B. Se o caso pedir menos informações, use a permissão de ver somente disponibilidade.
- Em **TAY HML | Bloqueios | Profissional teste A**, só a conta de teste A recebe **Fazer alterações e ver detalhes do evento**, sem permissão para gerenciar compartilhamento. A conta B não recebe esse calendário. A profissional vê os dois calendários junto ao pessoal, mas o painel não lê a agenda pessoal.
- Para bloquear: criar um evento **Indisponível**, marcar **Ocupado**, escolher a agenda de **Bloqueios** e salvar. Não escrever motivo particular, adicionar convidados ou marcar **Disponível** se o objetivo for bloquear. Editar ou excluir o evento nessa agenda muda a disponibilidade na próxima leitura, desde que a vaga não esteja ocupada por um atendimento. A profissional não cancela nem remarca atendimentos pelo Google.
- [Permissões oficiais do Google Agenda](https://support.google.com/calendar/answer/37082?hl=pt-BR). Antes de dar acesso real, verifique permissões e grupos herdados nos calendários existentes, além dos detalhes que seus eventos antigos exibem. Não altere agendas reais durante a homologação.
- No teste conectado, a dona dos recursos define esse compartilhamento manualmente com duas contas de teste autorizadas. Entre em A, confirme que vê o próprio atendimento sem acesso a B, à planilha ou ao admin, e que não consegue editar o atendimento. Crie um bloqueio em A: o painel deve excluir a faixa da busca de A, não da de B. Repita com evento marcado **Disponível** (não deve bloquear) e com um bloqueio criado após uma proposta (confirmar deve recusar). Se o bloqueio for feito depois de confirmar, o alerta deve preservar o atendimento original. Revogue o acesso de teste e verifique novamente. Esses passos no Google real são necessários mesmo após a suíte com simulações passar.

### Atualizar o catálogo fictício
Se o piloto conectado já foi inicializado, atualize `Configurar.gs` e `Code.gs` no editor.
Execute `atualizarCatalogoTayHml` uma vez e reedite o deployment Web App existente
para uma nova versão. A rotina exige a mesma planilha marcada e agendas de teste
de A e B; preserva IDs, horários, acessos e operações. Apenas muda o catálogo e os
vínculos fictícios. O formulário e a recepção oferecem os mesmos 11 serviços.
Manicure e Pedicure são selecionados em separado; o fluxo simultâneo permanece.
As durações e habilitações para a operação real devem ser validadas pela TAY.

### Busca e propostas
`availability-search` consulta a ocupação em lote em até sete dias. Configuração opcional `services` em cada item de `TAY_HML_PEOPLE` limita os serviços elegíveis; sem atribuição, todos do catálogo de teste são aceitos. A ação `proposal` revalida a opção e salva só uma proposta na fila, sem criar eventos. A confirmação posterior confere horário, duração por serviço e conflito outra vez. A recepção pode copiar a proposta para o WhatsApp; nada é enviado pelo aplicativo.

Em **Agenda → Horários livres**, aparecem só profissionais com faixas livres.
Eventos externos ocupados bloqueiam vagas sem expor seus títulos. Ao tocar
numa faixa livre, a busca limita os resultados àquela profissional e faixa;
a duração do serviço precisa caber. A disponibilidade ainda é conferida ao
confirmar. Use **Atendimentos** para acompanhar a operação do dia.

### Pedido do site na fila conectada (somente homologação fictícia)

Para testar o envio direto do site sem WhatsApp depois de ativar a ponte, configure
`TAY_HML_SITE_INTAKE=1` nas propriedades do Apps Script e também no Preview da
branch `recepcao-acesso-hml` na Vercel. Não habilite em Production. Reimplante a
ponte e a prévia após a configuração. A entrada exige mesma origem, assinatura da
ponte, limite de pedidos e dados fictícios (Cliente teste, Contato teste, DDD 00).
A mesma operação não duplica o pedido e essa entrada não executa ações do painel.

Use `/pre-agendamento/?teste=conectado` e confirme o item em `/recepcao/conectada/`.
O pedido entra como pendente, sem escrever em agenda; somente uma confirmação de
recepção pode reservar o horário. Enquanto a ponte estiver desligada, use
`/homologacao/` para testar o mesmo fluxo no navegador, sem conectar contas reais.

### Equipe do site
Na tela **Gestão da TAY** (`/gestao/`), acesse o módulo **Equipe** (`/gestao/equipe/`). Só o perfil admin tem acesso; o menu interno de Agenda não inclui conteúdo do site. Cadastre um
nome fictício, escolha serviços do catálogo, acrescente opcionalmente o arroba
profissional e marque **Exibir no site de homologação** para publicar na prévia
(`/?teste=conectado#equipe`). Perfis não modificam agendas nem regras de
disponibilidade. Sem foto, o card usa as iniciais em uma moldura 4:3.
Desmarque a opção para voltar a rascunho. Não inclua dados reais, parceiros,
credenciais ou dados operacionais.

O primeiro cadastro cria a aba privada **Equipe do site** na planilha marcada
de teste, usando a autorização de Sheets já existente. A versão da ponte deve
incluir o novo `Code.gs`; o manifesto e os escopos não mudam. O endpoint de
leitura entrega apenas nome, serviços e Instagram dos perfis publicados no
Preview; não o ID da planilha, nem os rascunhos ou campos de auditoria.

### Fotos de Equipe
A ponte de homologação com fotos usa o serviço avançado Drive v3, `drive.file`
e conexão HTTPS apenas com a API do próprio Google para ler a mídia aprovada.
Mantenha a versão anterior do Web App ativa durante a revisão das permissões.
No editor, depois que a conta da TAY revisar a autorização, execute
`ativarFotosEquipeTayHml` para criar (ou verificar) a pasta privada, marcada,
de homologação. Não reutilize uma pasta pública e não troque a conta ou as
configurações da agenda. Depois implante a ponte na mesma implantação de teste.
O campo de foto só aparece no painel depois de configurar a pasta.

O painel corta e converte JPG/PNG/WebP para JPEG 720×540, até 210 KB, descartando
os metadados do arquivo original. A aba de equipe registra apenas o ID privado
da foto; o site recebe uma URL própria válida apenas para a revisão publicada.
Fotos removidas ou substituídas deixam de ser servidas e permanecem privadas
no Drive. As iniciais continuam disponíveis se não houver foto ou ela falhar.


### Mídias do site em homologação

- Execute `ativarMidiasSiteTayHml` na conta de homologação. A função cria três pastas privadas identificadas no Drive; a permissão `drive.file` não dá acesso ao restante do Drive. Reexecutar confere as pastas existentes. As agendas ficam intactas.
- Equipe, Parceiros e Blog têm seus próprios formulários. A planilha guarda conteúdo e uma referência privada. As imagens JPG de até 210 KB são geradas pelo formulário, com recorte e sem metadados da câmera. Não publique pastas ou arquivos do Drive.
- O site de homologação só serve imagens de itens publicados no domínio autorizado. Voltar a rascunho, ocultar ou trocar a foto invalida a URL anterior. A imagem anterior permanece privada para recuperação; não é mostrada no site.
- Blog: capa e imagem editorial opcionais, descrições obrigatórias na publicação quando presentes. A API pública entrega apenas título/resumo e capa na listagem; detalhes do conteúdo só para artigo publicado.
- Parceiros: número com DDD próprio e independente da recepção. O catálogo do site e a agenda são separados. Atualização de perfis não cria disponibilidade nem mexe nas agendas.

## Blog público e layout
- A vitrine da home mostra até cinco artigos publicados. O arquivo em `/blog/` mostra dez por página, e os artigos incluem outras leituras quando disponíveis.
- O cabeçalho e o rodapé têm a home como fonte. Se algum deles mudar, rode `node scripts/sincronizar-layout-blog.mjs`. Para apenas conferir: `node scripts/sincronizar-layout-blog.mjs --check`.
- Testes editoriais locais: `node --test integracoes/tay-hml/test.mjs blog/catalogo.test.mjs`. O teste de navegador `homologacao/testes/blog-publico.py` usa dados fictícios, sem gravar na base.

## Pedidos do site oficial

- A rota escrita `POST /api/tay-hml?op=site-request` é exclusiva do domínio oficial, com chave `TAY_PUBLIC_REQUESTS_ENABLED=1` na Vercel e no Apps Script. Não habilita o modo de teste e não guarda nomes ou telefones no cache público da Vercel.
- A ponte grava na mesma aba operacional usada por Gestão → Pedidos de agendamento, sob lock, sem consultar nem alterar Google Agenda. A mesma referência e os mesmos dados não geram outra linha. A recepção confirma no fluxo existente e a fila exibe pendente, parcial ou agendado conforme os serviços confirmados.
- Antes de ativar: conferir o código vivo do Apps Script, aplicar apenas a mudança isolada em uma cópia de teste, validar formulário → fila → confirmação com dados fictícios, conferir catálogo, status e regressões; aprovar a virada separadamente. Desligar a chave bloqueia novas gravações sem excluir registros. O cliente ainda pode continuar manualmente pelo WhatsApp se o registro não for confirmado.
