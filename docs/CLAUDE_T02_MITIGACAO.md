# T02 — Mitigação parcial de integridade da evidência semanal

**Data:** 06/11/2026. **Estado:** vias diretas de upload mitigadas e retiradas suspensas; T02 não está encerrado integralmente. Não se declara que todos os P0 estão resolvidos.

Esta nota documenta a implementação local feita pelo responsável do projeto e a validação isolada dos testes T02. O diagnóstico de referência é `/home/ubuntu/claude-plan-review/T02.md`, que demonstrou adições em estados fechados, limpeza involuntária de respostas no upload e eliminações físicas sem auditoria. Os testes agora verificam a mitigação efetivamente presente, não a solução completa inicialmente proposta.

## 1. Âmbito desta entrega de testes/documentação

Foram criados apenas estes ficheiros no projeto:

- `server/evidence-lock.test.ts` — callers reais de `appRouter` para `files.upload`, `files.delete` e `evidence.delete`, elegibilidade pura do frontend e inspeção complementar de fonte.
- `server/weekly-evidence-data.test.ts` — execução do helper real de persistência com `getDb` totalmente simulado e um double transacional em memória.
- `docs/CLAUDE_T02_MITIGACAO.md` — esta nota.

Não foi alterado código da aplicação, schema ou qualquer teste preexistente por esta entrega. T03 e os seus módulos de IA são alheios ao âmbito e estão isolados por mocks, não corrigidos ou validados aqui. Não foram usados segredos, ficheiros `.env`, BD real, rede, storage real ou modelos. Não houve browser, Git, PR, publicação, instalação de dependências, geração/aplicação de SQL, execução da suíte global, `pnpm check` ou build por esta tarefa.

## 2. Comportamento implementado e verificado

### Autorização e estados nas três vias

A API conserva autenticação, acesso ao projeto/módulo `ficha`, isolamento por empresa segundo a política existente e vínculo da medida ao catálogo `weekly` do projeto da ficha. A guarda de escrita da medida agora também antecede a retirada de ficheiro e de imagem, usando `response.measureId`; IDs recebidos não substituem autorização.

EE e RAP só escrevem medidas atribuídas ao respetivo papel. RAA, observador, PM, user e EE parceiro não podem alterar evidência no circuito normal. Admin/DO mantêm a política elevada existente, mas não contornam módulo desativado nem medida inexistente no catálogo weekly; motivo não concede acesso adicional. Os testes de projeto não atribuído e empresa alheia exercitam utilizadores sem privilégio global, sem inventar restrições novas ao âmbito global Admin/DO.

| Estado da ficha | Upload EE/RAP autorizado pela medida | Upload Admin/DO autorizado pelo âmbito | Retirada de ficheiro/imagem |
|---|---|---|---|
| `draft`, `rejected` | Permitido | Permitido | **Suspensa** após validação de escrita: `PRECONDITION_FAILED` |
| `submitted`, `under_review`, `approved` | Negado: `BAD_REQUEST` | Permitido apenas com motivo normalizado de 10–500 caracteres | Sem motivo válido: negada; com motivo Admin/DO válido: **suspensa**, `PRECONDITION_FAILED` |
| `deleted` ou desconhecido | Negado | Negado, inclusive com motivo válido | Negada; não chega a retirar nem a apagar |

As negações por papel/âmbito devolvem `FORBIDDEN`; dados ausentes podem devolver `NOT_FOUND`, e sessão ausente `UNAUTHORIZED`. O máximo de 500 caracteres também é validado pelo input tRPC após `trim`. Nos estados fechados, ausência, vazio, só espaços e 9 caracteres são recusados; 10 e 500 são válidos; 501 é recusado. Para retirada, «válido» significa apenas superar a política de correção: **nunca significa sucesso de remoção nesta versão**.

Quando a recusa ocorre no precheck de autorização/estado, não há sanitização, storage, associação, upsert ou escrita de auditoria de sucesso. Um upload autorizado mas recusado pela sanitização pode gerar o log separado `file_upload_blocked`; não grava evidência nem faz upload ao storage.

### Upload sem limpar resposta, com auditoria na mesma transação

`files.upload` não chama `upsertMeasureResponse`. Após a autorização preliminar e sanitização, usa `storagePut` e entrega a **chave efetiva devolvida**, não a chave solicitada, a `insertWeeklyEvidenceFileSafely`.

O helper real de `server/weekly-evidence-data.ts`:

1. Falha se `getDb` não devolver BD disponível.
2. Abre uma transação e seleciona a ficha com `select → from → where → limit(1) → for("update")`.
3. Revalida projeto, empresa e política de papel/estado/motivo usando a ficha relida sob lock.
4. Procura a resposta pelo par submissão/medida. **Não faz UPDATE** de uma resposta existente: preserva id, estado C/NC/I/NA/null, observações e timestamp.
5. Cria resposta vazia, com `status: null` e `observations: null`, somente quando ausente.
6. Insere em `evidence_files` e grava `evidence_file_added` por meio do mesmo `tx`. A auditoria contém ator, entidade/id da evidência e submissão/resposta/medida/projeto/empresa, estado, motivo normalizado e chave efetiva.
7. Só devolve o resultado depois da conclusão da transação. Erro de insert ou auditoria rejeita a operação; o double demonstra rollback sem publicar alterações parciais.

O log genérico de sanitização `file_upload` é separado e best-effort; **não é prova de associação persistida nem substitui `evidence_file_added`**. O teste simula a ordem e o rollback do callback transacional; não prova sozinho comportamento físico do motor MySQL/TiDB ou atomicidade distribuída BD+storage.

### Retirada fail-closed, sem soft delete implantado

`files.delete` e `evidence.delete` revalidam escrita/medida/âmbito/estado e terminam em `assertWeeklyEvidenceRemovalAvailable` quando a política de escrita é satisfeita. A resposta é `PRECONDITION_FAILED`, com aviso de suspensão até IT/DBA ativar a solução completa.

Os testes verificam que `deleteEvidenceFile`, `deleteEvidenceImage`, outros helpers legados de escrita e qualquer remoção de objeto nunca são chamados. As fixtures originais são preservadas. **Não há retirada lógica ativa, tombstone, auditoria de remoção ou sucesso de delete a declarar.** Helpers físicos residuais em `db.ts` não foram eliminados por esta entrega e não devem ser reutilizados como forma de contornar a suspensão.

### Frontend e origens de evidência

A elegibilidade usa a função pura `canEditWeeklyEvidence`, separada da edição genérica da resposta. O fonte do `WeeklyForm` inclui motivo Admin/DO nos estados corrigíveis e cópia PT/EN sobre bloqueio e preservação. Os controlos de retirada de imagem/ficheiro foram removidos, não apenas escondidos para um papel.

Fotografia e anexo usam `trpc.files.upload`, com leitura base64 e sequência `await` por ficheiro, libertando o indicador em `finally`. O `onSuccess` invalida queries de ficheiros/respostas e apresenta confirmação; não chama save/upsert. O endpoint HTTP legado `/api/upload/evidence` continua 410 e não deve ser reativado.

Novas fotografias continuam a ser gravadas em **`evidence_files`**. Imagens antigas/importadas de `evidence_images` continuam a ser lidas; imagens novas podem ser apresentadas a partir dos ficheiros. O contrato storage devolve URL privada same-origin `/api/storage/object/<key>`. A inspeção de fonte confirma os caminhos/URLs, mas não é teste de autorização do endpoint privado ou de browser.

Os candidatos da inspeção mensal e dos relatórios de obra LEED já consultam **ambas** as tabelas, com discriminação `sourceKind`. Não se criou outra origem nem se reescreveram snapshots. Esta constatação é inspeção complementar de fonte; os novos testes T02 não executam esses módulos nem provam integralmente o circuito mensal/LEED/RDCD.

## 3. Testes executados e resultado exato

Comando executado exclusivamente para os dois novos ficheiros, a partir de `/home/ubuntu/ficha-ambiental`:

```bash
env -i PATH="$PATH" HOME=/home/ubuntu LANG=C.UTF-8 NODE_ENV=test \
  pnpm exec vitest run server/evidence-lock.test.ts server/weekly-evidence-data.test.ts
```

O ambiente filho foi limpo e os valores de configuração usados nos módulos testados são fictícios. `./db` é mock total via `vi.mock`, sem `importOriginal`; helpers inesperados falham fechado. No teste de callers, configuração, storage, sanitização, email, MFA/session e transportes de IA estão isolados; o `appRouter`, middleware e handlers T02 executados são os reais. No teste de helper, `getDb` devolve exclusivamente o double transacional; `fetch` está bloqueado em ambos os ficheiros.

**Reexecução final, Vitest 2.1.9, início 15:00:45 UTC em 06/11/2026:**

| Ficheiro | Resultado |
|---|---:|
| `server/evidence-lock.test.ts` | 679 passaram |
| `server/weekly-evidence-data.test.ts` | 45 passaram |
| **Total** | **724 passaram; 2 ficheiros passaram; 0 falhas** |

A primeira execução apresentou 8 falhas exclusivamente no matcher de ordem de chamadas (`toHaveBeenCalledBefore`, indisponível nesta versão). O teste foi ajustado para `mock.invocationCallOrder`; nenhuma aplicação foi alterada para fazer o teste passar. O log da reexecução está em `/home/ubuntu/claude-plan-review/T02-tests.log`.

