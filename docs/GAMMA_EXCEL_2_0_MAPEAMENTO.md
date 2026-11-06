# GAMMA 2.0 — mapeamento do Excel WorkInProgress

## 1. Fonte, estado e limites

Fonte exclusiva desta implementação: `GAMMA_2.0_WorkInProgress.xlsx`, fornecido pelo utilizador. SHA-256: `a8988782a742c39c91c0dcd0f9ec7a1c8fd2b942dcfb8e22be4b28c84fd34694`. A origem contém **21 folhas, 4 490 células não vazias e 1 357 fórmulas**, incluindo a folha oculta `Lists`. O ficheiro original não foi modificado. A linha de base e os caches do workbook referem-se a **04/11/2026**; não representam automaticamente o estado na data atual.

Tudo o que vem do workbook deve ser identificado como **«Fonte Excel WIP»**. As fontes, montantes históricos, diagnósticos e afirmações institucionais citadas no Excel são factos atribuídos ao documento do utilizador, não verificação externa. Não se consultaram nem descarregaram os documentos citados. `Proposed`, `Open`, `Awaiting approval`, `Calculated` e `Decided` são etiquetas originais distintas. `Decided` numa regra de planeamento não constitui aprovação de candidatura, contrato ou pagamento.

A decisão D04 consta como tomada em 04/11/2026; as restantes 12 decisões continuam abertas. O fundo de €100 000 aguarda aprovação, os pilares/modelo de seleção/composição do comité continuam sujeitos a validação, e a data de abertura é proposta. Não anunciar um concurso aberto, garantir apoio nem apresentar vencedores automaticamente.

## 2. Artefactos e contrato de integração

| Ficheiro | Responsabilidade |
|---|---|
| `shared/gamma-workbook.ts` | Tipos, catálogo PT/EN, campos do formulário, critérios e cálculos puros. **Sem nomes/contactos de registos ou importações do JSON de servidor.** |
| `server/gamma-workbook-source.json` | Fonte inicial server-only: secções normalizadas, modelos separados, regras e snapshot auditável de todas as células. |
| `server/gamma-workbook.test.ts` | Testes de completude, proveniência, ausência de projetos fictícios, regras e cálculos determinísticos. |
| Este documento | Interpretação, semântica e orientação de integração. |

Contrato principal, conforme acordado com backend/UI:

```ts
GammaWorkbook = {
  title: string;
  source: { filename: string; sha256: string; sheets: string[]; /* metadados opcionais */ };
  sections: GammaSection[];
  rules?: GammaRules;
  sourceSheets?: GammaSourceSheet[]; // SERVER ONLY: remover antes de devolver ao browser
  calculation?: { asOf: string; pending: string[]; automaticApproval: false };
};
GammaSection = {
  id: string; title: { pt: string; en: string };
  columns: GammaColumn[]; rows: GammaRecord[];
  sheet?: string; group?: 'programme'|'planning'|'applications'|'delivery';
  access?: 'authenticated'|'restricted'; templateRows?: GammaRecord[]; notes?: string[];
};
GammaColumn = {
  key: string; label: {pt: string; en: string};
  type: 'text'|'number'|'date'|'status'|'longtext'; editable: boolean;
  options?: string[]; sourceColumn?: string; computed?: boolean; sensitive?: boolean;
};
GammaRecord = {
  id: string; values: Record<string, string|number|null>;
  provenance?: {sheet: string; row: number};
  cells?: Record<string, GammaSourceCell>;
  recordKind?: 'planning'|'historical'|'reference'|'source-fact'|'template';
  sourceLabel?: string; calculationState?: 'source-cache'|'derived'|'pending';
};
```

Chaves de tabelas são **letras Excel**, não rótulos traduzidos: `A`, `B`, …, `AA`, …, `AJ`. São estáveis, inequívocas e ligam diretamente à proveniência. Os formulários de candidatura e avaliação são a exceção: campos horizontais por candidatura/avaliador, descritos abaixo. Os IDs de linha importados seguem `<sectionId>-<linha Excel>`. Novas linhas operacionais podem receber IDs gerados pelo servidor e não têm de fingir proveniência Excel.

