# T00 — Baseline antes das correções do plano Claude

Data: 6 de novembro de 2026. Referência do plano: `dc95c4ca`.

Esta medição foi feita antes de alterar o código para T01–T33. O working tree já incluía a camada de vídeo de login pedida separadamente, ainda sem filme finalizado. Não é uma medição byte-a-byte do snapshot antigo; essa diferença fica explícita.

## Resultados reais

- Instalação congelada: executada com `pnpm install --frozen-lockfile`.
- `pnpm check`: passou.
- `pnpm audit:i18n`: passou.
- `pnpm test`:

```text
Test Files  12 failed | 196 passed (208)
Tests  33 failed | 2632 passed (2665)
Start at  14:33:28
Duration  92.55s (transform 17.83s, setup 0ms, collect 164.01s, tests 165.53s, environment 45.36s, prepare 19.26s)
```

## Falhas pré-existentes

- FAIL  server/chart-application.test.ts > dashboards KPI — aplicação da paleta > atribui cores semânticas distintas a combustível, eletricidade, CO₂, água, equipa e ocorrências
- FAIL  server/chart-application.test.ts > dashboards KPI — aplicação da paleta > dá escala à análise e torna a comparação por entidade explícita
- FAIL  server/document-library.test.ts > Biblioteca documental — acesso por perfil > mantém Documentação como única rota operacional para EE e RAA
- FAIL  server/import-workflow.test.ts > Importação de fichas externas > Segurança, rastreabilidade e integração > faz o RDCD seleccionar apenas fichas aprovadas e carregar as suas respostas
- FAIL  server/kpi-report.test.ts > KPI — métricas configuráveis e relatórios por período > oferece um modelo de Viaturas em obra e exporta um relatório com resumo e semanas em colunas
- FAIL  server/leed-material-integration.test.ts > LEED strategy and material workflow integration > mostra a estratégia separada do inventário e usa o estado técnico real
- FAIL  server/mirr-delete-dialog.ui.test.ts > MIRR — diálogo de eliminação de e-GAR > pede confirmação acessível e atualiza a lista e o Waste Map depois da eliminação autorizada
- FAIL  server/monitoring-plans.test.ts > Planos — permissões, calendário e segurança > sincroniza um único evento global por plano
- FAIL  server/partner-eep.test.ts > EEP — Entidade Executante Parceira — KPI e Resíduos > permite à EE principal ler a consolidação dos seus parceiros e mantém o parceiro isolado
- FAIL  server/roles.test.ts > Roles Drill Tests > Sidebar Visibility > should restrict EE to the modules visible in its menu
- FAIL  server/roles.test.ts > Roles Drill Tests > Sidebar Visibility > should keep Planos out of individual RAA project navigation
- FAIL  server/roles.test.ts > Roles Drill Tests > Sidebar Visibility > should restrict RAP to Ficha and KPI, without Resíduos
- FAIL  server/roles.test.ts > Roles Drill Tests > Sidebar Visibility > should give Observador only Welcome, Dashboard, Ficha (read-only)
- FAIL  server/roles.test.ts > Roles Drill Tests > Sidebar Visibility > should give Admin individual-project access without the universal Planos
- FAIL  server/roles.test.ts > Roles Drill Tests > All Projects Visibility > should only allow Admin and DO to see Todos os Projetos
- FAIL  server/roles.test.ts > Roles Drill Tests > All Projects Visibility > should block EE, RAP, RAA from seeing all-projects view
- FAIL  server/standards-reference-separation.test.ts > material reference roles and LEED navigation > provides instructions rather than an unauthorized LEED link: 'SIN02'/'raa'/global=false/active=1/id=2
- FAIL  server/standards-reference-separation.test.ts > material reference roles and LEED navigation > provides instructions rather than an unauthorized LEED link: 'SIN02'/'pm'/global=false/active=1/id=2
- FAIL  server/standards-ui.test.ts > Corporate ISO workspace UI > shows editable corporate cards for admin and counts checkpoints once
- FAIL  server/standards-ui.test.ts > Corporate ISO workspace UI > shows editable corporate cards for dono_obra and counts checkpoints once
- FAIL  server/standards-ui.test.ts > Corporate ISO workspace UI > keeps only the project regulatory register for admin without any ISO requests
- FAIL  server/standards-ui.test.ts > Corporate ISO workspace UI > keeps only the project regulatory register for dono_obra without any ISO requests
- FAIL  server/standards-ui.test.ts > Corporate ISO workspace UI > keeps only the project regulatory register for pm without any ISO requests
- FAIL  server/standards-ui.test.ts > Corporate ISO workspace UI > keeps only the project regulatory register for raa without any ISO requests
- FAIL  server/standards-workflow-ui.test.ts > Administrative preparation goals > does not write a goal when merely browsing or opening/cancelling its form
- FAIL  server/standards-workflow-ui.test.ts > Administrative preparation goals > supports any bounded year with a strict null corporate payload and refresh
- FAIL  server/standards-workflow-ui.test.ts > Administrative preparation goals > shows goals to owners but no edit affordance or mutation hook
- FAIL  server/standards-workflow-ui.test.ts > Administrative preparation goals > resets the draft when switching standards and retains server-only goals
- FAIL  server/standards-workflow-ui.test.ts > Administrative preparation goals > keeps an actionable error after save failure and avoids fake confirmation
- FAIL  server/standards-workflow-ui.test.ts > Focused corporate workspace > shows latest human review and real attention counts without made-up findings
- FAIL  server/standards-workflow-ui.test.ts > Focused corporate workspace > disables confidential ISO queries and goals for pm
- FAIL  server/standards-workflow-ui.test.ts > Focused corporate workspace > disables confidential ISO queries and goals for raa
- FAIL  server/standards-workflow-ui.test.ts > Focused corporate workspace > makes no corporate ISO query or plan mutation in an individual project

## Build e limites

O build anterior às correções Claude, concluído às 14:15 UTC e já com a camada de vídeo, passou. Mantém avisos de tamanho: chunk principal de aproximadamente 7,17 MB e bundle do servidor de 5,6 MB. Não foi introduzido code splitting; a exceção prevista em T31 não foi aprovada pelo utilizador.

Os testes são validação de código/contratos. Não são um pentest externo, teste de restauro IT, garantia de disponibilidade ou verificação contra BMS/SMTP/S3 corporativo reais. As tarefas com migrações não serão declaradas ativas sem a aplicação e validação pela DBA.

Nesta ronda não foram feitos commits, push, Pull Requests, merge ou publicação. As alterações ficam locais com relatório por tarefa e checkpoint apenas para revisão quando validadas.
