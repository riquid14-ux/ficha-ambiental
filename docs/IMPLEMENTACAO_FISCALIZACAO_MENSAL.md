# Fiscalização mensal PAAO — integração STAND

Implementado em `/home/ubuntu/ficha-ambiental`, sem alterar o fluxo semanal ou medidas DCAPE. A confirmação posterior do utilizador foi aplicada: usar as mesmas medidas GC. A criação da primeira ficha executa cópia automática/idempotente do catálogo semanal para catálogo mensal persistente independente. Número, descrição, secção e ligação `linkedWeeklyMeasureId` são preservados; nenhuma avaliação é inferida da GC.

## Integração principal

```ts
import { createMonthlyInspectionRouter } from './monthly-inspection-router';
monthlyInspection: createMonthlyInspectionRouter({
  assertProjectAccess,
  assertProjectModuleAccess,
  logFileUpload, // opcional, reutiliza helper existente
})
```

Página: `client/src/pages/MonthlyInspection.tsx`, default export. Usa `AppLayout`, `useProject`, `useLanguage`, tRPC provider existente e CSS exclusivo. O tipo isolado `MonthlyInspectionRootRouter` evita dependência do registo no main router; pode ser substituído por `trpc.monthlyInspection` quando desejado. Nenhuma alteração do main router, App, navegação ou storage-authorization foi feita por este agente.

Parent informou que registou API/navegação e gerou/aplicou migração única 0078. Este agente não gerou nem aplicou migrações, não inseriu dados de teste e não usou browser/checkpoint/gitcommit.

## Contrato coordenado

- `monthlyInspection.list({projectId,year?})`: array de reports com `id,projectId,year,month,status,revision,conclusion,ownerId,dueAt,createdBy,updatedBy,finalizedBy,createdAt,updatedAt,finalizedAt` e `summary: {total,evaluated,C,NC,NA,pendente}`. **Summary é objeto, não string.** DO/PM recebem apenas finalized.
- `workspace({reportId})`: `{report,items,catalogue,evidence,candidates,canEdit}`. Finalized lê snapshot da revisão atual. DO/PM não recebem candidates nem catálogo administrativo.
- `compile({projectId,startMonth:'YYYY-MM',endMonth:'YYYY-MM',reportIds?:number[]})`: `{project:{id,code,name},period:{startMonth,endMonth},months:[{id,year,month,revision,finalizedAt,conclusion}],missingMonths:string[],measures:[{id,number,description,sectionName,monthly:[{reportId,year,month,status,comment,number,description,sectionName}],evidence:[{fileKey,url,caption,sourceReportId,year,month,mimeType,filename,sourceStatus}]}]}`. IDs de medida são `catalogId`. Textos mensais separados, inclusive alterações do texto entre versões. Compila **somente reports atualmente finalized**, carregando sua revisão real imutável, não transforma antigos PDFs/fichas.

## Outras APIs

Todas autenticadas, IDs positivos. Qualquer escrita de ficha inclui `{reportId,expectedRevision}`.

- `catalogue({projectId})`: RAA/Admin, sem writes na query.
- `ensureCatalogue({projectId})`: RAA/Admin; cópia inicial somente se catálogo vazio.
- `create({projectId,year,month})`: RAA/Admin, autoensure, uma ficha projeto/ano/mês; devolve existente se já criada.
- `save({reportId,expectedRevision,items:[{itemId,status:'C'|'NC'|'NA'|'pendente',comment}],conclusion?,ownerId?,dueAt?})`: owner validado como RAA/Admin com acesso ao mesmo projeto. IDs dos itens validados no report.
- `finalize({reportId,expectedRevision})`: todos itens avaliados e comentário trim>=2 caracteres. **NC não impede finalização.** Lock de report + snapshot insert + update de estado na mesma transação.
- `reopen({reportId,expectedRevision})`: RAA/Admin, finalized -> draft, revision+1; snapshots anteriores intocados.
- `syncCatalogue({reportId,expectedRevision})`: adiciona explicitamente novas medidas ativas ao draft; preserva itens/textos existentes.
- `uploadPhoto({reportId,expectedRevision,itemId,filename,mimeType:'image/jpeg'|'image/png',base64,caption?})`: até 5 MiB, assinatura/dimensões/size/base64 e `sanitizeFile`, `logFileUpload`. Namespace `monthly-inspection/<projectId>/<reportId>/<randomUUID>-<safe-name>`. Nome de apresentação original saneado. DB somente metadata.
- `selectGcPhoto({reportId,expectedRevision,itemId,sourceEvidenceId,caption?})`: nenhum URL/fileKey aceito. Join servidor evidence→response→submission→measure weekly→section weekly. A source pertence ao projeto/submission e ao catálogo GC canónico desse projeto. Guarda IDs, semana ISO e estado **na seleção**. Duplica referência, não o ficheiro GC.
- `updatePhoto({reportId,expectedRevision,evidenceId,caption})`; `removePhoto({reportId,expectedRevision,evidenceId})`: ownership pelo report/item; remove somente referência da revisão editável, nunca snapshot.
- `catalogueSave({projectId,catalogId?,number,description,sectionName,active?,orderIndex?,linkedWeeklyMeasureId?})`: exclusivamente Admin. Mapping validado semanal/projeto. Não altera texto snapshot já criado.
- `importWeeklyCatalogue({projectId,confirmed:true})`: exclusivamente Admin, cópia incremental independente, sem overwrites; confirmação UI.
- `revisions({reportId})`: `[{revision,finalizedBy,finalizedAt}]`.
- `revision({reportId,revision})`: snapshot `{formatVersion:1,report,items,evidence}`.
- `exportWord({reportId,language?:'pt'|'en',revision?})`: `{base64,filename,mimeType,warnings}`. Draft exportado por RAA/Admin fica marcado RASCUNHO; DO/PM só finalized.
- `exportCompilation({projectId,startMonth,endMonth,reportIds?,language?})`: mesmo retorno Word; períodos até 120 meses validados. UI começa em seis meses civis incluindo atual, selecionável.

