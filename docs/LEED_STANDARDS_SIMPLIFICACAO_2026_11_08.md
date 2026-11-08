# NorthStart — materiais e Standards simplificados

## Objetivo

Corrigir a experiência de consulta: escolher um material, perceber o que verificar e o que entregar, sem abrir um catálogo ou todas as intersecções da matriz. Esta versão é de revisão no preview; não foi publicada.

## LEED: uma escolha de cada vez

A entrada principal em **Edifício e materiais** é **Verificar material**. Pode pesquisar diretamente ou escolher uma de sete famílias; o seletor seguinte mostra apenas os materiais dessa família. Depois da escolha, aparece só a categoria selecionada, a sua miniatura ilustrativa e o botão de trocar. O botão duplicado de novo material foi recolhido da entrada de verificação. Os dossiês e materiais utilizados conservam a sua gestão existente.

O material apresenta um quadro único de **Parâmetro | Condição/limite a verificar | Evidência necessária**, ao lado do PDF privado e do consentimento. No betão são cinco linhas: identidade, mistura/classe/uso, EPD, conteúdo reciclado quando declarado e GWP A1–A3/unidade. A folha reutiliza os identificadores de checks da análise existente. Texto integral, fontes e biblioteca completa ficam recolhidos, não removidos.

Condições globais dos créditos — número de produtos/fabricantes e percentagens por custo, por exemplo — estão separadas dos parâmetros técnicos individuais. Não são apresentadas como mínimos técnicos de uma mistura de betão. Perfis de COV são referências opcionais com âmbito/edição, não limites ativos do projeto. Não se inventam limites de resistência, carbono ou COV.

A maquete e a sua ligação à categoria mantêm-se disponíveis através de **Abrir maquete 3D**, mas já não bloqueiam o início da verificação. Mantêm-se a entrada manual avançada, o PDF privado, o histórico, a confirmação de produto real, quantidades kg/t/m² e a decisão humana.

## Standards de cada SIN

A vista principal começa sem material selecionado. Pesquisa e filtro de área reduzem a lista; a escolha apresenta uma única **Folha de requisitos** com **Parâmetro | Limite/requisito final | Documento a entregar | Origem/status**. A matriz completa fica numa vista avançada recolhida.

Os limites numéricos continuam a vir do motor de consolidação existente. Preservam-se o valor mais restritivo quando os âmbitos/unidades são comparáveis, valores zero, conflitos, incompatibilidades, fontes e exclusões por projeto/cliente. Se não há limite confirmado, a folha diz **Limite por definir**, nunca zero ou conforme.

Mesmo quando falta um limite registado, a folha oferece até duas verificações técnicas de referência por intersecção, identificadas como orientações cuja aplicação deve ser confirmada. Clicar abre a condição concreta e a fonte corretas. Textos de requisitos guardados são preservados integralmente. Documentos adicionais e orientações de processo ficam fechados; as ISO de processo não são transformadas em limiares universais de produto.

A roldana **Definições da matriz** permanece no cabeçalho e só abre a configuração para Admin. Linhas, colunas e referências continuam a ser guardadas pelo fluxo existente, sem alterar o catálogo corporativo, o RBAC ou os documentos privados.

## Provas e validação

No browser autenticado, em SIN02 e tema claro/inglês, foram verificados: entrada curta LEED; escolha Estrutura → Betão; cinco linhas de produto, sem quotas de projeto nessa tabela; detalhes fechados; ausência de overflow horizontal; Standards inicialmente sem seleção; escolha de betão; quatro intersecções relevantes (LEED, referenciais técnicos, diretivas e NSCALE); verificações de fonte acessíveis; diálogo Admin com linhas/colunas; fecho sem guardar mudanças. Não foram criados materiais fictícios nem gravadas novas decisões de conformidade.

Testes focados de seleção, procurement, retry, identidade, quantidades, decisão humana, folha LEED e separação dos perfis/quotas passaram. Nos Standards foram testados seleção vazia, pesquisa/filtros, fonte correta, links privados, exclusões, unidades e permissões. No lote conjunto de 16 suites, uma expectativa de teste obsoleta foi corrigida; a suite afetada foi reexecutada com 14/14 aprovados. Os restantes testes desse lote passaram. TypeScript, auditoria PT/EN, build e diff sem erros foram verificados. O build mantém o aviso existente de tamanho de bundle.

As capturas automáticas móveis regressaram ao login por não partilharem a sessão; não contam como validação móvel autenticada destas folhas. Os estilos responsivos foram preservados, mas esta versão não afirma uma prova visual móvel com produto selecionado.

O agente Standards também identificou seis falhas numa bateria mais ampla, fora das folhas alteradas: quatro fixtures antigas sem o mock `projectStandards.workspace`, duas expectativas de navegação da separação Standards/LEED. Não foram corrigidas nem usadas para afirmar que toda a suite da plataforma passou.

## Dependências ainda reais

O gateway corporativo Azure de IA não está configurado neste ambiente. A reorganização do percurso não o ativa nem utiliza um fornecedor alternativo. O scan real completo continua a depender dessa configuração e de uma ficha técnica autorizada; esta validação não afirma um scan IA bem-sucedido.

SIN02 tem referências sem limites finais/fonte confirmada. A interface torna a pendência explícita e permite rever a fonte; não substitui a definição dos critérios pela equipa de projeto. A decisão final e a aceitação LEED continuam humanas e documentadas.

Não foram feitas migrações, alterações de permissões, publicações nem novas gerações de vídeo nesta simplificação.
