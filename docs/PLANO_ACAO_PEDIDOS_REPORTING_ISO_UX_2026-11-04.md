# STAND — Plano de ação consolidado

**Data:** 4 de novembro de 2026  
**Base:** pedidos recentes, capturas enviadas e estado atual do código.  
**Objetivo:** fechar fluxos utilizáveis, não apenas acrescentar páginas ou funcionalidades.

## 1. O que precisa de mudar na forma de trabalhar

Existe código para os relatórios mensais, para a origem mensal do RDCD, para o painel administrativo, para previsões e para a reutilização entre ISO. Isso não basta para dar estes pedidos como concluídos. As capturas e o feedback mostram percursos demasiado densos, ligações pouco visíveis e um problema de criação mensal. Cada bloco abaixo só deve ser fechado depois de demonstrar a ação no browser e confirmar o resultado persistido.

Este plano distingue **implementação existente**, **correção em curso** e **aceitação ainda pendente**. Não afirma que todas as tarefas descritas já estão resolvidas. Não serão criados dados de demonstração ou relatórios aprovados fictícios para esconder estados vazios.

## 2. Prioridades e entregas

| Prioridade | Bloco | Resultado que tem de ficar claro | Situação na elaboração deste plano |
|---|---|---|---|
| P0 | Criar relatório mensal | RAA cria um relatório do projeto/mês e recebe as medidas certas, sem bloqueio ou erro silencioso | Criação confirmada pelo botão normal no domínio oficial com Ana Faustino (RAA), no SIN02 / outubro de 2026, com resposta HTTP 200 e 156 medidas; rascunho sem avaliações ou fotografias fictícias |
| P0 | Legibilidade global | Texto, campos, tabelas e navegação maiores; boa leitura sem zoom | Camada aplicada; texto principal de desktop medido a 18 px no browser. Validação responsiva completa ainda pendente |
| P1 | Relatório mensal → RDCD | O anexo semestral compila os relatórios mensais finalizados da fiscalização, não as fichas semanais dos GC | Implementação existe; falta uma demonstração completa com documentos reais finalizados |
| P1 | Correspondências ISO | Ao preencher um ponto, ver imediatamente a outra ISO, o que se aproveita e o que é preciso acrescentar | Controlos existem; o percurso continua sem aceitação do utilizador e precisa de uma prova funcional origem → destino |
| P1 | Painel de controlo | Ver o que falta, abrir a entrega, gerir responsável e prazo no mesmo percurso | Filtro Fiscalização, detalhe da entrega, configuração pré-preenchida e abertura do mês correto confirmados no preview. Não foi gravado um prazo fictício; persistência de nova configuração ainda por demonstrar |
| P2 | Previsões KPI | Comparar histórico com previsão, explicar incerteza e eventos e sugerir ações úteis | Modelo e API existem; calibração com histórico suficiente e avaliação operacional pendentes |
| Transversal | Permissões, PT/EN e publicação | Cada perfil vê e faz apenas o que lhe compete; mesma versão no preview e no domínio oficial | Verificação focada por fluxo, sem repetir toda a suíte a cada alteração |

## 3. P0 — desbloquear a fiscalização mensal

### Percurso pretendido

1. A fiscalização escolhe **projeto + mês** e carrega em **Criar relatório mensal**.
2. Recebe uma cópia das **mesmas medidas das fichas semanais dos GC**, conforme confirmado pelo utilizador. As medidas DCAPE da timeline continuam separadas.
3. Para cada medida, marca **C, NC ou NA**, escreve a sua avaliação e escolhe fotografias dos GC desse mês ou carrega fotografias próprias.
4. Guarda e regressa ao mesmo relatório sem perder informação. O comentário e o estado do GC não substituem a decisão da fiscalização.
5. Finaliza uma revisão; uma reabertura cria nova revisão e preserva a versão finalizada.

### Correções de base