`GAMMA_MODULES` cataloga as 21 folhas; as subseções têm IDs próprios em `sections`. `GAMMA_PARAMETER_KEYS`, `GAMMA_APPLICATION_FIELDS`, `GAMMA_ASSESSMENT_CRITERIA` e `deriveGammaWorkbook(input, nowUTC)` são exportados no mesmo módulo. Rótulos PT/EN são metadados; os valores originais da fonte permanecem intactos, frequentemente em inglês. `rules.applicationFields[].guidance` preserva o texto de orientação original EN, explicitamente atribuído à fonte no rótulo PT.

### Proteção e transporte

Nunca importar `gamma-workbook-source.json` em `client` nem em `shared`. O snapshot contém nomes, contactos, evidência e referências internas exclusivamente de servidor. O endpoint deve aplicar autenticação e autorização de função; os módulos marcados `restricted` e as colunas `sensitive` não podem ser expostos como dados públicos. **Remover `sourceSheets` de todas as respostas frontend** e minimizar `cells`, `templateRows` e notas conforme a necessidade de consulta. Ser server-only no bundle não substitui controlo de acesso no endpoint.

Persistir alterações operacionais separadamente da fonte inicial; não substituir a base do utilizador por cada `derive`. A proveniência e os caches originais são imutáveis. Restringir edição pelo catálogo, mas em colunas mistas verificar também a célula: `programme.C` e `budget-operations.B`, por exemplo, contêm simultaneamente entradas e fórmulas. Não aceitar alteração de um campo com `row.cells[key].formula` apenas porque outra linha da coluna é editável.

## 3. Mapa completo das folhas

| Folha | Secções da aplicação | Conteúdo real / distinção de modelos |
|---|---|---|
| `00_Dashboard` | `dashboard` | 13 métricas normalizadas; overview, comparação baseline/forecast, fases, recuperação top 10, mapa e legenda preservados no snapshot/notas. Caches não são métricas atuais. |
| `01_Programme` | `programme`, `programme-rules`, `programme-targets` | 20 parâmetros C8:C27, 12 regras C33:C44 e 6 metas C48:C53. Coluna B é histórico Ed1; C é proposta Ed2. |
| `02_Decisions` | `decisions` | 13 decisões D01–D13; D14–D18 apenas IDs reservados → `templateRows`, não decisões reais. |
| `03_Lessons_Ed1` | `lessons` | 14 lições: pagamentos, orçamento fiscal, regulamento, COI, voto, qualidade, alteração de critérios, atrasos, handover, impacto, comunicação, feedback, equilíbrio territorial e apoio não financeiro. `historical`. |
| `04_Timeline` | `timeline` | 35 tarefas em 7 fases, datas fixas/relativas, owners, estado, baseline K:L, dados reais M:N, progresso O, dependência P e forecast Q:T. U:AR são cabeçalhos dos meses do Gantt, não projetos. |
| `05_Budget` | `budget`, `budget-operations`, `budget-payments`, `budget-commitment` | Envelope, 6 custos base + contingência + total, 3 anos fiscais + total e trajetória Ed1–Ed6 condicional. |
| `06_Governance` | `governance`, `governance-options`, `governance-raci`, `governance-conflicts` | 5 lugares com voto + secretariado sem voto, 10 alternativas comunitárias e 14 linhas RACI. Registo de COI tem 12 slots vazios. Regras de integridade e recomendação preservadas nas notas/snapshot. |
| `07_Stakeholders` | `stakeholders` | 19 registos úteis; slots 20–27 não são organizações. Contactos/owners e propostas ficam no servidor. |
| `08_Communication` | `communication` | 14 ações com canais, público, data e estado; 5 mensagens-chave preservadas nas notas/snapshot. Datas relativas. |
| `09_Checklist` | `checklist` | 25 entregáveis, todos `Missing`; 15 bloqueadores na cache original, não checklist aprovada. |
| `10_Risks` | `risks` | 12 riscos reais: 2 altos, 10 médios na fonte; 5 slots adicionais vazios. P/I 1–5. |
| `11_Needs` | `needs` | 18 necessidades em 4 pilares; H/I têm validações atribuídas à fonte, não novas validações nossas. 8 slots vazios e 5 fontes de background separados/preservados. |
| `12_Application` | `application` | Um **modelo** vertical A–D transposto para 52 campos horizontais A–E. `rows=[]`; orientações/declarações não são uma candidatura submetida. |
| `13_Assessment` | `assessment`, `assessment-eligibility`, `assessment-criteria` | Avaliações operacionais vazias; 7 condições E1–E7 e 14 critérios C1–C14 são referências, não 21 candidaturas/avaliações. Escala, parecer e avisos preservados. |
| `14_Portfolio` | `portfolio` | **Zero candidaturas e zero vencedores Ed2**. 50 linhas de fórmulas vazias → `templateRows`. Resumos por pilar/município preservados no snapshot. |
| `15_Support_Plan` | `support-plan` | Modelo com 19 ações por projeto; `rows=[]`, modelos separados. 14 gatilhos de critérios e 5 apoios temáticos/transversais. Não é uma lista de 19 projetos. |
| `16_Question_Bank` | `question-bank` | 29 perguntas úteis G/E/S/I/A/D/M/V para candidatura, entrevista, acompanhamento e contratação, com evidência e critério associado. |
| `17_Contracts_Payments` | `contracts-payments` | Zero contratos reais; 12 slots com fórmulas e estado-modelo `To contract`, mais total no snapshot. |
| `18_Monitoring` | `monitoring` | Zero indicadores reais; 40 slots com fórmulas vazias. Não inferir baseline 0 nem progresso 0%. |
| `19_Sources` | `sources` | 22 documentos citados, 8 correções da matriz original preservadas. Referência à trajetória +10%/ano explicitamente superseded. |
| `Lists` (oculta) | `lists` e `rules.lists` | 14 listas de opções A:N, 60 valores úteis. P:Q e S:Y são dados de gráficos/recuperação calculados, não opções de formulário. |

