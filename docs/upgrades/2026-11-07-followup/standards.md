# Standards — matriz compacta por projeto

## Implementação

A vista por defeito tem uma única linha por elemento, agrupada por área, e células com `×`, contagem curta, `?`, `—` ou `N/A`, sem listas de requisitos/documentos montadas dentro da tabela. Um clique abre imediatamente o diálogo do cruzamento selecionado; o detalhe reúne referência ativa, revisão, requisitos concretos e documentos privados do elemento. As divulgações `<details>` começam sempre fechadas, mesmo quando um requisito específico foi selecionado.

A roldana Admin está **na matriz, junto ao título**, com o botão explícito **Definições da matriz / Matrix settings**. Abre o editor existente de linhas, colunas e referências/fontes. Mantêm-se `canConfigure`, `canWrite`, revisões concorrentes, rascunho até Guardar, proteção ao cancelar e invalidação da revisão humana após alteração. Nenhuma escrita real foi executada.

O objetivo final é uma frase compacta baseada exclusivamente no motor numérico existente. Mostra o limiar mais restritivo dentro do grupo comparável; não ordena requisitos textuais nem funde unidades/âmbitos/bases não equivalentes. Conflitos, aplicabilidade desconhecida e ausência de limites são assinalados, sem inventar valores. Fontes originais/suplantadas ficam no detalhe do elemento. SIN02/NSCALE, SIN04/Orange e identidade/versão LEED permanecem intactos.

## Ficheiros do item

Todos os caminhos seguintes são relativos a `/home/ubuntu/ficha-ambiental`:

- `client/src/components/standards/ProjectStandardsMatrix.tsx`
- `client/src/components/standards/MatrixRequirementLinks.tsx`
- `client/src/components/standards/MatrixNeedsSummary.tsx`
- `client/src/components/standards/MatrixRequirementDetail.tsx`
- `client/src/components/standards/ProjectStandardsConsolidated.tsx`
- `client/src/components/standards/ProjectStandardsRequirementDetail.tsx`
- `client/src/components/standards/project-standards-matrix.css`
- Novos: `client/src/components/standards/compact-matrix-text.ts`, `compact-matrix-goal.ts`
- Testes da matriz atualizados: `server/project-standards-needs-ui.test.ts`, `project-standards-final-ui.test.ts`, `project-standards-definitions-ui.test.ts`, `project-standards-detail.test.ts`
- Novo teste: `server/project-standards-compact-nov7.test.ts`

## Testes focados

- 9 ficheiros, **160 testes aprovados**: compact-nov7, needs-ui, final-ui, definitions-ui, detail, constraints, client, summary e documents. Evidência: `nov07-standards-focused.log` nesta pasta.
- Verificação final adicional: compact-nov7 + matrix + definitions, **51 testes aprovados**. Evidência: `nov07-standards-final.log`.
- Após o último ajuste do indicador `?`: needs-ui + final-ui, **18 testes aprovados**. Evidência: `nov07-standards-ui-final.log`.
- Verificação TypeScript limitada aos 8 componentes/helpers alterados: **0 diagnósticos locais e transitivos**. Script reproduzível: `typecheck-standards.cjs`; evidência: `nov07-standards-types.log`.
- Sintaxe TSX validada por transformação esbuild apenas dos componentes; `git diff --check` sem erros. Nenhuma suite integral, `pnpm check` global ou build global.

Os testes cobrem roldana junto ao título, abertura direta, seleção isolada, ausência de detalhes automaticamente abertos, fontes/revisões, documentos privados através do tRPC existente, rascunho sem autosave, cancelamento, permissões, PT/EN e comparação segura (incluindo W/kW equivalentes e unidades/âmbitos/bases não equivalentes). Os testes antigos de expansão em tabela foram adaptados ao novo contrato, mantendo asserções de segurança e proveniência.

## Limites e integração

Não é necessária integração: `Standards.tsx` já monta esta matriz como vista do projeto e mantém o âmbito chaveado por projeto. Não alterei `Standards.tsx`, `server/routers.ts`, `server/db.ts`, `drizzle/schema.ts` nem qualquer contrato tRPC/storage. Não há trechos a aplicar nestes ficheiros.

O objetivo compacto mostra uma métrica comparável e `+N indicadores no detalhe` quando existem várias métricas independentes; não escolhe uma métrica globalmente «mais exigente». Unidades/âmbitos/bases não equivalentes não produzem limiar de objetivo na tabela; os grupos originais permanecem no diálogo. Rótulos configurados pelo utilizador não são traduzidos automaticamente.

Claro/escuro usam os tokens existentes; móvel mantém scroll horizontal, cabeçalhos e primeira coluna fixos, largura reduzida e alvos de toque de 44 px. **Não foi feita validação visual em browser nem captura de ecrã**, por proibição de usar o browser partilhado; a evidência disponível é DOM/jsdom e verificação CSS, não prova visual em dispositivo real. Dados desconhecidos continuam desconhecidos e o botão Admin só aparece após um workspace autorizado carregar.

Sem publicação, commit, push, checkpoint, novas dependências, alteração de contas/permissões ou acesso a dados reais. O HEAD continuava `e665f48` na verificação. Alterações dos outros agentes no workspace não foram modificadas nem revertidas.
