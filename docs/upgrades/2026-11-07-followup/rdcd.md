# RDCD — seleção mensal e apresentação explícita

## Resultado

Base confirmada: `e665f48` (checkpoint indicado `e665f48b`). O modo compilado por medida **já existia**; faltava uma escolha explícita. O passo de fontes passa a disponibilizar `compiled_by_measure` (predefinição compatível) ou `individual_reports`. Ambos usam exclusivamente a compilação tRPC de snapshots mensais finalizados, sem fonte semanal GC ou catálogo DCAPE. A escolha acompanha o modelo partilhado, o preview e a exportação DOCX; é enviada em `content.monthlyPresentation` e restaurada do draft.

**Integração obrigatória ainda não aplicada:** o `rdcdContentInput` atual elimina propriedades desconhecidas. Sem o patch abaixo, o backend NÃO persiste a escolha individual, apesar de a UI a enviar corretamente. Não se afirma persistência end-to-end antes dessa integração.

A apresentação individual é um bloco por mensal selecionado dentro do RDCD, segundo o contrato atual de compilação; não gera nem anexa cópias binárias autónomas dos Word mensais. Mantém os textos snapshot específicos de cada mês, comentários, NC, conclusões, revisão e IDs. O compilado também conserva alterações de descrição por mês. Medidas e decisões são emitidas no capítulo 5, sem repetir a tabela no anexo. As fotografias mantêm referência mês/relatório e são deduplicadas.

## Ficheiros

- `client/src/pages/RDCD.tsx`: escolha acessível, contagens de finalizados elegíveis/selecionados/meses em falta/rascunhos visíveis; seleção única por mês; payload/restauro do modo; Word e preview ligados à escolha.
- `client/src/components/MonthlyRdcdAnnex.tsx`: grupos compilados ou individuais, snapshots, legendas rastreáveis, galeria sem repetição de medidas; ajustes mobile de tabela/figuras.
- `client/src/lib/monthly-rdcd.ts`: modelo/grupos partilhados, deduplicação por identidade, verificação de correspondência reportId/mês/revisão, restauro retrocompatível e seleção de fotos por fileKey.
- `client/src/lib/monthly-rdcd-text.ts`: PT/EN dos controlos, labels e blocos mensais novos.
- `server/rdcd-monthly-source.ts`: enum validado `rdcdMonthlyPresentationInput`, para integração pelo parent; regras existentes mantidas.
- `server/monthly-rdcd-presentation.test.ts`: 8 testes novos de helpers/contrato.
- `server/monthly-rdcd-ui.test.ts`: 5 percursos novos (10 no total), incluindo DOCX real/XML, restauro individual, seleção ambígua, chave privada e EN/tema escuro.
- `server/rdcd-full-preview.test.ts` e `server/rdcd-report-flow.test.ts`: ajuste da asserção estrutural para a chamada agora localizada `monthlyRdcdMeasureRows(monthlyDocument, mt)`.

`monthly-rdcd-assets.ts` foi lido e reutilizado sem alterações. Não foram editados `server/routers.ts`, `server/db.ts`, `drizzle/schema.ts`, o mensal principal ou ficheiros atribuídos a outros agentes.

## Integração EXATA a aplicar pelo parent

Em `server/routers.ts`, alargar o import existente de `./rdcd-monthly-source`:

```ts
import { rdcdMonthInput, rdcdSourceInput, rdcdMonthlyPresentationInput, validateRdcdMonthPeriod, validateRdcdMonthlySources, readRdcdMonthlySources } from "./rdcd-monthly-source";
```

No objeto `rdcdContentInput` (atualmente começa próximo da linha 135), acrescentar este campo, por exemplo entre `conclusions` e `chapterBlocks`:

```ts
  conclusions: z.string().trim().max(12_000).optional(),
  monthlyPresentation: rdcdMonthlyPresentationInput.optional(),
  chapterBlocks: z.object({
```

No `auditSummary` de `rdcd.save`, depois de `monthlyReportIds: monthlyIds,`, acrescentar:

```ts
          monthlyPresentation: input.sourceType === "monthly_inspection"
            ? input.content.monthlyPresentation || "compiled_by_measure"
            : null,
```

Não é preciso novo endpoint, tabela, coluna, migração, db helper ou alteração de permissões: `contentJson: JSON.stringify(input.content)` e `rdcd.list` já fazem round-trip deste conteúdo. Usar `.optional()` sem default na validação preserva drafts antigos; o frontend já assume o modo compilado quando a propriedade não existe. Após integração, acrescentar um teste mockado de `rdcd.save`/`rdcd.list` verificando o round-trip de `individual_reports`; não usar dados reais para validar.

## Testes focados

Executado no diretório do projeto:

```sh
./node_modules/.bin/vitest run \
  server/monthly-rdcd-presentation.test.ts \
  server/monthly-rdcd-ui.test.ts \
  server/monthly-rdcd.test.ts \
  server/rdcd-monthly-source.test.ts \
  server/rdcd-full-preview.test.ts \
  server/rdcd-access.test.ts \
  server/rdcd-report-flow.test.ts
```

**Resultado final: 7 ficheiros / 45 testes passaram.** `git diff --check` dos ficheiros atribuídos passou. TypeScript focado dos helpers/anexo/validador passou com `./node_modules/.bin/tsc -p /tmp/rdcd-focused-tsconfig.json --pretty false`. Essa configuração temporária apenas inclui os helpers mensais, `MonthlyRdcdAnnex` e `rdcd-monthly-source`; não constitui typecheck global de `RDCD.tsx` e dependências. A primeira tentativa de configuração focada falhou por ausência dos tipos JSX; a configuração foi corrigida e o comando final passou. Uma asserção estrutural antiga falhou após adicionar tradução à chamada; foi atualizada e os 45 testes passaram novamente.

## Limites e controlos preservados

- Não houve browser partilhado, publicação, commit, push, novo checkpoint, build global, suite integral, alterações a contas, dados reais ou permissões. HEAD continua `e665f48`.
- Perfis RDCD atuais continuam **Admin/Dono de Obra**. Não foi presumida autorização para alargar este emissor a RAA. Mensais são consumidos só de leitura; nenhum endpoint de edição mensal é chamado.
- Scope mensal existente: autorização por projeto + módulo `ficha`, SIN01 recusado, snapshots finalizados e storage privado. DO só recebe finalizados no `list`; a contagem «rascunhos visíveis» não presume visibilidade de drafts ocultos. Meses sem finalizado elegível e meses ainda não selecionados continuam visíveis como pendências, sem pedir acesso adicional.
- Um relatório por mês, períodos de 1–6 meses em draft e emissão de exatamente 6 meses continuam a ser o contrato atual. Havendo dois finalizados no mesmo mês, a UI não escolhe arbitrariamente: exige escolher um e substitui a seleção anterior desse mês.
- Fotos novas são persistidas como `fileKey` no campo compatível `selectedImageUrls`, sem persistir URL assinado temporário. Drafts antigos com URL exato continuam suportados; um URL antigo já expirado/não correspondente exige reselecionar a fotografia. Os ficheiros privados originais não são alterados.
- Os limites existentes mantêm-se: 120 fotos, orçamento de 8 MB/foto e 64 MB/documento; o validador do draft existente limita 30 referências de foto por medida. Sem novo requisito autorizado para alargar estes limites. O exportador existente indica fotos não incorporadas em vez de omiti-las silenciosamente; acesso ao ficheiro pode falhar/expirar.
- PT/EN dos controlos e conteúdo mensal novo verificados em jsdom, incluindo `.dark`; textos técnicos das fontes não são traduzidos/inventados. O DOCX integral mantém capítulos institucionais portugueses preexistentes; não foi feito um projeto de tradução integral do exportador. Mobile e claro/escuro usam tokens/grid/overflow existentes, mas não houve validação visual em dispositivo/browser (proibido neste item).
- Rollback: reverter somente os ficheiros listados deste item e, se aplicado, os três trechos do router acima. Sem migração nem alteração de fontes.
