# T03 — Gateway único de IA corporativa

Implementado em 06/11/2026 no working set de `/home/ubuntu/ficha-ambiental`, a partir do plano e do diagnóstico `/home/ubuntu/claude-plan-review/T03.md`. Não foram executados Git, branch, commit, PR, push ou publicação. Não foram lidos ficheiros de configuração real, obtidos segredos, consultados catálogos, feitas queries reais à BD ou chamadas reais de modelos.

## Causa e alteração mínima

Os cinco percursos funcionais usavam dois boundaries que permitiam fornecedor implícito/alternativo e não exigiam auditoria de envio. O novo `server/ai-gateway.ts` é o único transporte IA: `AI_PROVIDER=azure_openai` explicitamente aprovado, ou `disabled`. Ausência, desconhecido, configuração incompleta ou disabled devolvem `PRECONDITION_FAILED` sem fetch IA. O gateway valida configuração em todas as chamadas; o startup corporativo reutiliza a política pura de `server/ai-policy.ts`, sem ciclos com DB/runtime.

Azure exige os nomes `AI_ALLOWED_HOSTS`, `AZURE_OPENAI_ENDPOINT`, `AZURE_OPENAI_DEPLOYMENT`, `AZURE_OPENAI_API_VERSION` e `AZURE_OPENAI_API_KEY`. Os novos exemplos em `ops/app.env.example` têm valores vazios. A política aceita apenas origem HTTPS, sem credenciais, query, fragmento ou caminho base não-root; portas não-default são recusadas. Hosts DNS são comparados exatamente, sem wildcards, suffix matching ou URLs na allowlist. Deployment é codificado no caminho e a versão via `URLSearchParams`; a URL final é revalidada. O pedido usa `redirect: "error"` e timeout de 60 segundos. Há uma tentativa, sem fallback/backoff/retry automático.

`llm-provider.ts` é apenas compatibilidade que delega no mesmo gateway e exige actor interno válido antes do envio. O transporte e catálogo `_core/llm.ts` foram desativados em todos os runtimes: nem URL legada explícita permite contornar a política; não existe default Forge. Os tipos do helper continuam disponíveis por imports exclusivamente de tipo.

## Contratos e autoria

Standards simples, Standards conjunto e LEED mantêm prompts, JSON schemas, reasoning e validadores existentes, incluindo ausência de orçamento de tokens. Ambos os imports mantêm 16384 e temperatura 0,1 e projetam localmente o texto do envelope. O modelo vem exclusivamente do deployment configurado; não há inferência a partir de catálogo Manus. `messages` são enviados sem transformação, o schema/reasoning são preservados e o envelope mantém `finish_reason` e `tool_calls`.

Os routers propagam `ctx.user.id` após autorização. Standards identifica checkpoints resolvidos internamente e usa entidade lógica com `entityId=null`; LEED usa o documento autorizado; imports usam o projeto como contexto, sem inventar submissionId. Nenhum actor é retirado de input cliente. LEED valida a disponibilidade após autorização e antes de storage IO/histórico queued.

Os catches Standards preservam o `PRECONDITION_FAILED` controlado; respostas inválidas continuam a falhar sanitizadas. LEED preserva o histórico e decisões humanas e não produz completed/análise fictícia em disabled.

## Auditoria estrita

Antes de fetch, o gateway chama `getDb` e escreve diretamente na tabela existente `auditLog`, exigindo confirmação `affectedRows === 1`; não usa o helper best-effort que pode ser no-op. Sem DB, erro de escrita ou no-op, não envia. Não há alteração a schema, coluna ou migração.

`ai_request` contém apenas correlação, timestamp, purpose fechado, actorId, entidade/ID, checkpoint IDs server-owned, provider, host aprovado, deployment, SHA-256 do **payload JSON exato enviado**, número de unidades UTF-16 desse JSON e bytes UTF-8. O digest abrange messages, prompt de sistema, JSON schema e opções efetivamente enviados. Não é apenas hash do PDF original.

`ai_response` contém apenas a mesma correlação/contexto, timestamp, estado, HTTP status numérico quando disponível, duração e número de unidades UTF-16 do envelope serializado. Não contém resposta, documento, storage URL, cabeçalhos, key, corpo de erro ou stack. O gateway não escreve em console. Exceções do fornecedor são descartadas. Falha de auditoria pós-envio é devolvida como erro sanitizado sem novo envio. Não existe atomicidade entre HTTP e BD; uma falha posterior não desfaz o envio já ocorrido.

A auditoria não substitui nem apaga armazenamento funcional de resultados/histórico autorizado. A classificação e retenção de hashes/metadados continuam a depender do DPO.

## IA desativada: comportamento real

UI PT/EN reconhece `PRECONDITION_FAILED` e orienta revisão manual. Extração Standards e upload de documentos LEED permanecem separados da análise. A UI LEED liberta locks/pending sem fabricar estado failed/completed para disabled, preserva a análise anterior e não limpa os campos da decisão humana ao tentar analisar.

LEED permite decisões humanas fundamentadas de pendência, não conformidade e não aplicabilidade. **Conformidade sem análise concluída, válida e atual continua bloqueada**, mesmo com confirmação/referência humana. Não foram alteradas citações, gaps, validação por página, comparações server-owned sem conversão, contexto/frescura, controlo de concorrência ou `humanReviewRequired=true`. Não há atribuição automática de pontos, aprovação ou certificação.

