# NorthStart — implementação das duas funcionalidades do ZIP

Data: 8 de novembro de 2026.

Base: `NorthStart_Manus_2_funcionalidades.zip` fornecido pelo utilizador. Esta versão corrige o percurso anterior que tinha recolhido a maquete e não correspondia à matriz técnica pretendida. Não foi publicada.

## 1. LEED: da maquete à ficha técnica

A maquete volta a estar visível na tab **Edifício e materiais**, antes do percurso de verificação. A seleção de uma peça liga à respetiva área. A lista seguinte mostra os elementos dessa área: primeiro a área, depois o elemento e, finalmente, o produto real. A biblioteca de consulta e os dossiês mantêm entradas separadas; um exemplo da biblioteca não se torna um material instalado.

O percurso é:

1. Selecionar uma área na maquete ou na lista.
2. Selecionar o elemento dessa área.
3. Consultar os requisitos confirmados para o projeto, certificação, versão LEED e elemento atuais.
4. Criar ou abrir o produto real e anexar a ficha técnica privada.
5. Comparar a leitura documental com os requisitos e registar uma decisão humana justificada.

### Requisitos confirmados, não números inventados

O catálogo fornecido no ZIP foi incorporado como **sugestões inativas**. Não substitui a definição da estratégia LEED do projeto. Um requisito só é usado como ativo depois de confirmação humana com fonte, revisão, crédito, opção e condição documental ou limite numérico. A interface de configuração é restrita ao Admin; o servidor mantém a autorização LEED existente por papel e projeto.

Nos novos dossiês ligados ao catálogo, a análise usa apenas os requisitos confirmados do elemento. Não mistura automaticamente o texto genérico de todos os créditos nem apresenta percentagens agregadas do projeto como limites individuais do produto. Os contextos enviados pelo cliente não são tratados como autoridade: o servidor lê o catálogo e a revisão atuais.

### Comparação e evidência

O servidor compara o número encontrado com `min`, `max` ou `equal`, exigindo citação e unidade compatível. Não converte unidades diferentes de forma implícita. Um número sem citação, uma unidade incomparável ou informação em falta fica insuficiente. Um número citado fora do limite não suporta o requisito. A indicação positiva de um modelo não substitui esta verificação.

A interface mantém páginas/citações, documentos privados e a decisão final humana. Alterar o produto, PDF, versão ou catálogo invalida o contexto anterior. A atualização do catálogo sincroniza os dossiês relacionados, coloca o estado técnico em evidência pendente e preserva resultados e decisões anteriores no histórico auditado.

### IA e revisão manual

A configuração Azure corporativa não está disponível neste ambiente. Não foi ativado Forge ou outro fornecedor alternativo. Com a IA desligada, o scan cria um estado explícito de revisão manual necessária, sem inventar extrações ou conformidade.

Foi acrescentada a leitura manual citada: o revisor indica página, frase e, quando aplicável, número/unidade. O servidor verifica a existência da citação no PDF autorizado, calcula a comparação e guarda a leitura com auditoria. Isto continua a não aprovar automaticamente o material.

## 2. Standards: matriz técnica do workshop

A vista inicial por projeto passa a ser a matriz do workshop do ZIP. A matriz anterior por elementos/colunas continua acessível por uma opção separada e a sua configuração e células não foram eliminadas. As ISO corporativas permanecem separadas.

A fonte contém **47 atributos, 13 temas e 21 referências**. A vista compacta apresenta seis colunas: ID, atributo, estado do gap, fase, responsável e decisão/próximo passo. Clicar no ID abre o detalhe dos 18 campos e as referências associadas ao tema. A vista completa expõe as 18 colunas na ordem da fonte.

Há filtros por tema, estado, responsável e aplicabilidade SIN04–SIN07; resumo de gaps calculado a partir dos estados registados; exportação CSV/Excel; importação Excel/CSV/JSON; histórico e edição explícita pelo Admin. Escrever num campo não grava automaticamente.

### Importação sem substituir em silêncio

O modelo pode ser carregado como rascunho, com comparação de linhas adicionadas/alteradas/removidas. Só a confirmação humana aplica esse rascunho como proposta. Importar novamente não duplica os IDs. Um rascunho não substitui as linhas guardadas nem a matriz antiga.

Os valores do workshop são dados da fonte, não certificados de conformidade. As colunas relativas ao cliente e à base SIN04 estão identificadas como texto da fonte; não se tornam automaticamente obrigações de SIN02 ou de outro cliente. Cabe à equipa rever o âmbito antes de aplicar a proposta a cada projeto.

## 3. Persistência e migração

Foi gerada, revista e aplicada a migração `drizzle/0086_stiff_midnight.sql`, que acrescenta apenas `elementRequirementsJson` nullable à tabela `leed_certifications`. Não modifica PDFs ou dados antigos.

O workshop utiliza uma chave versionada no `configJson` existente de `project_standards_matrices`, preservando as configurações anteriores. As alterações usam revisão esperada, transação e auditoria old/new. Não foram criadas contas nem alteradas permissões.

## 4. Validação realizada

### Testes automatizados

Resultado final: **30 ficheiros, 500 testes passados**, numa bateria delimitada a LEED, maquete e Standards. Inclui os ficheiros exigidos pelo ZIP: `leed-material-match.test.ts` e `project-standards-matrix-seed.test.ts`, além de testes interativos do percurso, confirmação de limites e workshop.

Cobertura inclui: valores citados dentro/fora do limite, números sem citação, unidades incompatíveis, normalização conservadora, contexto desatualizado, versão diferente, negação por papel/projeto, sugestões inativas, ausência de fallback de IA, importação não duplicada, enums, 47 atributos, resumo, referências, exportação/reimportação, escrita auditada e negação a utilizadores de leitura.

`pnpm check`, `pnpm audit:i18n`, `pnpm build` e `git diff --check` passaram. O build mantém aviso de dimensão de chunk e bundle do servidor de aproximadamente 5,8 MB; não é uma certificação de desempenho ou segurança global.

### Browser autenticado

- Maquete visível, seleção de peça ligada à área/elemento no percurso e abertura do diálogo de requisitos sem guardar dados fictícios.
- Workshop inicial compacto, vista completa com 18 cabeçalhos e detalhe EN-01 com os 18 campos.
- Modelo de 47 atributos carregado como rascunho; após recarregar, a revisão e o rascunho persistiram sem ativar a matriz.
- Rascunho de teste descartado pela interface; confirmou-se a revisão seguinte, a ausência de rascunho e a preservação da matriz guardada. Não foram confirmadas obrigações técnicas fictícias.

A captura automática móvel redirecionou para o login e não constitui prova visual das páginas autenticadas em móvel. Os componentes têm estilos responsivos, mas essa captura não é contada como validação móvel do LEED/Standards.

## 5. O que ainda não foi demonstrado

O teste de aceitação LEED E.20 — carregar um PDF autorizado, comparar 38 g/L e depois substituir por 120 g/L, guardar decisão e verificar persistência ponta a ponta em staging — **não foi executado no browser** nesta entrega. Os comportamentos são cobertos por testes isolados, mas isso não substitui um ensaio real com ficha técnica e âmbito confirmados. O utilizador forneceu o ZIP de especificações, não uma ficha técnica para este ensaio.

A extração IA ao vivo depende da configuração corporativa pela IT. O percurso manual não é descrito como uma análise IA concluída. Não foram atribuídos pontos LEED, certificados produtos nem publicada esta versão no domínio oficial.
