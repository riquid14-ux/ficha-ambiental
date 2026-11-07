# SIN01 Certificações — implementação de 7 de novembro

**Estado:** implementado no sandbox partilhado, sobre o checkpoint `8004dc2`. Não houve publicação, commit/push, migração, alteração de credenciais, permissões/auth, dados reais ou evidências existentes. Não foram alterados `Operation.tsx`, `Dashboard.tsx` nem o router global. Nenhum ficheiro de outro agente foi eliminado ou revertido.

## Implementado

Os três cartões EED, LEED O+M e CELE passaram a apresentar um **estado de preparação calculado**, contagem de ações validadas/pendentes, atrasos, documentos associados e próxima ação pendente. Têm botões distintos para detalhe, ações e documentos, evitando controlos interativos aninhados. Os destinos abrem a aba e o drilldown respetivo e deslocam o foco para esse conteúdo; selecionar uma ação abre o controlo existente para consulta/edição. Acrescentou-se navegação de abas por setas, Home e End.

Cada regime dispõe agora de um painel de preparação com lacunas concretas, lista de ações com responsável, prazo interno e prazo anual separado, estado manual efetivo e acesso aos documentos privados **já associados**. Documentos entram no resumo apenas através dos controlos do regime, certificado LEED ou lotes CELE; não se agregam indiscriminadamente todos os ficheiros da biblioteca. Referências sem documento são assinaladas. Validações manuais sem evidência associada não contam como completas no resumo, sem reescrever o registo persistido.

EED apresenta barras visuais A–G separadas para PUE e **WUE de água doce** nos cartões e no detalhe. A classificação usa `eedGuideClass`; os limiares numéricos já existentes foram centralizados, sem alterações, em `SIN01_EED_GUIDE_THRESHOLDS` e expostos por `eedGuideBands`. O intervalo, unidades, fórmula, cobertura 0–12 e distância à classe seguinte podem ser consultados. Não são escalas lineares nem rótulos europeus oficiais. Sem 12 meses válidos e emparelhados não existe etiqueta anual selecionada, nem conversão de desconhecido em zero. Os meses em falta/correção permitem abrir diretamente o editor mensal existente. Água do mar não implica água doce nula.

LEED preserva a versão selecionada, fonte/data de pontos, nível-alvo e associação ao certificado. v5 continua sem reutilizar a grelha/score v4.1. A existência de certificado não confirma o conteúdo, validade ou certificação: a validade oficial não tem campo estruturado neste modelo e isso é explicitamente indicado.

CELE preserva número e validade TEGEE e a decisão de enquadramento registada. Datas inválidas ficam desconhecidas; a data ultrapassada é assinalada. O dia de validade é inclusivo. A potência não decide automaticamente o enquadramento; HVO não se torna automaticamente zero. O resumo distingue lacunas de inventário, combustível/fator, prova HVO e dados TEGEE. A indicação «preparação completa — rever externamente» não declara certificação, submissão, aprovação ou validade oficial.

Os novos componentes reutilizam a apresentação NorthStart e a tipografia Figtree herdada, traduções PT europeu/EN e tokens claro/escuro. CSS novo é local ao SIN01, com disposição mobile, foco visível, listas que quebram linha e barras discretas acessíveis.

## Arquitetura e preservação

O cálculo é puro e stateless: deriva do `Sin01State`, ano e momento atual sem adicionar campos persistidos ou armazenamento local definitivo. O fluxo tRPC existente de gravação, controlo de revisão, rascunho, confirmação ao sair e documentos externos privados foi preservado. Não foram adicionadas dependências nem alterado o schema de BD, API ou permissões. A associação/carregamento documental continua no mecanismo existente; não foram carregados, lidos ou modificados documentos reais.

## Ficheiros alterados/criados

- `client/src/pages/Certifications.tsx`
- `client/src/components/certifications/Sin01CheckPanel.tsx`
- `client/src/components/certifications/Sin01EedPanel.tsx`
- `client/src/components/certifications/Sin01EedGuideBar.tsx` — novo
- `client/src/components/certifications/Sin01OverviewCards.tsx` — novo
- `client/src/components/certifications/Sin01ReadinessPanel.tsx` — novo
- `client/src/components/certifications/sin01-certifications.css`
- `client/src/lib/sin01-certifications-text.ts`
- `shared/sin01-certification-calculations.ts`
- `shared/sin01-certification-readiness.ts` — novo
- `server/sin01-certification-readiness.test.ts` — novo
- `server/sin01-certification-upgrade-ui.test.ts` — novo

`Sin01OverviewCards` continua reexportado por `Certifications.tsx`, preservando o import usado pelos testes existentes.

## Testes executados

Validação final, **apenas SIN01**, sem suite completa nem build:

```sh
pnpm exec vitest run \
  server/sin01-certification-calculations.test.ts \
  server/sin01-certification-readiness.test.ts \
  server/sin01-certification-upgrade-ui.test.ts \
  server/sin01-certifications-ui.test.ts
```

Resultado final: **4 ficheiros aprovados, 64 testes aprovados**: 28 dos helpers existentes, 10 de preparação, 11 das novas interações e 15 da interface existente.

Cobertura nova: limiares/bordas A–G intactos; falta de meses; água doce desconhecida versus zero; meses inválidos; validação sem documento; controlos esperados em falta; documentos exclusivos por regime; v5 sem score v4.1; datas inválidas e expiração; enquadramento CELE não inferido; prazos internos sem adiar prazo anual; cartões→documentos/ações; ações→controlos; meses→editor; navegação por teclado; leitura apenas; textos PT/EN em wrappers claro/escuro; ausência de mutação/gravação durante drilldown.

Executados também Prettier exclusivamente nos ficheiros próprios e `git diff --check` limitado ao âmbito, sem erros. Não foi executado `pnpm check`, suite completa, build ou browser por este agente. A primeira tentativa de testes numa sessão terminal nova foi bloqueada pelo ambiente antes de executar; a repetição com `cd` explícito executou corretamente. O problema Set/target apontado pelo agente principal foi corrigido com `Array.from`, sem alterar `tsconfig`.

## Integração necessária / limites

A página já importa e monta todos os componentes; **não é necessária ligação ao router, backend ou migração**. O agente principal deve executar os testes browser e a validação global final, incluindo PT/EN, claro/escuro, larguras mobile/desktop, posicionamento real de foco/scroll, barras A–G com dados reais autorizados e estado de consulta/gravação. Os testes jsdom verificam interações e estrutura, mas **não comprovam contraste, layout ou renderização visual real**.

Os estados representam preparação interna, nunca certificação automática. A validade oficial LEED e a validação de conteúdo documental não estão disponíveis no contrato atual. A validade TEGEE é apenas a data registada, não uma consulta à entidade competente. As integrações Arc/DGEG/SILiAmb/Registo da União continuam não ligadas; não existe publicação, submissão ou alerta automático. Nenhum bloqueio de implementação SIN01 permanece.
