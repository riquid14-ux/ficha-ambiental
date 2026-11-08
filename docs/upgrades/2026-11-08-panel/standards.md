# Standards — reposição da matriz principal

## Correção concluída

O export principal de `ProjectStandardsMatrix.tsx` voltou a renderizar diretamente `LegacyProjectStandardsMatrix`, com a vista inicial `matrix`. O workshop de 18 campos foi retirado apenas da montagem deste painel; o componente workshop, os seus dados, importação, persistência, histórico e testes continuam intactos. A vista por elemento permanece secundária e acessível por escolha explícita.

A introdução PT/EN descreve agora a matriz de elementos nas linhas e referenciais nas colunas. O cabeçalho ficou sticky, com a roldana Admin junto do título e condicionada à permissão `canConfigure`. Foram mantidos os tokens semânticos para os temas claro/escuro e os controlos acessíveis existentes.

A matriz preserva as ISO selecionadas, LEED da certificação efetiva, Standards, diretivas e cliente do projeto, com a coluna consolidada em último lugar. As células compactas continuam a mostrar ×/contagem de requisitos associados, não aprovação; o clique abre requisitos concretos, fontes, versões e documentos. A última coluna mantém apenas o limite mais restritivo calculado pelo motor existente entre métrica/unidade/âmbito/base comparáveis, com detalhe por clique. Não se inferem limites a partir de prosa, não se promovem fontes não confirmadas e conflitos continuam explícitos.

## Ficheiros alterados por esta correção

- `client/src/components/standards/ProjectStandardsMatrix.tsx`
- `client/src/components/standards/project-standards-matrix.css`
- `server/project-standards-compact-nov7.test.ts`
- `server/project-standards-nov8-workspace.test.ts`

Os testes UI agora usam o export principal real, em vez de importar Legacy e assim esconder uma regressão da montagem. Foram acrescentadas verificações SIN02/NSCALE e SIN04/Orange, ISO selecionada versus não selecionada, certificação LEED ativa versus arquivada, ordem das colunas, consolidação final e ausência de consultas a documentos privados ou escritas durante abertura.

## Validação

- `pnpm exec vitest run server/project-standards*.test.ts`: **18 ficheiros, 291 testes passaram**. Inclui UI PT/EN, matriz compacta, consolidação/unidades, documentos, RBAC e preservação do namespace workshop.
- `pnpm check`: concluído sem diagnósticos TypeScript.
- `pnpm audit:i18n`: passou; 0 literais potencialmente PT fora de tradução e cobertura verificada.
- `git diff --check`: sem problemas.
- Evidências: `standards-tests.log` e `standards-i18n.log` nesta pasta.

Não houve alterações a routers, schemas, lógica LEED, ISO em Todos os Projetos, RBAC ou persistência. Alterações LEED de outros trabalhos estavam a aparecer no workspace partilhado e não foram tocadas. Não houve checkpoint, commit, push nem publicação.

## Limitação

Validação interativa por Testing Library/jsdom; não foi realizada inspeção visual em navegador nesta correção curta. A persistência do cabeçalho foi adicionada via CSS sticky e verificada estruturalmente, mantendo os estilos existentes de responsividade e temas.