As quatro áreas da UI podem usar `group` e subseção selecionável: **Programa**, **Planeamento**, **Candidaturas** e **Execução**. As etiquetas são de organização, não autorização para ampliar o âmbito para outros projetos do utilizador.

## 4. Parâmetros numéricos normativos: coluna C de `01_Programme`

| Célula | Chave | Valor/cache da fonte | Estado original / interpretação |
|---|---|---|---|
| C8 | `totalFund` | 100000 | `Awaiting approval`: fundo proposto, não dotação aprovada. |
| C9 | `reserveRate` | 0 | `Decided`: 100% do fundo para projetos; operação/mentoria fora do fundo. |
| C10 | `projectCap` | `=C8` → 100000 | `Decided`: sem teto independente; limite igual ao fundo. |
| C11 | `minimumGrant` | 0 | `Decided`: sem mínimo. |
| C12 | `maximumFundingRate` | 0.9 | `Proposed`: GAMMA até 90% dos custos elegíveis. |
| C13 | `minimumCofundingRate` | `=1-C12` → 0.09999999999999998 | `Calculated`: derivação da proposta; apresentar 10%, preservar cache bruto. |
| C14 | `tranche1Rate` | 0.5 | `Proposed`: adiantamento após assinatura/comprovação. |
| C15 | `tranche2Rate` | 0.3 | `Proposed`: relatório intermédio e ≥70% da tranche anterior justificada. |
| C16 | `tranche3Rate` | `=1-C14-C15` → 0.2 | `Calculated`: relatório final + impacto. |
| C17 | `contractDeadlineDays` | 30 | `Proposed`: prazo após decisão. |
| C18 | `maximumDurationMonths` | 12 | `Proposed`: duração máxima por projeto. |
| C19 | `projectsPerOrganisation` | 1 | `Proposed`: preservar e validar no workflow de decisão, não automaticamente atribuir. |
| C20 | `committeeWeight` | 0.7 | `Open`: decisão mista ainda aberta. |
| C21 | `publicVoteWeight` | `=1-C20` → 0.30000000000000004 | `Calculated`: 30%, não regra final aprovada. |
| C22 | `priorityThreshold` | 80 | `Proposed`: recomendação prioritária. |
| C23 | `conditionalThreshold` | 65 | `Proposed`: condicional e mínimo proposto para voto público. |
| C24 | `reworkThreshold` | 50 | `Proposed`: reformulação/reavaliação; abaixo não prioritário neste ciclo. |
| C25 | `openingDate` | 2027-02-01 | `Proposed`: não anunciar como concurso aberto. |
| C26 | `applicationPeriodDays` | 58 | `Proposed`: offset entre abertura/fecho. |
| C27 | `closingDate` | `=C25+C26` → 2027-03-31 | `Calculated`: cronograma conta 59 dias incluindo ambos os extremos. |

