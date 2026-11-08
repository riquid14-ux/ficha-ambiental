# Auditoria funcional — Standards e LEED

Data: 8 de novembro de 2026  
Âmbito: projeto NorthStart / Start Campus, funcionalidades por projeto SIN02–SIN07

## Conclusão executiva

A versão anterior tinha uma base técnica significativa, mas não cumpria ainda a experiência pedida. O principal problema não era a inexistência de dados: era a falta de uma hierarquia de utilização clara. Standards apresentava uma matriz de inventário, mas precisava de explicar melhor o requisito final. LEED tinha scorecard, edifício, biblioteca, upload e revisão, mas estes elementos estavam distribuídos por separadores e não por um percurso único. A timeline existente descrevia entregas/documentos; não mostrava o ciclo de certificação desde estratégia até submissão.

## Standards — verificação

| Pedido | Estado antes desta auditoria | Critério de aceitação |
|---|---|---|
| Matriz por projeto, elementos nas linhas e referenciais nas colunas | Implementado | A matriz é a vista principal e o projeto ativo define o conjunto de linhas/colunas |
| Apenas referenciais aplicáveis/selecionados | Parcial | Admin configura; utilizador consulta sem configurar |
| Cruz/estado simples na célula | Implementado, mas pouco legível | A célula não deve obrigar a interpretar contagens como “×16” |
| Clique abre requisitos, limites, fonte, versão, evidência e estado | Implementado | Detalhe da célula é a fonte de verdade operacional |
| End goal consolidado e requisito mais restritivo | Parcial | Mostrar resultado final e explicar as fontes; não inventar limites |
| Pendências, responsável e documentos em falta | Parcial | Devem ser visíveis no detalhe e no consolidado |
| Definições apenas para Admin | Implementado | Roldana separada da consulta |
| Áreas/equipamentos suficientes | Parcialmente implementado | Biblioteca inicial existe; deve crescer com dados validados de projeto |

**Leitura honesta:** a arquitetura suporta o modelo, mas a matriz não deve ser considerada concluída enquanto os requisitos de cada projeto não forem confirmados com fontes/versões reais. “Sem limite comparável” é um estado de dados, não uma aprovação.

## LEED — verificação

| Pedido | Estado antes desta auditoria | Critério de aceitação |
|---|---|---|
| Criar certificação e escolher versão/âmbito/meta | Implementado | Criação usa percurso e scorecard selecionado |
| Pontos atuais, pontos possíveis e gap analysis | Implementado com ressalvas | Pontos desconhecidos não podem ser tratados como pontos livres |
| Edifício/maquete preservado | Implementado | A maquete continua a ser o ponto de entrada por zona |
| Escolher zona → elemento → produto → ficha → decisão | Parcialmente implementado | O fluxo existe, mas precisava de ser visualmente assumido como jornada única |
| Biblioteca de materiais por versão e categoria | Parcial | Biblioteca e guias existem; a cobertura deve ser validada por scorecard real |
| Comparação ficha vs requisito com página/excerto | Parcial/manual | O modo manual assistido está disponível; o scan IA depende de Azure configurado |
| Estado automático vs manual vs pendente | Implementado | A interface não pode sugerir análise IA quando esta não foi executada |
| Aprovar, rejeitar ou deixar pendente com revisão humana | Implementado | Decisão só depois de evidência e confirmação humana |
| Fachada multicamada com espessura/peso/referência por camada | Implementado na estrutura de dados e editor | Cada camada deve ficar ligada ao dossiê e ao estado de evidência |
| Guardar material utilizado com quantidades e localização | Implementado | Histórico/exportação disponível |
| Timeline LEED por fases | **Em falta como vista de ciclo** | Estratégia → projeto → aquisição → construção → commissioning → submissão, com progresso e tarefas ligadas |

## O que foi aplicado nesta entrega

1. Adicionada uma timeline visual de fases do ciclo LEED na Central do ciclo, separando-a da cronologia de prazos de entregas.
2. A timeline calcula o progresso a partir das tarefas reais da certificação, mostra contagem concluída/total e permite selecionar a fase em foco.
3. Mantida a ligação das fases às tarefas, responsáveis, cadências, datas e evidências externas.
4. Mantida a maquete e o percurso de materiais; não foi substituído por uma lista.
5. Mantida a distinção entre leitura manual assistida e análise automática futura.
6. Adicionada orientação de leitura à matriz Standards para deixar explícito que a cruz abre o detalhe e que o end goal só usa limites comparáveis confirmados.

## Ainda depende de informação real do projeto

- Scorecards LEED oficiais e versão efetivamente registada por SIN.
- Limites, prioridades e requisitos do cliente por projeto.
- Documentos técnicos reais para validar extração e evidência.
- Configuração Azure OpenAI, caso se pretenda análise automática do PDF.
- Confirmação do Admin sobre quem pode configurar cada matriz.
