# STAND — Relatório mensal da fiscalização, RDCD e controlo de entregas

**Start Campus · Atualização de reporting · 4 de novembro de 2026**

## 1. A regra de reporting confirmada

O RDCD não é uma agregação direta das fichas semanais dos GC. A sua ficha de acompanhamento semestral é construída a partir dos **relatórios mensais da fiscalização**, que fazem a avaliação independente das mesmas medidas presentes nas fichas semanais dos GC. As medidas DCAPE da timeline mantêm o seu catálogo, ciclo de vida e acompanhamento próprios.

O fluxo passa a ser:

**GC: ficha semanal → Fiscalização: relatório mensal → Compilação dos relatórios mensais do período → Ficha semestral anexada no RDCD.**

A aprovação ou rejeição das fichas semanais continua a existir. Uma fotografia ou uma declaração do GC é evidência de origem; não substitui a avaliação da fiscalização.

## 2. Preparar o relatório mensal

Num projeto de construção com fichas semanais, abrir **Relatório Mensal** e escolher o ano e o mês. O catálogo mensal é inicializado a partir do catálogo das fichas semanais desse projeto, com os números, secções e descrições preservados. Cada medida mantém a ligação à medida semanal para procurar as evidências certas.

Para cada medida, a fiscalização indica **cumprida/conforme, não cumprida/não conforme ou não aplicável**, e escreve o seu comentário. Uma medida ainda não avaliada permanece pendente. Pode anexar fotografias próprias ou selecionar fotografias submetidas pelos GC para a mesma medida e período. A origem da fotografia é preservada; os ficheiros não são tornados públicos nem duplicados apenas para criar a relação.

Guardar conserva o rascunho. Finalizar exige a avaliação dos pontos e cria uma revisão rastreável. Um relatório com não conformidades pode e deve ser finalizado quando representa fielmente o mês; finalizar não significa declarar que todas as medidas foram cumpridas. Reabrir permite uma correção controlada, preservando a versão anterior.

**Acesso:** Administração e RAA elaboram; Dono de Obra e PM autorizados consultam. As permissões de projeto e módulo continuam a aplicar-se. EE e EEP não recebem acesso à avaliação mensal da fiscalização.

## 3. Elaborar o RDCD

Escolher o projeto de construção e definir o primeiro e o último mês do período. O RDCD usa os relatórios mensais finalizados; não recupera silenciosamente as observações semanais dos GC como se fossem conclusões da fiscalização.

A compilação conserva, por medida, os comentários mensais e as evidências selecionadas. As referências de mês e revisão permitem identificar a origem de cada avaliação. Os meses em falta são assinalados: é possível preparar o rascunho editorial, mas não apresentar uma compilação incompleta como o semestre integral.

O restante trabalho editorial mantém-se: capa e logótipos, capítulos, imagens e tabelas, resíduos/e-GAR, planos e anexos. A ficha compilada da fiscalização integra o RDCD como anexo. Não é criada uma página por GC, semana e medida.

Os rascunhos anteriores conservam a identificação de **origem semanal legada**. Têm de ser revistos antes de emitir um RDCD pelo novo fluxo; não há conversão automática da autoria ou do significado das suas observações.

Ao escolher a nova origem mensal a partir de um rascunho antigo, a aplicação cria um **novo rascunho**, mantendo o original e o seu conteúdo histórico. A emissão semestral exige seis meses consecutivos com relatórios finalizados e revisões válidas. O RDCD admite até **120 fotografias selecionadas**, com limites adicionais de tamanho para proteger a aplicação. Se a seleção exceder o limite, a emissão é bloqueada com uma indicação para a reduzir: não se omitem fotografias silenciosamente, e os originais permanecem no histórico mensal.

## 4. Painel de Controlo

A Administração dispõe de uma página de controlo de entregas, com seleção de projeto ou visão global, período e data de corte. A finalidade é saber rapidamente:

- quais as fichas semanais GC entregues, em revisão ou aprovadas;
- quais os relatórios mensais da fiscalização em rascunho, finalizados ou em falta;
- quais os contributos KPI entregues por EE e EEP;
- quantas e-GAR foram registadas até à data;
- quais as entregas com prazo ultrapassado e quem está responsável por as acompanhar.

