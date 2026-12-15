# Auditoria de instalação fresh-start — NorthStart

**Data:** 15-12-2026  
**Âmbito:** passagem do código para uma instalação nova sem dados de negócio pré-populados.

## Conclusão executiva

A versão anterior do código **não era suficiente para uma instalação nova completa**. O router `projects.create` permitia a um Admin criar um projeto e tentava copiar o catálogo do SIN02 se este já existisse, mas não garantia SIN01–SIN07, não criava as contas do roster e não havia um importador idempotente de projetos, catálogos e configuração inicial. O primeiro Admin era criado por um script interativo separado e o template de catálogo só cobria SIN02.

Esta entrega corrige esse ponto sem alterar a base gerida. O novo manifesto e o script `handover/northstart-bootstrap/bootstrap-northstart.mjs` formam uma instalação aditiva e auditável:

- declara SIN01 como o único projeto `operation`;
- declara SIN02–SIN07 como `construction`;
- mantém módulos persistidos compatíveis com o frontend/backend;
- cria os sete projetos pela chave única `code`;
- importa o catálogo SIN02 e copia secções/medidas para cada projeto de construção como registos independentes;
- permite provisionar `fab@`, `rcb@`, `acj@` e `rmmd@` em TTY, pedindo nome e password localmente;
- não guarda passwords, hashes, tokens, TOTP, SMTP ou dados privados no manifesto/ZIP;
- oferece preflight de leitura e modo `--fresh-start`, que recusa uma base que já tenha dados de negócio;
- em modo normal, é idempotente e não sobrescreve configurações manuais existentes.

## Separação funcional garantida

SIN01 recebe dashboard, calendário, resíduos, KPI e Operação/BMS. Não recebe o módulo de ficha semanal de construção. SIN02–SIN07 recebem dashboard, calendário, timeline DCAPE, fichas semanais, resíduos e KPI; Forecast de construção, LEED e Standards são funcionalidades de contexto de construção, sem serem inventados como identificadores persistidos que o filtro oficial não suporta.

“Todos os projetos / Portefólio” continua a ser um âmbito global da aplicação e **não é criado como linha em `projects`**. Standards corporativos/ISO podem ser configurados nesse âmbito global; Standards de construção e Operação/BMS são separados pelo contexto do projeto. As empresas e associações concretas não foram inventadas: ficam para configuração do Admin ou para um manifesto posterior com nomes confirmados.

## Fluxo recomendado pelo IT

1. Aplicar somente `handover/database-fresh-start/drizzle/0000_stand_schema_baseline.sql` numa base nova.
2. Validar a baseline com `node handover/database-fresh-start/validate-baseline.mjs`.
3. Executar preflight: `DATABASE_URL='...' node handover/northstart-bootstrap/bootstrap-northstart.mjs`.
4. Rever a lista de sete projetos e quatro emails.
5. Executar, numa consola TTY protegida: `DATABASE_URL='...' node handover/northstart-bootstrap/bootstrap-northstart.mjs --apply --fresh-start`.
6. Responder aos prompts dos quatro admins. As passwords são usadas para gerar o hash em memória/na ligação à base; nunca são argumentos, ficheiros, logs ou commits.
7. Entrar na Administração e configurar empresas, associações `project_companies`, associações `project_users`, convites adicionais, logos/fotos institucionais e parâmetros específicos.
8. Para uma instalação parcialmente configurada, usar apenas `--apply` sem `--fresh-start`; o script acrescenta o que falta e não remove alterações manuais.

## Limites conhecidos e honestidade da entrega

Não existe uma lista confirmada de empresas e associações no contexto disponível; por isso, o pacote não cria empresas fictícias nem atribui utilizadores a projetos indevidamente. O roster contém apenas os quatro emails explicitamente indicados e todos são Admin, conforme pedido. Os restantes utilizadores devem entrar pelo fluxo normal de convite/aceitação, com o papel, empresa e projetos escolhidos pelo Admin.

A base gerida nunca foi escrita durante esta auditoria. Não foi possível executar um `--apply` contra MariaDB local porque o ambiente não tem `mariadbd`/`mariadb`; a validação realizada é estática, baseada no schema/baseline, no manifesto, no template SIN02, no teste focado e nos checks normais do projeto. O IT deve executar o preflight e o apply primeiro em staging.

## Evidência mínima executada

- validação do JSON do manifesto;
- teste focado `server/northstart-bootstrap.test.ts`;
- `pnpm run check`;
- `pnpm run audit:i18n`;
- `pnpm run build`;
- `unzip -tq` e SHA-256 do pacote final;
- pesquisa do pacote para impedir `.env`, chaves, tokens, hashes e passwords.

Não foi executado `db:push`, seed cego, migração destrutiva ou escrita na base de dados gerida.
