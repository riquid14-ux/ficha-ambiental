# Waste — repartição por registo e-GAR (em implementação)

Contrato disponível em `shared/waste-treatment.ts`: `WasteTreatmentInput`, `wasteTreatmentInputSchema`, `WasteTreatmentStored`, `buildWasteTreatmentStored`, `readWasteTreatment`. Campos: `recycling`, `landfillDisposal`, `incineration`, `other` = `number | null`; `complete: boolean`; `incinerationContext: unknown | energy_recovery | disposal | mixed`; `evidenceReference: string | null`. Os quatro campos são explícitos. Completo requer todos não nulos e soma 100; parcial <=100; vazio desconhecido. O contexto não é inferido. Sem migração aplicada; sem acesso a dados reais.

## Integração obrigatória — ANTES de ativar UI

1. **Migração aditiva**, validar ausência da coluna antes de aplicar na BD externa existente (não executar aqui):

```sql
ALTER TABLE waste_egars ADD COLUMN treatmentBreakdown JSON NULL;
```

2. Em `drizzle/schema.ts`, assegurar import de `json` de `drizzle-orm/mysql-core`, import de tipo:

```ts
import type { WasteTreatmentStored } from "../shared/waste-treatment";
```

Dentro de `wasteEgars`, junto a `correctedQuantity`:

```ts
treatmentBreakdown: json("treatmentBreakdown").$type<WasteTreatmentStored>(),
```

Não backfill, não defaults, não alterar `destination` nem dados históricos. A tabela real é `waste_egars` (não foi encontrada tabela `wasteRecords`).

3. Em `server/db.ts`, dentro do select explícito de `getWasteEgars`, junto a `correctedQuantity`:

```ts
treatmentBreakdown: wasteEgars.treatmentBreakdown,
```

`getWasteEgarById` já seleciona todas as colunas. `createWasteEgar` recebe `InsertWasteEgar`: a coluna adicionada ao schema passa a persistir por `.values(data)` já existente.

4. Em `server/routers.ts`, imports:

```ts
import { wasteTreatmentInputSchema, buildWasteTreatmentStored } from "../shared/waste-treatment";
import { createWasteTreatmentProcedures } from "./waste-treatment-router";
```

Em `wasteEgars: router({`, imediatamente a seguir, sem substituir procedimentos existentes:

```ts
...createWasteTreatmentProcedures({ assertPartnerProjectModuleAccess }),
```

O novo ficheiro expõe `setTreatmentBreakdown` com `{projectId, id, expectedRevision, values}`. A mutação volta a verificar o âmbito a partir do registo bloqueado na transação, só permite escrita Admin/DO ou autor/empresa EE/parceiro dentro do âmbito autorizado, compara revisão e escreve a auditoria na mesma transação. Não herda a janela de eliminação de 48 h: é uma atualização de repartição, não eliminação.

No input de `wasteEgars.create`, adicionar:

```ts
treatmentBreakdown: wasteTreatmentInputSchema.nullable().optional(),
```

Na chamada `db.createWasteEgar({...})`, **depois de `...input`**:

```ts
treatmentBreakdown: input.treatmentBreakdown
  ? buildWasteTreatmentStored(input.treatmentBreakdown, ctx.user.id)
  : null,
```

Auditar criação da repartição imediatamente depois de `const result = await db.createWasteEgar(...)` (seguir padrão atual de criação; para atomicidade estrita na criação, inserir log dentro da mesma transação que o insert):

```ts
if (input.treatmentBreakdown) {
  await db.insertAuditLog(ctx.user.id, getUserDisplayName(ctx.user),
    "waste_treatment_created", "waste_egars", result.id, null,
    JSON.stringify({ projectId: input.projectId,
      treatmentBreakdown: buildWasteTreatmentStored(input.treatmentBreakdown, ctx.user.id) }));
}
```

Preferível calcular o `storedTreatment` uma só vez e reutilizar no insert/auditoria, para timestamp único. Não usar `appSettings`, JSON em notas, armazenamento público ou chamadas e-GAR/SILIAMB.

## Ainda a concluir

UI compacta PT/EN, resumo ponderado por quantidade efetiva (`wasteQuantity`: corrigida prevalece, incluindo zero), testes focados e relatório final nesta mesma localização.