O elevado número de casos resulta de matrizes de papéis, estados e limites de motivo, inclusive concordância UI/servidor, não de 724 integrações independentes. Os callers testam resultados normativos nas três vias; a inspeção de fonte complementa, **não substitui**, a prova de comportamento. O lookup simulado da medida verifica o contrato `(measureId, projectId, "weekly")` e devolve ausência para IDs fora desse catálogo; não executa SQL real do catálogo.

Cobertura transacional específica: ordem do lock antes da resposta/inserts, preservação de resposta existente, criação vazia se ausente, reutilização em duas adições sequenciais, mesma conexão/tx para arquivo/auditoria, revalidação quando o precheck draft ficou obsoleto, rejeição por mudança de âmbito, barreira no lock sem commit antecipado, falha de arquivo, falha de auditoria e BD null/rejeitada. A reutilização testada é sequencial: não se afirma teste de interleaving de dois uploads ou de concorrência real contra uma BD.

**Baseline global fornecido pelo responsável:** 33 falhas antigas / 2665 testes. Este baseline não foi reexecutado nem reclassificado por esta tarefa. O resultado verde restrito aos dois ficheiros não significa que a suíte global, check ou build estejam verdes.

## 4. Pendências obrigatórias antes do encerramento integral

| Pendência | Limite atual / tratamento necessário |
|---|---|
| **Soft delete nas duas famílias** | Continua pendente. Requer desenho aprovado, migração aditiva IT/DBA e retirada lógica/auditoria atómica para `evidence_files` **e** `evidence_images`, com preservação de identidade/chave/metadados/original e regra definida de repetição. Até lá, manter suspensão. |
| **Filtros de fontes ativas** | Não implantados para tombstones de evidência. Quando existirem, revisar helpers, SQL direto, exportações/PDF, candidatos mensal/LEED, seleção por id e autorização storage. Distinguir nova associação ativa de consulta histórica autorizada; preservar snapshots/referências já congeladas. |
| **T14 — recuperação** | A recuperação que repõe draft pode reabrir ficha anteriormente aprovada. Não declarar integridade do ciclo de vida concluída até preservar estado/decisão anteriores e validar esse circuito. |
| **T10 — conteúdo/MIME** | O bloqueio de estado não resolve validação de conteúdo, deteção de tipo, MIME declarados, formatos e todos os caminhos de ingestão. A sanitização real foi mockada, não certificada nestes testes. |
| **Transições/concorrência e autorização no commit** | O lock/recheck do helper foi exercitado com double. Ainda falta validação de integração do protocolo com submit/review/resubmit/recuperação e do motor DB. Autorização de projeto/módulo/responsabilidade da medida ocorre no precheck do router; o helper relê âmbito da ficha e política, mas não relê catálogo/atribuição da medida ou alterações simultâneas dessas permissões. |
| **Ingestão/import/histórico** | Nenhuma política de criação histórica/import foi redesenhada ou testada aqui. Não copiar uma guarda de edição de ficha existente cegamente para a criação inicial atómica, nem alterar autoria/revisão/snapshots silenciosamente. |
| **Browser/storage real** | Pendente integração autorizada para renderização, interação, mensagens e acesso privado real, além de staging/DBA. Os testes atuais não fazem essas chamadas. |

**Nenhum SQL foi aplicado e nenhuma coluna nova de evidência é consultada por esta mitigação.** O schema atual de ambas as tabelas de evidência continua sem `deletedAt`, `deletedBy` e `deletedReason`. O helper usa as tabelas/colunas existentes. Não ativar projeções Drizzle ou filtros de colunas futuras antes de confirmação da migração pelo DBA; um toggle apenas no WHERE não protege um `select()` que projete colunas ainda ausentes.

## 5. Falhas depois do upload e preservação IT

O storage precede o commit BD. Se o upload físico terminar e o lock/recheck, insert ou auditoria impedir a persistência, a mutation não devolve sucesso e não associa evidência à ficha. O objeto pode ficar **não referenciado/órfão**. Não há transação distribuída nem compensação que apague o original.

Preservar esse objeto para a política de retenção, reconciliação e investigação IT; não o apagar automaticamente, não o associar à força e não publicar o seu conteúdo. Um log genérico de segurança pode existir sem associação de negócio. O teste de caller demonstra falha da persistência com storage simulado concluído, sem registro de associação e sem qualquer chamada a remoção do objeto.

## 6. Rollback

**Reverter o patch para o comportamento anterior reintroduz o risco e não é recomendado:** pode restaurar upload sobre estado fechado, limpeza de respostas e eliminação física sem histórico. O rollback operacional deve manter as mutations de retirada suspensas/fail-closed e preservar os controlos já introduzidos, ou exigir um plano específico revisto por IT/DBA e responsável de compliance.

Não apagar dados, objetos ou snapshots, não reduzir isolamento/autorização e não remover futuras colunas de histórico como forma de reversão. Uma eventual ativação de soft delete precisa de estratégia coordenada de compatibilidade/rollback antes do release. Esta entrega não executa nem autoriza deployment ou rollback.