C29 verifica soma das tranches a 100%. Regras não numéricas C33:C44: missão/apoio, território, pilares, proponentes, exclusões, custos, seleção, COI, pagamentos, reporting, feedback e língua PT-PT/EN. Prova de cofinanciamento: texto D13 exige apresentação até 30 dias antes da 1.ª tranche; D65 do formulário exige antes da 1.ª tranche. Validar redação final com Legal/Finance, não eliminar silenciosamente esta diferença.

Metas C48:C53: 15 candidaturas elegíveis, 30% de Santiago do Cacém, 1000 votos válidos, 4 projetos financiados, 100% contratos ≤30 dias, 100% relatório de impacto. São **metas**, não resultados. A meta «4 projetos» não contradiz a regra de apoiar por ranking até esgotar fundo: não é obrigação de selecionar quatro. A métrica do relatório em E53 usa efetivamente `17_Contracts_Payments!T8:T19`, apesar de D53 mencionar a folha 18.

## 5. Candidaturas A–E e avaliações por registo

### Candidatura

O workbook original tem secções **A, B, C e D**, não uma secção E. A aplicação apresenta E como **Anexos**, reorganizando somente a linha original A64/B64 da secção D, sem inventar nova norma.

| Secção apresentada | Campos/chaves | Fonte |
|---|---|---|
| A — Identificação e finanças | `field_8` a `field_27`: ID, nome, organização, NIF, tipo, contacto/email/telefone, municípios/localidades, pilares, duração/datas, orçamento, pedido, cofinanciamento, check e outro apoio. | A8:A27 → respostas B8:B27. |
| B — Necessidade, solução e impacto | `field_31` a `field_50`: 20 perguntas, incluindo inovação (17-A), indicadores, apoio não financeiro e visibilidade. | A31:A50; orientações C31:C50. |
| C — Perguntas por pilar | `field_53` a `field_56`. Educação, saúde mental, inclusão, sustentabilidade/bem-estar animal. | A53:A56, C53:C56. **Sem pergunta específica ambiental nesta revisão.** |
| D — Declarações | `field_60`…`field_63`, `field_65`…`field_67`: verdade, COI, dados/consentimento, salvaguardas, contrato/cofinanciamento, reporting e relação com comité. | Original D, A60:A67. Defaults `To be confirmed`, não consentimento dado. |
| E — Anexos | `field_64`: orçamento, cronograma, cartas, estatutos/identificação, diagnóstico e indicadores. | Original D/A64; `originalSection:'D'`. |

`field_25` = `max(0, orçamento − pedido)` apenas quando ambos preenchidos. `field_26` verifica teto, mínimo, % e duração. O cálculo da fonte não valida orçamento ≤0, valores negativos nem datas; a função pura acrescenta estes guardrails sem alegar que são decisões do Excel. Validar anexos e declarações explicitamente no backend; faltas nunca significam autorização.

Pilares em `Lists!A2:A6`: Educação; Saúde mental e bem-estar; Inclusão social e integração; Sustentabilidade e bem-estar animal; Ambiente e clima. O quinto está disponível na lista, mas D01/C35 continuam abertos e o formulário/radar desta revisão só desenvolvem quatro. Não adicionar inovação como sexto pilar: é critério C14 transversal.

### Avaliação por candidatura e avaliador

`assessment.rows=[]`. Cada novo registo tem `applicationId`, `assessor`, `date`, `noConflict`, E1…E7, C1…C14 e `C1_rationale`…`C14_rationale`, `strengths`, `conditions`, `opinion`, `conflicts`. O ID da candidatura deve relacionar avaliação, portefólio, apoio, contrato e indicadores. Nunca usar uma única matriz global de 14 notas para todos os candidatos.

E1 território; E2 alinhamento com ≥1 pilar + necessidade; E3 organização elegível; E4 regras financeiras/duração; E5 completude; E6 responsabilização/contacto; E7 legalidade/ética/segurança/salvaguardas. Um `No` impede elegibilidade; ausência/`To be confirmed` é pendente. **Todas as sete respostas `Yes`** são necessárias. Isto é mais conservador do que a fórmula Excel D18, que poderia considerar células vazias elegíveis por não contar `No` nem `To be confirmed`.

