# North Start — resposta à equipa de IT

**9 de novembro de 2026 · Uso interno Start Campus**

O nome público definitivo é **North Start** em `northstart.startcampus.pt`. Mantemos **PGA/pga** apenas na infraestrutura: utilizador `pga`, `/opt/pga`, `/etc/pga`, `PM2_HOME=/var/lib/pga/.pm2` e serviço `pm2-pga`. `pga.startcampus.pt` fica apenas como origem transitória para redirecionamento 301. Não renomeamos chaves de storage, nomes técnicos de variáveis ou namespaces só por causa da marca. O arranque será com uma base nova, sem importar dados, contas, documentos ou evidências do ambiente Dev.

Esta resposta acompanha código de Fase 1 e Fase 2, guia atualizado, baseline, pacote ZIP e primeira release offline. O resultado final dos testes/build e o commit da release constam de `DRILLS_NORTH_START_IT.md` e dos metadados `RELEASE` do tarball; não devem ser confundidos com as provas iniciais, que identificaram defeitos antes das correções. **Os drills locais não substituem a aceitação na infraestrutura real.**

## 1. Ficheiros em filesystem/NFS

Foi acrescentado `STORAGE_PROVIDER=filesystem`, com `STORAGE_ROOT=/srv/pga/files`. Não é necessário S3 neste perfil. A raiz tem de existir, ser acessível ao serviço e não conter symlinks. No exemplo IT, `STORAGE_REQUIRE_MOUNT=true` exige filesystem NFS real através de `statfs`, também no descritor de diretório já aberto: a falta de montagem não permite gravar num mountpoint local alternativo.

As chaves recusam absolutos, traversal, barras invertidas e segmentos inválidos. A escrita usa temporário exclusivo, `sync` e `rename` no mesmo diretório; subdiretórios novos são `0750` e ficheiros `0640`. A leitura é em stream pelas rotas same-origin já autorizadas, com `Range`, `HEAD`, `nosniff` e cache privada `no-store`, sem URLs `file://` nem paths locais enviados ao browser. `exists`/`delete` estão implementados para filesystem e S3. Os consumidores antigos de URLs assinadas foram adaptados para a leitura provider-neutral `storageFetchObject`.

Os 40 assets deliberadamente públicos de marca, fotografia institucional e filme acompanham o ZIP na pasta `08_ASSETS_PUBLICOS`. Validar os hashes e importar uma única vez para a share comum com `node ops/migrate-brand-assets.mjs <pasta-assets> --set all`, depois de carregar o ambiente de serviço. Não importar anexos privados nem um diretório recursivo de documentos. O artwork mantém-se; Google Fonts remotas e analytics não configurado foram retirados. O IT confirma UID/GID, root-squash, export/ACL, NFSv4.1, montagem anterior ao serviço e snapshots. Recomenda-se também `RequiresMountsFor=/srv/pga/files` no serviço dependente da share.

## 2. Baseline MariaDB 10.11

As seis colunas `serial` que geravam DDL incompatível passaram a `INT AUTO_INCREMENT PRIMARY KEY`. Foi regenerada a baseline completa, com snapshot/journal, inventário, PKs, InnoDB e `utf8mb4_unicode_ci`. São **86 tabelas aplicacionais**, mais o journal `__drizzle_migrations`: **87 no total instalado**. As 27 tabelas adicionais face ao pacote antigo refletem os módulos recentes; nenhuma tabela do inventário anterior foi removida. Inclui a PK composta de `standards_training_progress`.

A importação e o aplicador offline foram testados numa instância standalone isolada de **MariaDB 10.11.14**, a versão indicada pelo IT. O DBA cria `pga CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`, valida a pasta `03_BASE_DE_DADOS_FRESH_START` e usa `apply-baseline.mjs`: sem argumento é só preflight; com `--apply` executa uma única vez e grava o journal. Não exige drizzle-kit, pnpm, Git nem Internet no servidor. Recusa bases existentes/parciais; não tem force, DROP ou restauro automático. DDL tem commit implícito: falha parcial exige decisão do DBA, não aplicação cega das migrações Dev. Executar uma vez pelo VIP, com os dois Apps parados e janela exclusiva de mudança.

## 3. Valkey sem paragem dos logins

O cliente reconecta com backoff limitado a cinco segundos entre tentativas, sem fila offline nem replay de incrementos. Comandos/operações têm deadline de cerca de 200 ms. Durante indisponibilidade usa o limite local por processo, preservando a sombra local e um aviso máximo por minuto. Uma falha do Valkey não impede o arranque nem gera 429 para todos os logins. `VALKEY_URL` continua obrigatoriamente configurada no corporate, mas a disponibilidade não é uma condição de readiness.