O preview de importação semanal depende da IA e não finge continuar igual em disabled: a mensagem recomenda criação/revisão manual da ficha existente. O import legado mantém o upload original anterior à chamada; falhar IA não elimina esse original.

## Testes realmente executados

Só serviços externos, storage, fetch e DB simulados, com identidades/configuração sintéticas. Sem testes contra Azure real.

1. `vitest run server/ai-gateway.test.ts server/ai-gateway-callers.test.ts server/standards-router.test.ts server/standards-document-review.test.ts server/leed-material-analysis.test.ts server/leed-material-backend.test.ts server/leed-as-built-backend.test.ts server/runtime-config.test.ts`: **8 ficheiros passaram, 294 testes passaram** (14:55:05, duração 6,41 s). Os primeiros ensaios dos novos fixtures tiveram falhas corrigidas; este é o resultado final dessa execução.
2. `vitest run server/security.test.ts server/mega-test.test.ts -t 'LLM Provider Security|PDF Import'`: **4 testes passaram**, 55 não selecionados pelo filtro; não foram desativados em código (14:55:31).

Logs: `/home/ubuntu/claude-plan-review/T03-focused-tests.log` e `/home/ubuntu/claude-plan-review/T03-legacy-contract-tests.log`.

A aceitação nova cobre configuração ausente/disabled/desconhecida, hosts semelhantes e URLs inseguras, orçamento ausente/presente, envelope/schema/reasoning, redirects 301/302/307/308 e 429/500/rede/timeout/JSON inválido sem retry, ordem/digest/correlação da auditoria, DB ausente/falha/no-op, falha de segunda auditoria, helpers legados bloqueados e os **cinco callers reais com gateway real e dependências simuladas**. Cobre autoria interna, autorização antes de egress/IO e decisões manuais LEED em disabled, mantendo conformidade sem análise negada. Os testes existentes preservam as guardas documentais negativas e de frescura/concorrência.

Não foram executados full suite, `pnpm check`, audit:i18n ou build: a medição global final pertence ao agente pai (baseline fornecido: 33 falhas preexistentes / 2665 testes, 12 ficheiros). A validação visual/browser de UI e um teste de integração contra Azure real não foram realizados. Mensagens/helper PT/EN foram verificados em testes; não se alega teste React end-to-end.

## Working set T03

Novos:

- `server/ai-policy.ts`
- `server/ai-gateway.ts`
- `server/ai-gateway.test.ts`
- `server/ai-gateway-callers.test.ts`
- `docs/CLAUDE_T03_IMPLEMENTACAO.md`

Alterados:

- `server/_core/llm.ts`
- `server/llm-provider.ts`
- `server/standards-analysis.ts`
- `server/leed-material-analysis.ts`
- `server/standards-router.ts`
- `server/runtime-config.ts`
- `server/routers.ts` — apenas import IA, trecho LEED analyseMaterialDocument e duas importações IA; exclusivamente patches cirúrgicos, sem reescrever o ficheiro
- `ops/app.env.example` — apenas novos nomes IA com valores vazios
- `client/src/components/standards/StandardsAnalysis.tsx`
- `client/src/components/standards/standards-document-review-text.ts` — consumido também por StandardsDocumentReview, sem necessidade de alterar esse componente
- `client/src/components/leed/LeedMaterialEvidence.tsx`
- `client/src/pages/WeeklyForm.tsx` — apenas feedback de erro IA e obtenção da língua para esse feedback, exclusivamente patch
- testes existentes `server/standards-router.test.ts`, `server/standards-document-review.test.ts`, `server/leed-material-analysis.test.ts`, `server/leed-material-backend.test.ts`, `server/leed-as-built-backend.test.ts`, `server/runtime-config.test.ts`
- `server/security.test.ts` — apenas bloco LLM, sem tocar no bloco auth do T01
- `server/mega-test.test.ts` — expectativa textual IA antiga substituída por gateway

Não se atribuem a T03 alterações concorrentes de auth/users/files/evidence feitas por outros agentes. Originais e históricos não foram eliminados.

## Ativação e rollback seguro

IT/DPO devem selecionar deployment/região/API version, aprovar hosts, DNS/proxy/rede/egress e retenção, configurar secret no cofre e comprovar compatibilidade com os schemas estritos e `reasoning` usados. Estes testes **não provam funcionamento Azure em produção**. A tabela de auditoria e a escrita confirmada têm de estar disponíveis; a ausência mantém fail-closed. Não há migração aplicada por esta tarefa.

A desativação segura mantém o gateway e define `AI_PROVIDER=disabled` pela IT. Não reverter para transportes antigos assumindo que disabled continuará efetivo. Uma reversão de código exige primeiro conter egress/desativar features pela IT, preservando originais e histórico. Nova conformidade totalmente sem análise IA exigiria contrato próprio de revisão documental humana por requisito e decisão de Produto/compliance fora do T03; não foi implementada nem autorizada.

## Validação integrada posterior

A coordenação executou `pnpm check`, `pnpm audit:i18n` e `pnpm build`. O primeiro check revelou uma projeção residual `llmResponse.provider` no preview de importação, incompatível com o envelope de Chat Completions. Foi corrigida para o identificador constante do único fornecedor aprovado (`azure_openai`), apenas após uma análise bem-sucedida; não se introduziu fallback. O check e o build seguintes passaram; a auditoria PT/EN passou. Persistem avisos de dimensão dos bundles. A suite global final é registada no relatório de execução, separada dos testes focados acima.
