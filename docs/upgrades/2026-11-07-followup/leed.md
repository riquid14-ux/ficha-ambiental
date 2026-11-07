# LEED procurement — 7 novembro 2026

## Resultado

Corrigida a causa demonstrada: `resolveLeedProcurement` agregava `typicalCredits` de guias genéricos e de fallbacks por área, convertendo orientação EPD/exterior em ligações de água, iluminação e outros créditos para EVSE. Agora usa rotas explícitas por **categoria + versão BD+C + âmbito declarado**, nunca a área como critério positivo nem texto de biblioteca como requisito.

EVSE liga apenas Green Vehicles v4 ou Electric Vehicles v4.1 com texto concreto no scorecard atual. Não liga MR, bicicletas, água, iluminação ou ilha de calor. EV-ready e opções exclusivamente de infraestrutura/combustível alternativo são separados. A orientação material/EPD é contextual, opcional, fechada e não enviada como checks esperados de EVSE. Betão liga apenas requisitos documentais MR; ACV de edifício fica contextual, sem EQ, água, iluminação ou mobilidade automáticos.

Aliases equivalentes são agrupados, preservando a distinção entre pré-requisito e crédito. Textos distintos da mesma família ficam ambíguos, sem escolha automática de opção/edição. Texto em falta fica como lacuna, sem ligação automática. Certificação desconhecida/diferente, âmbito inválido/incompatível e versões sem BD+C explícito falham de forma conservadora.

UX PT-PT/EN: categoria → PDF → consentimento/análise/revisão; trocar categoria limpa PDF e consentimento transitórios. Biblioteca, requisitos, contexto, identidade extraída, matriz e decisão ficam fechados inicialmente. Forms opcionais do registo fechados; só a ação explícita «Guardar como material utilizado» abre utilização/rastreabilidade. Preservadas confirmação humana, peso kg/t, área m², storage privado e APIs tRPC existentes, sem pontos/aprovação automática.

Ligações antigas erradas **não são apagadas**: isoladas como histórico, não contam no resumo atual e impedem conformidade no cliente até correção humana e nova análise.

## Ficheiros alterados

Caminhos relativos a `/home/ubuntu/ficha-ambiental`:

- `shared/leed-material-procurement.ts`
- `client/src/components/leed/LeedMaterialProcurement.tsx`
- `client/src/components/leed/leed-material-procurement-text.ts`
- `client/src/components/leed/leed-material-procurement.css`
- `client/src/components/leed/leed-material-analysis-view.ts`
- `client/src/components/leed/LeedMaterialAnalysisMatrix.tsx`
- `client/src/components/leed/LeedMaterialEvidence.tsx`
- `client/src/components/leed/LeedMaterialRecordForm.tsx`
- `client/src/components/leed/LeedMaterialWorkbench.tsx`
- `server/leed-material-procurement.test.ts`
- `server/leed-material-procurement.ui.test.ts`
- `server/leed-material-procurement-applicability.test.ts` (novo)

## Testes

```sh
pnpm exec vitest run server/leed-material-procurement.test.ts server/leed-material-procurement.ui.test.ts server/leed-material-procurement-applicability.test.ts server/leed-as-built-matrix.ui.test.ts
```

**67/67 testes, 4 ficheiros aprovados.** Cobrem EVSE v4/v4.1 sem water/lighting/MR/bicycle, betão sem créditos alheios, separação interior/exterior, aliases/opções, texto em falta, âmbito, versões, histórico, progressão PT/EN, detalhes fechados, chamadas tRPC mockadas, confirmação humana e peso/área. Verificação TypeScript focada nos 8 ficheiros de produção alterados: **0 diagnósticos**, sem emissão. `git diff --check` limitado aos ficheiros atribuídos: aprovado.

Logs: [testes](/home/ubuntu/nov07-followup/leed-tests.log), [tipagem focada](/home/ubuntu/nov07-followup/leed-types.log). Não executei suite integral, build global, browser partilhado, publicação, commit/push/checkpoint, migrations, alterações de contas/permissões ou dados reais.

## Integração exata para parent (não aplicada)

