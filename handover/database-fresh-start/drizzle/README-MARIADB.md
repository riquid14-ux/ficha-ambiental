# North Start — baseline fresh start MariaDB 10.11

Este baseline contém **86 tabelas de aplicação** do esquema atual completo. O baseline do commit `310fb787bb3b` tinha 59. Só se destina a uma base nova e vazia. Não aplicar à base Dev, não converter dados antigos e não executar `db:push` contra o cluster para este arranque.

Todas as tabelas definem `ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci` e PRIMARY KEY explícita. Não há foreign keys. As seis antigas colunas `serial("id")` são agora `int("id").autoincrement().primaryKey()`. Os IDs continuam numéricos; as referências já eram INT. Não existe pressuposto de sequência contínua no baseline.

## Instalação offline recomendada

A aplicação deve estar parada nos **dois** App servers durante a inicialização. O DBA cria a base uma única vez através do VIP. Não executar em ambos os App nodes. Usar credenciais DBA por tempo limitado, com controlo exclusivo da alteração; não as guardar no pacote nem no histórico da shell.

```sql
CREATE DATABASE `pga` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
```

No diretório da release (`/opt/pga/current`, ou diretório da release validada), carregar `DATABASE_URL` por um mecanismo seguro que não imprima credenciais. O script não carrega `.env` por si mesmo. Usar o nome da base recém-criada na URL. Validar integridade antes de ligar à BD:

```bash
node handover/database-fresh-start/validate-baseline.mjs
node handover/database-fresh-start/apply-baseline.mjs
node handover/database-fresh-start/apply-baseline.mjs --apply
```

Sem `--apply`, só é realizado preflight por SELECT: versão MariaDB10.11, charset/collation da DB e ausência de tabelas, views, routines e events. Com `--apply`, repete a verificação de vazio e executa a DDL validada. Verifica 86 tabelas, todas InnoDB/PK/collation, e cria `__drizzle_migrations` com PK INT e o hash/epoch do journal. O total final é **87 tabelas**, contando a tabela técnica do Drizzle. Qualquer DB não vazia, incluindo uma instalação já concluída ou parcial, é recusada sem DDL. Não há modo force nem drop.

Só é necessário Node22 e `mysql2` de produção já incluído na release. Não é preciso instalar pnpm, drizzle-kit, Git ou descarregar dependências no App server. Nenhuma instalação de pacotes é feita pelo script.

MariaDB faz commit implícito da DDL; uma falha pode deixar uma DB parcialmente criada. O script **não** a elimina nem tenta prosseguir automaticamente. O DBA deve identificar a causa e provisionar uma nova DB vazia após autorização. A verificação de vazio não substitui o controlo exclusivo do DBA: não executar o script em paralelo ou permitir outro cliente criar objetos durante o arranque.

## Alternativa SQL para validação pelo DBA

O import SQL direto foi provado no laboratório:

```bash
mariadb --defaults-extra-file=/caminho/seguro/db-admin.cnf --default-character-set=utf8mb4 pga < handover/database-fresh-start/drizzle/0000_stand_schema_baseline.sql
```

Esta forma não verifica vazio automaticamente e **não grava o journal**. É adequada ao DBA para validar o SQL numa base laboratorial previamente comprovada vazia. Para instalação da release, preferir o aplicador Node acima. Não correr depois o aplicador `--apply` sobre a base importada: será corretamente recusado. Não inventar um stamp manual para contornar essa proteção.

## Validação/regeneração no laboratório de build

```bash
node --test handover/database-fresh-start/drizzle/baseline.test.mjs
node handover/database-fresh-start/drizzle/generate-baseline.mjs
node handover/database-fresh-start/validate-baseline.mjs
bash handover/database-fresh-start/drizzle/drill-mariadb.sh
```

O gerador usa drizzle-kit **só** no laboratório de build. Não liga à BD; remove `DATABASE_URL` do ambiente do processo de geração. Usa pasta temporária dentro de handover e não modifica o histórico de migrações Dev em `drizzle/`. Para o mesmo esquema, SQL/snapshot/journal/manifest são byte-idênticos. `SCHEMA_BASELINE_SHA256.txt` mantém o caminho legado `0000_stand_schema_baseline.sql`, evitando quebrar procedimentos IT existentes. O nome público é North Start.

## PK adicional descoberta

O esquema atual tinha `standards_training_progress` sem PK explícita, mas com UNIQUE `(userId, courseId, version)` e todas as colunas NOT NULL. O gerador materializa essa mesma identidade como PK composta e conserva a UNIQUE. A política fica registada em `baseline-manifest.json`, com snapshot coerente. Não se adicionam colunas nem se alteram dados. O pai deve acrescentar `primaryKey({ columns: [table.userId, table.courseId, table.version], name: "standards_training_progress_actor_version_pk" })` no callback Drizzle e importar `primaryKey` antes da entrega final, pois o âmbito deste agente no schema estava limitado às seis colunas serial. Após isso, regenerar o baseline/manifest/hash.

## Prova realizada

Laboratório `10.11.14-MariaDB-0ubuntu0.24.04.1`, exatamente a versão informada pelo IT. Instância separada, datadir/socket temporários e `--skip-networking`; não foi usada a DB Dev. Import SQL: 86/86 InnoDB, 86 PK, 86/86 collation, zero FKs. Aplicador Node: 86 application tables, 87 total tables/PKs, journal verificado, preflight sem DDL e reaplicação recusada. O drill termina o processo e remove o datadir. Isto comprova DDL e instalação local; não é um teste de replicação/failover do Galera real.
