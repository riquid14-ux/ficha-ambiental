# Integração mínima LEED procurement — parent

O subagent NÃO editou `server/routers.ts`, `schema.ts` ou `db.ts`. O código atual dos inputs partilhados aceita produto/fabricante nulos; não é necessário relaxar RBAC. Preservar os checks `protectedProcedure`, admin/dono/pm e `assertProjectFeatureAccess` existentes.

## 1. `server/routers.ts` — import

Acrescentar ao import existente de `./leed-material-analysis`:

```ts
buildLeedProcurementCreate, assertLeedMaterialUploadContext
```

## 2. `leed.createMaterial`

Após `const credits = await db.getLeedCredits(input.certificationId);`, e antes de calcular os créditos ligados:

```ts
const resolved = buildLeedProcurementCreate(input, certification.leedSystem, credits);
const linked = credits.filter(credit => resolved.creditIds.includes(credit.id));
if (linked.length !== resolved.creditIds.length) throw new TRPCError({ code: "BAD_REQUEST", message: "Um dos créditos escolhidos não pertence a esta certificação." });
const { metadata, creditIds, ...fields } = resolved;
```

Substitui o cálculo atual que usa `input.creditIds` e a desestruturação de `input`. Resto da criação/DB/eventos/auditoria permanece existente. O helper server reroute a categoria via biblioteca e créditos da certificação, rejeita versão não coberta e verifica o registo instalado confirmado. Não copia regras do guia para `asBuiltRequirements`, não aprova nem atribui pontos.

## 3. `leed.uploadMaterialDocument`

Após `assertProjectFeatureAccess(...)` e antes do processamento de bytes/storage:

```ts
assertLeedMaterialUploadContext(material, certification.leedSystem);
```

O helper permite produto/modelo+fabricante reais como no percurso existente, ou a exceção procurement: categoria válida da biblioteca, versão LEED coberta e `recordStatus: "to_verify"`. Categoria por si só não é identidade nem material instalado. Não altera auth/permissões.

## 4. Atualização / análise

`leed.updateMaterial` já chama `buildLeedMaterialUpdate`; a validação de utilização (peso kg/t e/ou área m², identidade, localização, data, referência, responsável e confirmação) está implementada no helper e aplica-se também a updates parciais de registos confirmados. Sem migração: metadados guardados em `metadataJson` existente. Quantidade primária continua nos campos antigos; ambos os valores explícitos ficam em `usedQuantities`.

`leed.analyseMaterialDocument` não precisa de edição. Preservar análise v2/context, version, limits e invalidação existentes. O schema da análise permite `materialExtraction` opcional para resultados antigos; a chamada live exige o novo snapshot literal. Verifica substrings literais na citação/página extraída. Chamada única `callApprovedAi`, sem fallback.

## Azure / recuperação

A cadeia UI cria um único dossiê pending → guarda o PDF privado → pede análise. Gateway sem configuração rejeita análise; UI mantém o ID guardado, impede segunda criação e mostra erro + botão **Abrir dossiê guardado / continuar manualmente**. Se upload falhar, o mesmo botão permite abrir o registo e repetir upload. Não foi efetuada chamada Azure real paga nem acesso a credenciais.

Nenhuma alteração auth/RBAC, storage permissions, publicação, commit, seed ou migração é requerida/autorizada. Testes browser/build ficam com parent.
