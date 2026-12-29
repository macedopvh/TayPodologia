# Destaques de avaliações — issue #7

Candidata restrita à revisão. Não contém integração Google, credenciais, novas
avaliações de clientes nem dados simulados nos componentes públicos.

## O que muda
- Layout aprovado em 29/12: três cartões por vez no desktop (1024px+), dois no tablet (700–1023px) e um no celular. A meta é pelo menos cinco avaliações reais quando a fonte autorizada estiver disponível; sem avaliações suficientes, não duplicar nem inventar depoimentos.
- Mantém os dois destaques editoriais existentes e seus textos/autoria intactos.
- Identifica-os como destaques de cinco estrelas, e não como média, amostra
  representativa ou total de avaliações; link para todas as avaliações.
- Reutiliza `iniciarCarrossel` para avançar apenas quando a seção está visível,
  com controles anterior/próximo/pausa, teclado, toque e respeito à opção de
  movimento reduzido. Sem transbordamento horizontal da página.
- Se não houver JavaScript ou APIs do navegador necessárias, mantém os cartões
  no layout anterior; com um cartão ou todos acomodados, sem controles.
- Seletor e construção de cartões em arquivo separado, inativos na página:
  demonstrados com fixtures sintéticas. Sem URL pública de demonstração.

## Fonte automática: pendente de elegibilidade e autorização
A documentação oficial de [accounts.locations.reviews.list](https://developers.google.com/my-business/reference/rest/v4/accounts.locations.reviews/list)
indica acesso a avaliações de local verificado, até 50 por página, ordenação
`updateTime desc`, e escopo OAuth de gestão `business.manage`.
A [documentação de acesso](https://developers.google.com/my-business/content/prereqs)
exige aprovação do projeto. A versão
[Reviews API v1alpha](https://developers.google.com/my-business/content/reviews-api)
também está documentada, mas não foi adotada nesta candidata.

As [políticas Business Profile](https://developers.google.com/my-business/content/policies)
limitam a API a criar, gerir e relatar informações de perfis próprios ou
autorizados. Cache limitado só para desempenho do projeto (temporário, seguro,
até 30 dias, não manipulado/agregado). A leitura dessas políticas não confirmou
autorização para republicar avaliações filtradas em um site comercial público.
**Não ativar** sem confirmação explícita de compatibilidade de uso, aprovação
de projeto próprio e consentimento para o escopo OAuth. Não copiar avaliações
para arquivos do repositório, CMS, armazenamento permanente ou pacote de
build, nem usar scraping. Se a elegibilidade exigir atribuição própria ou
controle adicional, implementar antes de publicar. Nenhuma chamada à API,
rota de servidor ou segredo existem nesta revisão.

O seletor local recebe somente dados já disponibilizados por uma fonte
autorizada e não faz consultas: ordena por atualização, elimina duplicatas,
aceita somente FIVE e limita a cinco. Mantém texto e autoria literais, carimba
a data de atualização; anonimato quando declarado pela fonte; não consome
foto, resposta do estabelecimento nem outros metadados. Para paginação futura,
é obrigatório confirmar que a listagem ordenada foi percorrida até coletar os
cinco destaques elegíveis ou esgotar a fonte (máximo de páginas e falha
controlada precisam de definição). Uma fonte parcial ou desatualizada jamais
será apresentada como se fosse a lista mais recente.

## Verificação
`node tests/avaliacoes-destaques.mjs`: 19 asserções offline,
dados totalmente sintéticos (0, 1, 2, 5, ordenação, duplicidade, nota, data,
autoria e literalidade). Candidata ainda não validada em navegador remoto.

Roteiro de homologação (usar fixture privada/isolada; nunca expor como
depoimento real):
1. Desligado: carregar página; somente os dois destaques existentes, link de
   todas as avaliações e nenhuma chamada à API Google.
2. 0 avaliações da fonte: fallback editorial; 1 avaliação: sem controles;
   2: rolar em mobile, sem controles se ambas couberem em tablet/desktop;
   5: rolar em todos os tamanhos, com 3 colunas em desktop, sem repetição semântica das cópias.
3. 375/390/768/1024/1366 px: sem rolagem lateral da página, textos completos,
   foco visível e arraste/toque, anterior e próximo por teclado.
4. Avanço automático durante visibilidade; suspenso ao perder visibilidade,
   com mouse, foco, toque e botão Pausar; movimento reduzido inicia pausado.
5. Falha da fonte, vazio ou resposta inválida nunca insere fixture pública.
   Manter os dois destaques editoriais sem afirmar que são atuais.
6. Confirmar que não há impacto no agendamento/serviços/navegação da página.

Sem autorização adicional, sem mudança de produção.