Suporta `redis://ACL_USER:SEGREDO_URL_ENCODED@HOST:6379/2`, sem TLS conforme a rede interna aprovada. Namespace preservado: `stand:auth-attempt:*`. ACL ensaiada: `-@all +ping +info +get +del +incr +expire +multi +exec +select`, limitada àquele namespace; confirmar `EXPIRE NX` e comportamento na versão Valkey do IT. Ambos os Apps usam a mesma URL/base e segredo JWT. O drill real usou Redis 7.0.15 compatível com o protocolo, não a instância Valkey da Start Campus.

A proteção degradada é por processo: mais nós/workers podem somar mais tentativas. Como o WAF partilha a instância Valkey, ensaiar também os dois Workers sem Manager/Valkey; não assumir limitação global disponível durante essa mesma falha.

## 4. Pool e failover do VIP

O pool mysql2 é explícito. Defaults: `DB_POOL_SIZE=10`, `DB_POOL_IDLE_TIMEOUT_MS=60000`, `DB_POOL_KEEPALIVE_DELAY_MS=10000`, `DB_POOL_CONNECT_TIMEOUT_MS=5000`, keepalive ativo e fila limitada. Há um único retry após 1500 ms para leituras autónomas reconhecidas como seguras. Escritas só recebem retry por chamada explicitamente aprovada como idempotente; transações, inserts/incrementos e resultados ambíguos não são repetidos automaticamente.

Uma pausa de 1,5 segundos não garante atravessar um failover de quatro segundos: esse pedido pode falhar, mas as chamadas seguintes e a readiness recuperam pelo mesmo pool, sem restart PM2. O probe de readiness tem deadline total de dois segundos e depende só da BD. O teto é **10 ligações por processo**: com uma instância fork por nó, **10 por nó e 20 no conjunto**, mais margem de sobreposição durante reload/deploy, administração, importação e monitorização. Os drills usaram mysql2/TCP reais e protocolo simulado; o failover Galera/keepalived real continua a ser aceite pelo IT.

## 5. Release offline sem GitHub

`ops/build-release.sh` parte de um commit limpo Linux x64/glibc, Node 22 e pnpm fixado. Executa install frozen, check, suite e build em ambiente isolado sem segredos. Produz `north-start-release-<versão>-<commit>.tar.gz`, `.sha256`, `RELEASE`, manifesto e inventário nativo. Inclui `dist`, `node_modules` só de produção, package/lockfile, ecosystem, ops, baseline e recursos de runtime. Não exige build, pnpm, Git ou registry nos Apps.

`deploy-release.sh <tar-local> <sha-local>` valida checksum, manifesto e extração segura; recusa traversal, links externos/ciclos, hardlinks, devices, duplicados e conteúdo inesperado. Usa lock por nó, release imutável, troca atómica de `current`, PM2 com cwd real e readiness no loopback; em falha tenta recuperar a anterior e valida essa recuperação. Rollback reverte código, **não desfaz BD/NFS**. Transferir o mesmo tar+SHA aos dois nós pela rede administrativa, drenando/validando um de cada vez. Falha de recuperação mantém o nó fora do balanceador. SHA-256 é integridade, não autenticação: ficheiro e hash devem chegar por canal de confiança.

O tar é independente do store pnpm e de devDependencies. O builder inclui um arranque real do bundle extraído, depois de retirar as árvores originais de build/runtime/store. A listagem final de módulos nativos acompanha a release: Sharp/libvips e canvas requerem o alvo Linux x64/glibc correto. Não usar o tar em ARM ou Alpine/musl.

## 6. Watchdog PGA

Instalador e unit por template aceitam utilizador, caminhos, PM2_HOME, diretório de estado e backup. Para IT: `APP_USER=pga`, `APP_ROOT=/opt/pga`, `APP_ENV_DIR=/etc/pga`, `PM2_HOME=/var/lib/pga/.pm2`, `WATCHDOG_STATE_DIR=/var/lib/pga/watchdog`, `WATCHDOG_APP_NAME=pga`, `BACKUP_ENABLED=false`.

Sem backup local não cria/exige a pasta, cliente MariaDB ou script de dump no App; os backups ficam na infraestrutura DB. O instalador habilita, mas não inicia automaticamente o watchdog. Rever env/paths/permissões e Node/PM2 antes de iniciar. Estado é técnico e local; incidentes exigem retenção e acesso restritos. Não instalar os timers de lembretes: a execução fica no Manager.

