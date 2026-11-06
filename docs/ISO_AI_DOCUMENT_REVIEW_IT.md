# Avaliação documental ISO com IA — integração IT

## Finalidade e âmbito

O avaliador compara texto autorizado de **um documento** com **um requisito de uma ISO** ou **dois requisitos de ISO distintas** em preparação conjunta, no espaço corporativo Standards / Todos os Projetos. Produz achados, excertos literais, ações sugeridas para revisão humana e notas de adequação documental entre **0 e 20**. Não é um novo modelo treinado: é um avaliador/prompt estruturado sobre o modelo existente. Não faz fine-tuning, recolha de dataset, aprendizagem automática a partir dos documentos ou treino posterior.

A fonte de critérios é exclusivamente `shared/standards-catalog.ts`: checkpoints resumidos originais, orientação e itens de evidência do catálogo interno. **Não estão disponíveis os textos normativos ISO completos licenciados.** Não se pede ao modelo que invente cláusulas de memória. A nota não representa probabilidade calibrada, percentagem de conformidade, preparação integral da organização, certificação, aprovação ou parecer de auditoria. O score aplica-se apenas ao excerto e aos itens selecionados.

Nenhum resultado modifica `standardsAssessments`, estados, evidências, planos ou aprovações. Avaliar em conjunto não implica que duas normas sejam equivalentes. A reutilização de evidência é uma hipótese a validar por um revisor humano, distinta da verificação de cada requisito.

## Fluxo e privacidade

1. O utilizador autorizado escolhe a ISO e requisito principal, e opcionalmente uma segunda ISO/requisito.
2. Pode escolher metadados de uma referência corporativa existente para identificar a origem/versionamento. Não há recuperação dessa referência: SharePoint/ACC continuam a ser os sistemas de origem.
3. Cola texto ou seleciona PDF com camada de texto. Antes de upload/processamento, aceita o consentimento explícito da interface.
4. PDF: envio base64 apenas ao endpoint de extração; o parser trabalha em memória e é destruído em `finally`. Não são usados S3, ficheiros temporários de documentos, tabelas ou OCR. Só texto é enviado ao fornecedor IA na análise posterior.
5. A análise envia numa chamada os checkpoints selecionados e o texto. Não envia metadados/URL da referência escolhida, nem outros documentos corporativos.
6. Resposta validada permanece no estado da sessão React; mutations usam `gcTime: 0` e são reiniciadas após conclusão. Ao limpar sessão ou desmontar o separador, não é criado histórico. Nenhum resultado/documento é escrito em base de dados, armazenamento, localStorage ou sessionStorage pelo avaliador.
7. O download JSON é **local, explícito e opcional**, inclui achados/excertos e metadados da referência. Cria uma cópia potencialmente sensível sob responsabilidade do utilizador. O texto integral original não é exportado.

Não há URL fetch, DNS, proxy de documentos ou tools de navegação. URLs no texto são dados inertes. A seleção de referência exibe apenas os metadados já autorizados do workspace. O consentimento é um controlo de UI, não uma alegação de fundamento legal nem prova persistida; chamadas diretas à API também devem ser abrangidas pela política da organização.

**Limpar sessão invalida respostas tardias, mas não revoga um pedido já recebido pelo servidor ou pelo fornecedor.** O conteúdo deve ser autorizado antes de submeter. “Sem persistência” descreve este avaliador/aplicação, não a retenção do fornecedor, gateway, proxy, browser ou ferramentas externas. IT deve controlar logs de HTTP/APM e confirmar contratualmente retenção, treino pelo fornecedor, localização de dados, subprocessadores e tratamento de dados pessoais. Não capturar corpos de pedidos/respostas em logging ou telemetria. O avaliador não regista texto, prompts, excertos ou erros brutos do fornecedor.

## Integração LLM e política corporativa

`server/standards-analysis.ts` usa apenas `invokeLLM` de `server/_core/llm.ts`. Não introduz fetch/cliente LLM paralelo, novas credenciais, configuração de provider própria ou fallback de modelo. Mantém `gpt-6.1-sol`, já utilizado no fluxo single e confirmado no catálogo live do projeto e no catálogo completo em 2026-11-06: JSON Schema suportado; esforço `medium` aceite. Não envia `temperature`/`top_p`.

