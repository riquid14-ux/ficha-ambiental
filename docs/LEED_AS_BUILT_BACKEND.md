# Backend de revisão as-built LEED

## Âmbito

A alteração está limitada a `server/leed-material-analysis.ts`, aos trechos LEED de `server/routers.ts` e `server/db.ts`, e aos novos `server/leed-as-built-backend.test.ts` e este documento. Não altera schemas de base de dados, migrações, contratos partilhados nem UI. Mantém o modelo existente `gpt-6.1-sol`, previamente verificado no catálogo do projeto, com `reasoning.effort: medium`.

A análise documental é apoio à decisão humana. Não aprova materiais automaticamente, não certifica créditos, não inventa limiares LEED e não calcula pontuação, inventário ou conversões de unidades.

## Checklist e extração documental

`buildLeedExpectedChecks(credits, guides, language, material?)` mantém a assinatura original de três argumentos; o quarto argumento é opcional. A ordem é: requisitos registados dos créditos ligados, requisitos as-built registados nos metadados e guias preparatórios.

| Origem | Identificador | Tipo | Limite numérico |
| --- | --- | --- | --- |
| Requisito de crédito ligado | `credit:<id>:<chunk>` | `registered_requirement` | Não inferido do texto |
| Metadados as-built | `asbuilt:<id>` | `as_built_requirement` | Apenas o `min`, `max` ou `equal` explicitamente registado |
| Guia | Identificador atual do guia/check | `preparatory_guidance` | Nunca cria um limiar |

Um check as-built mantém `creditId: null` e o texto literal `requirement` registado pelo utilizador, independentemente do idioma da análise. Cada check criado pelo builder inclui `source` e `revision`. O campo `limit` opcional contém o requisito as-built numérico completo. Requisitos documentais não têm limite. Nos guias, a fonte primária é indicada por check; a bibliografia completa é enviada uma só vez por guia ao modelo, evitando a repetição de URLs extensas.

O schema live `leedDocumentAnalysisLiveSchema` é separado do schema legado/persistido. Na chamada estruturada estrita, todos os campos são obrigatórios e cada check exige `extractedValue` e `extractedUnit`, ambos anuláveis. `source`, `comparison` e `context` não são pedidos ao modelo: são propriedade do servidor. O schema persistido aceita os campos de extração opcionais para continuar a ler resultados legados e mocks mínimos existentes.

O validador exige a versão correta, exatamente um check por item esperado, a mesma ordem e os identificadores, créditos e requisitos literais esperados. Cada citação deve existir literalmente no texto extraído da página indicada; uma frase presente noutra página não satisfaz esta validação. Uma resposta truncada, sobredimensionada ou malformada não é aceite. As referências legacy de `findings` são reconstruídas a partir destas citações validadas.

### Comparação numérica autoritativa

Para checks com `limit`, o servidor ignora a classificação e a aritmética propostas pela IA:

1. `extractedValue` e `extractedUnit` devem estar presentes.
2. `numericValueHasCitation` exige o valor e a unidade na **mesma citação literal**, previamente validada na página correspondente.
3. O check deve ter associado explicitamente a característica ao âmbito do requisito (`supports` ou `does_not_support`). Um check inicialmente `insufficient` ou `not_applicable` fica `insufficient`, mesmo com um número que passe o limite, e pede confirmação das condições de ensaio/aplicação.
4. `compareAsBuiltValue` compara com o requisito registado, sem conversões. Só admite a normalização ortográfica já prevista no contrato partilhado. Quando o âmbito foi associado, o resultado matemático do servidor substitui qualquer cálculo proposto pela IA.

Unidade incompatível, valor ausente, citações separadas, valor não verificável ou âmbito incerto resultam em `insufficient`. Por exemplo, uma citação de 35 MPa aos 7 dias não prova um requisito de 30 MPa aos 28 dias quando a análise assinala essa ambiguidade. Valores zero e negativos são preservados. O servidor escreve `source` com a revisão, `comparison` com o valor extraído e o limite, e substitui `rationale` numérica pela comparação autoritativa. A apreciação global é reconstruída a partir dos requisitos registados de crédito/as-built; guias favoráveis não constituem suporte de conformidade.

## Contexto e persistência

O router acrescenta `context: materialAnalysisContext(material, version, credits)` **depois** da validação da análise. Também o acrescenta quando o analisador é substituído por mocks de teste. A versão retornada pelo analisador, quando presente, não pode divergir da versão da certificação.

O contexto identifica a versão LEED, o material/produto e metadados, e os requisitos atuais dos créditos ligados. Análises sem contexto ou com contexto diferente por produto, versão, revisão/metadados ou requisitos não podem ser reutilizadas para conformidade. A comparação usa os créditos atuais da certificação, não apenas `requirementsSnapshot` antigo.

O JSON final, já com contexto, é limitado a **60 000 bytes UTF-8** antes da persistência. O helper DB repete o limite defensivamente para proteger o campo MySQL `TEXT`. Se a análise/contexto exceder o limite, é registada uma tentativa falhada, preservando o JSON anterior, o ficheiro e o histórico. Os snapshots completos ficam nos eventos existentes, em `MEDIUMTEXT`; o audit log humano guarda um resumo limitado, sem duplicar todos os documentos/contextos.

