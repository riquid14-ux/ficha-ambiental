# NorthStart — requisitos persistentes

## Objetivo atual
A NorthStart deve manter os dados de utilizadores, projetos, empresas, associações, configurações e referências de imagens entre desenvolvimento e produção. A Administração deve ser uma central clara, organizada por áreas, sem retirar as áreas operacionais já existentes.

## Administração
- Acesso exclusivo a utilizadores com `role=admin`; os guards backend continuam a ser a autoridade.
- Áreas de primeiro nível: Visão geral, Projetos e contextos, Pessoas e acessos, Conteúdos e definições, Auditoria e recuperação. Os subcapítulos devem ser poucos, completos e facilmente auditáveis.
- Projetos: listar todos os projetos visíveis à administração, pesquisar, consultar estado, módulos, empresas e utilizadores associados; criar, editar e desativar de forma controlada. Desativar preserva dados; não há eliminação destrutiva na UI.
- Contexto de projeto: cada projeto deve ser identificado como **Construção** ou **Operação**. O SIN01 é o projeto operacional; SIN02–SIN07 e novas obras de construção usam a estrutura de construção, salvo configuração explícita do admin.
- Pastas e módulos: a estrutura de construção deve privilegiar fichas, DCAPE, resíduos, LEED e standards; a estrutura de operação deve privilegiar BMS, KPI, desempenho, PUE/WUE e relatórios operacionais. O admin pode atribuir visualizações por projeto.
- Acesso contextual: uma empresa ou utilizador só vê um projeto quando existe associação explícita. Uma empresa de construção não perde automaticamente o SIN01: pode receber visualizações de Construção, Operação ou ambas, sem alterar o RBAC base.
- Tipos de utilizador: catálogo persistente de tipos personalizados com nome, descrição, role-base seguro e módulos informativos. Um tipo personalizado nunca contorna RBAC; a autorização efetiva continua a usar o role backend.
- Cargos de projeto suportados: Admin, Dono de Obra, PM, RAA, RAP, EE, EEP, Observador, Utilizador base, LEED AP (LAP), Cliente e Operation Partner (OP). LAP e Cliente trabalham apenas em projetos atribuídos; OP fica limitado ao SIN01 atribuído.
- Pessoas e acessos: manter gestão de role, empresa, projetos, módulos PM, convites, pedidos e acessos existentes.
- Fronteira de projetos: nenhuma empresa ou utilizador não global pode listar, selecionar ou consultar um projeto sem atribuição direta ou associação explícita da sua empresa; a autorização do servidor deve repetir a mesma regra, mesmo que a UI seja contornada.
- Conteúdos: manter imagens institucionais, documentação e referências de storage durável.
- Auditoria e recuperação: manter histórico de ações, resiliência e diagnóstico de integridade dos dados.

## Coerência de módulos e autorização
- O catálogo de módulos é único e partilhado por Administração, cartões, navegação, rotas diretas, dashboards e backend. LEED, Standards, Documentação, Forecast e Mapa são módulos explícitos.
- Uma lista explícita, mesmo vazia, não ativa módulos omitidos. Configuração explícita inválida fecha o acesso; apenas a ausência de configuração usa os valores por defeito do contexto.
- SIN01 é o único projeto operacional por defeito. A configuração explícita de Operação noutro projeto deve ser reconhecida de forma uniforme; nunca lhe atribui fichas, Forecast ou LEED de construção.
- Admin e Dono de Obra conservam a visão global, mas a gestão de projetos, associações, empresas, pessoas e convites é exclusiva do Admin.
- A atribuição de projeto não substitui o papel nem os módulos ativos. O PM exige atribuição pessoal e ACL; LEED/Standards dependem da ACL documental e Forecast da ACL KPI.
- As EEP exigem perfil ativo, permissão KPI/Resíduos e interseção com os projetos da EE principal. Desativar um módulo revoga também o acesso por API.
- EE, RAP e utilizador base só consultam as próprias fichas na matriz, atrasos e histórico. RAP só consulta KPI próprios. A EE conserva a sua rede autorizada de EEP nos KPI/Resíduos.
- Uma rota proibida é bloqueada antes de montar páginas e respetivas queries. Perda de atribuições ou mudança de sessão limpa a seleção e a cache de projetos anterior.