| Critério | Etiqueta PT | Peso / célula |
|---|---|---|
| C1 | Necessidade local e evidência | 12% / D22 |
| C2 | Alinhamento com o pilar e radar | 8% / D23 |
| C3 | Beneficiários, alcance e equidade | 8% / D24 |
| C4 | Impacto esperado | 12% / D25 |
| C5 | Metodologia e atividades | 8% / D26 |
| C6 | Participação comunitária | 7% / D27 |
| C7 | Parcerias e complementaridade | 5% / D28 |
| C8 | Capacidade da equipa e viabilidade | 8% / D29 |
| C9 | Cronograma | 4% / D30 |
| C10 | Orçamento e custo-impacto | 8% / D31 |
| C11 | Continuidade e escala | 6% / D32 |
| C12 | Indicadores e monitorização | 5% / D33 |
| C13 | Riscos, ética e salvaguardas | 5% / D34 |
| C14 | Inovação e abordagem | 4% / D35 |

Escala original 1 inexistente/incoerente; 2 fraco; 3 adequado; 4 bom; 5 excelente, com evidência. Pontos F22:F35 = `nota / 5 × peso × 100`. Soma pesos =1 (cache IEEE 1.0000000000000002). Nota D37 = soma pontos. **Nota 1 em todos dá 20/100, não 0**. Não usar `(nota−1)/4`, nem escala 0–1. A fonte calcula soma parcial quando há qualquer nota; o código só devolve nota completa com todas as 14 notas válidas e pesos somando1. A recomendação requer também racional, elegibilidade, check financeiro e COI resolvido.

## 6. Portefólio, voto e decisão humana

`portfolio.rows=[]` inicialmente; 50 slots com fórmulas não são projetos. Nem a aplicação nem o dashboard devem pré-carregar «40 projetos» ou vencedor Ed2. Os três projetos/€100k Ed1 são históricos atribuídos à fonte em lições/orçamento/stakeholders, não Ed2.

Colunas: A rank; B ID; C projeto; D organização; E tipo; F município; G pilar; H orçamento; I pedido; J %GAMMA; K check; L elegibilidade; M:Z médias C1–C14; AA técnico /100; AB votos válidos; AC índice voto; AD final; AE recomendação; **AF decisão humana; AG montante humano; AH condições**; AI pedido acumulado; AJ cabe no fundo.

AA = `sum(médiaCritério × peso)/5 ×100`. Médias de avaliações individuais só usam matrizes completas, evidenciadas e sem COI. A normalização do voto AC é **votos do projeto / máximo de votos de um projeto ×100**, não percentagem do total de votos. Zero votos de um candidato com máximo >0 dá índice0; votação ausente ou máximo0 dá `null`. AD = técnico×C20 + índice×C21 quando há índice; se não houver voto, usa técnico, mas explicitamente **provisório**, não decisão final de seleção mista.

Ranking Excel `RANK(...,0)` preserva empates. AI acumula pedidos de candidatos prioritários/condicionais com rank ≤rank atual, incluindo todos num empate; não há desempate nem concessão parcial automática. AJ compara ao fundo disponível. O código devolve **`Fits — advisory only`**, não `Fund`, para impedir confusão com decisão. **Nunca escrever AF/AG a partir de rank, nota ou AJ.** A função de derivação não cria contrato, não paga, não escolhe ganhadores. Validar regra de um projeto por organização, critérios finais para votação, COI, condições e montante na ação humana autorizada com audit trail.

## 7. Cronograma, baseline e offsets

E:F das tarefas 1–5 (`04_Timeline` linhas7–11) são datas fixas de aprovação. Linhas12–41 calculam a partir da abertura C25; linha22 usa C25/C27 diretamente. G = fim−início+1; alertas usam a data UTC fornecida ao cálculo. Não usar `TODAY()` de caches antigos.

