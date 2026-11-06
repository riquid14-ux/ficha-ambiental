# NorthStart — execução do plano Claude

6 de novembro de 2026. Este relatório distingue código implementado, testes, diagnósticos e dependências de IT. **Não é uma declaração de que as 34 tarefas estão prontas nem uma certificação de segurança da plataforma.**

## Entrega desta ronda

**T01:** projeção única das respostas de utilizadores; remove hash textual, semente TOTP, campos de recuperação e a chave futura `lastTotpStep`. `auth.me` conserva apenas a flag booleana de disponibilidade de palavra-passe. A lista continua Admin-only. No preview autenticado foram verificados HTTP 200, flag booleana e ausência das chaves sensíveis nas 17 linhas devolvidas, sem exportar os valores.

**T03:** gateway único Azure/Disabled, destino HTTPS/host exato aprovado, auditoria obrigatória antes do envio, uma tentativa, sem fallback/retry para outros fornecedores, metadados/digest sem conteúdo nos logs. Os cinco percursos funcionais usam autoria interna e preservam os schemas/guardas LEED/ISO. A IA fica desativada na ausência de configuração aprovada, sem fingir resultados. A UI explica o caminho manual; nova conformidade LEED sem análise atual elegível continua bloqueada.

**T02, parcial:** a adição revalida a ficha sob lock, preserva a avaliação/observações existentes e confirma ficheiro mais auditoria na mesma transação. Estado eliminado/desconhecido e papéis não-autores são recusados; correção Admin/DO em estado fechado exige motivo. Fotografia passa pelo tRPC privado, não pela rota 410. As duas eliminações físicas ficam suspensas até à retirada lógica completa: **isto limita temporariamente a remoção em rascunho**, para conservar originais. Não existe migração aplicada nem seleção de colunas novas.

Não foram misturadas medidas DCAPE com fichas semanais. Mantém-se GC semanal → fiscalização mensal → RDCD semestral; não foram alteradas regras de aprovação automática, scorecards, originais/snapshots, branding, roles, passwords ou domínios.

## Validação real

- Baseline: 12 ficheiros falharam; 33 testes falharam, 2.632 passaram, total 2.665. As falhas eram anteriores às correções Claude. Parte são expectativas antigas de interface/texto, mas não foram apagadas ou marcadas como ignoradas para fabricar verde.
- `pnpm check`: passou após corrigir a projeção do fornecedor no preview de importação para o único fornecedor aprovado.
- `pnpm audit:i18n`: passou, zero literais PT assinalados fora do contrato; isto não prova que T21 ficou resolvida.
- `pnpm build`: passou. Mantém avisos de tamanho; não foi ativado code splitting sem aprovação.
- Testes focados T01: 38 testes de projeção/caller + 3 de administração passaram.
- Testes focados T03: 294 testes em oito ficheiros passaram; inclui 49 gateway e 20 callers novos, com serviços/BD/rede simulados. Quatro testes legados LLM/import também passaram.
- Suite final:

```text
Test Files  14 failed | 197 passed (211)
Tests  35 failed | 3437 passed (3472)
Duration  88.42s (transform 16.88s, setup 0ms, collect 163.68s, tests 152.58s, environment 43.58s, prepare 17.75s)
```

A suite final não é um teste Azure real, um pentest externo, uma garantia anti-crash ou um exercício de restauro IT. Testes antigos ainda falhados não permitem dizer que a aplicação está a 100%. A verificação no preview T01 é leitura autenticada real; nos restantes testes de backend não foram enviados documentos a fornecedores nem alterados dados reais.

## Estado de cada tarefa

