# NorthStart — requisitos persistentes

## Objetivo atual
A NorthStart deve manter os dados de utilizadores, projetos, empresas, associações, configurações e referências de imagens entre desenvolvimento e produção. A Administração deve ser uma central clara, organizada por áreas, sem retirar as áreas operacionais já existentes.

## Administração
- Acesso exclusivo a utilizadores com `role=admin`; os guards backend continuam a ser a autoridade.
- Áreas de primeiro nível: Visão geral, Projetos, Pessoas e acessos, Empresas, Conteúdos, Configuração, Auditoria e Recuperação.
- Projetos: listar todos os projetos visíveis à administração, pesquisar, consultar estado, módulos, empresas e utilizadores associados; criar, editar e desativar de forma controlada. Desativar preserva dados; não há eliminação destrutiva na UI.
- Tipos de utilizador: catálogo persistente de tipos personalizados com nome, descrição, role-base seguro e módulos informativos. Um tipo personalizado nunca contorna RBAC; a autorização efetiva continua a usar o role backend.
- Pessoas e acessos: manter gestão de role, empresa, projetos, módulos PM, convites, pedidos e acessos existentes.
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
