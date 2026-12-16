# NorthStart — notas do UPDATE 2026-12-16 · R2

**Pacote da revisão:** `NORTH_START_UPDATE_IT_20261216_R2.zip`. Atualização da instalação existente, não reinstalação. A entrega não confirma instalação em produção.

## Aplicação

Mantêm-se o catálogo único de módulos, a navegação partilhada com a autorização backend e as fronteiras de projetos, empresas, PM e EEP. SIN01 mantém Operação; SIN02–SIN07 mantêm Construção. A Administração continua exclusiva dos papéis autorizados, sem conceder associações automaticamente.

GHG mantém importação Excel explícita, pré-visualização, hash e confirmação, gráficos, fontes/fatores e lacunas. O inventário é parcial e não certificado; não foi criada ligação Microsoft 365/BMS.

Na R2, o `PageStudioFrame` passa a uma área de trabalho em ecrã inteiro, com editor lateral e a mesma instância da página real. **Textos existentes** descobre os textos estáticos traduzíveis usados na página, permite pesquisar e editar PT/EN e repor o original, sem exigir chaves técnicas. Não altera dados de negócio ou evidências.

O preview privado é automático e permite alternar PT/EN sem mudar a preferência de idioma. Fechar ou Escape termina o preview e conserva o rascunho apenas no mesmo contexto em memória. Descartar alterações editoriais exige confirmação. Guardar publica para os utilizadores já autorizados; navegar ou recarregar não conserva o rascunho.

**Dados e gráficos** usa ferramentas nativas, atualmente no Calendário, GHG e Operação. Os blocos manuais continuam disponíveis como complemento. O Studio não reescreve gráficos, fórmulas core, regras de segurança ou integrações externas.

As **Abas Operação** começam pelo título, com endereço automático e imutável após persistir. Novas abas são inativas por defeito. Existe uma única ação **Guardar navegação**, separada da gravação editorial: guardar a aba, abrir a página guardada, preparar o conteúdo e ativar quando pronta. Desativar preserva o conteúdo.

O editor usa os tokens de tema da aplicação. Em mobile, alterna-se entre editor e página, sem duplicar a página.

## Dados e instalação

O backend não muda na R2. Sem migrações de esquema; mantêm-se `app_settings`, `audit_log`, controlo de revisão e auditoria. Usa-se o atualizador aditivo existente: só leitura por defeito; `--apply` explícito e transacional. Preserva utilizador, password, TOTP/2FA, configuração e ficheiros/media existentes.

Dependências declaradas e lockfile sem alterações face à referência `f30cd5c95ab147f2973a2ea3d04f82cb40e61f16`. O runtime mantém dependências externas. Se o IT tem outra versão, comparar os ficheiros antes da atualização.

O workbook GHG privado fica fora do runtime e não deve ser publicado no Git. Não é entregue um dump de utilizadores ou de dados de desenvolvimento. A validação usou uma base isolada, sem escritas na base gerida ou do IT e sem alterações às contas existentes.

## Verificação e execução

A R2 tem **82 testes frontend aprovados**, sem falhas nem ignorados, em seis ficheiros. Foram aprovadas **15 tarefas automatizadas em browser**, sem falhas nem erros JavaScript; não constituem um estudo com utilizadores. Estas contagens não são somadas aos resultados anteriores, por haver sobreposição.

`pnpm check` e `pnpm build` passaram. Mantêm-se os avisos existentes de bundles grandes e importações dinâmicas/estáticas. Os resultados anteriores de SQL, atualizador, drill offline, browser e smoke estão identificados no relatório como evidência preservada, não reexecutada nesta revisão.

O runtime compilado R2 passou cinco verificações de smoke em produção isolada, sem falhas nem escritas. Foram confirmados saúde, manifesto, workspace único, textos preenchidos e tema escuro.

Começar por `GUIA_ATUALIZACAO_IT.md` e consultar `RESULTADOS_TESTES_UPDATE.md` para resultados e limites. O pacote inclui `VERSAO.json`, evidências novas em `04-evidencias/revisao-R2/` e anteriores em `04-evidencias/revisao-anterior/`. O inventário e os checksums mantêm-se na raiz de `04-evidencias/`. Backup e aceitação pelo IT são necessários antes de colocar o novo runtime ao serviço.
