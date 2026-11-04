# Standards — central corporativa ISO da STAND

## Âmbito correto

As ISO são avaliadas **uma única vez, no âmbito corporativo da Start Campus**, em **Todos os Projetos → Standards → Normas ISO**. Não são fichas de certificação independentes de SIN01, SIN02, SIN03 ou dos restantes edifícios. Cada norma tem um único conjunto de checkpoints, evidências, responsáveis, prazos e progresso. Adicionar um projeto não duplica a checklist nem altera a percentagem ISO.

Nos projetos individuais, Standards mantém exclusivamente os registos locais de **Planeamento, Licenças, Obrigações, Rede elétrica e Radar regulatório**. Esses processos continuam a respeitar as permissões de cada projeto. Não se apresentam aí percentagens ou formulários ISO. LEED mantém os scorecards próprios de cada edifício e não é alterado por esta correção.

O menu interno **Referenciais de materiais** é uma leitura separada, disponível também no âmbito corporativo. Não está dentro dos separadores de avaliação ISO, não apresenta percentagens ISO e não guarda aprovações ou obrigações automáticas. Quando aplicável e autorizado, liga ao LEED do projeto SIN02–SIN07.

O catálogo reúne 15 referências ISO e 221 checkpoints práticos originais, bilingues PT/EN, com objetivo, evidências esperadas, orientação documental, prioridade e fase. As fontes públicas foram consultadas em 3 de novembro de 2026. A família ISO 14060 é uma família de referências GEE, não uma norma autónoma de certificação net-zero. O catálogo não reproduz normas licenciadas nem constitui uma decomposição exaustiva de todas as cláusulas e controlos.

## Fluxo ISO corporativo

1. Selecionar **Todos os Projetos** e abrir **Standards → Normas ISO**.
2. Continuar uma norma: consultar tipo, edição, overview, checkpoints e fontes.
3. Ler a guideline e preparar ou atualizar o documento corporativo controlado.
4. Registar a referência documental HTTPS no ACC, SharePoint ou repositório autorizado, com versão, responsável e validade quando aplicável.
5. Associar essa evidência ao checkpoint, indicar lacuna, ação, responsável e prazo. A associação de um link, por si só, não prova cumprimento.
6. Se necessário, analisar um excerto ou PDF textual com o fornecedor de IA configurado. Confirmar que o conteúdo pode ser enviado antes de o submeter. O sistema não descarrega automaticamente o URL da referência.
7. Confirmar as evidências e a conclusão de revisão humana antes de marcar como verificado. A análise IA não aprova requisitos nem altera automaticamente o progresso.
8. Usar o plano de fecho e exportar uma fotografia do estado corporativo.

Não são inseridas avaliações ou documentos demonstrativos. A ausência de informação começa em 0% e não é uma aprovação.

## Metas e preparação por etapas

Em cada norma, a Administração pode definir uma **meta interna de preparação**: preparar agora, escolher um ano (por exemplo 2027), escolher uma data futura concreta ou deixar a meta por definir. A meta é única e corporativa, com responsável e notas; pode ser ajustada sem apagar documentos, avaliações ou ações em curso. Escolher um ano não inventa uma data de auditoria. Escolher «agora» regista o início da preparação, não uma candidatura enviada ou uma certificação obtida.

O Dono de Obra mantém o acesso à revisão de requisitos, mas a alteração da meta é reservada a administradores. As metas são guardadas em `standards_plans`, introduzida pela migração aditiva `drizzle/0074_quiet_spirit.sql`. O objetivo e os prazos de cada checkpoint são independentes: mudar a meta não substitui os prazos já atribuídos. Não são criados eventos de calendário, e-mails, candidaturas externas ou lembretes automáticos.

O detalhe da norma apresenta a última avaliação e etapas expansíveis, com requisitos verificados, em aberto e ainda por rever. As etapas usam as referências de cláusula ou famílias já existentes no catálogo; não são novas cláusulas oficiais. Para cada ponto, o utilizador pode consultar o requisito, a orientação, as evidências e a avaliação/ação de fecho separadamente. Lacunas de preparação não são classificadas automaticamente como não conformidades menores ou maiores de uma auditoria formal. As percentagens mantêm as regras conservadoras de evidência e revisão humana.

O CSV e o relatório imprimível incluem a meta como informação de planeamento, separada da prontidão verificada. Continuam a conter apenas o âmbito corporativo autorizado, sem duplicar requisitos por edifício.