O adaptador OpenAI-compatible atual e a sua política são o ponto único de integração IT. Na versão inspecionada, `server/_core/env.ts` expõe `STAND_RUNTIME_MODE`, `BUILT_IN_FORGE_API_URL` e `BUILT_IN_FORGE_API_KEY`, e o helper resolve `/v1/chat/completions` e `/v1/models` a partir desses valores. Configure apenas as variáveis/modos já suportados pelo helper corporativo; não copie chaves para o cliente, código, Git ou documentação. Se o helper for atualizado para um modo corporativo interno/dedicado, este avaliador herdará esse modo sem alteração da rota de chamada.

**Gate de produção IT:** confirmar que o modo/helper corporativo bloqueia processamento não autorizado e que URL/chave apontam ao gateway aprovado. Não assumir que `STAND_RUNTIME_MODE=corporate`, isoladamente, garante provider interno: na versão inspecionada o helper genérico tem fallback managed próprio se URL está vazia. Um ambiente privado deve impedir esse fallback por configuração/política central antes de permitir documentos privados; não contornar a política com configuração neste módulo. Se o modelo não existir no catálogo do gateway autorizado, não trocar silenciosamente: IT deve validar uma alteração central compatível com schema e piloto.

O helper atual não expõe `max_completion_tokens` e encaminha apenas `max_tokens`. Para evitar o erro de orçamento GPT conhecido, o avaliador não fornece o parâmetro errado nem modifica o helper. Limita input, total de evidências, tamanhos de output JSON e frequência; isto **não é um teto rígido de tokens de raciocínio ou de custo**. IT deve aplicar budgets/timeout/quotas no gateway central quando necessário. O helper pode repetir falhas transitórias segundo a sua política; uma invocação lógica não garante uma única tentativa HTTP. Não se adicionam retries de análise nesta feature.

## Contratos tRPC

Todas as operações IA/PDF são `writeProcedure`: autenticação e controlos existentes (incluindo política de 2FA/origem) mais RBAC de **Admin / Dono de Obra**. PM/RAA e restantes papéis não podem processar documentos ISO corporativos; grants de projeto não dão acesso.

### `standards.analyseJoint` — mutation stateless

```ts
{
  projectId: null,                 // obrigatório, nunca ID de projeto
  targets: [                      // 1 ou 2; ISO distintas
    { standardId: string, requirementId: string }
  ],
  text: string,                   // ≤45 000 chars; ≥30 letras/números legíveis
  language: "pt" | "en"
}
```

Input strict: campos adicionais, `sourceUrl`, `scopeKey` ou referência de projeto são recusados. Os IDs têm de corresponder a requisitos do catálogo. Evidências esperadas: 1–30 por alvo e **máximo de 30 itens no conjunto**, sem duplicados internos. Não existe `sourceEvidenceId`: metadados opcionais são selecionados e mantidos apenas na UI.

Resposta `StandardsJointDocumentResult` em `shared/standards-document-score.ts`:

- `targets[]`: `standardId`, `requirementId`, `code`, `clause`, `title`, `summary`, `findings[]`, `score`, `limitation`.
- `findings[]`, em ordem de catálogo: `{ item, outcome: "supported" | "unclear" | "missing", quote, action }`.
- `score`: `{ value, maximum: 20, rubric: "document-evidence-v1", supported, unclear, missing, total, credited }`.
- `commonNeeds[]`: `{ firstEvidenceIndex, secondEvidenceIndex, reason, outcome, credit }`; índices **zero-based** para os findings dos alvos 0 e 1. Cada evidência pode participar no máximo num par. O modelo apenas propõe índices/motivo; outcome/crédito são calculados pelo servidor.
- `extras[]`: `{ standardId, requirementId, evidenceIndices }` de todos os critérios não emparelhados, sem omissão das lacunas.
- `commonScore: number | null`, `jointScore: number`, `maximum: 20`, `rubric`, `limitation` (texto fixo do servidor).

Igualdade de família só permite investigar sobreposição substantiva; não atribui equivalência. Para famílias diferentes a lista comum tem de ser vazia. Pares semanticamente incorretos continuam possíveis apesar da validação estrutural: confirmar o motivo e critérios com um humano. As notas individuais e lacunas completas permanecem visíveis.

### `standards.analyse` — compatibilidade single

Mantém input `{ projectId:null, standardId, requirementId, text, language }` e os campos `summary/findings/limitation`. Acrescenta `score` pelo mesmo cálculo determinístico. `StandardsAnalysis.tsx` mostra indicador 0–20 e rubrica sem perder o fluxo existente. Resultados vazios não recebem uma nota.

### `standards.extractPdf`

