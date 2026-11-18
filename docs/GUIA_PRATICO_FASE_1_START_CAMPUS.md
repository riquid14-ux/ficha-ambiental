# North Start — implementação da Fase 1 na Start Campus

O nome público definitivo é **North Start**. A infraestrutura mantém a identificação **PGA**: utilizador `pga`, raiz `/opt/pga`, configuração `/etc/pga`, `PM2_HOME=/var/lib/pga/.pm2` e serviço `pm2-pga`. O domínio público é `https://northstart.startcampus.pt`; `pga.startcampus.pt` mantém-se apenas como origem transitória para redirecionamento durante a migração. O nome público não obriga a alterar contas, hostnames ou paths internos.

Este guia substitui as instruções anteriores que exigiam S3 no Synology, Valkey TLS ou acesso dos servidores ao GitHub. Não contém segredos nem dados do ambiente de desenvolvimento.

## 1. Arquitetura aceite

São usados dois App servers Ubuntu 24.04, Node.js 22 e PM2 6, na porta 3000, atrás dos Workers BunkerWeb 1.6.16 e do HAProxy L4. A aplicação confia num único reverse proxy HTTP. O WAF deve eliminar cabeçalhos encaminhados fornecidos pelo cliente e gerar os seus próprios `X-Forwarded-For`, `X-Forwarded-Proto` e `Host`. A porta 3000 não é publicada para a Internet.

Os dois nós partilham a mesma release e a mesma política de sessão. As sessões não exigem afinidade: o JWT assinado é revalidado na base de dados, incluindo estado da conta e revogação. A persistência de negócio reside na MariaDB Galera e os ficheiros definitivos na share NFSv4.1 do Synology. O disco local do nó guarda apenas código e estado técnico de monitorização; não é a fonte de documentos ou dados ambientais.

A MariaDB 10.11.14 tem dois nós de dados e um garbd, com acesso por VIP. O Valkey é uma dependência de proteção distribuída, não uma dependência de disponibilidade dos logins: na sua indisponibilidade, mantém-se limitação local por processo. A proteção WAF permanece necessária, porque os limites locais de dois nós não constituem um contador global.

SharePoint, ACC e Azure só são ativados após configuração e teste. Todas as chamadas HTTPS do servidor a esses serviços passam pelo Squid. O relay interno `mailrelay.int.startcampus.pt` usa STARTTLS obrigatório na porta 587, certificado validado e confiança pela rede de origem, sem autenticação SMTP, com remetente `no-reply.northstart.mailrelay@startcampus.pt`.

## 2. Preparar os App servers

Node 22, PM2 6, utilizador e diretórios já foram preparados pelo IT. Não executar o bootstrap antigo com `git clone`; não é necessário abrir SSH externo nem permitir GitHub nos nós. O pacote de release já contém as dependências de produção.

Instalar `poppler-utils`, que fornece `pdfimages` e `pdftotext` para extrair imagens e texto de PDFs. O inventário completo de dependências, com distinção entre runtime e ferramentas de laboratório, acompanha a resposta técnica do pacote. Não instalar Docker, Git, pnpm ou ferramentas de desenvolvimento no nó apenas para executar a release, se não forem necessários à política operacional do IT.

A share `/srv/pga/files` tem de estar montada nos dois nós **antes** do arranque. O IT deve validar que se trata da exportação NFS esperada, e não de um diretório local vazio criado quando a montagem falha. O utilizador `pga` precisa de permissão de leitura/escrita. Diretórios criados pela aplicação usam 0750; ficheiros 0640. Alinhar UID/GID entre nós e NAS e validar ACL, root-squash, quotas, backup e retenção no Synology.

```bash
findmnt --target /srv/pga/files
sudo -u pga test -r /srv/pga/files
sudo -u pga test -w /srv/pga/files
node --version
pm2 --version
pdfimages -v
pdftotext -v
```

Configurar a unidade aplicacional com os valores seguintes; os mesmos valores devem estar disponíveis aos scripts de deploy e watchdog:

```dotenv
APP_USER=pga
APP_ROOT=/opt/pga
APP_ENV_FILE=/etc/pga/app.env
APP_ENV_DIR=/etc/pga
PM2_HOME=/var/lib/pga/.pm2
WATCHDOG_APP_NAME=pga
WATCHDOG_STATE_DIR=/var/lib/pga/watchdog
BACKUP_ENABLED=false
```

O IT mantém os backups da base de dados nos nós DB. Desativar o backup local do watchdog não desativa a deteção de crash nem os alertas.

## 3. Configuração corporativa

Usar `ops/app.env.example` como inventário, preenchendo os valores reais apenas em `/etc/pga/app.env` e no cofre corporativo. A conta de serviço deve conseguir ler o ficheiro, mas não alterá-lo. Por exemplo, `root:pga`, modo 0640. Não copiar esse ficheiro para `current`, para o tarball ou para o Git.