**Entrega não é aprovação.** Um KPI EEP submetido como contributo parcial não é um rascunho: é a entrega dessa EEP. Uma ficha em revisão não é uma ficha aprovada. A data de registo de uma e-GAR e a data de recolha de resíduos têm significados diferentes.

Os períodos de atuação das empresas e as semanas sem trabalhos são considerados para não exigir fichas de entidades que ainda não começaram ou já terminaram a sua atividade. Um prazo desconhecido é apresentado como não definido, não como uma infração.

A área de configuração permite à Administração editar datas, definir responsáveis e acrescentar eventos/prazos internos. Datas propostas pela aplicação são convenções operacionais configuráveis; não são apresentadas como exigências legais da APA.

## 5. Previsões KPI e datas-chave

A área **Previsões KPI** utiliza valores históricos reais, com a respetiva unidade e cobertura de dados. Valores em falta não se tornam zeros. A previsão é distinguida do histórico observado e dos cenários definidos pela Administração.

O modelo inicial é estatístico e explicável. Mostra a quantidade de observações utilizadas, o período de dados, o horizonte e um intervalo indicativo de incerteza. Sempre que existe histórico suficiente, a validação usa semanas posteriores às de treino e compara a estimativa com um método de referência simples. Um erro de previsão é medido na unidade da métrica; não é um certificado de fiabilidade futura.

Datas-chave — férias de Natal, paragens, incidentes ou alterações relevantes da obra — podem ser registadas para contextualizar os dados. Uma associação histórica não prova causalidade. Um evento único não é suficiente para aprender um efeito generalizável, e consumos de projetos com escalas diferentes não devem ser somados para criar uma previsão artificial.

A comparação entre projetos respeita as permissões: o modelo não recebe dados de um projeto a que o utilizador não tem acesso. Consumos de operação do SIN01 e consumos de construção não são considerados intercambiáveis.

Nesta primeira versão, a comparação entre outras obras é apresentada como contexto normalizado e **não treina automaticamente a previsão absoluta** do projeto atual. A previsão exige pelo menos seis semanas completas válidas; a avaliação do erro exige pelo menos dez. O modelo ignora rascunhos, semanas com cobertura incompleta e unidades inadequadas. A banda de incerteza é indicativa, não um intervalo com confiança estatística calibrada.

**Limitação inicial importante:** o histórico consultado na preparação desta alteração contém nove submissões KPI, distribuídas por oito semanas; isso não equivale a oito semanas completas por projeto e métrica. Na validação da métrica inicial do SIN02, não havia semanas completas suficientes para ajustar uma previsão. Onde não houver base suficiente, a aplicação indica isso em vez de fabricar resultados. A previsão de incidentes raros requer particular prudência e não substitui avaliação de risco, fiscalização ou medidas preventivas.

## 6. Segurança, histórico e implementação IT

As novas tabelas e campos são aditivos. Os dados das fichas semanais, das medidas DCAPE, das avaliações ISO e dos rascunhos RDCD existentes não são apagados. Aplicar as migrações novas pelo procedimento habitual antes de publicar a versão do servidor que as utiliza.

As imagens continuam no storage privado; a base de dados conserva metadados, relações e referências. A leitura é autorizada pelo relatório, evidência e projeto, não pelo simples conhecimento de uma URL. Os snapshots de finalização conservam autoria e revisão para permitir rastrear correções.

O cálculo de previsões é limitado ao histórico e horizonte configurados. Esta entrega não introduz uma rotina de treino pesado, um serviço GPU nem uma monitorização autónoma recorrente. Eventuais alertas automáticos ou sincronização com sistemas externos exigem uma configuração própria, distinta dos prazos apresentados no painel.

As datas de contexto de previsão não são tratadas como prazos: não geram os lembretes nem os resumos de urgência do calendário. A sua edição permanece exclusiva da área Previsões KPI; o calendário global não lhes pode alterar o estado, eliminar o evento ou avançar a data automaticamente.