| Linha / tarefa | Offset início / fim relativo a C25 |
|---|---|
| 12 comité | −70 / −45 |
| 13 regulamento | −77 / −45 |
| 14 revisão Legal | −49 / −17 |
| 15 reunião comité | −21 / −17 |
| 16 radar | −70 / −17 |
| 17 plataforma | −49 / −10 |
| 18 comunicação | −28 / −3 |
| 19 vídeos | −21 / −3 |
| 20 voto verificado | +14 / +81 |
| 21 lançamento | 0 / +2 |
| 22 candidaturas | C25 / C27 |
| 23 sessões | +7 / +39 |
| 24 clínica | +14 / +51 |
| 25 elegibilidade | +59 / +72 |
| 26 avaliação | +70 / +88 |
| 27 consenso | +91 / +95 |
| 28 feedback | +95 / +102 |
| 29 pitch | +105 / +109 |
| 30 votação | +112 / +125 |
| 31 decisão | +126 / +130 |
| 32 cerimónia | +140 / +144 |
| 33 due diligence | +133 / +151 |
| 34 assinatura | +147 / +158 |
| 35 T1 | +161 / +172 |
| 36 onboarding | +161 / +179 |
| 37 check-ins | +175 / +515 |
| 38 intermédio/T2 | +303 / +348 |
| 39 final/T3 | +486 / +546 |
| 40 impacto/reporting | +516 / +607 |
| 41 revisão edição | +578 / +622 |

**K:L são baseline congelada 04/11/2026 e não se movem ao editar C25.** M:N são reais, O progresso0–1, P ID numérico da tarefa predecessora. Q início previsto = real M quando existe, senão máximo de baseline K, data atual (se não concluída) e fim previsto da predecessora+1. R fim previsto: real N; caso concluída usa L; sem início real mantém duração baseline desde Q; iniciada sem progresso usa max(L, hoje); iniciada com progresso usa hoje + round(duraçãoInclusiva×(1−progresso)). S = R−L. T concluída/atrasada ou `On track` se S≤0, `At risk` se S≤tolerância e `Recover` caso contrário. Tolerância é `00_Dashboard!F49=7`.

Dependências desconhecidas/cíclicas dão `null` e «por calcular», não fallback silencioso0. O dashboard atualiza métricas de progresso e fim/desvio; gráficos Excel, fases ponderadas e recuperação top10 permanecem preservados na fonte, mas não são executados por um motor de fórmulas genérico. A UI pode representar o Gantt a partir de E:F ou K:L/Q:R sem avaliar fórmulas.

Comunicação: datas F7:F20 dependem de C25 pelos offsets −21,−14,0,+3,+1,+2,+7, C27−14,+108,+112,+140,+170,+260,+575. Checklist E9:E31 mantém datas fixas E7/E8/E19 e offsets registrados restantes. Estas datas são planeamento WIP, não notificações/automação agendada.

## 8. Orçamento, contratos e tranches

`05_Budget!B8=C8`; B9=fundo×reserva; B10=fundo−reserva; B11=soma dos montantes **humanos** AG do portefólio; B12=disponível−atribuído. C = proporção do fundo. Custos operacionais base: 1500,1000,800,1500,3000,500; contingência10%=830; total estimado9130. São custos externos ao fundo de projetos, sujeitos à confirmação textual da secção B. Valores reais ausentes são `null`; cache C24=0 e desvio−9130 da fonte não significam operações realizadas gratuitamente.

A trajetória D35:D39 resulta em **5 edições×€100 000 =€500 000**, crescimento0%, não ≈€611k/+10%. B35 histórico Ed1 =49500+41585+8915. A sexta edição2031/B40 só será necessária se as cinco forem contadas desde Ed2, ainda a confirmar no PVS/DCAPE. A fonte declara que DCAPE condição13 não fixa número de edições nem taxa de crescimento; manter esta afirmação como atribuída ao Excel, sem pretender validação legal externa.

Contrato por `applicationId`, nunca um registo-modelo como contrato real. D=atribuição humana; E=data decisão; F=assinatura; G verifica F−E≤C17 ou pendente/atrasado. H=D×C14, K=D×C15, N=D×C16. I=F+15; L=F+180; O=F+C18×30+30. **São aproximações por dias**, não meses calendários; com C18=12, T3 prevista em assinatura+390 dias. A proposta diz «adiantamento na assinatura», enquanto a previsão usa +15 dias; conservar diferença e confirmar SLA final.

T1 requer assinatura e comprovação de cofinanciamento; T2 relatório intermédio e≥70% anterior justificada; T3 final+impacto. Datas de previsão não autorizam pagamento. J/M/P são datas reais preenchidas por operação autorizada. Q soma montantes das tranches com data paga; R=D−Q. Não derivar S=cofinanciamento provado nem T=impacto a partir de data/nota. Os relatórios/70% não têm campos numéricos completos neste template: implementar workflow/evidência separado, não inventar comprovação.