- No domínio oficial, a verificação do pedido de criação devolveu **HTTP 403 — «Origem de pedido não autorizada»**. A validação comparava a origem pública com o `Host` recebido pelo servidor, que pode ser diferente atrás do proxy. Corrigir com as origens oficiais explícitas no alojamento gerido e com `APP_BASE_URL` na infraestrutura corporativa, sem aceitar qualquer domínio nem desligar a proteção CSRF. A confirmação do resultado no site publicado continua obrigatória.
- A criação deve ser idempotente: repetir o pedido para o mesmo projeto/mês abre o relatório existente, não gera duplicados.
- Um catálogo mensal válido não deve ficar bloqueado porque a origem semanal deixou de estar disponível.
- A cópia inicial, o relatório e os respetivos itens devem ser criados numa operação atómica; uma falha não deve deixar uma criação parcial.
- Mostrar **mensagem persistente junto ao botão**, com ação de tentar novamente ou atualizar, e não só uma notificação que desaparece.
- Respeitar os acessos: RAA/Admin editam; DO/PM consultam versões finalizadas dentro do seu âmbito; GC/EEP não criam relatórios da fiscalização.

### Critérios de aceitação

- [x] RAA autorizada cria o relatório no domínio oficial — confirmado com Ana Faustino, SIN02 / outubro de 2026, em 4 de novembro de 2026.
- [ ] O catálogo contém as medidas semanais corretas do projeto, sem DCAPE nem medidas de outro projeto.
- [ ] Guardar, sair e reabrir conserva comentário e estado.
- [ ] Fotografia do GC fica identificada por origem, medida e semana; só são propostas fontes do mês elegíveis.
- [ ] Repetir a criação não duplica o relatório.
- [ ] O erro, caso exista, é visível e apresenta uma ação útil.

## 4. P1 — fechar o RDCD com a origem correta

**Fluxo definitivo:** fichas semanais GC → avaliação mensal da fiscalização → compilação semestral dos relatórios mensais → anexo do RDCD.

O RDCD deve permitir escolher o projeto e os seis meses, mostrar quais têm relatório mensal finalizado e quais faltam, e apresentar a compilação por medida. Os textos mantêm o mês e a autoria identificáveis. As fotografias selecionadas são agrupadas sem repetição; não deve ser gerada uma linha por GC e por semana como fonte direta do anexo semestral.

A revisão da fiscalização é a fonte do conteúdo. Os restantes capítulos, logótipos, figuras, tabelas, resíduos e anexos do RDCD mantêm-se. Um rascunho antigo baseado em fichas semanais não é sobrescrito silenciosamente ao mudar de origem.

### Critérios de aceitação

- [ ] Os seis relatórios mensais finalizados aparecem como fonte, com revisão e período.
- [ ] Meses em falta são explicitados; um período incompleto não é apresentado como completo.
- [ ] A pré-visualização e o Word exportado apresentam o mesmo conteúdo selecionado.
- [ ] O relatório semanal antigo e os rascunhos RDCD anteriores continuam preservados.
- [ ] Fotografias privadas continuam sujeitas às permissões do projeto.

## 5. P1 — correspondências ISO que se conseguem usar

As ISO são **corporativas e preenchidas uma única vez em Todos os Projetos**. Licenças, rede e obrigações locais não são avaliações ISO; os seus indicadores devem aparecer nas respetivas áreas, sem dominar o ecrã ISO.

A ligação entre normas não deve obrigar a procurar uma tabela de conexões. Deve surgir **no próprio requisito**, com uma proposta concreta e uma ação clara.

### Caso A — ainda estou a preparar a primeira ISO

Ao editar um requisito da ISO 9001, mostrar um cartão compacto:

> **Este trabalho também pode apoiar a ISO 14001.**  
> **Pode aproveitar:** a base documental comum indicada.  
> **Para cumprir o outro ponto, falta:** os elementos ambientais específicos do requisito de destino.  
> **Ação:** Preparar também o ponto da ISO 14001.