**Criação nova já integrada:** `buildLeedProcurementCreate` em `server/leed-material-analysis.ts` usa o resolver partilhado e a rota `leed.createMaterial` já o chama. A seleção corrigida e os guias EVSE filtrados entram por esse caminho sem modificar o analisador/gateway.

**Lacuna backend em dossiês antigos/edição manual:** `leed.updateMaterial` permite ligações manuais; `leed.analyseMaterialDocument` ainda analisa todos os IDs guardados; a revisão backend ainda não reaplica estas rotas. A proteção cliente/histórico não é um guard de servidor. Para impedir também na API o scan/conformidade de ligações antigas alheias, o parent pode adicionar em `server/routers.ts` (mantendo todas as autorizações existentes):

1. Junto aos imports partilhados:

```ts
import { resolveLeedProcurement } from "../shared/leed-material-procurement";
import { readLeedMaterialMetadata } from "../shared/leed-material-record";
```

2. Antes de `export const appRouter`, adicionar este helper, **sem escrita de dados**:

```ts
function assertCurrentProcurementLinks(
  material: { certificationId: number; metadataJson: string | null; creditIdsJson: string | null },
  version: string,
  credits: Parameters<typeof resolveLeedProcurement>[2],
) {
  const categoryId = readLeedMaterialMetadata(material.metadataJson)?.procurementCategoryId;
  if (!categoryId) return;
  const plan = resolveLeedProcurement(categoryId, version, credits, material.certificationId);
  const ids = parseJsonSafely<number[]>(material.creditIdsJson, []);
  if (!plan.category || !plan.supportedVersion || ids.some(id => !plan.creditIds.includes(id))) {
    throw new TRPCError({ code: "PRECONDITION_FAILED", message:
      "Reveja as ligações LEED desta categoria/versão no dossiê antes de analisar ou declarar conformidade / Review this category/version's LEED links before analysis or conformity." });
  }
}
```

3. Em `leed.analyseMaterialDocument`, imediatamente após `const credits = await db.getLeedCredits(certification.id);` dentro de `withLeedAnalysisGuard`, e **antes** da leitura de IDs/`recordLeedMaterialDocumentAnalysis(...queued...)`:

```ts
assertCurrentProcurementLinks(material, certification.leedSystem, credits);
```

4. Em `leed.reviewMaterial`, imediatamente após obter `credits`, sem bloquear decisões humanas de pendência/não conformidade/não aplicabilidade:

```ts
if (input.technicalStatus === "conform") {
  assertCurrentProcurementLinks(material, certification.leedSystem, credits);
}
```

E, dentro do callback transacional de `db.updateLeedMaterial`, no início do bloco já existente `if (input.technicalStatus === "conform")`, antes de verificar documentos e chamar `assertLeedMaterialConformEvidence`:

```ts
assertCurrentProcurementLinks(current, locked?.version || certification.leedSystem, locked?.credits || credits);
```

Não filtrar silenciosamente `creditIdsJson` nem fabricar novo contexto/snapshot: pedir correção explícita pelo editor auditado, preservar histórico, invalidar evidência corrente e reanalisar. O parent deve adicionar testes focados das rotas/guard se adotar este trecho; **não alego essa proteção backend aplicada**.

## Limites e risco

Sem validação visual em browser: mobile/claro/escuro usam tokens existentes, flex-wrap, min-width e testes DOM; não há screenshot nem prova visual/E2E. Azure/storage reais não chamados. Não verifiquei novas fontes oficiais nem introduzi limiares/percentagens. O scorecard atual é a fonte de texto, não uma certificação de que o texto/URL registado é oficial ou correto. Opção, edição, adendas e elegibilidade permanecem responsabilidade da equipa LEED.

O catálogo de rotas é conservador, não cobertura normativa exaustiva. Categorias sem rota explícita e nomes não reconhecidos podem ter zero correspondências; não são considerados «não aplicáveis» automaticamente. Alguns guias partilhados continuam a cobrir várias aplicações e são orientação fechada, não regras. O sistema sem adaptação BD+C explícita agora pede confirmação em vez de importar critérios. Os dossiês legados com IDs errados requerem trabalho humano; não houve migração de dados. Reverter apenas os 12 ficheiros acima restaura o comportamento anterior, sem afetar ficheiros de outros agentes.