## 7. SMTP

Retirado o host Gmail por omissão. Sem `SMTP_HOST` ou `SMTP_FROM`, o email fica desativado e o arranque avisa sem tentar enviar mensagens. O relay corporativo `mailrelay.int.startcampus.pt` usa porta 587, STARTTLS, certificado válido e confiança pela rede de origem, sem utilizador nem password; se forem fornecidas credenciais, o transporte autenticado continua suportado. O remetente é configurado por `SMTP_FROM` como `no-reply.northstart.mailrelay@startcampus.pt`. `SMTP_REQUIRE_TLS=true`, `SMTP_SECURE=false` para upgrade STARTTLS. O notificador aplica a mesma política. Configuração administrativa gravada vazia não substitui valores válidos do ambiente.

O segredo SMTP nunca é devolvido pelo backend, nem ao Admin. O campo no frontend fica vazio e só envia nova password não vazia; vazio conserva a anterior. Há um indicador de configuração, não uma máscara regravável. SMTP é direto ao relay interno, não via Squid. CA corporativa, se necessária, é fornecida por `NODE_EXTRA_CA_CERTS` antes de arrancar Node/PM2/watchdog. Nunca usar `NODE_TLS_REJECT_UNAUTHORIZED=0`. Os drills STARTTLS reais locais não enviaram MAIL/RCPT/DATA nem mensagens; entrega Postfix real é um teste de aceitação separado.

## 8. HTTPS de saída

O arranque configura um dispatcher global Undici para fetch, com `HTTPS_PROXY=http://proxy.int.startcampus.pt:3128`. Corporate recusa ausência de proxy. Axios foi ensaiado com env/CONNECT; AWS SDK usa handler próprio com agente proxy, porque não herda Undici. BD, Valkey, NFS e SMTP continuam diretos na rede interna. Completar `NO_PROXY` com hosts/IP/sufixos internos exatos; não usar CIDR nem wildcard global. Variáveis minúsculas prevalecem, por isso não manter configurações divergentes.

`ops/check-egress.mjs` testa os destinos sem tokens/chaves/prompts. Exit 0 significa **conectividade apenas**, não autenticação: um 401/404 ao probe não valida permissões da integração. Azure é exigido apenas com `--require-azure`; GitHub só com autorização futura. Validar passagem no access.log Squid e depois testes funcionais internos Graph/SharePoint/APS/Azure. O Node 22.23 já dispõe de opção env-proxy; esta entrega não depende dela no servidor, pois inicializa o dispatcher explicitamente.

## 9. Ambiente e pacotes de sistema

`ops/app.env.example` reúne variáveis realmente lidas, placeholders e obrigatoriedade. Nome correto da IA: **`AI_PROVIDER`**, não `LLM_PROVIDER`. Corporate aceita `disabled`; com `azure_openai`, exige allow-list DNS exata, endpoint HTTPS aprovado, deployment, API version e key. Nenhum valor Azure foi inventado. SharePoint exige o conjunto tenant/client/secret/site/drive; ACC exige IDs/projeto/pasta; são integrações opcionais ao arranque e obrigatórias funcionalmente quando utilizadas.

Autodesk OAuth exige `ADS_REDIRECT_URI` explícito, registado no APS. Foi eliminado o fallback para o domínio antigo e para Host/X-Forwarded-Host. Sem configuração devolve 503 JSON claro sem trocar tokens. O parsing de cookies é explícito no servidor. Os testes Autodesk externos são opt-in; não são anunciados como aprovação OAuth real sem credenciais.

Nos Apps: Node 22 e PM2 6 já provisionados, **poppler-utils** (`pdfimages` e `pdftotext`), bash, Python 3.11+, curl, coreutils, findutils, util-linux/flock, tar/gzip, ca-certificates e ferramentas de montagem NFS (`nfs-common` quando necessário). Não são necessários FFmpeg, LibreOffice, Tesseract, Chromium, Git ou pnpm para executar esta Fase 1. Binários nativos da release devem acompanhar `node_modules`; `/tmp` precisa de espaço/escrita para processamento temporário. Mysqldump é condicional à política DBA/backup, não requisito do App com backup local desativado.

## Respostas às sete perguntas em aberto

### 1. Collation Dev e dependência

Foi feita exclusivamente uma consulta read-only a `information_schema`: Dev usa **utf8mb4 / utf8mb4_unicode_ci**, e as tabelas observadas são InnoDB nessa collation. Não foram exportados nem alterados dados Dev. Não foi encontrada dependência estática de uma collation diferente. Usar a mesma na nova baseline e aceitar comparações/ordenação/UNIQUE com o DBA; diferenças de collation podem mudar semântica de igualdade.

