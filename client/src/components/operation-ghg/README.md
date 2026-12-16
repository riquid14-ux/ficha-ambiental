# Integração GHG

## Servidor

Importar `createGhgRouter` de `server/ghg-router.ts` e montar no router principal:

```ts
ghg: createGhgRouter({ assertOperationAccess, assertAdminOnly });
```

O callback de leitura deve verificar o módulo Operação e o acesso ao projeto. Todas as mutações repetem o callback e verificam `user.role === "admin"`, além de chamar `assertAdminOnly`. Não é concedido acesso por um papel apresentado pelo cliente.

A chave em `app_settings` é **`ghg_v1_project_${projectId}`**. Reservar o prefixo `ghg_` nas APIs genéricas de definições, exportação e edição para não permitir contornar os guards deste router. Não exige DDL nem seed; row ausente devolve inventário vazio.

Procedimentos tRPC:

- `ghg.workspace({ projectId, year? })`: query protegida. Devolve `{ schemaVersion, version, settings, data, imports, updatedAt, summary }`.
- `ghg.previewImport({ projectId, filename, base64 })`: mutation administrativa, **sem persistência**. Devolve `{ version, data, sha256, format, warnings, counts, summary }`.
- `ghg.commitImport({ projectId, filename, base64, expectedVersion, previewSha256, confirmedProductionData: true, confirmedReplace: true })`: revalida o ficheiro e SHA-256; substitui apenas os dados, preservando definições; acrescenta metadados e avança versão.
- `ghg.saveSettings({ projectId, expectedVersion, settings })`: guarda configurações completas validadas pelo contrato `ghgSettingsSchema` em `shared/ghg.ts` e avança versão.

As escritas criam primeiro um placeholder com `INSERT IGNORE` e bloqueiam a row com `SELECT ... FOR UPDATE`, dentro da mesma transação. Isto serializa também primeiras gravações concorrentes; a operação perdedora encontra a versão atualizada e recebe `CONFLICT`. O placeholder nunca é confirmado sozinho: qualquer falha reverte a sua criação.

O inventário e a auditoria são guardados na **mesma transação**, através de `tx.insert(auditLog).values(...)`; não é usado o helper externo `db.insertAuditLog`. Uma falha de auditoria reverte também a primeira inserção ou a atualização do inventário, incluindo a versão. A auditoria identifica ator, ação e projeto, mas o conteúdo auditado contém apenas versões e SHA-256, nunca linhas confidenciais nem caminhos locais.

## Cliente

Importar o default de `@/components/operation-ghg/OperationGhgTab` e montar dentro do `TabsContent` da Operação:

```tsx
<OperationGhgTab projectId={projectId} />
```

O componente usa os hooks `trpc.ghg.*` e exige a montagem do router acima para a inferência TypeScript. Não cria provider, menu ou rota; a integração exterior pertence à página Operação. Texto PT/EN é selecionado pelo `useLanguage`, com tradução existente para o botão Guardar Alterações. Os gráficos Recharts têm uma tabela mensal alternativa.

## Importação e privacidade

Aceita `.xlsx` do Inventario recebido (`Energia_FINOPS`, `Residuos_eGAR`, `Residuos_FINOPS`, cabeçalhos na linha 4) ou do formato Emissoes_Dados (`energia`, `egar`, cabeçalhos na linha 1). Valida os cabeçalhos e os dados numéricos; fórmulas nunca são executadas. Uma fórmula sem resultado cached é tratada como dado ausente.

Usa apenas atividades, código e-GAR, data de transporte, operação e pesos. Não guarda caminhos locais, operadores, nomes pessoais, origens livres, logs do pipeline, links Microsoft ou emissões pré-calculadas das folhas. O nome base do ficheiro, o SHA-256, o utilizador, o instante e as contagens são guardados como metadados. Não há fetch de URLs nem conexão Microsoft 365. Estados de origem são apenas manual/configurado/pendente e nunca “ligado”.

