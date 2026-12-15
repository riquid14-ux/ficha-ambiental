# NorthStart — arquitetura e design

## Arquitetura
React 19 + TypeScript + Vite no cliente, tRPC 11 + Express no servidor, Drizzle ORM sobre MySQL/MariaDB compatível e storage gerido para assets. `server/_core/trpc.ts` mantém os procedimentos `adminProcedure` e `protectedProcedure`; nenhum papel apresentado pelo cliente substitui os guards backend. O banco gerido é persistente e partilhado; migrações e preparação de dados são operações explícitas e idempotentes.

A Administração permanece uma página protegida, mas passa a ter uma shell de cinco capítulos: Visão geral; Projetos e contextos; Pessoas e acessos; Conteúdos e definições; Auditoria e recuperação. Os subcapítulos são recolhíveis e mantêm todas as funções existentes, sem criar uma lista horizontal extensa. Os conteúdos continuam em componentes próprios; a nova consola adiciona `AdminOverviewTab`, `AdminProjectsTab` e `AdminUserTypesTab`. A integridade de dados é lida pelo servidor através de um procedimento admin-only, sem devolver campos sensíveis.

Projetos usam o contexto lógico Construção ou Operação, codificado de forma compatível com os módulos existentes para evitar uma migração destrutiva. O SIN01 é operacional por defeito; os restantes projetos são de construção por defeito. A visibilidade é sempre atribuída por projeto: o contexto não concede acesso por si só, e uma empresa pode receber Construção, Operação ou ambos através das associações e módulos autorizados.

Tipos personalizados de utilizador são metadados persistentes em `app_settings` (`admin_user_types` e `admin_user_type_assignments`) para serem compatíveis com o histórico de schema atual. Cada tipo aponta para um role-base fixo e seguro; operações de autorização usam sempre `users.role` e as associações atuais.

## Design movement
Foram consideradas três direções: “Swiss editorial de engenharia” (0,04), “control room industrial premium” (0,06) e “dashboard corporativo genérico” (0,08). Escolhida: **control room industrial premium**.

- **Princípios:** hierarquia forte, leitura rápida, densidade sem ruído e estados operacionais explícitos.
- **Cor:** verde profundo NorthStart como base de confiança, marfim para superfícies de trabalho e âmbar apenas para atenção; vermelho fica reservado a bloqueios reais.
- **Layout:** navegação lateral em grupos e área de trabalho com cabeçalho contextual; evitar uma fila horizontal de tabs.
- **Assinaturas:** etiquetas de estado, cartões com métricas de integridade e linhas finas de engenharia.
- **Interação:** cada ação destrutiva é substituída por desativação/soft state quando possível; editar abre contexto suficiente para perceber impacto.
- **Animação:** transições curtas e discretas, sem movimento decorativo em tabelas de operação.
- **Tipografia:** hierarquia compacta, números de integridade grandes e texto auxiliar curto.
- **Essência:** uma central de conformidade e operação que transforma dados dispersos em decisões rastreáveis. Personalidade: precisa, calma, exigente.
- **Voz:** “O que precisa de atenção está aqui.” / “Desativar preserva o histórico.”
- **Wordmark:** NorthStart com marca de orientação/norte e uma linha de infraestrutura, mantendo os assets Start Campus existentes.
- **Cor proprietária:** verde petróleo `#0A3638` combinado com marfim `#F7F8F4`.
