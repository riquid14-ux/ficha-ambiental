# North Start — releases offline para PGA

O nome público é **North Start**. O utilizador de serviço, infraestrutura, caminhos e serviço systemd continuam PGA/pga. Cada release é produzida no laboratório e transferida pelo canal de entrega IT. Os App servers não precisam de Git, GitHub, pnpm, compiladores ou registry npm para instalar/arrancar a aplicação. Não executar o `git clone` de `ops/bootstrap-app-node.sh` nem o workflow `production-deploy.yml`: o procedimento abaixo substitui esse caminho para esta infraestrutura.

## Produzir uma release no laboratório

Integrar as alterações, rever o código e criar um commit limpo autorizado. O script não faz commits nem consulta remotes. O build é feito em Linux x64 com glibc e Node 22; o pnpm tem de ser exatamente a versão de `packageManager` no `package.json`. Uma release não deve ser produzida a partir de uma pasta de trabalho parcialmente editada.

```bash
cd /caminho/do/repositorio-integrado
# Confirmar o commit e que não há alterações; o script repete esta verificação.
git status --short
git rev-parse HEAD
bash ops/build-release.sh /caminho/fora-do-repositorio/deliverables
```

No laboratório desta entrega, o output por omissão é `/home/ubuntu/north-start-it/deliverables`. O script exporta só o commit através de `git archive`, para uma pasta temporária fora do projeto. Não reutiliza o `dist`, `node_modules` ou `.env` da pasta de desenvolvimento. Executa `pnpm install --frozen-lockfile` com todas as dependências, `pnpm check`, `pnpm test` e `pnpm build`, nesta ordem. Valida ainda a baseline e as dependências nativas. O install inicial pode usar a rede autorizada do laboratório para obter pacotes; runtime nos App servers não faz install.

Install/check/test/build recebem um ambiente isolado por allowlist, com HOME temporário. Não herdam segredos, `DATABASE_URL`, `VITE_*`, tokens ou URLs corporate de DEV/IT, nem configurações npm do utilizador. O laboratório deve ter acesso autorizado direto ao registry público; não se importam proxies ou credenciais de runtime. Valores públicos frontend necessários à instalação devem ser definidos no código/configuração pública aprovada antes do commit, não por copiar o ambiente privado do laboratório.

Usar este script como a **única validação integral** depois de integrar e criar o commit evita repetir a suite/build. `SKIP_VALIDATION=true` é recusado, não produz um falso `passed` e não existe bypass para commit não limpo. Nesta versão não se reutiliza evidência externa: se a validação integral já foi feita antes, ela terá de ser repetida pelo script. Um nome de output já existente também é recusado; preservar a evidência anterior e usar outro diretório se uma correção de laboratório exigir nova tentativa.

O output principal é `north-start-release-<versão>-<commit-completo>.tar.gz` e `north-start-release-<versão>-<commit-completo>.tar.gz.sha256`. Acompanham-nos `.build.log` e `.RELEASE.json`, para prova de build. O ZIP de código/entrega IT é outro artefacto; **não substitui o tarball executável**.

## Conteúdo e provas do tarball

A raiz contém `dist/`, `node_modules/` de produção completo, `package.json`, `pnpm-lock.yaml`, `ecosystem.config.cjs`, `ops/`, `handover/database-fresh-start/`, este guia e apenas os templates aprovados `docs/templates/leed-site-reports/ESQPLANSIN02.docx` e `IAQPLANSIN02.docx`. Os exportadores/catálogos TypeScript usados pelo servidor são compilados em `dist/index.js`; os templates aprovados seguem no pacote, sem incluir documentação genérica privada. Não incluir `.env`, chaves, dumps, logs operacionais, uploads ou dados de desenvolvimento. O fresh start importa a baseline vazia; não migra os dados de DEV. Os ficheiros persistentes e assets migrados para NFS são uma operação separada.

As dependências de produção são instaladas numa árvore nova com `pnpm install --prod --offline --frozen-lockfile --ignore-scripts` a partir do store preenchido no laboratório. As dependências opcionais não são descartadas. A pasta `.pnpm` completa integra o tar; os symlinks relativos pnpm são preservados e verificados para não escapar à raiz nem ficar quebrados. Os hardlinks do store são materializados em ficheiros pelo tar, pelo que o store pnpm não tem de existir no servidor. O layout de symlinks é parte normal da resolução Node de pnpm.[1] A flag `--offline` impede obter pacotes em falta da rede, e `--prod` exclui devDependencies.[2]

`RELEASE` é JSON com commit completo, Git tree, SHA-256 do source archive, data UTC, versões Node/pnpm/glibc, plataforma, inventário nativo e validação vinculada ao mesmo commit/digest. `RELEASE_MANIFEST.json` associa cada ficheiro ao SHA-256 e cada symlink ao seu alvo. `NATIVE_MODULES.txt` lista os ficheiros `.node` efetivamente presentes na árvore **de produção**, não uma lista teórica do lockfile.