Input strict `{ projectId:null, data:string, filename:string }`. Base64 canónico, extensão e assinatura PDF; até **6 MiB**, **150 páginas** e **45 000 caracteres** extraídos. Retorna `{ text, pages }`. PDF sem texto legível (possível scan) é recusado com instrução de OCR no sistema de origem. Não há OCR nem consulta de referências externas.

### Erros e limites

`UNAUTHORIZED` / `FORBIDDEN`: autenticação/política/RBAC; `BAD_REQUEST`: input, IDs, texto, instruções dirigidas à IA, PDF ou budgets de evidências inválidos; `TOO_MANY_REQUESTS`: limite por utilizador; `BAD_GATEWAY`: resposta do fornecedor incompleta/inválida/falha. Mensagens do fornecedor, prompts e documento não são expostos/logados pelo avaliador.

`analyse` e `analyseJoint` partilham **6 análises por utilizador por 10 minutos**; PDF permite 10 extrações por 10 minutos. Buckets mantêm apenas ID/contador/janela e têm limite de 10 000 entradas no processo. Trata-se de rate limit **por processo**, não quota distribuída; múltiplas réplicas requerem controlo central adicional. Falhas após consumo contam para o limite.

## Rubrica determinística e conservadora

| Achado            | Condição                                                             | Crédito por item |
| ----------------- | -------------------------------------------------------------------- | ---------------: |
| Suportado         | Suporte explícito do item completo com citação literal não vazia     |                1 |
| Incerto           | Evidência textual relevante, parcial ou ambígua, citada literalmente |              0,5 |
| Em falta          | Nenhuma prova textual relevante; quote vazia                         |                0 |
| Sem prova textual | Não recebe crédito; saída supported/unclear sem citação é recusada   |                0 |

`nota = round(20 × soma(créditos) / quantidade_itens, 1 decimal)`.

Exemplo: 1 suportado + 1 incerto + 1 em falta → 10/20. Todos os itens têm peso igual. Um resultado de 20/20 significa apenas que o modelo classificou todos os itens fornecidos como documentalmente suportados; não valida autenticidade, implementação, atualidade ou conformidade. Uma citação literal pode ainda ser irrelevante ou enganadora: validação literal não substitui juízo humano.

Para um par comum, crédito = mínimo dos dois créditos. Nota comum = 20 × média dos créditos mínimos dos pares, arredondada a 1 decimal. Se não há pares, `commonScore=null` (não zero arbitrário e não equivalência presumida). **Nota conjunta = mínimo das notas dos requisitos e da nota comum, quando existe**. Nunca se usa média para esconder a ISO mais fraca. Uma única ISO resulta na sua nota individual.

O modelo não gera score. O servidor valida JSON strict, `finish_reason="stop"`, conteúdo string completo, contagem e ordem de alvos/itens, IDs exatos, citações literais por `text.includes(quote)`, citação não vazia em supported/unclear, quote vazia em missing e pares únicos/dentro dos limites. Qualquer falha invalida o resultado inteiro, sem nota fabricada ou sucesso parcial. A limitação é sempre do servidor.

## Montagem de UI

```tsx
import { StandardsDocumentReview } from "@/components/standards/StandardsDocumentReview";

// Corporate workspace only. Mount lazily while tab is active.
{
  tab === "ai-review" && (
    <StandardsDocumentReview
      workspace={workspace}
      canWrite={workspace.canWrite}
    />
  );
}
```

Não montar em TabsContent inativo/`forceMount`, nem em workspace de projeto. A UI faz apenas mutations quando solicitadas; não faz queries próprias. Mantém estados de erro/loading, consentimento e descarte de respostas obsoletas ao alterar documento, alvos, referência, língua, acesso, limpar sessão ou desmontar. Mudar seleção reinicia consentimento. Alterar o documento durante um pedido invalida a resposta antiga; limpar não cancela processamento já recebido.

## QA e calibração

Testes focados: `server/standards-document-review.test.ts` (rubrica, uma/duas ISO, RBAC, limites, schema strict, IDs/contagens, citações, pares e ausência de persistência) e `server/standards-document-review-ui.test.ts` (consentimento, seleção, referência metadata-only, indicadores, loading, erros, scan e respostas obsoletas). Regressão backend: `server/standards-router.test.ts`.

Comando: `pnpm exec vitest run server/standards-document-review.test.ts server/standards-document-review-ui.test.ts server/standards-router.test.ts` — **146 testes passaram**. A regressão UI single `standards-ui.test.ts -t "opens corporate AI analysis"` também passou. `pnpm check` e `pnpm audit:i18n` também passaram na validação desta entrega. Não houve browser, commit, publicação ou migração nesta implementação.