## Contrato de `leed.reviewMaterial`

Além dos campos existentes `materialId`, `technicalStatus` e `conclusion` (15–10 000 caracteres), aceita:

| Campo | Contrato |
| --- | --- |
| `documentIds` | Array de IDs positivos, até 80, sem duplicados; opcional com default `[]` |
| `evidenceReference` | Texto opcional, trim, até 1000 caracteres |
| `confirmed` | Boolean opcional |

Para `technicalStatus: "conform"`, são obrigatórios:

- `confirmed === true` e referência de evidência não vazia;
- produto/modelo e fabricante preenchidos, sem placeholders explícitos, e `metadata.identityConfirmed === true`;
- quando `recordStatus === "installed"`: `location`, `installationReference`, `installationResponsible` e `installationDate` nos metadados válidos;
- pelo menos um documento selecionado deste material, com `analysisStatus === "completed"`, análise estruturalmente válida e contexto atual;
- pelo menos um requisito registado de crédito ou as-built; apenas guias genéricos não bastam;
- todos os requisitos registados as-built e de créditos ligados presentes, com os mesmos IDs, crédito e texto literal, em cada análise selecionada, sem checks duplicados;
- todos os créditos ligados pertencentes à certificação atual.

O humano pode contrariar resultados desfavoráveis ou insuficientes da IA com a conclusão documentada, referência e confirmação explícita. A API **não exige voto favorável da IA**. A justificação fica auditada; o servidor não tenta julgar semanticamente se ela resolve o conflito técnico.

IDs de documentos de outro material são rejeitados, incluindo se forem enviados com uma decisão não conforme. Para `non_conform`, `evidence_pending` e `not_applicable`, os novos campos continuam opcionais, mantendo a compatibilidade da revisão humana anterior. A validação de contexto completo é condição de conformidade, não um bloqueio à rejeição humana.

Só `admin`, `dono_obra` e `pm` podem executar estas operações. Mantêm-se as verificações de projeto e módulo `documentacao`. EE, EEP, observador/roles de leitura e utilizadores sem acesso ao projeto/módulo são rejeitados antes de realizar a análise ou guardar a revisão.

## Concorrência e histórico

`updateLeedMaterial` aceita callbacks compatíveis com o contrato anterior. Para eventos `human_reviewed`, oferece adicionalmente um snapshot transacional `{ version, credits, documents }`, lido sob locks:

1. certificação;
2. material;
3. créditos da certificação;
4. documentos do material.

O callback do router compara o material bloqueado com a leitura inicial completa, revalida a versão e os requisitos atuais e, para conformidade, compara também o conjunto de documentos/análises com a leitura inicial. Assim, uma alteração concorrente de produto, requisito, versão, upload ou reanálise rejeita a revisão com `CONFLICT`, mesmo quando o estado humano ou o timestamp de material não mudou. A evidência é novamente validada dentro da transação antes da escrita. Mocks antigos que chamam o callback apenas com o material continuam suportados; o DB real fornece sempre o snapshot bloqueado para revisão humana.

Um upload novo coloca o material em `under_review`, invalida a decisão vigente e regista `previousDecisionInvalidated: true`. A conclusão humana anterior pode continuar visível, mas não equivale a aprovação atual; é preservada integralmente em `before` no evento. Alterações de identidade/requisitos através de atualização de material continuam a repor `evidence_pending` e a preservar a conclusão antiga no histórico. Análises IA nunca sobrescrevem a conclusão ou o estado técnico humano.

Eventos são append-only no contrato da aplicação. Revisões, uploads e análises preservam os snapshots anteriores; falhas na inserção do evento revertem a escrita na mesma transação. Não foi acrescentado qualquer endpoint de eliminação de histórico.

## PDF e limitações

Mantêm-se os limites existentes: PDF até 12 MB, até 150 páginas e texto até 60 000 caracteres. Só é lido o ficheiro guardado e autorizado; não são seguidos links do fornecedor. O PDF deve ser pesquisável. **OCR não é executado**; digitalizações sem texto são recusadas com indicação para realizar OCR no sistema de origem e carregar novamente um PDF pesquisável.

Os testes usam PDFs/LLM/DB simulados e não validam documentos de um fornecedor real. Não houve browser, chamada live de análise, build, suite completa, commit/push, checkpoint ou deploy nesta implementação.

## Validação executada

```bash
pnpm exec vitest run \
  server/leed-as-built-backend.test.ts \
  server/leed-material-analysis.test.ts \
  server/leed-material-backend.test.ts \
  server/leed-material-transactions.test.ts
pnpm check
```

Resultado: **4 ficheiros, 94 testes aprovados**, incluindo 58 novos casos as-built; `pnpm check` aprovado. Os casos cobrem esquema live estrito/legado, fontes/revisões, limites `min/max/equal`, zero/negativos, unidades/citação conjunta/página correta, evidência com condições/âmbito incertos que nunca é promovida numericamente, confirmação e rastreabilidade, ausência de requisitos registados, análises antigas ou inválidas, documentos alheios, autorização, decisão humana contrária à IA, races, rollback transacional, limite final com contexto e preservação do histórico.