```dotenv
NODE_ENV=production
STAND_RUNTIME_MODE=corporate
PORT=3000
APP_BASE_URL=https://northstart.startcampus.pt
DATABASE_URL=mysql://pga_app:SEGREDO@VIP_DB:3306/pga
DB_POOL_SIZE=10
JWT_SECRET=SEGREDO_ALEATORIO_COM_PELO_MENOS_32_CARACTERES
SESSION_ISSUER=pga-startcampus-prod
STORAGE_PROVIDER=filesystem
STORAGE_ROOT=/srv/pga/files
VALKEY_URL=redis://pga_app:SEGREDO@VALKEY_INTERNO:6379/2
SCHEDULER_TOKEN=SEGREDO_ALEATORIO_COM_PELO_MENOS_32_CARACTERES
SMTP_HOST=RELAY_POSTFIX_INTERNO
SMTP_PORT=587
SMTP_USER=CONTA_TECNICA_DA_APLICACAO
SMTP_PASS=SEGREDO_DO_RELAY
SMTP_FROM=no-reply.northstart.mailrelay@startcampus.pt
SMTP_REQUIRE_TLS=true
HTTPS_PROXY=http://proxy.int.startcampus.pt:3128
NO_PROXY=localhost,127.0.0.1,::1,.int.startcampus.pt,VIP_DB,VALKEY_INTERNO,RELAY_POSTFIX_INTERNO
```

Os hosts internos apresentados em maiúsculas são marcadores, não endereços. Completar `NO_PROXY` com os nomes e IPs reais usados na rede. Não desativar a validação de certificados para ultrapassar erros de proxy ou STARTTLS: instalar a cadeia de confiança corporativa adequada. Se necessário, usar `NODE_EXTRA_CA_CERTS` com um ficheiro de CA controlado pelo IT.

O nome `STAND_RUNTIME_MODE` é uma variável técnica legada e mantém-se por compatibilidade. Não alterar a marca pública para STAND por causa desse identificador.

## 4. Base de dados vazia

Aplicar exclusivamente a baseline em `03_BASE_DE_DADOS_FRESH_START/`, que corresponde ao esquema atual. Não carregar dados Dev nem executar todas as migrações históricas de `drizzle/` numa base nova. O número de tabelas e o checksum efetivo estão no relatório de validação desta release, não no pacote antigo de 59 tabelas.

Criar a base com `utf8mb4` e `utf8mb4_unicode_ci`. A aplicação não usa nomes de collation específicos nas comparações aplicacionais. O teste em MariaDB verifica a sintaxe, InnoDB e chave primária em cada tabela de negócio. O utilizador de runtime deve ter apenas os privilégios aplicacionais; DDL e bootstrap são tarefas da conta de instalação/DBA.

```sql
CREATE DATABASE pga CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
```

Validar `SCHEMA_BASELINE_SHA256.txt` e usar o procedimento do README da pasta 03. O instalador deve confirmar que a base está vazia e registar a baseline, para não reaplicá-la numa release futura. Nunca lançar migrações destrutivas automaticamente durante um deploy nem executá-las separadamente em cada membro Galera.

Criar o primeiro administrador com `bootstrap-initial-admin.mjs`. O segredo é escolhido pelo IT e não vem pré-definido no pacote. Importar `catalogue-template-SIN02.json` através de `import-catalogue-template.mjs` apenas após validação da equipa Ambiental e com o projeto SIN02 correto. O catálogo é um modelo de configuração, não uma importação de fichas, fotografias, pessoas ou evidências Dev.

Com `DB_POOL_SIZE=10` e uma instância PM2 por App server, o máximo configurado é 10 ligações por nó, 20 no conjunto. Acrescentar separadamente ligações de instalação, monitorização e tarefas auxiliares; não confundir esse total com 10 por cluster. Se o PM2 tiver mais workers, multiplicar o tamanho do pool pelo número de processos.

## 5. Release offline

O laboratório gera um tarball Linux x64 / Node 22 com `dist`, dependências de produção, scripts operacionais, configuração PM2, baseline e metadados `RELEASE`. O nó APP não faz `git clone`, `pnpm install` nem chamadas à Internet durante a instalação. A resposta técnica identifica módulos nativos e as versões efetivamente usadas.

O IT verifica o `.sha256`, transfere o mesmo tarball e checksum para ambos os nós através da rede de administração e usa `ops/deploy-release.sh` conforme `handover/RELEASE_OFFLINE.md`. O script valida checksum, extrai para uma release imutável, troca o symlink `current`, recarrega o PM2 e testa readiness. Se a nova release falhar, tenta voltar à anterior. O rollback de código não desfaz alterações da base de dados nem apaga ficheiros.

