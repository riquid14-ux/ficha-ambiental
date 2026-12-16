# NorthStart — arquitetura e design

## Arquitetura
React 19 + TypeScript + Vite no cliente, tRPC 11 + Express no servidor, Drizzle ORM sobre MySQL/MariaDB compatível e storage gerido para assets. `server/_core/trpc.ts` mantém os procedimentos `adminProcedure` e `protectedProcedure`; nenhum papel apresentado pelo cliente substitui os guards backend. O banco gerido é persistente e partilhado; migrações e preparação de dados são operações explícitas e idempotentes.

A Administração permanece uma página protegida, mas passa a ter uma shell de cinco capítulos: Visão geral; Projetos e contextos; Pessoas e acessos; Conteúdos e definições; Auditoria e recuperação. Os subcapítulos são recolhíveis e mantêm todas as funções existentes, sem criar uma lista horizontal extensa. Os conteúdos continuam em componentes próprios; a nova consola adiciona `AdminOverviewTab`, `AdminProjectsTab` e `AdminUserTypesTab`. A integridade de dados é lida pelo servidor através de um procedimento admin-only, sem devolver campos sensíveis.

Projetos usam o contexto lógico Construção ou Operação, codificado de forma compatível com os módulos existentes para evitar uma migração destrutiva. O SIN01 é operacional por defeito; os restantes projetos são de construção por defeito. A visibilidade é sempre atribuída por projeto: o contexto não concede acesso por si só, e uma empresa pode receber Construção, Operação ou ambos através das associações e módulos autorizados.

Tipos personalizados de utilizador são metadados persistentes em `app_settings` (`admin_user_types` e `admin_user_type_assignments`) para serem compatíveis com o histórico de schema atual. Cada tipo aponta para um role-base fixo e seguro; operações de autorização usam sempre `users.role` e as associações atuais.

`shared/project-modules.ts` define módulos, defaults por contexto, aliases de rotas, papéis de leitura e mapeamento das ACL PM. O cliente reexporta este contrato. O servidor normaliza projetos e verifica âmbito, papel, módulo e ACL em cada acesso. O guard exterior ao router evita montar páginas proibidas; não substitui a autorização backend.

`handover/northstart-update/update-data.mjs` é separado do bootstrap de instalação: pré-validação SELECT por defeito e aplicação aditiva em transação SERIALIZABLE apenas com `--apply`. A ferramenta valida o esquema existente e preserva contas, associações e configuração. Os testes de escrita usam uma MariaDB local descartável; nenhuma migração é executada no arranque.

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

## Conteúdos configuráveis e GHG
A política de navegação passa a residir em `shared/project-navigation.ts`, reexportada no cliente e reutilizada na autorização do editor. `page-studio-router.ts` mantém documentos PT/EN por projeto/rota e o catálogo de abas operacionais em `app_settings`, sem migração. Escritas são exclusivas de Admin. Um bloqueio transacional por chave protege a criação concorrente e as revisões otimistas; a auditoria é gravada na mesma transação. Conteúdo inválido fecha a leitura e não é reposto silenciosamente.

`PageStudioFrame` é integrado na shell, preservando os componentes de negócio. Os blocos de texto, números, gráficos e tabelas não contêm HTML executável. As traduções específicas da página usam chaves de interface, sem alterar registos de negócio. Abas `/operacao/p/:slug` e `/operacao/ghg` herdam o módulo Operação e a atribuição do projeto; desativar a aba fecha a leitura dedicada. Os namespaces `studio_`, `ghg_` e `ghg:` ficam inacessíveis pelas APIs genéricas de configurações, mesmo para administradores.

GHG usa um router e componentes próprios, com importação explícita, fontes e fatores rastreáveis, revisão e gráficos. Os ficheiros recebidos não são scripts de confiança nem seeds de produção. Ligações Microsoft 365 não são executadas sem configuração real; referências de origem são metadados e nunca instruções para o servidor consultar URLs arbitrários.

`StudioLanguageBoundary` fica dentro do guard de autorização e acima do router de páginas. Assim os hooks PT/EN chamados na própria página também recebem as substituições. A pré-visualização Admin propaga-se sem duplicar páginas; estado local é descartado ao mudar identidade, projeto ou rota. Conteúdo em cache não é mostrado antes de uma leitura fresca autorizada.

As APIs genéricas aceitam apenas identificadores ASCII sem controlos, antes de qualquer SQL. Isto evita aliases Unicode equivalentes na collation MySQL; prefixos reservados e configurações administrativas são comparados sem distinguir maiúsculas. A enumeração aplica a mesma política. GHG grava inventário, revisão e auditoria na mesma transação: falhar a auditoria reverte a alteração.

O editor contextual usa a mesma instância React da página como pré-visualização, num espaço de trabalho dividido, em vez de uma amostra editorial vazia em modal. O registo de chaves conhecidas de tradução é local ao âmbito autorizado e permite selecionar textos existentes; não transforma dados de utilizadores em traduções. O preview propaga documento e idioma temporário sem alterar a preferência persistida. Controlos nativos anotados na página permitem abrir as ferramentas que já gerem os dados reais, sem criar outra fonte de verdade. A persistência e os namespaces do servidor não mudam.
