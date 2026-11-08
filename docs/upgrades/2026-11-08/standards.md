# Standards — melhoria de 8 de novembro

## Entregue

A vista inicial **Por elemento** apresenta uma lista compacta, pesquisa e filtro por área. Só o elemento selecionado mostra **O que cumprir**, **O que entregar**, **O que falta** e **Próxima ação**. A seleção mantém-se entre vistas e acompanha a célula aberta. A vista **Matriz** conserva a tabela, cruzamentos e ações existentes; o DOM legado permanece num `<details>` recolhido na vista inicial. O botão de configurações de Admin continua junto ao título e depende de `canConfigure`.

A nova apresentação consome `compileMatrixRowNeeds`, os limites consolidados existentes e `MatrixNeedsSummary`/`MatrixNumericFinal`. Não extrai números de texto nem inventa valores. Mostra limites finais com âmbito/base, fonte e aplicabilidade, preserva textos registados integralmente e mantém proveniência técnica recolhida. Um limite real de zero não é confundido com dados em falta. Conflitos e fontes não confirmadas não produzem limites finais. Documentos de guidance são identificados como preparação, não como entrega ou prova. Contagens da matriz são inventário, não conformidade.

As ações abrem a interseção correta; um critério específico passa o seu `checkId` ao detalhe existente. Não são consultados documentos privados antes de abrir uma célula. Os restantes requisitos e documentos extensos ficam recolhidos. Os estilos novos usam exclusivamente seletores `nov8-*`, acrescentados ao fim de `project-standards-matrix.css`, com tokens light/dark, responsividade e foco por teclado.

## Ficheiros próprios

- `client/src/components/standards/ProjectStandardsMatrix.tsx`
- `client/src/components/standards/ProjectStandardsConsolidated.tsx`
- `client/src/components/standards/MatrixNeedsSummary.tsx`
- `client/src/components/standards/ProjectStandardsRequirementDetail.tsx`
- `client/src/components/standards/standards-element-workspace.tsx`
- `client/src/components/standards/standards-element-workspace-summary.tsx`
- `client/src/components/standards/standards-element-workspace-text.ts`
- `client/src/components/standards/project-standards-matrix.css` (só anexo)
- `server/project-standards-nov8-workspace.test.ts`

Sem alterações ao servidor, dados partilhados, catálogo corporativo ISO, testes legados ou LEED. Sem browser, publicação, commits ou migrações.

## Validação

`pnpm check` final passou após formatação dos ficheiros próprios. `git diff --check` passou. Os avisos incrementais de contrato `presentation` estavam desatualizados: o contrato real de `MatrixNeedsSummary` inclui a propriedade e o compilador completo passou.

Foi executada uma única bateria com 6 ficheiros: novos testes nov8, compact-nov7, needs-ui, final-ui, summary e detail. Resultado inicial: **55 passaram / 3 falharam (58)**. As falhas foram corrigidas sem alterar testes legados: (1) o novo teste da base de medição passou a verificar o campo final, pois a proveniência recolhida também contém o mesmo texto; (2) a pesquisa passou a usar o rótulo real `Procurar LED, BMS, betão…`; (3) a seleção do elemento passou a acompanhar a célula aberta, eliminando a referência LED do fundo ao consultar Betão. A bateria não foi repetida nesta subtarefa; a execução final fica a cargo da integração principal.

Sete dos nove novos testes passaram na execução inicial, incluindo vista inicial sem diálogos/consultas privadas, seleção com zero vs desconhecido, alternância Matriz, abertura do critério correto com documentos privados, permissões Admin/leitura, EN e encaminhamento de conflitos para a fonte correta. As duas asserções corrigidas são as referidas acima. A prova funcional é de interação em jsdom; não houve verificação de browser real.

Logs: `/home/ubuntu/nov08-upgrade/standards-tests.log` e `/home/ubuntu/nov08-upgrade/standards-typecheck.log`.
