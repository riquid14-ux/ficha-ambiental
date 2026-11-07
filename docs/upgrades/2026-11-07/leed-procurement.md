# LEED procurement — implementação de 7 de novembro

**Projeto:** `/home/ubuntu/ficha-ambiental`, base indicada `checkpoint8004dc25`.

## Implementado

A entrada **Procurement · categoria + ficha técnica** está montada no topo do `LeedMaterialWorkbench`, antes da entrada manual já existente. A pessoa seleciona uma categoria da biblioteca (por exemplo, betão estrutural), vê automaticamente as verificações internas e os créditos sugeridos da certificação selecionada e carrega uma ficha PDF privada. Não precisa de introduzir fabricante/modelo nem inventar regras as-built antes da extração. A biblioteca mantém-se declaradamente preparatória: não é material instalado, prova, aprovação nem pontuação.

`resolveLeedProcurement` reutiliza `shared/leed-material-library`, `leed-material-guides` e os JSON já existentes em `leed-guides-source`; associa tópicos das categorias aos títulos dos créditos atuais. Apenas o texto literal dos requisitos da certificação atual é usado como requisito registado. Requisitos ausentes e versões sem cobertura ficam explícitos. A cobertura é conservadora para LEED v4/v4.1 BD+C; não importa critérios v5, O+M, ID+C ou outros sistemas. Os créditos sugeridos não estabelecem elegibilidade; opção, adendas e âmbito continuam com a equipa LEED/revisor.

Após confirmação de destino/envio, a UI encadeia as APIs existentes: criar **um** dossiê `to_verify`, guardar o PDF privado nesse ID e pedir análise do ID do documento guardado. O original, metadados, resultado e eventos continuam no BD/storage externo autorizados. Estado React é apenas transitório. Não foram introduzidos base de dados local, dependências, migrações, seeds, serviços ou nova API global.

Foi acrescentado `materialExtraction`, separado de `epdSnapshot`, para dados literais de **qualquer ficha técnica**: produto/modelo, fabricante, classe, referência e revisão. O servidor exige página real/citação existente no PDF e cada valor extraído tem de ser substring literal da sua própria citação. Não se preenche identidade a partir de exemplos da biblioteca. O schema de resultados antigos aceita o snapshot opcional, enquanto a resposta AI live o exige. Valores numéricos das verificações, mesmo sem limite as-built, não são mostrados como extração válida quando falta valor+unidade na mesma citação.

A UI apresenta os dados e citações separados dos valores declarados. Não aplica nada automaticamente: a pessoa verifica, corrige produto/fabricante se necessário, confirma todos os dados apresentados e guarda através de `updateMaterial` auditado existente. A confirmação altera o contexto, invalida a análise anterior e limpa a decisão técnica anterior; é necessário voltar a comparar antes da decisão humana. A matriz usa identidade literal da ficha quando disponível, mantendo o fallback de leitura de snapshots EPD históricos. Conflitos, lacunas e citações permanecem visíveis. As verificações da biblioteca surgem expandidas em dossiês procurement, separadas do parecer global.

O editor as-built foi deslocado para um bloco **opcional · equipa técnica**. O texto explica que só deve conter exigências reais da obra, com fonte/revisão, e que procurement pode continuar a extração/confirmar identidade sem inventar regras. O percurso manual existente e a submissão/identidade v2 foram preservados.

A ação **Guardar como material utilizado** abre o formulário com estado instalado declarativo. Requer identidade confirmada, pelo menos peso positivo em **kg/t** e/ou área positiva em **m²**, localização/destino as-built, data válida, referência, responsável e confirmação explícita de uso. Ambos os valores podem coexistir em `metadata.usedQuantities`; uma quantidade primária é conservada nos campos antigos para compatibilidade, sem conversão ou multiplicação. O export instalado inclui `usedQuantities`, `usedConfirmed` e categoria. O helper servidor impede a alteração para instalado sem esses dados e impede que atualizações parciais removam a confirmação de um instalado confirmado. Registos legados sem estes novos metadados não são automaticamente reescritos.

Novos componentes usam React import explícito para compatibilidade com testes JSX antigos. Estilos são locais, usam tokens NorthStart claro/escuro, herdam Figtree e têm layout mobile. Rótulos de documentos bilingues dos guias são selecionados em PT/EN, sem mudar fontes/dados da biblioteca.

## Segurança e integração

Não foram alterados `routers.ts`, `schema.ts`, `db.ts`, auth, permissões ou evidências pelo subagent. O gateway usado continua exclusivamente `callApprovedAi`; não foi introduzido fallback nem chamada ao LLM Manus. IA não escreve aprovação, estado técnico ou pontos. A revisão humana auditada/RBAC existente é preservada.

O parent deve aplicar os dois pontos precisos descritos em **`/home/ubuntu/nov07-upgrade/leed-procurement-integration.md`**:

1. Em `createMaterial`, depois do RBAC/project access e leitura dos créditos, usar `buildLeedProcurementCreate(input, certification.leedSystem, credits)` e persistir o resultado. O helper valida/reassocia categoria/créditos no servidor e autoriza identidade incompleta apenas para uma categoria válida pending.
2. Em `uploadMaterialDocument`, depois do acesso ao projeto e antes dos bytes/storage, chamar `assertLeedMaterialUploadContext(material, certification.leedSystem)`: identidade real ou categoria procurement válida de versão coberta em `to_verify`.

`updateMaterial` já usa o helper alterado. `analyseMaterialDocument` não precisa de mudança: mantém a construção/guardas do contexto e limites v2. O subagent forneceu esta integração cedo ao parent, mas não reclama ter editado nem validado a integração global dele.

## Testes executados

Última execução focada:

```sh
pnpm exec vitest run \
  server/leed-material-procurement.test.ts \
  server/leed-material-procurement.ui.test.ts \
  server/leed-material-analysis.test.ts \
  server/leed-material-submission.ui.test.ts \
  server/leed-as-built-backend.test.ts \
  server/leed-as-built-matrix.ui.test.ts \
  server/leed-material-workbench.ui.test.ts \
  --maxWorkers=2 --minWorkers=1
```

**Resultado: 7 ficheiros / 147 testes passaram.** Novos testes: 21 helper/backend + 9 UI = **30 testes novos**. Incluem categoria/certificação, versão excluída, identidade pending-only, dados/citações inventados, gateway mockado único, ausência de fallback/URL externo, confirmação humana não automática, invalidade do contexto após alteração, conflitos de produto, kg/t+área simultâneos, datas/quantidades inválidas, DOCX rejeitado, recuperação Azure inativo e prevenção de segunda criação.

`git diff --check` sobre apenas os ficheiros do âmbito LEED próprios passou. Execuções parciais anteriores também passaram. **Não executei suite completa, build, `pnpm check`, browser, chamadas Azure reais/pagas, storage/BD reais, alterações de credenciais, commit/push ou publicação.** Typecheck/build e browser ficam com o parent. Os erros pontuais de export `procurementDocumentLabel` e assinatura optional `productName` comunicados pelo parent foram corrigidos e os testes posteriores passaram.

## Limitações honestas

- **Azure não validado live:** configuração/deployment, autenticação e compatibilidade Azure do schema/reasoning ficam por confirmar por IT/parent. Nenhuma chamada paga foi feita. Os testes mockam o gateway/tRPC; não demonstram uma resposta real Azure.
- Quando Azure está inativo, o dossiê/PDF guardados são preservados; a UI mostra erro e **Abrir dossiê guardado / continuar manualmente**, sem repetir criação. O mesmo permite recuperar de falha de upload. Cadeia não é uma transação única e um cancelamento/unmount pode deixar dossiê guardado para continuação posterior.
- Apenas PDF pesquisável até 12 MB/150 páginas/60 000 caracteres. **Sem OCR**, DOCX ou interpretação visual de scans. O texto explica que a digitalização precisa de OCR no sistema de origem; não chama OCR inexistente de implementado.
- Requisitos/versionamento não são criados/inventados. Associação por tópicos/títulos é sugestão, não um motor definitivo de elegibilidade. Guias contêm referências históricas v4/v4.1; opção, adendas e requisitos registados atuais prevalecem. Ausência de requisito mantém parecer insuficiente.
- Após confirmar identidade ou utilização, uma análise antiga fica desatualizada por desenho v2. A interface não promove esse resultado a decisão atual. Revisão técnica humana permanece separada de utilização declarada.
- Não foi introduzida proteção idempotente distribuída contra duplicados entre múltiplos separadores/utilizadores, nem recuperação automática de análises queued interrompidas; os guards síncronos atuais protegem o duplo clique neste formulário.
- Biblioteca, ficha técnica e declaração de quantidades não provam instalação por si sós. A pessoa responsável tem de confirmar rastreabilidade/evidência adequada; não é aprovação LEED nem crédito atribuído.

## Ficheiros próprios

Alterados:

- `client/src/components/leed/LeedMaterialWorkbench.tsx`
- `client/src/components/leed/LeedMaterialRecordForm.tsx`
- `client/src/components/leed/LeedMaterialEvidence.tsx`
- `client/src/components/leed/LeedMaterialAnalysisMatrix.tsx`
- `client/src/components/leed/leed-material-analysis-view.ts`
- `shared/leed-material-record.ts`
- `server/leed-material-analysis.ts`

Novos:

- `client/src/components/leed/LeedMaterialProcurement.tsx`
- `client/src/components/leed/LeedMaterialExtractionConfirmation.tsx`
- `client/src/components/leed/leed-material-procurement-text.ts`
- `client/src/components/leed/leed-material-procurement.css`
- `shared/leed-material-procurement.ts`
- `server/leed-material-procurement.test.ts`
- `server/leed-material-procurement.ui.test.ts`

Relatórios: `leed-procurement.md` e `leed-procurement-integration.md` em `/home/ubuntu/nov07-upgrade/`. Ficheiros/diffs de outros agentes não foram removidos nem revertidos.