A proposta deve identificar as referências exatas de ambos os pontos e distinguir a **base comum** dos **extras específicos**. Por exemplo, uma política de qualidade não passa a ser uma política ambiental só por existir um documento: os compromissos próprios da ISO 14001 têm de estar presentes e ser avaliados.

### Caso B — já submeti um ponto da ISO 14001

Ao abrir o ponto relacionado na ISO 9001:

> **Já existe uma submissão na ISO 14001 que pode aproveitar.**  
> Documento, versão, ponto de origem e data.  
> **Ação:** Usar estes documentos na ISO 9001.

O sistema preenche o rascunho com as referências válidas e o conteúdo aproveitável, **sem duplicar ficheiros nem copiar automaticamente a aprovação**. Mostra o que falta para o requisito de destino. Depois da revisão explícita, o utilizador pode guardar os dois pontos em conjunto quando todos os requisitos de cada um estiverem satisfeitos.

### Critérios de aceitação

- [ ] Origem, destino e extras são compreensíveis sem abrir outro módulo.
- [ ] A ação abre o destino correto e seleciona as referências válidas da origem.
- [ ] Documentos expirados, arquivados ou insuficientes não concluem o ponto de destino.
- [ ] Guardar ambos verifica cada requisito separadamente e preserva a origem.
- [ ] Reabrir mostra os dois estados persistidos e o histórico da reutilização.
- [ ] Se não houver correspondência segura, isso é indicado; não é inventada uma equivalência.

## 6. P1 — painel de controlo que permite agir

### Ecrã inicial

Em vez de abrir com uma matriz extensa e notas técnicas, começar com **o que precisa de atenção**, com filtros simples de período e projeto:

- Entregas em atraso.
- Entregas ainda em falta, mas dentro do prazo.
- Fichas GC à espera de revisão.
- Relatórios mensais em rascunho ou por finalizar.

Ter acessos claros a **Fichas GC**, **Fiscalização mensal**, **KPIs** e **e-GAR**, e uma opção para ver a matriz semanal completa. Entregas futuras não contam como atrasos.

### Interações concretas

- Cartão de resumo filtra a lista correspondente e indica o filtro ativo.
- Célula da matriz abre o detalhe: empresa, projeto, período, estado, prazo, responsável e origem.
- **Abrir entrega** encaminha para o módulo e período corretos.
- **Definir responsável/prazo** abre uma configuração pré-preenchida, sem fingir que uma data foi gravada antes da confirmação.
- **Novo evento** e **Configurar prazos** ficam acessíveis e com campos claros.
- **Limpar filtros**, **Atualizar** e **Exportar** explicam o âmbito dos dados apresentados.
- Quando a visão global usa paginação, não apresentar os totais da página como se fossem de todo o portfólio.

### Critérios de aceitação

- [ ] Cada cartão e célula que parece clicável faz uma ação real.
- [ ] Filtro ativo, estado e significado das cores são visíveis.
- [ ] O relatório mensal aberto pelo painel respeita o projeto e o mês selecionados.
- [ ] Responsável e prazo gravados reaparecem depois de atualizar.
- [ ] Períodos futuros e empresas fora do período de atividade não geram falsos atrasos.
- [ ] O painel continua exclusivo da Administração.

## 7. P0 transversal — texto maior e leitura progressiva

Aplicar uma escala global de leitura maior a corpo de texto, navegação, formulários, botões, tabelas, etiquetas, legendas e diálogos. Meta: aproximadamente **18 px no texto principal de desktop**, pelo menos **16 px no móvel** e **14–16 px nos textos auxiliares**, com títulos hierárquicos maiores.

Não aumentar a página com um zoom artificial. Ajustar espaçamentos e alturas dos controlos para não cortar texto. As instruções técnicas extensas devem ficar em **Como funciona / Ver detalhe**, sem retirar avisos indispensáveis ou esconder pendências.

### Critérios de aceitação