Existem módulos nativos: `sharp` e canvas através de `pdf-parse`/`pdfjs-dist`. O build faz um PNG real com ambos e verifica imports `mysql2/promise`, `bcryptjs` e `dotenv`, usados pelos bootstraps. `sharp` distribui binários Linux x64 e exige manter as dependências opcionais; verificar o alvo/glibc/CPU correspondente à versão entregue.[3] Não reutilizar o tar Linux x64/glibc em ARM ou Alpine/musl. IT instala as bibliotecas de sistema necessárias no nó; o tar não inclui Node/PM2 ou programas do sistema.

Antes de publicar o tarball, o script extrai-o pelo **mesmo verificador do deploy**, apaga o snapshot de build, o store e a árvore de runtime original, e arranca `dist/index.js` realmente na pasta extraída, só com depsprod e ambiente sintético. O smoke recusa imports Vite/plugins de desenvolvimento, exige `/api/health/live=200`, frontend e `/leed=200`, e uma API desconhecida `404 JSON`. Sem `DATABASE_URL`, exige `ready=503/not_ready`: este smoke prova arranque/imports/ficheiros estáticos, não simula um teste bem-sucedido de Galera. O deploy real só é aprovado após `ready=200` no nó.

## Preparação dos App servers pelo IT

Provisionar Node.js 22, PM2 6 e os executáveis `bash`, `python3` 3.11 ou superior, `curl`, `tar`, `sha256sum`, `realpath`, `mktemp`, `find`, `readlink`, `mv`, `cp`, `chmod` e `flock`. Em Ubuntu estes utilitários vêm sobretudo de `bash`, `python3`, `curl`, `tar`, `coreutils`, `findutils` e `util-linux`. Acrescentar `poppler-utils` para `pdfimages` e `pdftotext` das funcionalidades PDF. Provisionar PM2 e respetivo serviço sem exigir registry no momento do deploy.

Criar `/opt/pga/releases`, `/opt/pga/incoming`, `/etc/pga` e `/var/lib/pga/.pm2` com dono/grupo e permissões apropriados. Configurar `/etc/pga/app.env` fora das releases, legível apenas pelo serviço/administradores; não incluir esse ficheiro no pacote. Montar NFS em `/srv/pga/files` nos dois App servers e provisionar o ambiente corporate para o VIP MariaDB, Valkey ACL, Postfix e Squid segundo `ops/app.env.example`. `APP_ENV_FILE` é lido como dotenv pelo ecosystem; o deploy não faz `source` nem imprime o conteúdo.

Executar PM2/deploy/rollback como o mesmo utilizador de serviço **pga**, com `PM2_HOME=/var/lib/pga/.pm2`. Não correr PM2 como root acidentalmente. Garantir que `WATCHDOG_APP_NAME=pga` e o nome PM2 do ecosystem coincidem; `APP_PM2_NAME` é aceite pelo deploy, com fallback `WATCHDOG_APP_NAME`, depois `pga`. O script passa ambos explicitamente ao ecosystem.

```bash
export APP_ROOT=/opt/pga
export APP_ENV_FILE=/etc/pga/app.env
export PM2_HOME=/var/lib/pga/.pm2
export WATCHDOG_APP_NAME=pga
export APP_PM2_NAME=pga
export DEPLOY_HEALTH_URL=http://127.0.0.1:3000/api/health/ready
```

Na primeira instalação, executar os scripts de operação já revistos do ZIP no diretório de staging de administração. Não extrair manualmente um tar desconhecido só para obter o script. O tarball e o SHA-256 têm de chegar por canal autenticado; checksum comprova integridade, **não a identidade do autor**. Validar o digest por um canal de confiança independente quando necessário.

## Deploy local, um nó de cada vez

Retirar/drenar um App server do balanceador. Transferir o mesmo tarball e `.sha256` pelos meios da rede de administração para `/opt/pga/incoming`. Não é feita nenhuma ligação SSH da Internet nem consulta GitHub pelo script.

```bash
cd /opt/pga/incoming
sha256sum -c north-start-release-<versão>-<commit>.tar.gz.sha256
# Usar a cópia confiável dos scripts do ZIP, ou a release atual validada.
bash /caminho/staging-confiavel/ops/deploy-release.sh \
  /opt/pga/incoming/north-start-release-<versão>-<commit>.tar.gz
# O segundo argumento opcional é um .sha256 local ou o digest literal de 64 hex.
bash /opt/pga/current/ops/node-readiness-check.sh
```

