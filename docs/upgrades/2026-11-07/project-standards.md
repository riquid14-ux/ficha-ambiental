# Standards por projeto — implementação de 7 de novembro

## Implementado

A matriz existente foi ligada a uma coluna final **Requisitos consolidados** concreta e compacta: no máximo dois títulos curtos por elemento, em PT/EN do catálogo ativo, clicáveis para abrir o cruzamento e requisito de origem. Não despeja parágrafos legados da base de dados no resumo (por exemplo orientação PT guardada numa sessão EN). O compilado completo fica fechado até ao clique; expandir a linha não abre automaticamente o compilado. Ressalvas, requisitos integrais e fontes originais continuam preservados no detalhe e no export CSV. Não é feita tradução automática de documentos originais.

Foi criado um editor de **informação de referência apenas Admin**, acessível nas Definições do projeto e no detalhe do cruzamento. Carrega o catálogo ou a edição do projeto e permite editar âmbito, cláusula/revisão, requisitos integrais, documentos e fontes HTTPS; também permite adicionar requisitos/fontes e repor o catálogo. Cada idioma é guardado separadamente. A edição substitui apenas essa referência no projeto; o catálogo corporativo e ficheiros de evidência não são alterados.

A seleção existente de linhas, ISO, LEED, standards e cliente foi reutilizada. Foram corrigidas a persistência de ocultação das linhas técnicas (que anteriormente reapareciam ao reler), as guardas de limite de linhas/colunas e os controlos da coluna fixa de cliente. **SIN04 continua Orange; SIN02 continua NSCALE**, sem transferir fontes Orange para SIN02.

A consolidação numérica existente continua intacta: só combina valores estruturados com métrica, unidades equivalentes explicitamente suportadas, âmbito e base de cálculo compatíveis, e origem/aplicabilidade confirmadas. Mantém conflitos, fontes suplantadas e grupos incompatíveis. Não foram inventados limiares nem extraídos números de prosa.

## Persistência e integração

Reutiliza `project_standards_matrices.configJson` e `cellsJson`, já existentes. Os novos metadados opcionais são `referenceDefinitions` (chave de linha/coluna; para LEED inclui certificação e versão) e `hiddenRowIds`. Sem nova dependência, nova tabela ou migração. Não há estado definitivo local: rascunhos React são temporários; persistência continua na BD externa configurada.

Novo procedimento `projectStandards.saveReference` integrado através do router já montado. Reutiliza os acessos existentes, transação, revisão otimista e mecanismo de auditoria existente. Não foram alterados auth, atribuição de permissões nem dados reais. Definições só Admin; os papéis atuais de edição de avaliação permanecem inalterados.

Alterar uma referência invalida a revisão anterior e a confirmação de aplicabilidade dos valores numéricos existentes, sem reescrever os requisitos/evidências registados. As definições LEED verificam a certificação/versão atual; versões antigas continuam separadas. A gravação tem limites de payload e valida URLs pela política existente; não faz pedidos às fontes.

`server/routers.ts` e `client/src/pages/Standards.tsx` **não foram alterados por esta tarefa**. Já montam este router e componente, pelo que não é necessária integração adicional nesses ficheiros.

## Ficheiros próprios

- `server/project-standards-router.ts`
- `server/project-standards-definitions.ts`
- `shared/project-standards-definitions.ts`
- `shared/project-standards-matrix.ts`
- `shared/project-standards-guidance.ts`
- `shared/project-standards-summary.ts`
- `client/src/components/standards/ProjectStandardsMatrix.tsx`
- `client/src/components/standards/ProjectStandardsReferenceEditor.tsx`
- `client/src/components/standards/ProjectStandardsRequirementDetail.tsx`
- `client/src/components/standards/ProjectStandardsConsolidated.tsx`
- `server/project-standards-definitions.test.ts`
- `server/project-standards-definitions-ui.test.ts`

## Testes executados

Regressões focadas: `project-standards-matrix`, `project-standards-client`, `project-standards-constraints`, `project-standards-final-ui`: **116 testes passaram**. Novos testes de router e React/jsdom cobrem Admin-only, persistência por projeto, revisão, preservação de idioma/evidência, conflitos de versão LEED/revisão, URLs inválidas, rollback, ocultação persistida, editor PT/EN, gravação e compacto sem prosa PT no resumo EN.

Comando final: `pnpm exec vitest run server/project-standards-definitions.test.ts server/project-standards-definitions-ui.test.ts server/project-standards-matrix.test.ts server/project-standards-client.test.ts server/project-standards-constraints.test.ts server/project-standards-final-ui.test.ts --reporter=dot`.

Verificação TypeScript focada dos dez ficheiros de implementação: **zero diagnósticos** na versão anterior à compactação final, que só modifica apresentação e é coberta pelos testes finais. `git diff --check` no âmbito próprio passou. Formatação Prettier limitada aos ficheiros próprios.

## Limites e validação do parent

Não usei browser, não fiz build nem suite completa; não publiquei, fiz commit/push, usei credenciais, alterei BD real ou migrações. As provas de persistência/transação usam BD simulada, não integração com BD real.

O parent deve testar browser em SIN02/EN e SIN04/PT, tema claro/escuro e mobile, abertura/fecho de dialogs aninhados nas Definições, gravação/releitura de uma referência Admin e manutenção de leitura nos restantes perfis. O editor preserva o documento original: não edita bytes de ficheiros. Fontes NSCALE originais não disponíveis no catálogo continuam explicitamente por confirmar; não são substituídas por limiares fictícios. Preserva os tokens/estilos existentes e a fonte Figtree herdada.