Orçamento fiscal B28:B30 soma H/K/N por ano de I/L/O previstos; C28:C30 soma pelos anos J/M/P pagos; D=previsto−pago. A fonte tem anos2027–2029; alertar se nova previsão estiver fora do intervalo em vez de apagar valores. Na derivação sem contratos/forecast, estes campos ficam `null` («por calcular»), não execução paga0 inferida.

## 9. Apoio, riscos e indicadores

Apoio por candidatura: `applicationId`, `criterionId`, colunas A:K do modelo. C1–C14 com nota≤3 recomenda ativação; ≤2 prioridade alta, 3 média, >3 baixa/sem prioridade. Apoios especiais: saúde mental, bem-estar animal, voluntariado, visibilidade e aprendizagem/reporting. São recomendações a rever, não contratos/obrigações aprovados automaticamente. A derivação relaciona apenas avaliações da mesma candidatura e sem conflito de interesses; não usa uma pontuação global de outra candidatura.

Riscos E=P×I, ambos inteiros1–5; ≥15 alto,8–14 médio,<8 baixo. Ausência de P/I dá `null`, não risco baixo. O texto de mitigação/owner/estado é preservado como WIP e nunca alterado apenas por nota de risco.

Monitorização por `applicationId`: ≥3 indicadores por projeto, cada um com unidade, **baseline explícita**, meta, valor atual, fonte/evidência, responsável/frequência. A folha18 não tem coluna owner; A47 do formulário exige owner: acrescentar no workflow de registo, mantendo clara a origem. H=(atual−baseline)/(meta−baseline). Meta=baseline ou dado em falta ⇒ `null`. Isto suporta indicadores de redução; não limitar automaticamente0–100% e não assumir baseline0. L próximo relatório =K+30 mensal,+182 semestral,+91 trimestral. Frequência ausente/desconhecida dá `null`, não trimestral por defeito silencioso.

## 10. Preservação, cálculos e diferenças conservadoras

A extração foi feita com `openpyxl.load_workbook(data_only=False)` e uma leitura independente `data_only=True`. Fórmulas comuns preservam texto; `ArrayFormula` preserva **`.text` e `.ref`**, nunca representação do objeto Python. Valores `data_only` vazios tornam-se JSON `null`, não0. Fórmulas e cache são armazenados juntos por célula. Datas Excel convertidas para texto ISO; textos com URLs e referências permanecem literais. Foram recuperadas ainda **40 validações** incluindo as estendidas x14, que o openpyxl isoladamente ignora. Não voltar a salvar o XLSX com openpyxl: poderia remover extensões.

`deriveGammaWorkbook` é pura, usa uma data UTC explícita e `structuredClone`, mantém snapshots/caches originais, faz cálculos registrados e não executa texto de fórmula. Não contém `eval`, `new Function`, motor genérico Excel nem chamada de LLM. Fórmulas não cobertas são apresentadas como `null` e incluídas em `calculation.pending` com «por calcular». Texto `calculationState:'pending'` distingue nota técnica provisória sem voto completo.

Diferenças deliberadamente conservadoras versus Excel: exigir14 notas para total; exigir7 respostas explícitas para elegibilidade; exigir evidência e COI para recomendação/médias; não assumir baseline0; guardar falta de actual financeiro como null; não classificar AJ como decisão de financiamento; ciclos/dados inválidos não resultam em aprovação. As regras humanas AF/AG, consents, cofinanciamento comprovado, relatórios, status e datas de pagamento nunca são produzidas automaticamente.

Cobertura das funções puras: `gammaWeightedScore`, `gammaEligibility`, `gammaVoteIndex`, `gammaFinalScore`, `gammaRecommendation`, `gammaFinancialCheck`, `gammaTranches`, `gammaRisk`, `gammaIndicatorProgress`, `gammaSupportPriority`, `gammaAddDays`, `deriveGammaWorkbook`. Testes unitários sintéticos ficam apenas no ficheiro de testes, não persistidos como fonte.

## 11. Checklist de implementação por backend/UI

