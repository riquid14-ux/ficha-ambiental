# North Start — base de dados fresh start

A decisão é criar uma base MariaDB nova, sem transportar utilizadores, palavras-passe, fichas, KPI, e-GAR, relatórios, fotografias, documentos, telemetria ou dados demonstrativos Dev. A baseline é exclusivamente DDL e corresponde ao esquema atual: **86 tabelas aplicacionais**, InnoDB, com chave primária explícita, `utf8mb4_unicode_ci` e sem foreign keys físicas. O instalador acrescenta o journal técnico `__drizzle_migrations`: **87 tabelas no total** após a instalação, antes do bootstrap funcional.

Não aplicar o histórico de desenvolvimento em `../../drizzle/`. Os nomes de ficheiro legados `0000_stand_schema_baseline.sql` e `drizzle.config.ts` mantêm-se por compatibilidade técnica; o nome público definitivo da aplicação é North Start.

## Conteúdo da pasta

`drizzle/0000_stand_schema_baseline.sql` é a baseline única. `drizzle/meta/` contém journal/snapshot. `SCHEMA_BASELINE_SHA256.txt`, `baseline-manifest.json` e `validate-baseline.mjs` verificam o inventário e a integridade. `apply-baseline.mjs` aplica a baseline sem dependências de desenvolvimento, com proteção de base vazia e registo do journal. `drizzle/README-MARIADB.md` contém os detalhes da validação específica MariaDB.

`bootstrap-initial-admin.mjs` cria a primeira conta administrativa numa sessão interativa. `catalogue-template-SIN02.json` contém só a estrutura de referência e `import-catalogue-template.mjs` importa esse catálogo opcional. `EXEMPLO_ESTRUTURA_BASE_DADOS.md` é um mapa do esquema, não um dump de dados reais.

## Pré-condições

O DBA confirma cluster Galera em Primary, nós sincronizados, `wsrep_ready=ON`, quorum e garbd. A DDL é executada uma única vez através do VIP, numa janela exclusiva de mudança, com os dois App nodes parados. A conta de instalação é diferente da conta de runtime. Não aplicar DDL nó a nó nem executar em paralelo nos dois Apps.

Criar a base vazia:

```sql
CREATE DATABASE pga CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
```

Injetar `DATABASE_URL` a partir do cofre numa sessão protegida, sem a imprimir, usar `set -x`, guardar no histórico ou acrescentar ao pacote. Os scripts não carregam `.env` automaticamente. A release inclui Node 22 e as dependências de produção necessárias (`mysql2`); não é necessário pnpm, Git, Internet ou drizzle-kit para aplicar a baseline.

## 1. Validar sem escrever

Na raiz da release:

```bash
node handover/database-fresh-start/validate-baseline.mjs
node handover/database-fresh-start/apply-baseline.mjs
```

O primeiro comando valida SQL, SHA e inventário sem ligação DB. O segundo faz preflight exclusivamente por SELECT: versão MariaDB 10.11, charset/collation e ausência de tabelas, views, routines e events. A presença de qualquer objeto, mesmo de uma instalação parcial, impede aplicação. Não existe modo force nem eliminação automática.

## 2. Aplicar uma única vez

Só depois de confirmar os resultados e sob controlo do DBA:

```bash
node handover/database-fresh-start/apply-baseline.mjs --apply
```

O instalador volta a confirmar a base vazia, executa o DDL validado, verifica engine, PK, collation e inventário, e regista o hash no journal Drizzle. Uma segunda execução é recusada. A DDL MariaDB tem commit implícito: uma falha a meio pode deixar objetos. Corrigir a causa e provisionar outra base vazia mediante autorização do DBA; o script não executa DROP nem tenta reconstruir uma base parcialmente instalada.

A importação SQL manual serve para diagnóstico num laboratório que o DBA comprovou vazio, mas não grava o journal. Não usar depois `--apply` numa base já importada manualmente nem fabricar stamps para ultrapassar a proteção. Para a instalação da release, usar o aplicador Node.

## 3. Confirmar o resultado

```sql
SELECT COUNT(*) AS tabelas FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE();
SELECT ENGINE, TABLE_COLLATION, COUNT(*) AS tabelas
FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE()
GROUP BY ENGINE, TABLE_COLLATION;
SELECT COUNT(*) AS migrations FROM __drizzle_migrations;
```

O resultado esperado é 87 tabelas InnoDB/utf8mb4_unicode_ci e um registo de baseline. As 86 tabelas de negócio estão vazias. A aplicação usa relações lógicas e índices/UNIQUE, não foreign keys físicas. A validação incluiu a PK composta de `standards_training_progress` e os seis IDs INT corrigidos para MariaDB.

## 4. Primeiro administrador

Depois da baseline, numa TTY privada com `DATABASE_URL` protegida já disponível:

```bash
node handover/database-fresh-start/bootstrap-initial-admin.mjs
```

O script pede nome, email e uma palavra-passe pessoal, sem a mostrar nem a colocar em argumentos. Recusa executar se já existir um administrador ativo. Não há conta nem password pré-definida no pacote. Ativar 2FA e usar os fluxos administrativos de convite/pedido de acesso para as restantes pessoas.

## 5. Catálogo SIN02 opcional

Depois de validação pelo responsável Ambiental, importar uma única vez:

```bash
node handover/database-fresh-start/import-catalogue-template.mjs
```

O modelo contém secções/medidas de referência dos âmbitos separados `weekly` e `dcape`. Não importa pessoas, fichas, fotografias, estados de cumprimento, relatórios ou evidências. O importador é transacional e recusa alterar um catálogo existente, em vez de duplicar ou substituir dados. Criar os restantes projetos e as associações pela Administração e configurar empresas, calendários, planos, requisitos, destinatários e Operação pelos fluxos aprovados.

## 6. Aceitação e limites

A baseline e o aplicador passaram numa instância standalone isolada de MariaDB 10.11.14, a versão exata indicada pelo IT. O relatório do pacote contém as provas e checksums finais. Esta prova não valida a replicação/failover real Galera, quorum, VIP, políticas DBA, backups ou restauro na infraestrutura Start Campus.

O rollback de código não desfaz a base de dados. Não executar migrações destrutivas automaticamente durante um deploy. Um restauro real de DB e NFS deve ser ensaiado pelo IT num ambiente isolado antes do go-live, com RPO/RTO e responsáveis acordados.