O deploy verifica novamente SHA-256 sobre uma cópia privada do arquivo antes de o interpretar. O extrator faz pré-inspeção de entradas e não usa `tar -x` de forma indiscriminada. Recusa caminhos absolutos/`..`, caracteres de controlo, entradas duplicadas, hardlinks, devices/FIFOs, escrita através de symlinks e symlinks externos/quebrados/cíclicos. Cria ficheiros primeiro e links apenas no fim; verifica os alvos finais e o manifesto completo. Isto evita depender das diferenças de defaults/filtros entre versões Python; a documentação oficial alerta que os filtros genéricos não bloqueiam todos os riscos e recomenda uma pasta temporária nova e limites adicionais.[4]

Por omissão limita o tar a 200 000 entradas e 4 GiB descomprimidos (`RELEASE_MAX_MEMBERS` e `RELEASE_MAX_BYTES`). Limites mais baixos podem ser impostos pelo IT; espaço em disco e quota devem ser geridos no sistema. A extração ocorre em `releases/.incoming.<aleatório>` sob lock `flock`, sem sobrescrever releases existentes. O diretório final é `/opt/pga/releases/<commit-completo>`; ficheiros/diretórios ficam sem bits de escrita antes da ativação. Esta imutabilidade é uma regra de release e permissões, não `chattr`: um dono privilegiado ainda pode alterar permissões. Para isolamento mais forte, o IT pode separar dono de deploy e utilizador de runtime ou montar releases read-only.

A ativação usa symlink temporário e `mv -T` para trocar `current` atomicamente no mesmo filesystem. PM2 recebe o caminho **real** da nova release, o nome `pga`, `--env production` e `--update-env`.[5] A prontidão é pedida só ao loopback do próprio nó e ignora proxy; nunca usa o WAF/VIP para aprovar um nó diferente. O script não inicia um segundo servidor de teste.

Se o reload PM2 ou `ready` falhar, repõe `current`, recarrega a versão anterior e testa a recuperação; termina com código não zero, mesmo que o rollback recupere. Se for a primeira instalação e não existir anterior, remove `current` e o processo PM2. Se a recuperação também falhar, indica falha crítica: manter o nó fora do balanceador e investigar. Só depois de `ready` e `pm2 save` aprovados atualiza `previous-stable-release` e `last-stable-release`. Não há backup local obrigatório da BD, nem dumps no App server; backups Galera são responsabilidade do IT.

Depois de confirmar o primeiro nó, recolocá-lo no balanceador e repetir com **o mesmo tarball** no segundo. Não ativar os dois em simultâneo. PM2 em fork não garante zero downtime; o rollout sequencial/drain no balanceador dá continuidade através do outro nó.

## Rollback e retenção

```bash
# Como pga e com o mesmo ambiente exportado acima:
bash /opt/pga/current/ops/rollback-to-previous.sh
```

O rollback usa o mesmo lock e apenas aceita um diretório release anterior dentro de `/opt/pga/releases`, com estrutura instalada validada. Recarrega PM2 e exige prontidão local; se falhar, restaura a release de partida. Os pointers só são invertidos após aprovação. Uma release com o mesmo commit nunca é sobrescrita por deploy. Para regressar a uma versão já instalada, usar rollback e a política administrativa de promoção, não apagar/recriar o mesmo diretório.

O rollback trata só **código**: não desfaz baseline, migrações ou ficheiros NFS. Importar a baseline só uma vez no fresh start; releases futuras devem manter compatibilidade de schema ou ter plano DBA separado. O script preserva tarball e releases e não faz GC automático. IT deve definir retenção e remover apenas versões que não sejam `current`, `previous-stable-release` ou alvo de uma operação em curso.

## Testes disponíveis e aceitação IT

```bash
# Drills isolados, PM2/health simulados, sem tocar na infraestrutura IT:
bash ops/tests/release-offline.test.sh
# Smoke HTTP real de um bundle já extraído, ambiente sintético sem segredos:
bash ops/tests/production-start-smoke.sh /caminho/release-extraida
```

A aceitação final do IT deve confirmar `/api/health/ready` por nó com o VIP Galera, NFS e ambiente corporate real; o laboratório de fixtures não comprova essa infraestrutura. Manter `incident-triage.yml` e workflows de envio externo desativados; nada neste fluxo depende deles. O presente procedimento não envia emails nem ativa schedulers.

## Referências

[1]: https://pnpm.io/symlinked-node-modules-structure "pnpm: estrutura node_modules com symlinks"
[2]: https://pnpm.io/10.x/cli/install "pnpm 10: install, prod, offline e frozen-lockfile"
[3]: https://sharp.pixelplumbing.com/install/ "sharp: instalação, binários e dependências opcionais"
[4]: https://docs.python.org/3/library/tarfile.html "Python tarfile: riscos e verificação antes de extrair"
[5]: https://pm2.keymetrics.io/docs/usage/application-declaration/ "PM2: ecosystem, ambientes e reload"