Em **2026-11-06**, foi feita **uma única invocação live** pelo helper existente com texto explicitamente marcado **EXPLICIT SYNTHETIC TEST**, sobre uma empresa fictícia, sem qualquer documento privado. ISO 9001/ISO 14001, checkpoints de contexto: saída validada, 3 findings por alvo (todos incertos), 10/20 cada, 1 par comum, nota comum e conjunta 10/20. Foi registado apenas este resumo de QA, não corpo/resposta documental. Não é calibração ou demonstração de precisão.

**Antes de uso operacional**, IT e especialistas humanos devem constituir um conjunto autorizado/anonimizado de documentos rotulados por item (suportado/incerto/em falta), com revisão dupla/adjudicação e exemplos positivos, negativos, parciais, desatualizados, contraditórios e de prompt injection. Separar conjunto de desenvolvimento e validação; medir precisão/recall por classe, falsos suportados, relevância de citações, MAE das notas, desacordo humano, estabilidade entre execuções, línguas e qualidade dos pares comuns. Verificar que aspirações e meras menções não geram supported. Fixar versão do catálogo, prompt, rubrica e modelo para comparação; revalidar alterações. Não transformar o score em probabilidade ou estabelecer limiar automático de aprovação sem evidência/validação e governação adicional. Não existe treino/batch de documentos reais nesta entrega.

## Integração final na central ISO

Em 2026-11-06 foi montado o separador **Análise IA · 0–20** exclusivamente em **Todos os Projetos → Standards**. Desmontar ou limpar descarta o resultado da interface. As matrizes individuais mantêm-se separadas e não recebem este avaliador corporativo.

A central dá prioridade a **Normas a preparar**, escolhidas explicitamente pelo Admin e ordenadas pelo próximo marco com data real. **Outras normas disponíveis** permanecem abaixo em lista compacta; consultar uma norma não a seleciona. Sem normas escolhidas, a central apresenta as etapas e um botão para começar, sem escolher ISO ou preencher datas automaticamente.

A timeline apresenta início, preparação/documentação, auditoria interna e auditoria externa/meta. Para referenciais não certificáveis, adapta os rótulos para revisão ou verificação técnica. O plano permite início e marcos opcionais, responsável e objetivo por ano ou data. Um objetivo anual não é convertido num dia fictício. Uma data passada é marcada para confirmar, nunca como auditoria concluída; verificações internas não significam certificação externa.

Migração aditiva revista e aplicada à base de desenvolvimento: `drizzle/0082_handy_tinkerer.sql`, com três colunas `bigint` opcionais em `standards_plans`: `preparationAt`, `internalAuditAt`, `externalAuditAt`. Aplicar pelo processo de migrações do IT no ambiente de destino. Valores são timestamps UTC; datas preenchidas são validadas e o merge é revalidado na transação. Ausência preserva o valor anterior, `null` limpa explicitamente. Não houve criação de objetivos de certificação fictícios na validação.

**Validação integrada:** 8 ficheiros / 276 testes distintos aprovados, cobrindo datas/ordem, rubrica, análise individual/conjunta, RBAC, montagem/desmontagem e a entrada corporativa. `pnpm check`, `pnpm audit:i18n` e `pnpm build` passaram. Um mock antigo de cabeçalho/projeto foi atualizado para refletir a matriz individual preservada; o teste corrigido foi novamente executado com sucesso. Não foi repetida a suíte completa da aplicação.

Foi efetuada também **uma análise conjunta pelo botão normal do browser do preview**, apenas com um excerto explicitamente fictício de controlo documental. ISO 9001 e ISO 14001 devolveram 10/20 cada, dois pares de necessidades comuns, 10/20 comum e conjunto, com citações/ações visíveis e sem erros da interface. O texto admitia não conter registos de execução; os seis achados foram apresentados como incertos, não como aprovação. O resultado foi limpo na interface e não alterou avaliações. Este teste é adicional à invocação sintética do desenvolvimento descrita acima; nenhum deles mede precisão ou calibração em documentos reais.

No browser Admin, **Preparar → ISO 14001** abriu os campos de início, preparação, auditoria interna e auditoria externa. Todos estavam vazios e a norma não estava selecionada por defeito. **Cancelar** fechou sem gravar; a consulta de leitura confirmou que continuavam a existir zero planos corporativos. A gravação transacional foi coberta pelos testes, mas não foi criado um objetivo real no browser: a escolha de ISO e datas cabe à Administração. Estes testes visuais foram realizados no preview, não constituem confirmação de publicação no domínio oficial.
