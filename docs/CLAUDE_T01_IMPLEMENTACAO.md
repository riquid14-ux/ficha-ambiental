# Claude T01 — Projeção segura de utilizadores

**Data:** 06/11/2026. **Achado:** SEC-01. **Estado:** implementação mínima concluída; testes de contrato T01 passaram. A validação global final cabe ao agente principal. Não se declara a segurança total da aplicação resolvida.

## Causa e risco

O diagnóstico concluído em `/home/ubuntu/claude-plan-review/T01.md` confirmou duas respostas excessivas: `users.list` devolvia linhas completas de `users`, e `auth.me` retirava apenas `passwordHash` e `totpSecret`, conservando os campos de recuperação de palavra-passe. O contexto de autenticação contém a linha interna completa e o serializer não a sanitiza implicitamente.

A listagem administrativa podia transmitir hashes de palavra-passe e sementes TOTP ao papel autorizado. A identidade do próprio utilizador podia transmitir `passwordResetToken` e `passwordResetExpiry`, incluindo retenção pelo consumidor de `auth.me` em armazenamento local. O token persistido é um hash; esta evidência não demonstra que esse valor permita executar um reset. Não houve inspeção de contas, armazenamento real, credenciais ou produção.

`lastTotpStep` não existe no esquema atual: a sua remoção é preventiva, testada com uma propriedade artificial, sem referência a coluna/SQL nova. A lista negativa cobre os campos conhecidos, não todos os possíveis campos confidenciais futuros; qualquer expansão de `User` requer revisão de sensibilidade.

## Alterações e limites

- **Novo `server/user-projection.ts`:** exporta `SENSITIVE_USER_FIELDS`, `SafeUser` e `toSafeUser`. A projeção copia a linha e remove `passwordHash`, `totpSecret`, `passwordResetToken`, `passwordResetExpiry` e `lastTotpStep`, incluindo propriedades com valor `null`. `totpEnabled` é sempre booleano. O tipo omite também `totpEnabled` antes de a reintroduzir, evitando a interseção `number | null` com `boolean` que produzia `never`. Não se usam casts para mascarar esse contrato.
- **`server/routers.ts`:** apenas um import e os retornos de `auth.me` e `users.list` foram alterados por patches localizados. `users.list` mapeia todas as linhas por `toSafeUser`; mantém `adminProcedure` e `assertAdminOnly`, portanto continua exclusiva do Admin. `auth.me` conserva `null` sem sessão e reintroduz exclusivamente `passwordHash: !!passwordHash` como indicador booleano legado, nunca o hash textual. O DTO e a lista administrativa não contêm sequer essa chave.
- **Novo `server/user-projection.test.ts`:** callers de `appRouter` e middlewares reais, com mock total de `db` antes de importar o router. Helpers inesperados falham fechado; não há `importOriginal`. Configuração e integrações são simuladas, `fetch` fica bloqueado e as fixtures são inteiramente fictícias. Subrouters alheios são isolados, não reimplementam os handlers sob teste.
- **`server/security.test.ts`:** apenas a expectativa obsoleta de desestruturação literal em `auth.me`, e o comentário correspondente, foram adaptados para reconhecer a chamada à projeção. O contrato comportamental é comprovado na suíte nova. Não foram alteradas expectativas de IA nem desativados testes.

Não foram alterados DB/helpers internos, schema, migrações, políticas de autenticação, UI, dados ou fluxos legados. `getAllUsers`, `getUserById` e `getUserByOpenId` continuam a devolver linhas internas brutas para os fluxos que delas precisam. Nenhum Git, branch, commit, push, PR, publicação ou deployment foi efetuado. Outras regiões do router permanecem sob responsabilidade dos restantes agentes.

## Testes e números reais

Comando autorizado executado:

```bash
pnpm exec vitest run server/user-projection.test.ts server/security.test.ts server/admin-management-access.test.ts
```

| Ficheiro | Resultado medido |
|---|---:|
| `server/user-projection.test.ts` | **38/38 passaram** |
| `server/admin-management-access.test.ts` | **3/3 passaram** |
| `server/security.test.ts` | **25/28 passaram; 3 falharam** |
| Total desta execução | **66 passaram / 69; 3 falharam; 2 ficheiros passaram e 1 falhou** |

As três falhas são exclusivamente do grupo **LLM Provider Security**: `should support Azure OpenAI as secure alternative`, `should support multiple LLM providers`, `should auto-detect provider when set to auto`. As expectativas textuais procuram os nomes `AZURE_OPENAI_ENDPOINT`, `callAzureOpenAI` e o literal `"auto"` em `llm-provider.ts`. Na execução, esse ficheiro já encaminhava para `callApprovedAi`, fruto do trabalho concorrente fora de T01. Não foram classificadas como resolvidas nem atribuídas às 33 falhas da baseline sem comparação global. Todos os testes do grupo de exposição de dados sensíveis passaram, incluindo a expectativa adaptada de `auth.me`.