## Progresso e documentos comuns

O progresso é `checkpoints corporativos verificados / checkpoints corporativos aplicáveis`, calculado uma única vez por norma. Não se somam os mesmos requisitos pelos vários projetos.

A verificação exige todas as evidências esperadas confirmadas, referência documental válida do âmbito corporativo, conclusão de revisão e identificação/data do revisor. Referências expiradas deixam de sustentar a preparação. Alterar uma referência utilizada numa avaliação verificada reabre a revisão. Não aplicabilidade exige justificação; excluir todos os checkpoints não resulta em 100%.

**100% significa que os checkpoints aplicáveis desta checklist de preparação estão verificados. Não significa certificação ISO, conformidade legal integral ou auditoria completa à edição licenciada.** A equipa deve confirmar a edição aplicável, limites organizacionais, transições e critérios da entidade certificadora ou verificadora.

As 17 famílias de controlos permitem reutilizar documentos corporativos entre normas: riscos, competência, comunicação, controlo documental, auditoria, revisão pela gestão e outras. Por exemplo, uma ata de revisão pela gestão pode apoiar várias ISO. O documento é registado uma vez; cada checkpoint mantém a sua revisão e decisão independente. Reutilizar uma evidência não aprova automaticamente outra norma.

### Conexões e submissões já existentes

**Conexões ISO** compara origem e destino, estado dos pontos, base partilhável e extras. A lista é expansível por requisito, com filtros para documentos disponíveis e referências já ligadas nos dois pontos. A revisão do destino dispõe do mesmo separador e sinaliza documentos já submetidos noutras normas.

`shared/standards-reuse.ts` contém orientação original concreta para 13 relações bidirecionais ISO 9001–14001. Inventário é uma oportunidade parcial; relações genéricas de outras normas exigem rever a orientação e a checklist completas do destino. A correspondência é feita por identificadores de requisitos e famílias, nunca apenas por números de cláusula.

As ofertas partem da avaliação corporativa efetivamente guardada e dos seus `evidenceIdsJson`. Excluem avaliações legadas de projetos e não aplicabilidade. Só referências corporativas atuais, HTTPS e sem credenciais podem ser associadas. Documentos expirados, indisponíveis ou de outro âmbito são assinalados, nunca reutilizados silenciosamente.

**Utilizar documentos da ISO de origem** altera apenas a lista de referências no rascunho de destino. Não envia uma mutação, não duplica ficheiros, não copia estado, checklist, conclusão ou aprovação e não altera a origem. Guardar o destino mantém as validações existentes. A revisão conjunta continua a exigir decisões e confirmações próprias, com todos os destinos validados antes da transação. Não foi necessária uma nova migração SQL para esta melhoria de leitura e reutilização.

## Registos de projeto e radar

Planeamento acompanha marcos e ações; Licenças regista processos, autoridades, referências e evidência; Obrigações atribui responsabilidades, prazos e decisões de aplicabilidade; Rede elétrica separa potência solicitada de potência confirmada documentalmente. São registos por projeto, não licenças ou aprovações presumidas. Os atalhos de fases, calendário e documentação respeitam as permissões existentes, sem duplicar DCAPE.

O Radar regulatório inclui 14 dossiês oficiais PT/UE/UK consultados em 3 de novembro de 2026. Distingue fontes, jurisdição, propostas, instrumentos em vigor, critérios de aplicabilidade e ações sugeridas. Referências UK não se tornam automaticamente obrigações portuguesas. O radar é de curadoria manual, sem monitorização contínua, notificações de novas leis ou sincronização com autoridades. As ligações a ISO são associações informativas, nunca aprovação de checkpoints corporativos.

## Segurança e operação

- **ISO corporativas:** Administração e Dono de Obra podem consultar, preencher, rever e gerir evidências. Ter acesso a um projeto não concede automaticamente acesso a documentos corporativos de segurança, governação ou auditoria.
- **Registos locais:** PM e RAA mantêm os acessos autorizados aos seus projetos e módulos; RAA continua em leitura. EE e EEP não recebem acesso Standards na configuração inicial.
- O portfólio dos registos locais agrega apenas projetos autorizados e permanece em leitura; isto não impede o preenchimento do módulo ISO corporativo por perfis autorizados.
- PDFs e texto de análise são transitórios. Os originais permanecem no repositório escolhido; não se guardam bytes PDF ou prompts na base de dados ou no audit trail.
- A IA mantém limites de entrada e frequência, resposta estruturada e resistência a instruções contidas no documento. As URLs são referências, não alvos de execução ou descarga automática.