1. Carregar JSON somente no servidor; devolver secções autorizadas sem `sourceSheets` e sem dados confidenciais por defeito.
2. Preservar estado WIP, sourceLabel e sourceStatus específicos; distinguir regras propostas de aprovação final de candidato.
3. Guardar candidatura, avaliação, apoio, contrato e indicador por registo com `applicationId`, sem formulário único global.
4. Nunca contar `templateRows`, linhas com apenas IDs, critérios, perguntas, listas ou histórico Ed1 como projetos Ed2.
5. Aplicar `deriveGammaWorkbook` após leitura/alterações, com data UTC; não sobrescrever caches de origem nem registos humanos.
6. Restringir edição de fórmulas por célula em colunas mistas; `row.values` pode guardar entradas mas `cells` é proveniência read-only.
7. Validar declaração de interesses/recusa, elegibilidade,14 notas+racional, voto verificado e pendências antes da decisão humana. Municípios/secretariado não recebem voto no comité por estarem na fonte como parceiros.
8. Confirmar limites/percentagens, um projeto por organização, anexos/salvaguardas, regulamento aprovado e orçamento autorizado no workflow de aprovação, sem automatizar ganhadores.
9. Tranches são forecasts; exigir autorização financeira e evidência dos relatórios para cada pagamento.
10. Mostrar faltas como «Sem dado»/«Por calcular» e votos ausentes como score provisório, nunca como zero factual ou ganhador aprovado.

## 12. Integração da central GAMMA na STAND — 06/11/2026

A entrada continua corporativa em **Todos os Projetos → GAMMA**. A interface organiza as 21 folhas em quatro vistas: **Visão geral**, **Programa**, **Seleção** e **Acompanhamento**. Os seletores de módulo e de secção permitem aceder a todo o conteúdo normalizado sem apresentar simultaneamente dezenas de tabelas. As notas extensas da fonte ficam recolhidas em «Mostrar conteúdo completo».

A visão geral inclui decisões abertas, progresso das 35 tarefas, fundo proposto, contagem real de candidaturas, Gantt das sete fases, próximos marcos e compromissos/pagamentos registados. Programa inclui orçamento, governação, comunicação, partes interessadas, checklist, riscos e radar de necessidades. Seleção separa candidaturas, avaliações por candidatura/avaliador, portefólio e banco de perguntas. Acompanhamento inclui apoio, contratos/tranches e indicadores. Os campos de anexos/evidências são registos de referência ou descrição: não constituem nesta ronda um novo serviço de upload e verificação documental.

O router `gamma` está montado na aplicação e usa autenticação existente. Administração e DO podem gerir registos operacionais; somente Administração altera parâmetros do programa e cria edições. PM, EE, EEP, RAA e readonly não recebem acesso a estes registos corporativos. Este âmbito de dados é independente de o alojamento ser gerido ou corporativo.

As alterações são guardadas por edição, com revisão esperada, bloqueio transacional e registo de auditoria. Conflitos mantêm o rascunho no editor e pedem atualização; não produzem falso sucesso. A tabela **`gamma_workbook_editions`** foi criada por migração aditiva. A tabela antiga **`gamma_editions`** já existente foi preservada, sem conversão nem eliminação silenciosa dos seus registos.

Foram acrescentados campos explícitos de confirmação humana e justificação nas decisões relevantes. Cálculos, notas ou importação não aprovam automaticamente candidaturas, contratos ou pagamentos. Os registos financeiros suportam acompanhamento interno; uma data de pagamento registada por um utilizador não é uma ordem bancária nem um workflow de autorização financeira completo.

Validação da versão integrada: **57 testes focados aprovados em três ficheiros** (`gamma-workbook`, `gamma-router`, `gamma-ui`), TypeScript sem erros, auditoria PT/EN sem achados e build de produção concluído. As regressões incluem fonte real, fórmulas em colunas mistas, escala 1–5, reedição de datas, confirmação humana, conflitos e exclusão do snapshot privado das respostas. O ficheiro XLSX original mantém o SHA-256 indicado na secção 1. Os textos dos registos do Excel são preservados no idioma original, identificados como fonte WIP; a navegação e os rótulos da aplicação têm PT/EN.

Na validação do browser, a nova estrutura, filtros, tabelas e editor foram confirmados com Administração. Foi guardada uma nota de proveniência em `programme-8`, sem alterar o fundo de €100 000 ou o estado `Awaiting approval`. A interface confirmou «Guardado no servidor», revisão 1, em 06/11/2026 às 10:37 UTC; o mesmo registo foi reaberto para verificar a nota persistida. Nenhuma candidatura fictícia, avaliação ou pagamento foi criado. Publicação e confirmação no domínio oficial são passos distintos da validação no preview.