Limites: 2 MB comprimidos, 16 MB descomprimidos, 500 entradas ZIP; macros, encriptação e externalLinks rejeitados. Até 600 meses de energia, 600 meses de resíduos mensais, 3000 linhas e-GAR; **payload persistido máximo 55 000 bytes UTF-8** na row TEXT, incluindo 5 entradas recentes do histórico de importação. Não há chunking: payloads maiores são recusados sem escrita. A referência recebida, saneada, ocupa cerca de 31 KB de atividades e cabe neste limite. Ficheiros com “exemplo”, “example” ou “demo” no nome são recusados; o administrador confirma ainda que os dados são produção.

## Método e limites

Fatores FIN-OPS imutáveis no módulo: HVO 0,09 kgCO₂e/L, gasóleo 0,9 kgCO₂e/L e eletricidade 0,022 kgCO₂e/kWh. Fatores de resíduos predefinidos: valorização 21,294 kgCO₂e/t; eliminação 467 kgCO₂e/t, aproximado e pendente de referência/ano. Alterações dos fatores de resíduos ou dos métodos location/market são administrativas.

Scope 2 mostra FIN-OPS, location e market separadamente. Só um método participa no total e o FIN-OPS não é rotulado automaticamente como location ou market. Só uma fonte de resíduos, FIN-OPS **ou** e-GAR, participa no total; o perímetro fica explícito e a reconciliação é uma lacuna. O total é sempre parcial e não certificado.

Mês e-GAR deriva da data efetiva de transporte, nunca do código. Deduplica por código, preferindo peso corrigido > final > estimado; em empate usa a última linha, sinalizando duplicados. A coluna opcional `kg_corrigido`/`kg_final_corrigido` é aceite em Emissoes_Dados. Sem data a guia não entra no cálculo; operação diferente de R/D não é assumida como eliminação. Sem dados não equivale a zero; todos os meses do ano são representados como lacunas. O total agrega apenas parcelas conhecidas e pode ter coberturas diferentes entre scopes; não comparar anos sem conferir a tabela e cobertura mensal.

Não implementa leitura de PDFs e-GAR, automação Windows, Power Automate, podcast ou conectores Microsoft. Não executa instaladores, pipeline Python ou scripts do pacote. Nenhum inventário confidencial é incluído nos ficheiros fonte, no bundle ou num seed.

## Validação

`pnpm vitest run server/ghg.test.ts` executa testes focados com DB mockada; não abre ou prepara a base gerida. A conferência do workbook recebido é apenas de leitura e não faz parte dos testes públicos.

Para validar o workbook privado recebido sem o adicionar ao Git, definir `GHG_REFERENCE_WORKBOOK` com o caminho local autorizado e executar o mesmo comando Vitest. Esse teste apenas lê o ficheiro em memória, valida o parser e o tamanho, e verifica que não ocorreu acesso à DB. Sem a variável, o teste privado é ignorado e os 18 testes sintéticos continuam executáveis.

`server/ghg.integration.test.ts` usa MariaDB real e os guards/contextos tRPC do router principal. É opt-in; sem `RUN_GHG_INTEGRATION=1` os testes SQL são ignorados. Preparar previamente uma base **nova e exclusiva** `northstart_ghg_test` no laboratório, importando `handover/database-fresh-start/drizzle/0000_stand_schema_baseline.sql`. Nunca usar a base gerida nem a base `northstart_studio_test`.

```sh
RUN_GHG_INTEGRATION=1 \
DATABASE_URL=mysql://root@127.0.0.1:33307/northstart_ghg_test \
pnpm vitest run server/ghg.integration.test.ts
```

A suite recusa outros hosts, portos, bases, credenciais ou opções na URL. Antes de escrever verifica também a base selecionada, o porto, o socket `/tmp/northstart-test-db.sock` e o motor InnoDB das tabelas de dados/auditoria. Cobre versões antigas, primeiras gravações concorrentes e rollback de inserção/atualização quando uma trigger injeta falha na auditoria. A trigger é removida em `finally`; os fixtures são eliminados no fim de cada teste.
