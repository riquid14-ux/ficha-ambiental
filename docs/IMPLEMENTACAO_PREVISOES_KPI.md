# Integração KPI forecast — coordenador

Ficheiros próprios: `shared/kpi-forecast.ts`, `server/kpi-forecast-{data,router}.ts`, `server/kpi-forecast*.test.ts`, `client/src/pages/KpiForecast.{tsx,css}`, `client/src/lib/kpi-forecast-text.ts`.

Router: `kpiForecast: createKpiForecastRouter({ assertProjectModuleAccess })`. Página: `/previsoes-kpi`, `KpiForecast`; acesso `admin`, `dono_obra`, `pm`, módulo `kpi`. A página já usa `trpc` nativo integrado pelo coordenador. Sem alterações próprias ao schema/App/nav/router principal.

## Duas proteções necessárias no código partilhado (coordenador)

1. **`server/scheduled-reminders.ts`**: excluir `sourceType === 'kpi_forecast_event'` dos eventos carregados pelo `deadlineReminderHandler`, ANTES tanto do loop de lembretes como da seleção `urgentEvents`. O atual código faz fallback `event.nextDate || event.firstDate` e enviaria emails a owners/summary mesmo com nextDate null! Estes eventos são contexto manual, não prazos monitorizados. O subagente não possui este ficheiro.
2. **`isModuleManagedCalendarEvent` em `server/routers.ts`**: incluir `kpi_forecast_event`; impede DO/PM ou admin contornarem a gestão admin-only via calendar.update/delete/updateStatus/assignOwner e evita o auto-advance de datas. Preferir mensagem genérica 'Este evento é gerido no seu módulo de origem'.

## Dados e semântica

Apenas `submitted` e entregas EEP `partial` com `sourceType='ee_partner'`; exclui drafts. EE próprio e EEP contributos disjuntos; o histórico mede cobertura usando project_companies EE/EEP e start/end ISO semana. Cobertura <100% ou desconhecida: contributo observado mostrado, mas valor ajustável null, sem imputação. Não há dados semeados.

Máximo 104 semanas de calendário completas, 20 métricas, 12 semanas horizonte, 6 comparadores. Comparadores só lidos após autorização e com confirmação admin de mesma unidade, significado e fase de construção; SIN01 bloqueado para comparações. Divisão pela mediana própria e alinhamento de semana relativa; pesos normalizados apresentados, contexto não usado no treino absoluto.

App settings key `kpi_forecast_settings:<projectId>`; eventos calendar sourceType `kpi_forecast_event`, category `forecast_context`, firstDate UTC meia-noite e metadata JSON description `{kind,notes,metricIds?,confirmed,endDate}`. nextDate/periodicity null. Owner opcional mas validado activo/email + atribuição explícita via helpers existentes getUserById/getProjectUsers.

Não existe cron, modelo persistente, GPU, LLM, dataset SIN01 operação nem histórico fictício. O coordenador informou que há 9 submissões/8 semanas globais; logo a maioria das obras deve mostrar insuficiência, não uma previsão artificial.

## Verificação em curso

22 testes do algoritmo passaram; testes de segurança em execução. Typecheck dos ficheiros KPI não tem erros; `pnpm check` encontra atualmente erro alheio em RDCD.tsx(466) summary string vs object. Auditoria literais i18n: zero. A auditoria de coverage global falhou enquanto ui-literal-translations.ts estava a ser modificado por outro agente (JSON trailing comma); não foi alterado aqui.

## Atualização 11:59 UTC

- **35/35 testes KPI passaram** (22 estatísticos + 13 auth/IDOR/config/calendar), sem BD de teste nem seeds.
- `pnpm check` **passou** após o coordenador corrigir o erro RDCD.
- `pnpm exec vite build` + esbuild do backend **passaram**; nenhuma alteração de splitting.
- `pnpm build` ficou bloqueado na auditoria global `verify-ui-translation-coverage.mjs`, que tenta JSON.parse do dicionário e encontra trailing comma na linha 3023; não é de ficheiros KPI. Auditoria de literais: zero.
- Poisson MAE agora usa os mesmos holdouts para média prefix e baseline mediana, com ≥8 prefix weeks; banda empírica usa resíduos da média. Multiplicadores associacionais contam intervalos sobrepostos como uma ocorrência, não como evidência duplicada.

## Atualização 12:01 UTC / proteção urgente ainda pendente

A leitura atual de `server/routers.ts` ainda NÃO inclui `kpi_forecast_event` em `isModuleManagedCalendarEvent`; `scheduled-reminders.ts` também não contém filtro desta sourceType. É necessário aplicar ambas as proteções acima antes de publicar.

Suíte global executada: 131 ficheiros/1551 testes passaram, 5 ficheiros/11 testes falharam fora de KPI (document-library, roles antigas de navegação, import-workflow/RDCD, monthly-rdcd-ui, auditoria ui-language-coverage JSON trailing comma). Todos os testes KPI continuam a passar. Logs: `/tmp/kpi-forecast-{tests,fulltests,tsc,build,vite}.log`.

## Resultado final do subagente

**38/38 testes KPI passaram**: 24 de algoritmo e 14 auth/IDOR/permissões/config/eventos, incluindo regressão de Poisson holdout, ocorrências sobrepostas e SIN01/compatibilidade de fase. Literais i18n: zero. Typecheck global e compilação Vite/esbuild passaram (logs acima). A última suíte global teve 11 falhas alheias, devidamente identificadas acima.

Ajuda PT/EN divulga cálculo da banda (percentil empírico 80 / MAD, piso 10%, sqrt(horizonte + lacuna)), seleção de tendência e limites de MAE: avaliação da base sem ajustar eventos/cenários, não valida horizonte longo nem calibração Poisson. Cenários admin não recebem banda treinada quando histórico insuficiente.

Não foi usado browser, não foram inseridos dados DB (nem teste nem seeds), não foram criadas tarefas recorrentes. A intensidade por trabalhador/hora foi deixada para extensão futura: rácios existentes são corretamente tratados como média; o primeiro modelo prático não inventa denominadores a partir de unidades ambíguas.

As duas proteções do calendário partilhado continuam obrigatórias para integração: excluir a sourceType dos lembretes existentes e marcar como module-managed/admin-only no calendário global. Ficheiros entregues serão checkpointados em commit isolado apenas dos oito ficheiros próprios; o hash segue no retorno.

Checkpoint commit criado: `d591575515f1f535ddac5be91597af2680185bb3` (apenas oito ficheiros KPI próprios; nenhuma alteração a schema/App/nav/mainrouter). Última execução após commit: **38 testes KPI passaram**. Todos os logs e este documento estão no sandbox partilhado.
