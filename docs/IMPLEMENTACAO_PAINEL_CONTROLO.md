# Integração — Reporting Control Room

## Entrega

Implementado em `/home/ubuntu/ficha-ambiental`, checkpoint Git **`0cc6189`** (`Add admin reporting control room with scoped deadlines and delivery matrix`). Commit limitado aos 10 ficheiros deste subagente. Não alterei schema, App, main router, navegação, i18n global ou outros módulos. Não usei browser, não executei seed, nem criei registos persistidos de teste.

- `server/reporting-control-router.ts`: factory `createReportingControlRouter({ assertProjectAccess })`; integrar como `reportingControl`.
- `server/reporting-control-data.ts`: consultas scope projeto + mês e paginação.
- `server/reporting-control-helpers.ts`: funções de cálculo e classificação.
- `shared/reporting-control.ts`: contratos, UTC/ISO, resumo e CSV seguro.
- `client/src/pages/ReportingControl.tsx`: default export, AppLayout interno, route `/painel-controle`.
- `client/src/pages/reporting-control.css`: CSS isolado, responsivo, claro/escuro STAND.
- `client/src/lib/reporting-control-text.ts`: textos próprios PT/EN.
- Testes: `server/reporting-control.test.ts`, `server/reporting-control-router.test.ts`, `server/reporting-control-ui.test.ts`.

## Schema confirmado

Importa `reportingRequirements` / tabela `reporting_requirements` exatamente como declarada pelo parent. `projectId` obrigatório, kind weekly_gc/weekly_kpi/monthly_inspection/waste/custom, companyId/ownerId nullable, label, active, dueDay, graceDays, cadence, startAt/endAt UTC millis, expectedCount, createdBy/updatedBy/timestamps.

Mensais usam os contratos reais `monthlyInspectionReports` e `monthlyInspectionRevisions` (projectId/year/month/status/dueAt/finalizedAt/createdAt). Finalização de revisão anterior conta como entrega mesmo após reabertura, separada das aprovações GC.

## Endpoints exatos

Todos são exclusivamente **Admin** (não Dono de Obra), leituras e mutações.

- `workspace({ projectId:number|null, year, month, asOf?:number, projectCursor?:number })`: retorna `ControlWorkspace` (shared). Global Admin exige null explícito. Página máxima 12 projetos; cap 4000 por fonte, excedente falha explicitamente e pede selecionar projeto, sem totais truncados silenciosamente.
- `saveDefaults({ weeklyGcDueDay:1..7, weeklyKpiDueDay:1..7, monthlyDueDay:1..31, graceDays:0..60 })`.
- `saveRequirement({ id?, projectId, kind, companyId:null|id, ownerId:null|id, label, active, dueDay, graceDays, cadence, startAt, endAt:null|number, expectedCount })`.
- `deleteRequirement({ id, projectId })`: arquiva em vez de apagar histórico e desativa evento ligado.
- `saveEvent({ id?, projectId, name, description?, dueAt, ownerId:null|id, active?, status?:pending|reported|confirmed, deliveredAt:null|number })`: cria/edita um evento pontual real em calendar_events.
- `event({ id, projectId })`: lê exclusivamente eventos control-room para editor.

`assertProjectAccess` aceita utilizador autenticado + projectId e devolve Promise unknown. Todos os reads/writes de projeto chamam a função; global workspace só existe após middleware Admin estrito.

Responsáveis ativos: Admin global OU project_users OU empresa afeta ao projeto; PM obrigatoriamente via project_users. Empresas explícitas validadas por project_companies e atividade; GC apenas EE; KPI EEP exige perfil allowKpi ativo. Mudança de tipo e mudança de projeto em edição são proibidas. CRUD auditado. Custom é pontual, uma entrega, e gera calendar entry separado atomicamente. Não se editam eventos de outros módulos.

## Comportamento

Cinco cartões de síntese, mês, até à data, filtros tipo/estado/empresa, matriz por grupos de semanas ISO, lista paginada e links para `/ficha`, `/kpi`, `/relatorio-mensal`, `/residuos`, `/calendario` após definir projeto ativo. KPI mostra últimos valores reais por empresa/projeto no mês, unidades separadas, nunca soma rácios; audit snapshots para valores históricos.

Botão **Configurar prazos** abre padrões da aplicação e regras; editor permite início/fim, empresa, responsável, periodicidade, dia e quantidade esperada. **Novo evento** abre editor de calendário com data, responsável, estado e data real de entrega. Lista de eventos tem **Editar** direto.

**Até à data**: esperadas/entregues excluem períodos futuros; `summary.upcoming` é a quantidade planeada futura, apresentada separadamente no cartão. Matriz mantém todas as semanas; lista exclui futuros por defeito, com checkbox **Incluir períodos futuros**. CSV segue lista filtrada/checkbox, com proteção de formula injection, BOM e datas ISO UTC.

Semanas pertencem ao mês da segunda-feira ISO. project_companies define períodos; semanas sem trabalho não geram obrigações. bufferWeeks é apenas buffer de acesso, nunca período de trabalho esperado. GC submitted/under_review/approved são entregues, aprovação só após reviewedAt. KPI submitted e partial entregues, draft excluído. e-GAR usa createdAt como registo, mostra recolha separada e correctedQuantity prevalece em toneladas; nenhuma frequência/volume esperado inferido sem regra waste explícita, caso contrário **Prazo não definido**.

Prazos operacionais padrão: GC/KPI segunda-feira seguinte, mensal dia 10 próximo mês, UTC inclusivo; tolerância em dias corridos; day31 limitado ao último dia do mês. Configuráveis, claramente não legais/APA. Monthly baseline uma ficha por projeto com módulo ficha ativo desde **2026-11-01**; meses anteriores somente regra explícita ou ficha existente. Defaults só gravados por ação Admin, sem seed.

## Validação final

- `pnpm check`: **passou**, zero erros.
- `pnpm exec vitest run server/reporting-control.test.ts server/reporting-control-router.test.ts server/reporting-control-ui.test.ts`: **47 testes passaram**.
- `node scripts/audit-i18n-literals.mjs --strict`: **zero literais PT fora de t**.
- `pnpm audit:i18n` completo: o primeiro verificador passou, mas `verify-ui-translation-coverage.mjs` falhou a analisar o dicionário global como JSON (`line 3023`, Expected double-quoted property name). Este ficheiro não foi editado por mim; corrigir no âmbito parent se ainda ocorrer.
- Logs finais `/tmp/control-tests-final.log`, `/tmp/control-tsc-final.log`.

## Limitações honestas

Regras/configurações atuais não são reconstrução histórica do cadastro de prazos. Estados GC atuais podem refletir revisão posterior à data selecionada; o painel documenta isso e usa a data de entrega + reviewedAt para separar aprovações. KPI legado sem auditoria só tem datas disponíveis em createdAt/updatedAt; não se inventam valores históricos. Nenhuma comparação artificial com mês anterior sem história.
