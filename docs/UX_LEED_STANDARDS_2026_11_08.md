# NorthStart — LEED, Standards e destaque do filme

Data: 8 de novembro de 2026. Alterações de UX; sem publicação, mudanças de papéis, migrações ou documentos técnicos novos.

## LEED: percurso único de material

A área inicia em **Verificar um material**, com seleção por imagem, pesquisa e sistema. O catálogo completo continua disponível no seletor acessível. Existem PNGs ilustrativos de betão, aço, fachada, iluminação e torneira; não representam produtos instalados nem provam conformidade. Originais fora do repositório, imagens reduzidas e servidas pelas chaves exatas autorizadas no storage.

Escolher uma peça da maquete abre Materiais. A ação **Verificar este material** escolhe a categoria exata no workbench, não abre automaticamente o formulário manual. A maquete inicia montada e inclui relvado, árvores e arbustos fixos no desmonte. Há fallback canvas em falha WebGL. Materiais e créditos são filtrados pela certificação atual; a associação de dossiês usa categoria declarada e área, não uma coincidência do nome.

Antes do PDF, **O que vamos procurar na ficha** explica identidade, produto/fabricante/classe/revisão, critérios concretos registados no scorecard e verificações documentais da categoria. Os parâmetros específicos da categoria aparecem primeiro. Critérios longos mostram um excerto e o texto integral ao expandir; fontes e documentos continuam acessíveis. Não se inventam limiares quando faltam requisitos.

O preview partilha os mesmos identificadores de checks do analisador do servidor. Guias de preparação não são confundidos com valores exigidos ou evidência comprovada. O PDF permanece privado, a identidade é confirmada pela equipa e a decisão técnica continua humana e auditada. Dossiês/materiais utilizados e biblioteca de consulta ficam em percursos separados. Registo manual é uma opção avançada recolhida.

## Standards: primeiro o elemento e a ação

Vista inicial **Por elemento**: selecionar LED, BMS, betão, etc., consultar **O que cumprir**, **O que entregar**, **O que falta** e **Próxima ação**. Reutiliza limites consolidados com fonte, âmbito e unidade/base comparável. Não transforma números soltos da prosa em regras técnicas nem mostra uma combinação numérica falsa em caso de conflito.

A ação abre a interseção e o requisito corretos com os documentos disponíveis. A matriz completa permanece numa vista separada, e as definições de linhas, colunas e fontes continuam na roldana apenas para Admin. Não há escrita ao pesquisar, selecionar ou abrir detalhes; guardar alterações continua explícito.

## Filme pós-login

Permanece no bloco inferior original, junto da rack, sem deslocar o hero ou alterar autenticação. A distribuição desktop passa a 3/5 para o filme e 2/5 para a rack; em ecrãs pequenos empilha. Título e subtítulo mais legíveis, destaque visual e controlos de reprodução/ecrã inteiro preservados. Sem nova geração ou novo master; mesma referência de vídeo.

## Validação

- TypeScript completo passou; auditoria PT/EN passou; build passou. Mantém-se aviso de chunks grandes (bundle principal ~7,4 MB minificado e servidor ~5,7 MB); as novas miniaturas não entram no bundle e a cena permanece carregada separadamente.
- Bateria focada LEED/maquete/player: **102/102 testes**, 11 ficheiros.
- Bateria focada Standards: **58/58 testes**, 6 ficheiros. Casos de rota/check corretos, documentos privados, zero vs desconhecido, pesquisa, permissões, fontes conflituantes e roldana.
- Testes adicionais de matriz/definições: **53/53**, com sobreposição à bateria Standards. Não somar os três lotes como testes únicos.
- Browser autenticado SIN02: maquete WebGL desenhada com vegetação; miniaturas carregadas; clique de betão seleciona `concrete` sem diálogo; fachada sul permanece selecionada e escolhe `facade-panels`, sem abrir o formulário manual.

## Limites

Esta entrega não habilita um fornecedor de IA corporativo ausente. A extração assistida depende da configuração IT já definida no gateway, sem fallback externo. Não foi enviado um novo datasheet real para provar um scan completo nesta tarefa: não se criou material fictício nem se declarou conformidade. Maquete e miniaturas são referências, não um BIM as-built. Requisitos que faltam nas fontes têm de ser definidos/confirmados pela equipa.

## Últimas provas no preview autenticado

Standards SIN02: seleção de betão em inglês mostrou os quatro blocos esperados, com zero detalhes abertos e sem overflow horizontal. A roldana abriu o editor de linhas, colunas, referenciais e cliente NSCALE; fechada sem guardar. O texto inicial foi reduzido a excertos, com texto integral, âmbito e fontes em detalhes fechados; requisitos registados têm prioridade sobre orientações. Após esta afinação, 13/13 testes dos dois componentes afetados, TypeScript, auditoria de tradução e build passaram novamente.

Bem-vindo em tema claro e inglês: vídeo reproduziu e o tempo avançou; `readyState=4`. Na viewport verificada, filme com 570 px e rack com 372 px, alinhados lado a lado no bloco inferior; sem overflow horizontal. Vídeo e controlos continuam acessíveis e a página não bloqueia a navegação. Não se fez nova geração.
