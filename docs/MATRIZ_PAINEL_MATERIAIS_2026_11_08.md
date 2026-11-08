# NorthStart — matriz Standards e painel LEED de materiais

Data: 8 de novembro de 2026. Versão de revisão interna, sem publicação.

## 1. Standards: matriz materiais × referenciais

A vista principal dos Standards de cada projeto voltou a ser a matriz técnica: áreas/elementos nas linhas; ISO selecionadas, LEED da certificação ativa, standards técnicos, diretivas/obrigações e cliente nas colunas; compilado final na última coluna. O workshop de 18 campos não substitui esta matriz. O seu código e os dados previamente guardados não foram eliminados.

SIN02 mantém NSCALE e SIN04 mantém Orange. A roldana de definições fica junto do cabeçalho e é condicionada à permissão de configuração. A consulta por elemento continua como alternativa escolhida explicitamente, não como substituição automática da matriz.

As células × abrem requisitos concretos, fontes, versões e documentos. Não significam aprovação. O compilado final usa o mais restritivo somente entre limites confirmados da mesma métrica, unidade, âmbito e base. Quando faltam esses dados, a UI não inventa um número nem combina valores incompatíveis.

### Verificação no browser

Na sessão Admin de SIN02, a primeira vista mostrou a matriz com 45 linhas de elementos e as colunas ISO 14001, ISO 50001, LEED v4 BD+C: Data Centers, standards técnicos, diretivas, NSCALE e objetivo final. Foi aberta a célula LEED de painéis de fachada e verificada a apresentação de requisitos, versões e ligações às fontes. O botão Matrix settings foi localizado e acionado. Não foram alterados os requisitos do projeto nesta validação.

## 2. LEED: critérios e ficha técnica no mesmo painel

A maquete continua visível. A escolha de área e elemento, pela maquete ou pelos seletores, conduz ao painel do material. Os requisitos e parâmetros da versão são mostrados à esquerda; a submissão da ficha técnica privada está à direita. Em ecrãs pequenos, os dois blocos dispõem-se verticalmente.

O painel distingue:

- Requisitos confirmados da certificação, que alimentam a comparação ativa.
- Condições documentais da biblioteca, com fonte, a confirmar no âmbito do projeto.
- Condições de crédito agregadas do projeto, que não são limites individuais do produto.

A roldana permite aos papéis autorizados confirmar/editar requisito, fonte, revisão, opção do crédito, operador, unidade e valor quando apropriado. Não se atribui automaticamente um limite a partir de um exemplo ou percentagem global do scorecard.

### Submissão direta

Pode carregar um PDF até 12 MB sem criar primeiro o produto manualmente. Fabricante e modelo são opcionais nesta etapa: cria-se um dossiê «a verificar», com identidade não confirmada. O ficheiro fica privado, associado ao dossiê/certificação/projeto. Guardar o PDF não chama IA nem aprova o material.

Se o upload falhar depois de criar o dossiê, a tentativa seguinte reutiliza o ID guardado localmente, em vez de criar outro dossiê. Os campos de identidade e de camadas ficam bloqueados durante esse retry; podem ser editados posteriormente no dossiê. Duplo clique é bloqueado no handler.

## 3. Fachadas e conjuntos multicamada

O PDF e o formulário completo passam a suportar uma composição exterior→interior. Cada camada tem função (revestimento, isolamento, membrana, caixilho, vidro, fixação ou outra), categoria da biblioteca, espessura declarada em mm e peso declarado em kg/m² quando conhecidos, produto/modelo, fabricante, referência, acabamento, localização, notas e referência documental.

As camadas podem ser acrescentadas, removidas e reordenadas. Ficam no JSON de metadados já existente, sem migração nova. O resumo do dossiê mostra as camadas guardadas e as suas espessuras/pesos independentes. Alterar a composição invalida a atualidade da análise anterior e reabre a decisão documental pendente.

Não são calculados U-value, desempenho ao fogo, GWP ou elegibilidade EPD a partir da mera composição. Uma ficha de um componente não prova automaticamente o desempenho de toda a fachada. A referência documental da camada é texto declarado, não uma citação verificada ou um acesso a ficheiros de outro projeto.

### Verificação no browser

Foi escolhido o painel de fachada SIN02, verificados os critérios e o input PDF no mesmo painel e acrescentada uma camada apenas no formulário local para mostrar categoria e espessura. A navegação seguinte descartou esses campos: não foi guardado um material fictício nem atribuída conformidade.

## 4. Cobertura e validação

A revisão de fontes das 14 famílias está em `docs/upgrades/2026-11-08-panel/research/`. Os complementos propostos nessa revisão são material técnico de apoio: não são todos requisitos ativos nem novas obrigações automaticamente aplicadas. Os guias existentes continuam a alimentar o quadro de parâmetros. Não se afirma cobertura exaustiva de todos os produtos, addenda, opções e exceções LEED.

Validação final do âmbito alterado:

- Bateria integrada: **12 ficheiros, 219 testes passaram**.
- Bateria Standards do trabalho delimitado: **18 ficheiros, 291 testes passaram**, com sobreposição com a bateria integrada; não somar os totais como testes distintos.
- `pnpm check`: passou.
- `pnpm audit:i18n`: passou, sem literais PT assinalados fora de tradução.
- `pnpm build`: passou; permanece o aviso de tamanho de chunks/bundle.
- `git diff --check`: passou.

Os testes incluem espessuras e pesos inválidos, camadas duplicadas, categoria desconhecida, round-trip de metadados, invalidação após alterações, upload/retry/duplo clique, upload privado via caller tRPC com IO simulado, contexto da certificação e preservação da matriz principal. O teste de caller confirma que o upload não invoca análise nem regista aprovação.

## 5. Limites ainda presentes

A extração IA depende do gateway corporativo Azure aprovado, que não está configurado neste preview. Não foi ativado um fornecedor alternativo. Mantém-se a leitura manual com páginas/citações e a comparação no servidor, com decisão humana auditada. Não foi demonstrado neste pedido um scan IA completo de uma ficha técnica real, pois não foi fornecida uma ficha desse material e o gateway permanece por configurar.

A definição da espessura desejada, classes estruturais, U-value ou outras condições as-built é responsabilidade do projeto e da sua especificação: não é um limiar universal LEED. Documentos originais continuam privados. Foram preservados a maquete, o vídeo, o reporting, ISO corporativas, RBAC e os restantes módulos.
