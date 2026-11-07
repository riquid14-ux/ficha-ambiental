# Standards corporativos — implementação de 7 de novembro

**Estado:** implementado no shared sandbox, pronto para validação browser e integração final pelo parent. Projeto: `/home/ubuntu/ficha-ambiental`, base indicada `checkpoint8004dc25`. Não publiquei, não fiz commit/push, não executei build nem suite completa, não usei browser, não alterei dados reais nem credenciais.

## Implementação

A entrada ISO em **Todos os projetos** foi refeita em três cartões de resumo e três divisórias: **Standards possíveis**, **Standards recomendados** e **Standards em preparação**, com PT europeu/EN, pesquisa comum, estados vazios explícitos, contagens, ações por norma e navegação entre as divisórias. Foram reutilizados o layout NorthStart, os tokens existentes de tema e tipografia Figtree e estilos responsivos para claro/escuro e mobile, sem dependências novas.

A Administração pode **Recomendar / Retirar recomendação** através de botão explícito, com `aria-pressed`, bloqueio de duplo clique, indicação de gravação, erro recuperável e mensagem diferenciada se a persistência tiver sucesso mas o refresh falhar. A escrita usa `standards.saveRecommendation` no router já registado e a `planProcedure` administrativa existente. Admin/Dono de Obra continuam com os mesmos papéis de leitura corporativa; nenhum papel/auth existente foi redefinido.

A recomendação é persistida separadamente do plano, por norma, na tabela externa `app_settings`, usando a chave reservada `standards:corporate:recommendation:<standardId>`. A leitura é limitada às normas canónicas, exclui metadados malformados e nunca inventa recomendações. Não existe estado definitivo em memória, localStorage ou ficheiros locais, nem escrita de plano/avaliação/evidência ao recomendar. Não foi criada migração.

Cada alteração de recomendação grava um evento `standards_recommendation_saved` em `audit_log`, com ator, entidade e snapshots corporativos before/after. A escrita do evento usa **a mesma transação `tx`** da recomendação, depois do read-back de confirmação. Uma falha de auditoria reverte a recomendação. O helper genérico de auditoria não foi reutilizado porque obtém outra ligação à BD. Os snapshots não incluem documento, fonte ou conteúdo de avaliação.

Uma norma passa automaticamente para **preparação** quando existe **plano corporativo guardado + início válido**, seja `plannedStartAt` à meia-noite UTC entre 2000 e 2100, seja o início efetivo `startedAt` já registado pelo servidor em modo `now`. A mera recomendação, seleção, marcação obrigatória ou meta anual/exata sem início **não** a promove. O início pode ser futuro: isso representa preparação planeada e a timeline mantém a indicação honesta “Por iniciar”. Datas passadas não confirmam auditoria ou conclusão.

A preparação prevalece na divisão visual, mas não apaga a recomendação independente: se o início/plano for retirado, a norma volta à divisão recomendada ou possível conforme a recomendação persistida. O editor `StandardsPlan` e os marcos/timeline `StandardsPreparationTimeline` existentes são reutilizados sem alterações. A timeline principal `StandardsRoadmap` e os contadores/fila de fecho corporativos usam o mesmo critério de início + plano, incluindo normas sem o antigo flag `selected` e excluindo recomendações/rascunhos sem início. A configuração do roadmap abre diretamente o editor já existente.

Cláusulas, catálogo, fontes, evidências, cálculo conservador de prontidão e estados humanos confirmados permanecem inalterados. A rota de projeto individual continua a montar exclusivamente a matriz existente e não consulta o workspace corporativo.

## Ficheiros deste agente

- `client/src/pages/Standards.tsx`: integração do catálogo novo, remoção da entrada antiga e contadores corporativos alinhados.
- `client/src/components/standards/CorporateStandardsCatalog.tsx`: cartões/divisórias, ações administrativas, pesquisa e feedback de gravação.
- `client/src/components/standards/standards-corporate-model.ts`: classificação derivada e vocabulário PT/EN.
- `client/src/components/standards/standards-corporate.css`: estilos responsivos com tokens existentes.
- `client/src/components/standards/StandardsRoadmap.tsx`: inclusão automática de planos com início.
- `server/standards-corporate-types.ts`: extensão corporativa do contrato de workspace sem editar os tipos partilhados existentes.
- `server/standards-corporate-data.ts`: persistência/read-back/auditoria transacional das recomendações.
- `server/standards-router.ts`: retorno de recomendações e mutation dedicada.
- `server/standards-corporate-data.test.ts`, `server/standards-corporate-model.test.ts`, `server/standards-corporate-ui-nov7.test.ts`: testes novos.
- `server/standards-corporate-entry-nov6.test.ts`, `server/standards-preparation-ui.test.ts`, `server/standards-simple-ui.test.ts`: adaptação das expectativas antigas às três divisórias e fixtures com início.
- `server/standards-workflow-ui.test.ts`: mocks corporativos completos para a mutation nova e contexto da matriz separado.
- `server/standards-ui.test.ts`: cartão possível sem prontidão confirmada; a prontidão permanece no detalhe da norma.