Foi feita uma segunda execução somente dos contratos T01 e gestão administrativa:

```bash
pnpm exec vitest run server/user-projection.test.ts server/admin-management-access.test.ts
```

**Resultado: 41/41 passaram, 2/2 ficheiros passaram.**

Logs: `/home/ubuntu/claude-plan-review/T01.implementation-vitest.log` e `/home/ubuntu/claude-plan-review/T01.implementation-contracts.log`.

A suíte nova cobre pureza em fixture congelada, projeção repetível, ausência das cinco chaves mesmo com valores nulos, booleanização de `totpEnabled`, assertions tipadas `satisfies`/`expectTypeOf`, hash presente/ausente em `auth.me`, identidade nos nove papéis, `null` anónimo, lista Admin com vários itens e varredura recursiva de chaves/valores. Confirma ainda `FORBIDDEN` para os oito papéis não Admin (`user`, `ee`, `ee_partner`, `raa`, `rap`, `dono_obra`, `observador`, `pm`), `UNAUTHORIZED` anónimo, e recusa antes de consultar dados nas barreiras de troca obrigatória de palavra-passe e inscrição 2FA ultrapassada. Os contratos explícitos já diagnosticados também têm testes de regressão, sem expandir o inventário.

**Baseline recebida, não repetida:** 33 falhas / 2665 testes, 12 ficheiros com falhas; tipos, i18n e build pré-alterações passaram. Não foram executados `pnpm check`, `pnpm audit:i18n`, `pnpm build` ou testes completos por este agente. A configuração global exclui `*.test.ts`; as assertions tipadas estão registadas na suíte, mas Vitest normal não constitui uma execução independente do compilador sobre testes. A validação final de tipos e do conjunto do projeto fica sob coordenação do agente principal.

## Projeções verificadas — inventário fechado do diagnóstico

A lista abaixo reproduz os caminhos verificados no diagnóstico T01; não representa uma auditoria universal nem um novo inventário.

| Caminho | Situação e preservação |
|---|---|
| `users.list` | Corrigido com `map(toSafeUser)`; sem chave `passwordHash`; Admin ONLY preservado. |
| `auth.me` | Corrigido com `toSafeUser`; `null` e exceção booleana `passwordHash` preservados. |
| `profile.get` | Seleção explícita de `id`, `name`, `fullName`, `jobTitle`, `email`, `role`; teste real de regressão. |
| `partners.list` | Seleção explícita de identidade/configuração; teste real de regressão. |
| `projects.getUsers` / `db.getProjectUsers` | Associações `projectUsers`, não linhas `User`; teste real de retorno e parâmetro de projeto. |
| `projects.allUserAssignments` | Associações de projetos; teste real de regressão. |
| `monitoringPlans.responsibleCandidates` | Seleção explícita de quatro campos de identidade/papel; teste real de regressão. |
| `projectPhases.responsibleCandidates` | Seleção explícita e acesso ao projeto preservados; teste real de regressão. |
| `phaseMeasures.responsibleCandidates` | Seleção explícita e acesso ao projeto preservados; teste real de regressão. |
| `auth.pendingAccounts` | SQL seleciona só `id`, `name`, `email`, `createdAt`; não alterado, não executado neste trabalho. |
| `auth.login`, `auth.verify2FA`, `auth.register`, `auth.changePassword`, `profile.update`, `users.assignCompany`, `users.updateRole` | Retornos de flags/IDs/mensagens/sucesso, não linhas `User`; não alterados. |
| `db.getNotificationRecipients`, `listNotificationRecipientsByProject` | Join seleciona nome/email e metadados; não alterados. |
| Candidatos LEED e Reporting Control | Seleções explícitas em `leed-site-reports-data.ts`, `reporting-control-data.ts`, `reporting-control-router.ts`; não alteradas. |

Exceções funcionais separadas, já documentadas no diagnóstico: `auth.setup2FA` devolve dados de provisionamento `{ qrCode, secret, uri }` ao próprio utilizador e `auth.adminResetPassword` devolve `tempPassword` ao Admin. Não foram removidas, testadas como totalmente seguras nem declaradas resolvidas nesta tarefa. A exceção booleana de `auth.me` não autoriza devolver o hash, nem reintroduzir a chave na listagem.

## Rollback e seguimento

Reverter **apenas** o import de `toSafeUser`, as alterações nos retornos de `auth.me`/`users.list`, a expectativa adaptada de `security.test.ts` e os ficheiros novos de T01. Em trabalho concorrente, não substituir `routers.ts` inteiro nem reverter alterações de outros agentes. Não há dados nem migrações a reverter. O rollback reabre a exposição confirmada e exige avaliação de Segurança.

A correção não elimina automaticamente dados anteriormente retidos em clientes. Segurança/IT decide a avaliação de exposição anterior, eventual reinscrição 2FA e medidas de retenção/limpeza. T02/T03 e a segurança global não foram dadas como resolvidas por esta implementação de T01.
