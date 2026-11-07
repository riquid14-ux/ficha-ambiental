# Operations — recuperação de gráficos

## Estado

Implementado no projeto `/home/ubuntu/ficha-ambiental`, a partir do checkpoint `8004dc25` (HEAD observado: `8004dc2`). Trabalho limitado à página Operations, aos componentes/modelos específicos de operações e aos testes correspondentes. Sem browser, publicação, commit/push, instalações, migrações ou acesso a dados reais, credenciais, auth, permissões ou evidências.

## Diagnóstico confirmado no código

O gráfico **WUE versus PUE** não tinha sido eliminado: existia no `DecisionCockpit` e na área Desempenho. A implementação de Desempenho escondia um único par válido (`length < 2`). Além disso, quando não existiam pares, o modo ilustrativo podia gerar três pontos sintéticos em torno do PUE atual e da meta WUE, ocupando o lugar da medição ausente.

O emparelhamento anterior escolhia toda a série calculada OU toda a série reportada: bastava existir um par calculado para omitir os pares reportados válidos dos restantes dias. A versão de Desempenho também privilegiava implicitamente os pares detalhados, em vez de permitir selecionar a resolução.

A visão temporal existente incluía energia site/TI e caudal/COP do circuito marinho. O helper temporal não incluía consumo de água nem carbono elétrico; portanto estas fontes existentes não apareciam como séries temporais nessa área. Os rótulos curtos eram também usados como chaves de agrupamento, podendo fundir dias/semanas homónimos de anos diferentes. Não foi consultada a BD: não há afirmação de eliminação de medições, fotografias, faturas ou outros dados persistidos.

## Implementação

### PUE/WUE

Extraído um componente reutilizável `OperationPueWueChart`, ligado no resumo, no cockpit do edifício e em Desempenho. O gráfico apresenta um par válido isolado, com aviso de que um ponto não demonstra correlação. Os eixos, unidades, tooltip e tabela de valores estão explicitados, com cores dos tokens existentes e suporte PT europeu/EN.

A série diária prefere WUE calculado **por dia**, recorrendo ao WUE reportado nos outros dias disponíveis. Os pares de 15 minutos exigem o mesmo instante e são selecionáveis explicitamente em Desempenho. Dados demonstrativos e não demonstrativos são emparelhados separadamente e desenhados como séries distintas. Valores inválidos, nulos, vazios ou não finitos são excluídos; zero WUE válido é preservado.

Foi retirada a projeção sintética que preenchia o gráfico quando faltavam medições. As metas configuradas continuam como linhas tracejadas, incluindo uma meta WUE zero explícita, e são identificadas como ilustrativas quando aplicável. O vazio explica o que falta e mantém a ação existente de registar água apenas para perfis que já tinham edição operacional.

### Histórico de água, energia e carbono

Adicionado `OperationTemporalCharts` no `DecisionCockpit` e em Desempenho. As três famílias mantêm gráficos/eixos separados: energia site/TI (kWh, ou potência kW na vista horária), água (m³) e carbono elétrico calculado (kg CO₂e). Água medida, potável e industrial são séries distintas; não se somam entre si nem se confundem com caudal de água do mar.

Carbono é calculado exclusivamente a partir de energia diária do site × `electricityCarbonFactorKgKwh` já recebido pelo endpoint. Sem energia ou fator configurado não se apresenta zero. Fator zero explícito é aceite; fator vazio, negativo, não finito ou booleano não é aceite. Um fator ilustrativo fica identificado como estimativa. O resultado não é apresentado como medição de emissões, inventário total ou conformidade.

As séries demonstrativas têm uma superfície própria tracejada, sem se somarem às medições. Lacunas entre períodos observados aparecem como `null`, sem zeros fabricados e sem unir linhas através das lacunas. Há pontos visíveis para períodos isolados e tabelas acessíveis de valores/lacunas. Estados de carregamento, vazio e erro recuperável estão implementados.

A agregação específica de operações usa chaves temporais UTC completas, mantém datas de reporte UTC e rótulos PT/EN. Granularidades diárias e de 15 minutos não se misturam. O agrupamento horário solicita a resolução detalhada através do contrato já existente, sem endpoints adicionais.

### Ligações administrativas

Os gráficos têm ligações apenas para os administradores já identificados pela página: `/admin?tab=operacao&section=eficiencia` (metas e fator) e `/admin?tab=operacao&section=fontes` (fontes e cálculos). São secções existentes, sem alteração de permissões, auth ou Administração. Não foram criados destinos fictícios para secções que a Administração não reconhece no URL.

