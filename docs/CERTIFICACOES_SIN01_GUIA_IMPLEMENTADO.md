# Certificações SIN01 — adaptação ao guia NEST

Esta área reúne EED, LEED O+M e CELE para o projeto SIN01. Os dados são organizados por ano e os documentos permanecem privados. A interface mantém o contexto de operação do NEST; não altera os Standards ISO corporativos nem os scorecards LEED de construção dos SIN02–SIN07.

## Visão de gestão

A visão inicial liga os três regimes aos seus dados e pendências. O ano selecionado é o **ano dos dados**, não o ano da submissão: os dados de 2026 correspondem ao REA de 31 de março de 2027, ao reporte EED de 15 de maio de 2027 e à devolução CELE de 30 de setembro de 2027. O calendário local calcula dias em falta e distingue prazos ultrapassados.

Uma ausência de medições aparece como informação em falta. Não é convertida em zero, certificado ou cumprimento. Os valores ilustrativos do PowerPoint não são carregados no SIN01.

## EED: meses, cobertura e indicadores

O registo mensal separa energia total, energia IT, rede, produção renovável local, geradores, renováveis e calor reutilizado. A água total, doce, potável, marítima e reutilizada são campos distintos. Há também campos de capacidade IT, tráfego, armazenamento, temperaturas, humidade, resíduos e qualidade do ar, com unidades explícitas.

O PUE é calculado como soma de energia total dividida pela soma de energia IT; não é a média simples dos PUE mensais. Cada rácio utiliza apenas meses com os dois termos presentes, relativos ao mesmo período. O WUE de água total usa m³ convertidos para litros e energia IT em kWh. O indicador preparatório de água doce usa um numerador separado. REF e ERF são rácios entre energias da mesma janela; na interface aparecem como percentagens. Meses sem dados, denominadores nulos e inconsistências de entrada não geram resultados fictícios.

As exportações CSV servem para revisão e preparação. Não constituem submissão nem são apresentadas como o modelo oficial da DGEG. A comunicação à DGEG, o carregamento europeu e a publicação no sítio do operador são ações distintas a validar antes de executar. Nenhum valor privado é publicado automaticamente.

### Comparação A–G

Os limites PUE do guia — 1,15; 1,25; 1,35; 1,50; 1,70; 1,90 — constam do ato C(2026)3472 adotado em 21 de setembro de 2026. Em 6 de novembro, o ato está em escrutínio; o primeiro ciclo de rótulos está previsto para agosto de 2027. A comparação local é preparatória, não um rótulo oficial nem uma reprodução do rótulo regulamentar. [1] [2]

No WUE, o ato adotado apresenta uma inconsistência dimensional entre m³/kWh na fórmula e os limites numéricos sem unidade na tabela. A comparação do guia em L/kWh não pode ser convertida em resultado reportável oficial sem confirmar a unidade na plataforma e no texto final. O WUE vigente de 2024 usa água total; a alteração de 2026 usa água doce. Usar água do mar não demonstra, por si, consumo nulo de água doce. [1] [3]

## LEED O+M: objetivo e preparação

A rubrica de v4.1 é de 100 pontos: energia 33, experiência humana 20, água 15, transportes 14, resíduos 8 e créditos de boas práticas 10. Certified começa em 40 pontos, Silver em 50, Gold em 60 e Platinum em 80. [4] [5]

Os pontos introduzidos são identificados como estimativa ou resultado proveniente do Arc. O simulador permite comparar o objetivo e a margem por categoria; não transforma consumos em pontos certificados. Um score incompleto não atribui um nível. A soma também não dispensa pré-requisitos nem revisão GBCI. Um resultado de categoria Arc em escala 0–100 não deve ser confundido com os pontos máximos LEED dessa categoria. [4] [6]

A checklist organiza políticas de energia, refrigerantes, compras, manutenção, qualidade do ar, tabaco e limpeza, bem como preparação dos inquéritos e submissão Arc. Cada ponto tem estado, responsável, prazo, nota e documentos. Os pontos da rubrica v4.1 não são reutilizados para uma seleção v5. O estado do certificado real do SIN01 deve ser confirmado pela equipa responsável, não inferido do simulador.

## CELE: enquadramento, lotes e cenários

O inventário distingue potência elétrica e potência térmica nominal de entrada. Quando apenas há potência elétrica e rendimento, a conversão é identificada como estimativa. O teste de agregação compara potências térmicas relevantes com **mais de 20 MWt**; 20 MWt exatos não ultrapassam esse limiar. Unidades abaixo de 3 MWt não entram no teste, mas isso não dispensa necessariamente o seu reporte depois de a instalação estar abrangida. Uma unidade desconhecida impede concluir que a instalação está abaixo do limiar. A decisão de enquadramento pertence à equipa e à autoridade competente. [7] [8]

Desde 2026, a declaração de biomassa de um gerador não o exclui automaticamente da soma. O regime de exclusão por biomassa é avaliado à escala da instalação, com requisitos e prova próprios; percentagem de litros de HVO não equivale à percentagem de emissões elegíveis. [7] [9]