## Permissões e segurança

Somente RAA/Admin editam; DO/PM só finalized; EE, EEP, RAP, observador e user bloqueados. Cada operação verifica acesso ao projeto e módulo `ficha`; SIN01 e projetos sem ficha bloqueados mesmo para admin. Seletor UI filtra SIN01/projetos sem ficha.

Catálogo GC usa o mesmo helper canónico do router semanal atual (`getProjectMeasures(projectId,'weekly')`). Fallback legado somente se vazio: medidas e secções **ambas projectId NULL**, `catalogueScope weekly`, nunca catálogo de outro projeto. Não importar DCAPE. Mapeamentos permitem ligação independente, sem alterar o ciclo semanal.

Convenção ISO 8601: atribuir a fotografia ao mês/ano da **segunda-feira UTC da semana ISO**, incluindo fronteiras ano/mês. Não interpretar `weekStartDate` legado formatado. Fontes apenas `submitted`, `under_review`, `approved`, e `deletedAt IS NULL`; nunca draft/rejected/deleted. Aprovação GC não determina avaliação da fiscalização.

Storage autorização já integrado pelo parent: precisa reconhecer referências atuais e refs exatas em `monthly_inspection_revisions.snapshotJson`, manter RBAC/projeto/ficha/SIN01, inclusive fotos retiradas em nova revisão. Não permitir namespace inteiro. URLs na API recomputadas com `storageGet`; export usa `storageGet` + `storageGetSignedUrl` original, sem URLs fornecidos por cliente, sem ficheiros definitivos locais.

## Limites Word

Fotografias agrupadas por fileKey único, legendas/referências mensais preservadas; galeria de duas colunas, não uma página por medida/foto. Até 120 originais embebidos; excedentes em inventário com aviso explícito. Cada download é sequencial, streaming até 5 MiB, timeout 20 s. Orçamento total de imagens 60 MiB e DOCX 64 MiB; exceder falha com `PAYLOAD_TOO_LARGE` e mensagem para reduzir seleção (não salta imagens silenciosamente). Original indisponível gera aviso e posição textual explícita. Missing months figuram no Word.

## Tabelas e campos exatos

Todos tempos neste módulo: bigint UTC epoch milliseconds. Cinco tabelas append no schema, com índices únicos indicados.

1. `monthly_inspection_catalog` / export `monthlyInspectionCatalog`: `id,projectId,number,description,sectionName,linkedWeeklyMeasureId,active,orderIndex,createdBy,updatedBy,createdAt,updatedAt`. Unique `(projectId,linkedWeeklyMeasureId)` para imports idempotentes; mapping nullable.
2. `monthly_inspection_reports` / `monthlyInspectionReports`: `id,projectId,year,month,status ('draft'|'finalized'),revision,conclusion,ownerId,dueAt,createdBy,updatedBy,finalizedBy,createdAt,updatedAt,finalizedAt`. Unique `(projectId,year,month)`. `revision` inicia em 1. Não existe campo dueDate separado: contrato coordenado é **dueAt**.
3. `monthly_inspection_items` / `monthlyInspectionItems`: `id,reportId,catalogId,numberSnapshot,descriptionSnapshot,sectionNameSnapshot,orderIndexSnapshot,status ('C'|'NC'|'NA'|'pendente'),comment,updatedBy,updatedAt`. Unique `(reportId,catalogId)`.
4. `monthly_inspection_evidence` / `monthlyInspectionEvidence`: `id,itemId,fileKey,url,filename,mimeType,fileSize,caption,sourceEvidenceId,sourceSubmissionId,sourceResponseId,sourceMeasureId,sourceStatus,sourceWeekYear,sourceWeekNumber,createdBy,createdAt`. Unique `(itemId,sourceEvidenceId)`; fileKey indexed. Source fields nullable for own photos.
5. `monthly_inspection_revisions` / `monthlyInspectionRevisions`: `id,reportId,revision,snapshotJson,finalizedBy,finalizedAt`. Unique `(reportId,revision)`. Snapshot mediumtext JSON, formato v1, report/items/evidence, append-only; nenhuma API update/delete de snapshots.

## Validação

`pnpm exec vitest run server/monthly-inspection.test.ts`: **24 testes passaram**, incluindo RBAC/IDOR, ISO year boundaries, NC factual, snapshots, missing months, contrato copy-before-create, UUIDs de mesmo filename, content spoofing/5 MiB e orçamento Word. Nenhum teste escreve dados reais. TypeScript (`tsc --noEmit --incremental false`) sem erros nos ficheiros próprios; última execução terminou sem output (projeto passou nessa altura). Browser fica com parent.
