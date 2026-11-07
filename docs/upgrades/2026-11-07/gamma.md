# GAMMA — implementação de 7 de novembro

## Resultado

Implementado no projeto `/home/ubuntu/ficha-ambiental`, sobre o checkpoint indicado `8004dc25`, exclusivamente nos ficheiros Gamma atribuídos. Não houve publicação, commit/push, acesso a credenciais, execução de migrações, alteração de permissões/auth nem escrita na base de dados. Não foram alterados `server/routers.ts`, `drizzle/schema.ts` ou ficheiros de outros agentes. Não foram adicionadas dependências.

## Comparação com o workbook

O workbook já continha 21 folhas, 31 secções e os 52 campos horizontais da candidatura. Não foram inventados campos, candidaturas, organizações, apoios ou valores operacionais. As omissões eram sobretudo na exposição e orientação da interface:

- Recuperadas as orientações existentes dos campos A–E, agora em PT europeu/EN e associadas aos inputs com `aria-describedby`.
- Recuperadas as perguntas de elegibilidade E1–E7, as perguntas dos critérios C1–C14 e os respetivos pesos ao lado da avaliação individual.
- Recuperado um catálogo bilingue de 19 sugestões de apoio da fonte, estritamente pelos campos públicos de fase, área e apoio recomendado. Os templates privados/slots continuam fora da resposta pública; nenhum apoio é atribuído ou candidatura criada por esta recuperação.
- Mantidas todas as secções, colunas, IDs, valores, proveniência, cálculos e versões já existentes.

## PT/EN e navegação

Corrigidos os títulos PT dos pilares e declarações/anexos no contrato partilhado e na projeção pública. Catálogos, opções, estados de origem/derivados, tipos de organização, municípios combinados, fases e periodicidades têm apresentação bilingue. O banco de perguntas, condições de elegibilidade, critérios e sugestões de apoio têm traduções estáticas explícitas; os valores guardados continuam canónicos.

A projeção pública acrescenta apenas `displayLabels` para apresentação. As traduções documentais de referências exigem correspondência exata com a célula original; uma pergunta editada pelo utilizador não é traduzida. Texto livre, notas históricas/documentais, nomes e entidades são mantidos na língua original. A interface explica esta distinção. CSV preserva valores canónicos e protege contra injeção em folhas de cálculo; JSON continua a exportar o estado recebido, não rascunhos locais.

Adicionada navegação pelos 21 capítulos, anterior/seguinte, contagem de registos e visão real de campos com valor, sem valor, por confirmar e cálculos pendentes. Os registos podem ser filtrados por preenchimento e pesquisados por etiquetas localizadas. O drawer tem seletor A–E/avaliação, filtro de campos sem valor e salto ao primeiro campo vazio. O filtro usa um conjunto estável de campos para não fazer desaparecer um input durante a escrita.

A cobertura não é aprovação, não impõe requisitos novos e não afirma completude normativa: contabiliza campos de entrada, incluindo os opcionais. Zero é um valor; espaços em branco são ausência; campos calculados não são exigidos ao utilizador.

## Correções adicionais dentro do âmbito

A seleção 1–5 do risco agora envia números, não strings rejeitadas pelo servidor. A contagem de decisões usa a coluna real H de estado, em vez de poder selecionar a prioridade G. As fórmulas pendentes são apresentadas como «Por calcular / Pending calculation» e não como valores reais.

Mantido o armazenamento externo existente, a revisão otimista e o modelo corporativo por edição. Não foram criados estados definitivos locais. A consulta e o drawer continuam indisponíveis num projeto individual; `saveRecord` passa também a verificar explicitamente que o âmbito está habilitado. Esta proteção é de contexto de apresentação, não uma alteração de permissões.

A marca, Figtree e cores claro/escuro são herdadas dos tokens NorthStart existentes; novas grelhas têm breakpoints de 850/520 px. Sem novas imagens ou recursos externos.

## Testes executados

Comando final:

```sh
pnpm exec vitest run server/gamma-form-upgrade.test.ts server/gamma-catalog.test.ts server/gamma-ui.test.ts server/gamma-workbook.test.ts server/gamma-router.test.ts --reporter=dot
```

**5 ficheiros, 71 testes passaram.** Executado novamente após formatação dos próprios ficheiros. Cobertura inclui preservação das 21 folhas/31 secções/52 campos, orientação PT/EN, 19 sugestões de apoio, todas as escolhas de catálogo, traduções de referências, texto livre intacto, ausência de metadados de apresentação no documento persistido, zero/vazio/por confirmar/por calcular, pesquisa localizada, navegação dos capítulos, revisão/conflictos, ocultação do drawer num projeto individual, seleção numérica de risco e escrita estável com filtros.

`git diff --check` nos próprios diffs passou. Prettier aplicado apenas aos ficheiros Gamma modificados. Análise sintática TypeScript/transpileModule dos 10 módulos Gamma de execução passou; os exports da página, componentes e helpers foram confirmados. Os testes UI importam e renderizam `Gamma`/drawers, não apontando exports em falta. Não executei browser, build, suite completa ou check global. O preview branco referido pelo parent não foi observado pelo subagente e precisa de confirmação no browser/dev server pelo parent.

## Ficheiros alterados/criados

- `client/src/pages/Gamma.tsx`
- `client/src/lib/gamma-text.ts`
- `client/src/components/gamma/GammaOverview.tsx`
- `client/src/components/gamma/GammaRegister.tsx`
- `client/src/components/gamma/GammaChapters.tsx` (novo)
- `client/src/components/gamma/gamma-ui-model.ts`
- `client/src/components/gamma/gamma.css`
- `shared/gamma-workbook.ts`
- `shared/gamma-catalog.ts` (novo)
- `shared/gamma-reference.ts` (novo)
- `server/gamma-data.ts`
- `server/gamma-ui.test.ts`
- `server/gamma-catalog.test.ts` (novo)
- `server/gamma-form-upgrade.test.ts` (novo)

## Integração e limites

Nenhum patch de router/schema é necessário: `gammaPublicWorkbook`, já consumido pelo router existente, projeta os novos metadados. O parent pode testar PT/EN, mobile/claro/escuro e verificar erros de consola/network do preview. Não é possível afirmar validação visual/browser ou persistência real de BD nesta tarefa. Notas documentais/históricas da fonte permanecem no idioma original por desenho; catálogo, interface e orientações de formulário são bilingues. Não foi acrescentado upload de anexos ou submissão/atribuição automática.