Os lotes registam combustível, litros, data, gerador, fator de emissão e referência documental. O fator zero contabilístico de um lote HVO exige confirmação expressa de elegibilidade e prova anexada. HVO sem prova não recebe fator zero. Sem fator de emissão adequado, as emissões ficam por quantificar, em vez de aparecerem como zero. Os fatores ilustrativos do guia não são pré-preenchidos como fatores aprovados. [10] [11]

Os cenários usam testes restantes, duração, consumo horário, horas de emergência de um cenário adverso e fator explícito. O custo usa um preço EUA introduzido pelo responsável; não há cotação automática. As projeções futuras não presumem elegibilidade de lotes HVO ainda não documentados.

O REA verificado é submetido via SILiAmb à Agência para o Clima até 31 de março do ano seguinte. A devolução de licenças é até 30 de setembro; a indicação antiga de 30 de abril foi removida. [7] [10]

## Gravação, evidências e implantação

A área tem um registo privado por projeto/ano, revisão otimista e auditoria de alterações. Um conflito de revisão deve ser resolvido recarregando os dados, sem sobrescrever silenciosamente a alteração de outra pessoa. Os uploads guardam referências no registo; o ficheiro fica no storage privado, não num campo binário da base de dados. Os downloads verificam pertença ao projeto e acesso aos documentos.

A migração aditiva é `drizzle/0084_slim_pepper_potts.sql`. Cria a tabela `sin01_certification_workspaces` e não elimina registos dos restantes módulos. As permissões combinam acesso ao SIN01, módulo Operação e acesso documental; os parceiros EE não ganham acesso por esta atualização.

A ligação automática ao Arc/BMS, submissão a plataformas oficiais, publicação pública dos KPI, alertas por email e validação jurídica do enquadramento continuam a exigir configuração e aceitação próprias pelo IT/equipa responsável. O calendário nesta área é planeamento interno; não confirma que um email foi enviado ou que um relatório foi submetido.

## Validação da implementação

No preview autenticado como Admin, com SIN01 selecionado, foram abertas a visão geral e as vistas EED, LEED O+M e CELE. O calendário de dados de 2026 apresentou os prazos do ciclo de 2027; dados em falta permaneceram como desconhecidos, sem pontos LEED finais ou emissões fictícias.

Foi guardada apenas uma nota de preparação em janeiro de 2026, sem introduzir consumos ou aprovações de exemplo. O botão normal guardou a revisão 1 com data e utilizador; após recarregar, a mesma revisão reapareceu. Os testes focados de cálculos, persistência, permissões, evidências e interface passaram, assim como TypeScript, auditoria PT/EN e build. Os avisos de tamanho de bundles continuam a existir e não constituem uma validação de desempenho em produção.

Esta ronda não incluiu submissão oficial nem publicação manual no domínio oficial. A captura móvel independente foi encaminhada para o login, pelo que não é apresentada como prova de validação móvel da área autenticada. Uploads privados e conflitos de revisão foram cobertos pelos testes focados; não foram carregados documentos artificiais para simular certificação.

## Referências

Fontes consultadas em 6 de novembro de 2026, além do guia interno `Guia_Certificacoes_SIN01.pptx` enviado pelo utilizador.

[1]: https://eur-lex.europa.eu/legal-content/EN/TXT/?uri=intcom:C%282026%293472 "Comissão Europeia — C 2026 3472 final e anexos"
[2]: https://commission.europa.eu/news-and-media/news/making-data-centres-energy-efficient-thanks-new-eu-rating-system-2026-09-21_en "Comissão Europeia — adoção do esquema de classificação, 21 setembro 2026"
[3]: https://eur-lex.europa.eu/eli/reg_del/2024/1364/oj/eng "Regulamento Delegado UE 2024/1364"
[4]: https://storage.pardot.com/413862/17078345121rtM7BvL/LEED_v4.1_O_M_Guide_Feb_2024.pdf "USGBC — LEED v4.1 O+M Guide"
[5]: https://build.usgbc.org/om41scorecard "USGBC — scorecard O+M v4.1"
[6]: https://arcskoru.com/sites/default/files/Arc%20Performance%20Scores%20Core%20Concepts.pdf "Arc — Performance Scores Core Concepts"
[7]: https://files.diariodarepublica.pt/1s/2024/12/23500/0004600105.pdf "Decreto-Lei 101/2024 — regime CELE português"
[8]: https://climate.ec.europa.eu/document/download/edc93136-82a0-482c-bf47-39ecaf13b318_en?filename=policy_ets_gd0_annex_i_euets_directive_en.pdf "Comissão Europeia — interpretação do Anexo I CELE"
[9]: https://apambiente.pt/sites/default/files/_Clima/CELE/NIMS/2024/Clausula_Exclusao_Bio95.pdf "APA — critério de biomassa aplicável desde 2026"
[10]: https://apambiente.pt/sites/default/files/_Clima/CELE/REA/procedimentosubmissaorea_2025.pdf "Agência para o Clima — procedimento REA, 3 fevereiro 2026"
[11]: https://climate.ec.europa.eu/document/download/2289952b-4d59-494c-8c49-c0a559c403d6_en?filename=gd3_biomass_issues_en.pdf "Comissão Europeia — biomassa e emissões com fator zero"