Retirar primeiro um nó do pool WAF, instalar e validar, recolocá-lo; repetir no segundo nó. Não atualizar os dois simultaneamente. Confirmar que `APP_ROOT`, `APP_ENV_FILE`, `PM2_HOME` e `WATCHDOG_APP_NAME` correspondem aos valores PGA antes de executar os scripts.

## 6. Documentos e identidade visual

Os uploads e downloads mantêm a autorização same-origin. `STORAGE_ROOT` nunca aparece no browser. Chaves de ficheiro não são paths arbitrários: são normalizadas e validadas, sem traversal nem caminhos absolutos. A escrita temporária e o rename ocorrem no mesmo diretório NFS.

Executar `ops/migrate-brand-assets.mjs` com a pasta restrita dos assets aprovados e o ambiente filesystem carregado. Manter as chaves existentes `northstart-*` para preservar os links e a identidade visual. Essas chaves técnicas não alteram o nome público North Start. Não usar este processo para publicar documentos técnicos privados. Os documentos técnicos permanecem nos providers privados e nas fontes corporativas autorizadas.

Depois da carga, verificar login, boas-vindas, vídeo, fotografias, logos e geração de relatórios em ambos os nós. A ausência de internet no servidor não implica que assets externos no browser estejam disponíveis; preferir os assets corporativos migrados para NFS e fontes locais já incluídas no build.

## 7. Manager, WAF e integrações

Os lembretes são chamados pelo Manager em apenas um App server de cada vez, com o segundo como fallback. Não instalar os timers locais dos dois nós. As chamadas são `POST /api/scheduled/weekly-reminder` e `POST /api/scheduled/deadline-reminder`, com `Authorization: Bearer <SCHEDULER_TOKEN>` e JSON quando aplicável. Bloquear todo `/api/scheduled/` no ingresso público. A resposta técnica documenta as limitações de deduplicação; não presumir envio exatamente uma vez apenas por haver um nó primário.

Deixar os erros JSON 4xx da aplicação chegar ao browser: são necessários para validação, permissões, autenticação e rate limiting. Intercetar genericamente esses códigos com páginas HTML do WAF quebra o tratamento de erros da API. Também nas rotas `/api/`, é preferível preservar o formato JSON dos erros 5xx da aplicação; erros gerados pelo próprio WAF/proxy podem ter tratamento operacional separado.

A aplicação define CSP através de Helmet. O BunkerWeb não deve acrescentar uma segunda política conflitante. Validar CSP efetiva, CORS limitado ao ACC, cookies Secure/HttpOnly, HTTPS encaminhado e IP real. Não abrir o backend ao público para resolver problemas de cabeçalhos.

Usar `ops/check-egress.mjs` para diagnosticar o Squid. Uma ligação TLS/HTTP concluída a um endpoint não comprova permissões Graph, tokens APS ou capacidade do deployment Azure. Fazer depois os testes autenticados de cada integração com credenciais corporativas e documentos de teste. `ADS_REDIRECT_URI` deve corresponder exatamente ao callback registado; não existe fallback para um domínio de demonstração.

O workflow `incident-triage.yml`, que pode encaminhar logs para IA externa no GitHub, não é requisito da Fase 1 e deve permanecer inativo. A deteção e recuperação locais não dependem dele. A passagem do repositório para infraestrutura privada é uma decisão posterior.

## 8. Drills de aceitação nas máquinas Start Campus

O relatório de drills do pacote separa provas de laboratório de testes ainda por executar na infraestrutura real. Não declara validado um VIP Galera, mount NFS remoto, WAF ou relay ao qual o laboratório não teve acesso.

Em staging, executar pela ordem seguinte: arranque dos dois nós; login e sessão cruzada; leitura autorizada e não autorizada de documentos; retirada de cada App server; queda e regresso do Valkey sem reiniciar PM2; failover VIP DB com ligações existentes; NFS indisponível e recuperação; relay STARTTLS e receção em caixa controlada; Manager e lembretes; deploy de uma release falhada e rollback; restauro DB e ficheiros num ambiente isolado.

A readiness depende da base de dados, não do Valkey ou de serviços externos opcionais. Isso permite recuperar automaticamente após o VIP voltar, mas não significa que uploads funcionem durante uma indisponibilidade NFS. Monitorizar NFS e integrações separadamente.

Só fechar a alteração após IT, Segurança e equipa Ambiental registarem os resultados reais, a release instalada, os checksums, os owners, a política de backups e o plano de rollback. A Fase 2 Operação/BMS permanece separada e só é ativada após aprovação da equipa de Operação e Segurança OT.
