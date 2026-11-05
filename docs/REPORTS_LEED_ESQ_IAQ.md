# Reports LEED — ESQ / ESC e IAQ

A nova área encontra-se em **LEED → Reports ESQ / IAQ**, nos projetos de construção SIN02–SIN07. A EE acede diretamente aos reports da sua empresa, sem ganhar acesso à edição dos scorecards. Administração pode gerir reports das EE ativas no projeto; PM, fiscalização e Dono de Obra têm consulta, sujeita às permissões do projeto. EEP não tem acesso.

## Criar e continuar

Escolher ESQ / ESC (controlo de erosão, sedimentos e poluição da construção) ou IAQ (qualidade do ar interior), a periodicidade **quinzenal — 14 dias** ou **mensal — mês civil** e o período. É possível começar em branco ou usar um report anterior do mesmo tipo, empresa e projeto como ponto de partida. A cópia conserva texto e informação de apoio, mas deixa as avaliações por confirmar, limpa os signatários e as ações fechadas e não copia fotografias do período anterior.

Os dois modelos enviados são a origem da estrutura de nove secções. O ESQ tem 56 itens e o IAQ 38. O texto técnico original em inglês é preservado e identificado; os títulos e controlos da aplicação têm PT/EN. Os valores e critérios presentes nos modelos devem ser confirmados pelo responsável LEED para o projeto, versão e âmbito aplicáveis.

## Fotografias das fichas semanais

**Pré-carregar fotos do período** procura as fotografias das fichas semanais ambientais da própria EE no mesmo projeto. Só considera fichas submetidas, em revisão ou aprovadas e não eliminadas. As referências «FC Ref.» do modelo são ligadas à numeração semanal exata: por exemplo, 64.1 não é confundida com 64 ou 64.2. O catálogo DCAPE da timeline não é uma fonte alternativa.

A seleção inclui semanas ISO que se sobrepõem ao intervalo do report. Uma semana que atravessa a fronteira do mês pode conter fotografias captadas fora do intervalo: a semana é proveniência, não prova da data de captura. A EE deve conferir cada fotografia e indicar data real, localização e legenda. As referências sem correspondência no catálogo são mostradas, não preenchidas por suposição.

As fotos correspondentes são colocadas nos itens certos, sem avaliar automaticamente o cumprimento. Podem ser retiradas, selecionadas individualmente ou complementadas com fotos próprias JPEG/PNG até 5 MB. Fotos já existentes são reutilizadas por referência em storage privado, sem duplicar os originais. Limites: 20 fotografias por item e 300 por relatório.

## Preencher, guardar e exportar

O editor permite preencher identificação, indicadores, checklist, não conformidades, ações fechadas, fotografias, registos de resíduos ou UTAs/filtros, lista documental e identificação dos signatários. A pré-visualização lateral acompanha o conteúdo atual e pode ser recolhida em ecrãs mais pequenos.

**Guardar rascunho** permite continuar mais tarde sem completar tudo. As alterações são guardadas com controlo de revisão; se outra pessoa alterar o report, a aplicação pede atualização em vez de sobrescrever silenciosamente. Ações fotográficas guardam a sua própria revisão. A aplicação avisa quando há alterações por guardar ao sair.

**Finalizar** é separado de guardar. Requer os itens avaliados, comentário nos itens incorretos e legenda/data/localização das fotos selecionadas. Um report finalizado fica imutável. A identificação dos signatários não é uma assinatura digital e finalizar não equivale à aprovação oficial LEED/GBCI.

**Exportar Word** produz um documento A4 com as nove secções, tabelas, avaliações e fotografias escolhidas, incluindo as referências de item/FC, legendas, datas e proveniência. Rascunhos são identificados como tal. Ficheiros não recuperáveis ou excedentes aos limites do export são assinalados no documento, não ocultados.

A lista de anexos é uma declaração documental, não prova de que os documentos foram carregados nesta área. Não deve ser assinalada sem conferência.

## Sala de controlo

A periodicidade, próxima data e responsável podem ser definidos manualmente por empresa e tipo de report. Esta configuração não cria, por si só, notificações automáticas nem eventos no calendário.

## Implementação

A migração aditiva `drizzle/0081_nasty_maginty.sql` cria as tabelas de reports, fotografias e configuração. Foi aplicada na base de desenvolvimento; a publicação corporativa deve aplicar as migrações pela sequência habitual. Os modelos originais estão em `docs/templates/leed-site-reports/`. A nova área é independente da fiscalização mensal/RDCD, da central ISO corporativa e dos scorecards LEED existentes.

## Validação desta entrega — 5 de novembro de 2026

No preview, com Administração, foi criado e guardado um rascunho ESQ para a empresa de demonstração, de 1 a 14 de novembro. Foi reaberto com a revisão persistida e exportado pelo botão Word; o documento descarregado contém as nove secções e foi inspecionado visualmente. Não foram preenchidas avaliações, fotografias nem assinaturas fictícias, e nenhum relatório foi finalizado.

O pré-carregamento foi exercitado nesse período e devolveu zero fotos elegíveis, com mensagem explícita e sem alterar avaliações. As correspondências com fotos e as restrições de projeto/empresa, cópia, revisão e storage estão cobertas por testes automatizados. Falta demonstrar uma seleção com fotos reais de uma EE autenticada; o login da EE utilizado na tentativa de validação exigiu 2FA, que não foi desativada nem contornada. Esta validação não deve ser confundida com confirmação de publicação no domínio oficial.