### 2. Ligações por nó

**10 por processo; 10 por nó e 20 no conjunto** com uma instância PM2 por nó. Multiplicar se o IT aumentar workers e reservar margem para sobreposição/reload e ferramentas administrativas. Não definir o limite da conta como exatamente 20 ignorando essa margem.

### 3. Lembretes no Manager

**Sim: POST num só App, outro como fallback**, nunca disparo simultâneo de rotina. Autenticação requer apenas `Authorization: Bearer <SCHEDULER_TOKEN>`; não exige cookie, Origin ou outro token. Bloquear `/api/scheduled/` publicamente e permitir 3000 só ao proxy/Manager autorizados. HTTP interno transmite o Bearer sem encriptação: usar rede isolada aprovada ou TLS/mTLS interno segundo a classificação de risco.

Foi acrescentado claim persistente único para o resumo semanal por semana ISO UTC e urgências por dia UTC, partilhado na BD entre nós. O Manager não precisa de um header adicional de idempotência. `summaryStatus=sent` é aceitação pelo relay; `already_claimed` significa execução anterior/repetida, **não prova entrega**; `unconfirmed` exige revisão. Resultado SMTP/DB ambíguo não liberta automaticamente o claim nem reenvia. Os lembretes individuais mantêm claims e também não repetem automaticamente em resultado ambíguo. Após 503/timeout, consultar estado/relay antes de decidir nova tentativa. Não se promete exactly-once SMTP; uma falha após claim pode deixar uma mensagem sem envio e exigir recuperação manual controlada.

### 4. Erros 4xx JSON

**Sim.** O browser precisa dos status/body/Content-Type de 400/401/403/404/409/429 tRPC/REST para apresentar validação, sessão e permissões. Não substituir por páginas HTML WAF. Intercetar só 5xx é melhor do que intercetar 4xx; idealmente preservar também 5xx estruturados sob `/api/*`, incluindo readiness 503 e tRPC. Alguns media 404 são texto, por isso considerar rota e Content-Type.

### 5. CSP própria

**Sim, Helmet define a CSP da app.** Não acrescentar uma segunda CSP divergente no WAF; políticas acumuladas restringem em conjunto. Foi corrigida a opção `xFrameOptions:false`, mantendo `frame-ancestors` restrito aos domínios Autodesk necessários, sem X-Frame-Options contraditório. Confirmar headers finais e embedding ACC no browser real. Produção mantém scripts/connect same-origin e fontes locais/system stack.

### 6. Catálogo SIN02

**Sim, opcional após baseline e aprovação Ambiental:** `node handover/database-fresh-start/import-catalogue-template.mjs`. Importa só a referência estrutural, com medidas `weekly` e `dcape` separadas; não pessoas, submissões, evidências ou estados. É transacional e recusa um catálogo existente em vez de duplicar/substituir. Não executar seeds demo nem histórico Dev.

### 7. incident-triage/Claude

**Não é necessário na Fase 1.** Fica inativo; não configurar tokens/repositório de incidentes. Deteção/watchdog, readiness, alertas internos e rollback não dependem do GitHub nem de Claude. O notificador corporate recusa dispatch externo. Os workflows estão apenas na pasta de referência futura do ZIP, com aviso de não ativar.

## Segurança e aceitação antes do go-live

Os drills reproduziram e corrigiram divergências reais: descargas/exports sem os mesmos gates de conta/2FA/módulo, fuga de metadados por âmbito, confiança em MIME, CSRF/Origin insuficiente, X-Forwarded-For bruto nos limites e leitura de segredos SMTP. Foram acrescentados gates comuns, validação fail-closed, regressões negativas e positivos legítimos. O saneamento de uploads **não é antivírus/CDR universal** nem garantia contra todo o payload possível.

Aceitar com IT: failover VIP/Galera e quorum; NFS Synology nos dois Apps com pga/ACL/mount/recovery; queda/regresso Valkey e comportamento dos dois Workers; PM2/systemd e rollout/rollback; WAF/CSP/4xx/firewall/headers de proxy; Postfix STARTTLS/remetente/entrega; integrações externas autenticadas; restauro isolado de DB+NFS e RPO/RTO. São testes no ambiente corporativo, não alegados como aprovados neste laboratório. Nenhuma aplicação deve ser descrita como impossível de crashar ou 100% segura.