**Não alterei** `client/src/pages/Standard.tsx`, ficheiros `project-standards`, `server/routers.ts`, schema/migrations, permissões/auth, cláusulas/fontes/evidências, ficheiros de outros agentes ou configuração global de marca/tema.

## Testes executados

| Lote focado | Resultado final |
|---|---|
| `standards-corporate-data.test.ts`, `standards-corporate-model.test.ts`, `standards-corporate-ui-nov7.test.ts` | 43/43 aprovados |
| As três novas suites + `standards-corporate-entry-nov6`, `standards-preparation-ui`, `standards-simple-ui`, `standards-roadmap-ui` | **92/92 aprovados** em 7 ficheiros |
| `standards-plan.test.ts`, `standards-preparation-plan.test.ts`, `standards-router.test.ts` | **182/182 aprovados** em 3 ficheiros |
| `standards-workflow-ui.test.ts` | **17/17 aprovados** |
| `standards-ui.test.ts -t 'shows editable corporate cards'` | **2/2 aprovados**, restantes 18 explicitamente não executados neste rerun |
| Transpilation TypeScript focada dos 7 ficheiros de produção alterados/criados | 0 diagnósticos sintáticos |
| `git diff --check` limitado a todos os ficheiros tracked deste agente | aprovado |

Total de casos distintos dos lotes principais finais: **293 aprovados**. Os testes novos verificam persistência true/false e read-back, independência entre normas, não alteração de outras settings, validação estrita/canónica, corpo sem override de projeto/âmbito, comportamento Admin-only no router existente, ausência de carga confidencial para PM/RAA, BD/âmbito indisponível, rollback de gravação não confirmada e de falha de auditoria, estados vazios, PT/EN, filtro, duplo clique, erro/refetch, abrir sem gravar, gravar início sem seleção e inclusão automática nas duas timelines.

Logs de trabalho no diretório do relatório: `standards-corporate-final-focused.log`, `standards-corporate-regression.log`, `standards-corporate-legacy.log`, `standards-corporate-legacy-cards.log`.

### Falhas/limitações registadas com honestidade

Um lote opcional de regressões UI legadas mais amplo (`standards-ui`, `standards-workflow-ui`, `standards-reference-separation`, `standards-preparation-ui`) registou inicialmente 17 falhas. As 9 de workflow foram resolvidas com fixtures corretas e passaram no rerun de 17 casos. As 2 expectativas corporativas de cards também passaram no rerun seletivo. Permanecem no último log amplo **4 falhas de fixtures de projeto individual em `standards-ui.test.ts`** por ausência de mock `trpc.projectStandards.workspace`, e **2 falhas de navegação/permissão LEED em `standards-reference-separation.test.ts`**. Não modifiquei os componentes por projeto nem a navegação LEED para as mascarar; o parent pode integrá-las com o trabalho do agente exclusivo project-standards. Não atribuo causalidade a alterações de outro agente: apenas reporto o erro observado no sandbox partilhado.

Não executei typecheck completo. O watcher existente apresentou diagnósticos de outros módulos durante o trabalho (waste/Gamma/SIN01); a transpilation focada não substitui typecheck completo. Não foram testadas persistência real na BD, auditoria real, reload de browser, aspeto visual mobile/claro/escuro nem build de produção por este agente.

## Integração pelo parent

O parent **confirmou** que protegeu o prefixo reservado em `appSettings.get/update/delete/uploadImage` para todos os utilizadores, inclusive Admin, e o filtra em `getAll`; Admin deve usar exclusivamente o router dedicado validado. Essa alteração pertence ao parent e não está na lista de ficheiros deste agente. É indispensável mantê-la para não haver bypass da mutation auditada/Admin-only pelo CRUD genérico de configurações.

Nenhum registo adicional de router nem migração é necessário: `standards.saveRecommendation` está no factory já montado. Falta o parent validar em browser uma ação reversível de recomendação + reload/restauro, gravar/restaurar um início/plano de teste controlado, confirmar o evento auditado e verificar os três cartões em PT/EN, claro/escuro e mobile. Depois deve executar typecheck/build e os testes de integração completos que autorizou para si próprio. Sem publicação por este agente.