- [ ] Relatório mensal, painel, ISO e LEED são legíveis em desktop e móvel.
- [ ] Nada fica cortado nos botões ou diálogos; tabelas têm scroll próprio quando necessário.
- [ ] PT e EN continuam consistentes, nos temas claro e escuro.
- [ ] O edifício 3D, as fotografias e as marcações de operação não ficam desconfigurados.

## 8. P2 — previsão KPI útil, sem prometer adivinhar incidentes

A previsão deve usar histórico real e mostrar **observado versus previsto**, intervalo de incerteza, número de semanas utilizáveis e erro de validação quando houver dados. Água e eletricidade não podem ser somadas ou comparadas sem compatibilidade de unidade, âmbito e exposição.

Permitir comparar projetos autorizados e tecnicamente comparáveis e registar eventos como férias, Natal, paragens e grandes incidentes. Distinguir correlação de causalidade: um evento não demonstra, por si só, que provocou um consumo ou que um incidente voltará a ocorrer.

Com poucos dados, explicar exatamente o que falta e apresentar o histórico existente, não preencher previsões fictícias. Para incidentes raros, apresentar sinais de risco e limitações, não uma certeza de ocorrência.

### Critérios de aceitação

- [ ] Séries históricas e previsões têm unidades, períodos e qualidade visíveis.
- [ ] Comparações respeitam o acesso aos projetos e os estados elegíveis das submissões KPI.
- [ ] Os efeitos de eventos só entram no modelo quando existe suporte histórico suficiente.
- [ ] Existe comparação retrospetiva com uma previsão-base quando o volume de dados o permite.
- [ ] Eventos analíticos não enviam emails de prazos APA nem são tratados como obrigações legais.

## 9. Pedidos anteriores que não devem perder-se

Estes pontos vêm de pedidos anteriores ao núcleo das últimas duas horas e continuam relevantes; não devem ser apagados pelo redesenho:

- **Programa ISO:** Administração escolhe as normas a iniciar, obrigação interna, data de início e meta de auditoria; timeline com responsáveis e pendências. Uma meta não aumenta a percentagem de requisitos verificados.
- **Formação:** apresentações privadas, tópicos associados, publicação por versão e lista de nome/email/data dos utilizadores que concluíram a passagem. Um clique ou uma autodeclaração não prova aprendizagem nem atenção contínua; distinguir conclusão declarada de avaliação de conhecimento.
- **LEED SIN02–SIN07:** estratégia inicial, pontos do cenário, pontos comprovados e extras separados; cada material identifica produto, requisito e documento. Preservar o edifício desmontável e o histórico dos materiais/EPD para um futuro modelo de carbono, com unidades e fronteiras explícitas.
- **Referências externas:** o link fornecido é Amazon, não Orange. Não tratar orientações voluntárias Amazon como requisitos contratuais Orange nem como conclusão automática de créditos LEED/ISO. O referencial Orange permanece dependente de confirmação e de documentação apropriada.

## 10. Ordem de execução e fecho

1. Fechar a criação mensal e a legibilidade; demonstrar criação e reabertura no domínio utilizado pela fiscalização.
2. Validar o novo fluxo mensal até ao RDCD com um conjunto real de relatórios finalizados, sem converter fichas GC diretamente em anexo semestral.
3. Demonstrar **um caso completo ISO 14001 → ISO 9001**, com extras e reutilização de documentos já submetidos, antes de multiplicar cartões e textos.
4. Validar os atalhos, filtros, células e configurações do painel administrativo.
5. Calibrar e apresentar as previsões com histórico suficiente; assumir as limitações quando o histórico ainda não existe.
6. Executar testes focados dos fluxos alterados, build e verificação visual; guardar versão restaurável e confirmar a versão servida no domínio oficial.

**Definição de concluído:** a ação é visível, funciona com o perfil correto, persiste o resultado, preserva os dados existentes e é demonstrada no browser. Uma página criada, um teste mockado ou um checkpoint guardado, isoladamente, não satisfazem esta definição.