## Handover e migração

O catálogo está em `shared/standards-source/*.json` e `shared/standards-catalog.ts`; os contratos e cálculo em `shared/standards-types.ts` e `shared/standards-progress.ts`. A interface está em `client/src/pages/Standards.tsx`. O router ISO `server/standards-router.ts` está separado do router de registos de projeto `server/standards-register-router.ts`.

Aplicar a migração `drizzle/0073_rainy_hannibal_king.sql` depois das anteriores. Cria `standards_scopes` com o âmbito `corporate`, acrescenta `scopeKey` às avaliações e referências, permite `projectId=NULL` e garante unicidade por âmbito/norma/checkpoint. O âmbito corporativo não é representado por um projeto fictício. A linha corporativa é usada como bloqueio transacional para evitar corridas entre a verificação e a edição de evidências.

Se existir histórico da versão anterior, os identificadores de projeto e os dados originais são preservados com `scopeKey=project-N`. Não são apagados, mesclados ou promovidos silenciosamente a verificações corporativas. Esses registos não contam para o progresso corporativo nem aparecem nas consultas corporativas. Qualquer aproveitamento futuro desse histórico exige revisão explícita do seu âmbito e conteúdo. Na base de dados de desenvolvimento, a verificação antes da migração confirmou zero avaliações e zero referências ISO a converter.

Consultas, avaliações manuais, documentos comuns e plano de fecho continuam operacionais sem o fornecedor IA. PDFs sem texto legível exigem OCR fora deste fluxo.

## Limites do catálogo

DORA, NIS2, SOC 2, PCI DSS, Taxonomia UE, EED, EU Code of Conduct, EN 50600 e BREEAM não são tratados como ISO desta central. O radar contém referências de NIS2 e EED, não checklists exaustivas desses regimes. Integração automática com repositórios e radar contínuo requerem implementação e autorização próprias.

## Extensão de 4 de novembro de 2026 — programa, sinergias e formação

A migração aditiva `drizzle/0077_workable_venom.sql` acrescenta `selected`, `mandatory` e `plannedStartAt` às metas corporativas, e cria `standards_training_courses`, `standards_training_progress` e `standards_training_completions`. A seleção e a obrigação são decisões internas, alteráveis apenas pela Administração. Metas antigas são preservadas; não são selecionadas ou classificadas como obrigatórias silenciosamente. A timeline representa datas reais atribuídas e mantém os pontos sem data numa fila separada. O plano de fecho do programa considera as normas escolhidas, sem alterar as avaliações das restantes.

A revisão conjunta usa `standards.saveJointAssessments`: entre dois e oito pontos, com confirmação individual e de conjunto. As sugestões por família de controlo mostram as exigências de cada ponto; semelhança não equivale a conformidade. Todos os pontos são validados antes da gravação transacional, incluindo âmbito corporativo, referências atuais, conclusão e evidências confirmadas. Alterações nos documentos partilhados reabrem os pontos dependentes.

`standardsTraining` é um router autónomo. A interface está em Standards e em `/standards-training`; a entrada de formação publicada não concede acesso às avaliações ou referências ISO corporativas. Administradores criam/publicam cursos e consultam as conclusões gerais; os restantes utilizadores ativos consultam apenas cursos publicados e os seus registos. Nome, email, declaração, data e versão identificam cada conclusão. Abertura de ficheiro não é conclusão, e conclusão de uma versão não conclui uma versão nova. A formação não altera automaticamente a prontidão ISO.

As apresentações PDF textuais/PPTX ficam em storage privado com prefixo `standards-training/`; a autorização resolve a chave exata e o estado de publicação. A base de dados mantém metadados e tópicos, nunca os bytes do original. Há validação de ficheiro, limites de extração e de frequência, rejeição de conteúdo ativo e proteção de sequência/versão na conclusão. O registo documenta a declaração do utilizador, não uma prova de compreensão ou competência.

O referencial Amazon de betão e aço é apresentado separadamente em Standards, com fontes e âmbito. Não é chamado Orange nem aplicado como obrigação contratual automática. O guia de utilização está em `docs/GUIA_STANDARDS_ISO_FORMACAO_E_FICHAS_LEED.md`.