## Dados e produção
- O banco gerido é partilhado por desenvolvimento e publicação; deploy/restart não executa migrações nem seeds.
- Qualquer preparação deve ser aditiva, idempotente, registada e nunca sobrescrever alterações manuais sem ação explícita.
- Imagens devem usar URLs HTTPS ou `/manus-storage/public/...`; nunca caminhos locais ou `blob:`.
- Exportações administrativas excluem passwords, hashes, tokens, segredos SMTP, TOTP e outros campos sensíveis.
- A Administração deve mostrar contagens e sinais de integridade suficientes para distinguir “dados ausentes” de “ambiente ligado à base errada”.

## Atualização da instalação IT existente
- A entrega é um pacote de atualização de código e dados aditivos, não uma reinstalação. A base que contém apenas o utilizador do Ricardo é preservada, incluindo credenciais e 2FA.
- O atualizador é só de leitura por defeito. `--apply` insere SIN01–SIN07 ausentes e catálogos weekly/dcape totalmente vazios de construção numa transação; não cria utilizadores nem acessos.
- Projetos, módulos, associações, imagens e catálogos já editados não são substituídos. Catálogos parciais ou divergentes são assinalados para revisão manual.
- Não executar baseline SQL, `db:push`, fresh start ou seed de demonstração na base instalada. Backup e validação prévia pelo IT são obrigatórios antes da aplicação.
- Testes com escrita decorrem exclusivamente em MariaDB descartável de laboratório, nunca na base gerida ou na instalação do IT.

## Preservação
- Não alterar a separação entre fichas semanais GC, relatórios mensais de fiscalização e medidas DCAPE da timeline.
- Não remover a lógica de aprovação/rejeição, notificações, auditoria ou permissões já implementada.
- O nome definitivo da aplicação e da interface é NorthStart, em Português Europeu; traduções existentes PT/EN continuam a ser respeitadas.

## GHG e edição contínua
- A Operação integra inventário GHG Scope 1, 2 e 3 com gráficos, fórmulas explícitas, fatores e fontes identificadas, qualidade de dados e lacunas. O pacote recebido é uma referência/importação explícita; não é uma ligação em tempo real nem um inventário verificado.
- Os fatores confirmados pela equipa são preservados; o fator de eliminação aproximado fica assinalado para validação. eGAR e FINOPS não podem ser somados em duplicado para o mesmo perímetro. Dados ausentes não são zeros.
- A importação GHG exige administrador, pré-visualização e confirmação; correções de peso/data e códigos eGAR prevalecem sobre convenções de nome do ficheiro. Ligações Microsoft 365/BMS não são apresentadas como ativas sem configuração real.
- Cada página autenticada dispõe de roldana só para Admin, com conteúdos PT/EN e blocos configuráveis de texto, números, gráficos e tabelas. A edição tem pré-visualização, persistência, controlo de revisão e auditoria.
- O Admin pode criar, ordenar, ativar e desativar abas laterais de Operação por projeto, com os mesmos guards do módulo Operação. Desativar não elimina o conteúdo guardado.
- Conteúdos manuais e referências de fonte são identificados como tal. O editor não executa código, SQL ou fórmulas arbitrárias e não altera RBAC, lógica core nem conecta serviços externos por si só. Formulários e funcionalidades anteriores são preservados.
- As correções PT/EN usam chaves explícitas da interface por página; não modificam evidências, documentos ou texto regulamentar de utilizadores. Os dados do editor/GHG são privados às APIs próprias, sem acesso pelo router genérico de definições.
- O update inclui as duas novas áreas e continua compatível com a base instalada: persistência em tabelas existentes, sem migração/seed automática e sem alteração do utilizador do Ricardo.

## Operacionalização do editor de página
- O editor abre com a página real e os seus dados já visíveis ao lado, sem duplicar componentes, consultas ou contagens. A pré-visualização é privada, não executa ações de negócio e respeita o tema claro/escuro.
- Corrigir textos existentes começa pela seleção/pesquisa dos textos usados na página, com PT/EN atuais preenchidos. Chaves técnicas não são um pré-requisito; repor o original remove a substituição.
- Blocos editoriais adicionais não são apresentados como substitutos dos gráficos/dados existentes. Os controlos nativos disponíveis na página são identificados e abertos explicitamente para gerir as fontes reais.
- Guardar conteúdo e guardar navegação são ações distintas e só a ação correspondente à área atual fica em destaque. Abas novas têm título primeiro, endereço automático e publicação controlada.
- Fechar preserva o rascunho na sessão mas termina a pré-visualização. Descartar exige ação explícita; mudar projeto/rota/identidade continua a limpar o contexto. Testar estas tarefas em browser, incluindo contraste e largura móvel.