### Preservação

O JSX de ligação de `OperationDigitalTwin`, `InfrastructureDashboard` e `BuildingSystemsFlow` foi comparado com `8004dc2` e permanece exatamente igual. O corpo completo de `OperationDigitalTwin` também permanece exatamente igual. Não houve alteração de mapa estático, fotografia aérea, pontos, limites, digital twin, catálogo fotográfico, faturas, anexos ou acesso às evidências.

A implementação reutiliza estilos, cores, tipografia e shell NorthStart existentes. Não introduz dependências, persistência local definitiva, fixtures na BD ou alterações de schema/router/Dashboard/Certifications.

## Ficheiros da tarefa

- `client/src/pages/Operation.tsx`
- `client/src/components/operation-decision/DecisionCockpit.tsx`
- `client/src/components/operation-decision/OperationPueWueChart.tsx` (novo)
- `client/src/components/operation-decision/OperationTemporalCharts.tsx` (novo)
- `client/src/lib/operation-time-series.ts`
- `client/src/lib/operation-performance.ts` (novo)
- `client/src/lib/operation-performance-copy.ts` (novo; PT/EN isolado)
- `server/operation-performance.test.ts` (novo)
- `server/operation-performance-ui.test.ts` (novo)
- `server/operation-sustainability.test.ts` (asserção de origem atualizada para o componente extraído; teste não removido)

## Testes executados

Comando focado final:

```sh
pnpm exec vitest run \
  server/operation-performance.test.ts \
  server/operation-performance-ui.test.ts \
  server/operation-time-series.test.ts \
  server/operation-decision.test.ts \
  server/operation-invoice-form.test.ts \
  server/operation-sustainability.test.ts \
  server/operation-digital-twin.test.ts
```

**Resultado: 45 testes aprovados em 7 ficheiros.** Inclui 19 testes novos (12 de modelo, 7 de apresentação com React Testing Library/jsdom), e regressões existentes de faturas, água, reconciliação apresentada, abertura de cartão, fotografia proporcional, cenários, gémeo digital e sustentabilidade. Os testes são determinísticos e usam apenas dados sintéticos de teste em memória; não criam medições na aplicação.

Foi também executada verificação TypeScript dirigida aos sete ficheiros cliente da tarefa, com **0 diagnósticos nesses ficheiros**, e `git diff --check` dirigido aos diffs próprios, sem problemas. Esta verificação não é uma afirmação de aprovação dos ficheiros alterados por outros agentes.

Na primeira execução de regressões, os componentes novos precisaram do import React exigido pelo runner JSX existente; corrigido. Um teste antigo verificava a presença do literal WUE/PUE diretamente em `Operation.tsx`; foi atualizado para verificar a ligação ao componente extraído e o texto no módulo de traduções. O conjunto final acima passou após ambas as correções.

## Limitações e integração restante

- **Browser, suite completa e build não foram executados**, conforme instrução. O parent deve validar a apresentação real em PT/EN, claro/escuro e mobile, o seletor Dia/15 minutos, tooltips, tabelas e navegação para as definições.
- Os testes de UI substituem Recharts por componentes instrumentados; validam estados, séries, parâmetros e integração, mas não a geometria SVG real. Não foram produzidas screenshots/evidências de browser.
- A API existente mantém detalhe de 15 minutos limitado aos **últimos três dias** do período selecionado; o seletor detalhado explica essa limitação. O histórico diário mantém o período completo. A vista de potência horária também depende dessa janela detalhada existente; não foi alterado o servidor para ampliar dados.
- Carbono temporal usa o **fator atualmente configurado**, não um histórico versionado de fatores por dia. Não foi introduzido um suposto histórico de aprovação nem somado o inventário absoluto de snapshots às emissões elétricas.
- Lacunas explícitas são acrescentadas entre o primeiro e o último período observado, não antes/depois de todo o intervalo escolhido. O texto da interface indica que os totais cobrem apenas leituras disponíveis. A geração de pontos é limitada a 5 000 períodos, com aviso se truncada.
- Snapshots de sustentabilidade, fotos, digital twin, faturas e evidências continuam nos componentes e fontes existentes. Não foram movidos nem convertidos em série de emissões, pois um snapshot sem âmbito temporal inequívoco não é uma medição diária.
- Nenhuma mudança de integração é necessária em router/schema/BD. Os imports da página já ligam os novos componentes. Manter todos os ficheiros próprios ao integrar; os diffs dos restantes agentes no sandbox partilhado não foram revertidos nem alterados.