| ID | Tarefa do plano | Estado nesta entrega |
|---|---|---|
| T00 | Preparação e baseline | Baseline medida — 33 falhas pré-existentes em 2.665 testes; inclui camada de vídeo depois retirada após timeout. |
| T01 | Projeção segura de utilizadores (SEC-01, P0) | Implementada e testada; contrato também verificado no preview com Admin, sem mostrar segredos. |
| T02 | Evidência bloqueada após submissão (INT-01, P0) | Mitigação implementada/testada. Upload auditado e bloqueio de estados; retiradas físicas suspensas. Retirada lógica completa, filtros e T14 pendentes de circuito DBA. |
| T03 | Um só ponto de saída para IA (IA-01, P0) | Gateway implementado/testado; IA fail-closed sem Azure aprovado. Validação Azure real e configuração IT/DPO pendentes. |
| T04 | Sessão ativa em todas as rotas Express (SEC-04) | Diagnóstico confirmado; implementação não iniciada nesta ronda. |
| T05 | Auditoria nas ações de conta e palavras-passe temporárias seguras (SEC-05) | Não iniciada nesta ronda. |
| T06 | Sem enumeração de contas (SEC-06) | Não iniciada nesta ronda. |
| T07 | Recuperação de palavra-passe que funciona (SEC-07) | Não iniciada nesta ronda. |
| T08 | 2FA cifrado e sem reutilização de código (SEC-08) | Não iniciada nesta ronda. |
| T09 | Duração de sessão configurável (SEC-09) | Não iniciada nesta ronda. |
| T10 | Uploads validados pelo conteúdo (SEC-10) | Não iniciada nesta ronda. |
| T11 | Módulos fail-closed (ACC-01) | Diagnóstico confirmado; implementação não iniciada nesta ronda. |
| T12 | CORS e cookie configuráveis (SEC-03) | Não iniciada nesta ronda. |
| T13 | Autodesk desligado e seguro (SEC-02 e FUN-01) | Não iniciada nesta ronda. |
| T14 | Recuperar ficha mantém o estado (INT-02) | Não iniciada nesta ronda. |
| T15 | Eliminação lógica com auditoria (INT-03) | Não iniciada nesta ronda. |
| T16 | Revisão atómica (INT-04) | Não iniciada nesta ronda. |
| T17 | Fichas duplicadas (INT-05) | Não iniciada nesta ronda. |
| T18 | Estado partilhado entre nós (OPS-02, parte de código) | Não iniciada nesta ronda. |
| T19 | Migrações só aplicadas no deploy (OPS-03) | Diagnóstico parcial: deploy atual não gera nem aplica SQL; separação de comandos/checker/CI pendentes. |
| T20 | Erro de página recuperável (UX-02) | Diagnóstico confirmado; recuperação de erro de rota ainda não implementada. |
| T21 | Não traduzir dados de negócio (UX-01) | Diagnóstico confirmado; preservação de dados livres na tradução ainda não implementada. |
| T22 | Erros do servidor com código traduzível | Não iniciada nesta ronda. |
| T23 | Estado "Sem acesso" com motivo | Não iniciada nesta ronda. |
| T24 | Faixa "Hoje" nas boas-vindas | Não iniciada nesta ronda. |
| T25 | Etiqueta de origem do dado | Não iniciada nesta ronda. |
| T26 | Acessibilidade | Não iniciada nesta ronda. |
| T27 | Fotografia de evidência no telemóvel | Não iniciada como tarefa completa. A via de fotografia 410 foi reparada dentro de T02; UX móvel/compressão próprias ainda não validadas. |
| T28 | Cores por tokens | Não iniciada nesta ronda. |
| T29 | Espaços para fotografia institucional | Não iniciada nesta ronda. |
| T30 | Desempenho de consultas e uploads (PERF-02, PERF-03) | Não iniciada nesta ronda. |
| T31 | Divisão de código (só com aprovação escrita do Produto) | Não iniciada; exige aprovação escrita de Produto para code splitting. |
| T32 | Limpeza do alojamento antigo (SEC-11) | Não iniciada; limpeza de alojamento/credenciais depende de IT e autorização apropriada. |
| T33 | Testes de contrato e de segredos (QA-01) | Não concluída globalmente; contratos críticos de T01/T03 e mitigação T02 têm testes próprios. |

## Dependências e sequência seguinte

A ordem permanece P0 primeiro. A retirada lógica completa exige DBA/staging, atualização aditiva do schema, listas ativas e acessos históricos separados, auditoria transacional, testes de concorrência e recuperação com estado preservado. A proposta não aplicada está em `CLAUDE_T02_MIGRACAO_DBA_PENDENTE.md`. T02 permanece aberto; não se avança fingindo que os P0 estão todos encerrados.

Depois: T04 (sessão também nas rotas privadas Express), T11 (módulos fail-closed e compatibilidade dos defaults), conta/recuperação/2FA/uploads, integridade e estado partilhado. T19 precisa de separar geração/aplicação de SQL e checker CI sem ligar migração automática ao deploy. T20/T21 resolvem recuperação de erros e dados livres traduzidos; as restantes UX/desempenho seguem depois dos controlos críticos.

IT/DPO selecionam e configuram Azure, região, deployment, versão API, secret no cofre, hosts, DNS/proxy/rede/retensão e capacidades de schema/reasoning. Nenhum teste com mock demonstra esse funcionamento real.

## Vídeo: pedido separado

O primeiro pedido de geração acabou por timeout sem entregar vídeo. O segundo conceito foi cancelado quando o utilizador definiu a narrativa mar → servidor/data wall → urzes → fachada verde → raio → logo. A nova geração foi confirmada; a finalização e revisão visual são separadas deste plano de segurança. A montagem com fotografias reais é apenas um preview privado, não o filme cinematográfico pedido nem conteúdo publicado no login.

## Controlo de entrega

Sem fluxo GitHub manual, Pull Requests, merge ou publicação nesta ronda. Sem alteração de passwords, papéis ou domínio. Os testes e o código não substituem a aprovação/implantação IT. O checkpoint interno de revisão é um snapshot da plataforma e não significa publicação em `ambientfich.co`. Não apresentar migrações DBA, integração Azure, tarefas não iniciadas ou filme não entregue como prontos.

## Conclusão da validação focada

T02: **724 testes passaram** nos dois ficheiros novos de callers/política/transação simulada; não houve testes de escrita contra a base de dados real. A validação do preview não encontrou uma ficha rascunho/aprovada acessível ao perfil Admin sem empresa no SIN02; não foi criado um registo fictício nem feita uma retirada/upload real só para afirmar um E2E. Assim, a demonstração visual de mutação com um dossiê real continua pendente.

A suite global acima foi executada uma só vez após as alterações. As duas falhas adicionais à baseline eram exclusivamente expectativas estáticas de que `llm-provider.ts` contivesse a configuração/Forge, agora movida para o gateway/política. Foram adaptadas apenas essas duas expectativas, mantendo proibição de URL livre, transporte paralelo e redirects. Uma execução focada posterior passou **203/203 testes em quatro ficheiros** (OWASP 77, red-team 57, gateway real com transportes simulados 49, callers reais com serviços simulados 20), em 5,84 s.

Não foi repetida a suite global para fabricar uma nova contagem: o resultado global registado mantém-se 35 falhas antes dessa adaptação; as 33 falhas pré-existentes permanecem por tratar. Não se declara a aplicação toda verde nem todos os P0 encerrados. O log das duas falhas novas foi comparado com a baseline; nenhuma falha antiga foi desativada. A lista dos 35 nomes fica preservada em `/home/ubuntu/claude-plan-review/final-failure-names.txt`.
