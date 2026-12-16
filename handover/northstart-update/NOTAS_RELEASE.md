# NorthStart — notas do UPDATE 2026-12-16

## Aplicação

Catálogo único de módulos e navegação partilhada entre frontend e autorização backend. Correção da configuração explícita fail-closed, seleção de contexto, rotas diretas e fronteiras de projetos/empresas/PM/EEP. SIN01 mantém Operação; SIN02–SIN07 mantêm Construção.

Administração organizada em projetos/contextos, pessoas/acessos, conteúdos/definições e auditoria/recuperação. Projetos criados refletem-se nas listagens autorizadas; não concedem associações automaticamente.

GHG integrado na Operação com importação Excel explícita, preview/hash/confirmação, gráficos, fontes/fatores e lacunas. Escritas Admin-only, CAS e auditoria atómica. O inventário é parcial e não certificado; não foi criada ligação Microsoft 365/BMS.

Page Studio disponível nas páginas autenticadas elegíveis da shell: conteúdos PT/EN, indicadores, gráficos manuais e tabelas, preview e controlo de revisão. Abas operacionais adicionais podem ser criadas, ordenadas e desativadas por Admin. Traduções por chave são aplicadas acima do componente de página. Não permite editar código, segurança ou todos os cálculos core.

## Dados e instalação

Sem migrações de esquema. Persistência nova em `app_settings` e `audit_log`, já existentes. O atualizador de projetos/catálogos só lê por defeito; `--apply` é uma operação aditiva explícita, com transação. Não cria nem altera contas ou 2FA.

Dependências declaradas e lockfile sem alterações face à referência `f30cd5c95ab147f2973a2ea3d04f82cb40e61f16`. O runtime mantém dependências externas. Se o IT tem outra versão, comparar os ficheiros antes da atualização.

O workbook GHG privado vai fora do runtime e não deve ser publicado no Git. Imagens/storage existentes são preservados; não é entregue um dump de utilizadores ou de dados de desenvolvimento.

## Verificação e execução

Começar por `GUIA_ATUALIZACAO_IT.md`. Resultados detalhados em `RESULTADOS_TESTES_UPDATE.md`; evidências e SHA-256 na pasta `04-evidencias/`. O identificador exato do commit encontra-se no `VERSAO.json` do pacote.

Build aprovado com avisos de tamanho dos chunks e importação dinâmica/estática. Não foi realizado benchmark de carga, auditoria externa de certificação ou failover da infraestrutura real. Backup e aceitação pelo IT são necessários antes de colocar o novo runtime ao serviço.
