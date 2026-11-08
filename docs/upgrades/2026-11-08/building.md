# Explorador LEED — melhoria de 8 de novembro

## Entrega

Seleção na cena, no painel de peças e na lista nativa acessível abre imediatamente **Materiais**. O cabeçalho anuncia a peça e a área selecionadas; o painel volta ao início. Vista inicial montada (0% de desmonte). Selecionar outra peça da mesma área não chama repetidamente `onAreaChange`, e o eco de `activeArea` não substitui a peça escolhida pela primeira dessa área.

A ação principal **Verificar este material / Verify this material** chama sempre `onSeedMaterial(template)` com a categoria exata. Abrir um dossiê existente é uma ação separada. Dossiês são associados apenas por `metadata.procurementCategoryId` válido e área compatível: não há correspondência por `elementName`. Vários registos da categoria continuam acessíveis, com aviso de que a localização na peça não está confirmada. Registos antigos ou de outras categorias ficam separados. Identificação/uso declarado nunca é apresentado como conformidade LEED.

Miniaturas via `materialVisual(categoryId)` com aviso de imagem ilustrativa, carregamento lazy e remoção suave em erro. Textos novos são bilingues e pertencem exclusivamente a `leed-building-nov8-text.ts`.

Paisagem fixa: 5 zonas de relvado, 8 árvores de tronco/copa em cilindros leves e 8 arbustos. `LANDSCAPE_SOLIDS` é um grupo independente das peças e partilhado por WebGL/canvas; mantém posição no desmonte, desaparece no isolamento e regressa no restauro. Total real: **24 peças / 641 sólidos** (incluindo 37 paisagísticos). Sem dependências adicionais.

Falhas de inicialização WebGL, falhas de `renderer.render` e perda de contexto recuperam para canvas com a mesma geometria e controlos. Sem ambos os contextos, a inicialização falha explicitamente e permite o estado de erro/repetição existente.

## Testes executados

```sh
./node_modules/.bin/vitest run \
  server/leed-building-nov8.ui.test.ts \
  server/leed-building-nov8-scene.test.ts \
  server/leed-building-model.test.ts \
  server/leed-building-scene.test.ts --reporter=verbose
```

**32/32 passaram**, 4 ficheiros. Os novos testes usam `createBuildingScene` mock para validar a seleção e os callbacks e mock WebGL para verificar a geometria fixa, recuperação de falhas e perda de contexto. Os testes existentes validam o fallback canvas real e raycasting. Não houve browser nem validação visual GPU real neste subtask.

## Integração principal

Passar **`certificationId={certification.id}`** ao `LeedBuildingExplorer`: a prop nova opcional ativa filtragem estrita de materiais/créditos, excluindo registos sem âmbito ou de outra certificação. Os totais de dossiês são recalculados a partir desses materiais e não usam estatísticas antigas. Sem a prop mantém-se compatibilidade com chamadores anteriores. A mudança de certificação limpa visibilidade/isolamento/pesquisa e reabre Materiais.

`onSeedMaterial(template)` deve continuar a escolher a categoria da aquisição, não o formulário antigo (main confirmou esta alteração). `onOpenMaterial` preserva o acesso ao registo já guardado. A ligação completa explorador → Workbench e o canvas em browser devem ser verificados pelo main, conforme divisão de responsabilidades.

Alterados apenas os quatro ficheiros autorizados, dois helpers `leed-building-nov8-*` e dois testes novos com esse prefixo. Nenhum outro teste foi alterado, nenhuma suite global/build, migração, publicação, commit ou checkpoint foi executado.
