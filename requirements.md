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

## Dados e produção
- O banco gerido é partilhado por desenvolvimento e publicação; deploy/restart não executa migrações nem seeds.
- Qualquer preparação deve ser aditiva, idempotente, registada e nunca sobrescrever alterações manuais sem ação explícita.
- Imagens devem usar URLs HTTPS ou `/manus-storage/public/...`; nunca caminhos locais ou `blob:`.
- Exportações administrativas excluem passwords, hashes, tokens, segredos SMTP, TOTP e outros campos sensíveis.
- A Administração deve mostrar contagens e sinais de integridade suficientes para distinguir “dados ausentes” de “ambiente ligado à base errada”.

## Preservação
- Não alterar a separação entre fichas semanais GC, relatórios mensais de fiscalização e medidas DCAPE da timeline.
- Não remover a lógica de aprovação/rejeição, notificações, auditoria ou permissões já implementada.
- O nome definitivo da aplicação e da interface é NorthStart, em Português Europeu; traduções existentes PT/EN continuam a ser respeitadas.
