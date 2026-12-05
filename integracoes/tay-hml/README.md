# Tay: piloto conectado, isolado da operação
A demonstração local permanece em `/recepcao/`. A versão Google vive em `/recepcao/conectada/` e nunca recorre a dados locais quando a integração cai. A API retorna indisponível até que o ambiente esteja configurado, inclusive se executada como Production na Vercel.

## Topologia
- Vercel Preview: OAuth Google (código com PKCE e state, e-mail verificado), cookie HttpOnly temporário, proxy para Apps Script assinado. O visitante não recebe a chave do Script.
- Apps Script: revalida perfil por e-mail a cada ação. Recepção/admin operam, profissional lê só sua agenda do painel sem telefone, financeiro lê relatório agregado. Sem autoenvio de mensagens ou acesso aos repasses.
- Calendar: horários da profissional e duração dos serviços cruzados com eventos ocupados. Sheets: fila e trilha de operações compartilhadas. Agenda Google é a referência de ocupação; Sheets contém contatos fictícios, autoria e status. A coluna A guarda JSON por operação, sem fórmulas. Não compartilhar a planilha.
- A janela de reserva é de até 90 dias. Mudança de profissional ainda exige cancelar e criar outro atendimento; horário na mesma profissional pode ser remarcado. Múltiplos serviços de um pedido podem ser confirmados separadamente.
- O lock serializa somente gravações do painel. Edições diretas no Calendar e ações de outros aplicativos não obedecem ao lock. No piloto, as agendas de teste devem ter um só caminho de edição. O painel detecta divergência nos confirmados exibidos, não reconcilia sozinho. Uma operação pendente após falha de escrita bloqueia novas confirmações até conferência do responsável; não apague a trilha nem repita a reserva às cegas.

## Ativação sem tocar na clínica
1. Usar conta de implantação isolada, **sem acesso às agendas reais**, com duas agendas novas, nomes iniciados por `TAY HML | `, fuso America/Porto_Velho e planilha nova `TAY HML | Operação`. Criar aba `Operacoes` com `tay-hml-v1` em A1. Não compartilhar esses recursos com as profissionais reais para o primeiro ensaio.
2. Criar projeto Apps Script **isolado**, usar Code.gs/appsscript.json, implantar como web app executando como a conta isolada. O endpoint precisa aceitar o POST do servidor (deployment como “Qualquer pessoa” quando permitido pela política da conta); não expõe UI ou dados anonimamente, e rejeita todos os pedidos sem HMAC. Se a organização não permite isso, não contornar a restrição: usar uma ponte autenticada alternativa.
3. Propriedades do Script: `TAY_HML_MODE=synthetic`, `TAY_HML_BRIDGE_SECRET` (aleatório >=32 caracteres), `TAY_HML_SHEET` (ID da planilha), `TAY_HML_PEOPLE` (exemplo abaixo), `TAY_HML_PROFILES` (e-mails de teste e papel) e `TAY_HML_SERVICES` (duração em minutos). Não colocar IDs reais ou chaves no repositório.
4. Criar OAuth Google para login em modo de teste no projeto apropriado. Cadastrar contas de teste e o redirect URI **exato**: `https://HOST/api/tay-hml?op=callback` (HOST é o URL estável do preview de recepção). Escopos do navegador só `openid email`.
5. Variáveis Vercel **somente no Preview da branch de recepção**: `TAY_HML_ENABLED=1`, `TAY_HML_ORIGIN=https://HOST` sem barra final, `TAY_GOOGLE_CLIENT_ID`, `TAY_GOOGLE_CLIENT_SECRET`, `TAY_SESSION_SECRET` (aleatório >=32, diferente da chave da ponte), `TAY_HML_BRIDGE_URL` (URL /exec oficial) e `TAY_HML_BRIDGE_SECRET`. Fazer preview novo após configurar. A proteção Vercel da prévia também precisa permitir as contas do piloto; manter a lista Google do aplicativo independentemente dessa proteção.
6. Usar contatos como `Cliente teste Ana` e `(00) 90000-1234`, ambos validados no servidor. Conferir uma conta sem acesso, uma de recepção e duas profissionais; confirmar isolamento entre profissionais, gravação, disputa de horário, cancelamento, remarcação e fila compartilhada em duas sessões. Simular queda e conferir que o painel não dá confirmação. Antes de levar à operação: testar no Google com as contas efetivas, validar tratamento de dados/consentimentos, auditar permissões e definir reconciliação do Calendar. Repasses e lembretes automatizados são uma etapa separada.

Exemplos de configuração (somente fictícios):

```json
{"a":{"name":"Profissional teste A","calendar":"ID_AGENDA_TESTE_A","hours":{"1":[["07:30","12:00"],["13:00","18:00"]],"6":[["07:30","15:00"]]}},"b":{"name":"Profissional teste B","calendar":"ID_AGENDA_TESTE_B","hours":{"1":[["09:00","16:00"]]}}}
```

```json
{"recepcao-teste@example.com":{"role":"recepcao"},"prof-teste@example.com":{"role":"profissional","person":"a"},"financeiro-teste@example.com":{"role":"financeiro"}}
```

```json
{"Podologia":45,"Manicure":30,"Pedicure":45}
```

### Busca e propostas
`availability-search` consulta a ocupação em lote em até sete dias. Configuração opcional `services` em cada item de `TAY_HML_PEOPLE` limita os serviços elegíveis; sem atribuição, todos do catálogo de teste são aceitos. A ação `proposal` revalida a opção e salva só uma proposta na fila, sem criar eventos. A confirmação posterior confere horário, duração por serviço e conflito outra vez. A recepção pode copiar a proposta para o WhatsApp; nada é enviado pelo aplicativo.
