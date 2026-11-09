# North Start — drills de implementação e segurança

**9 de novembro de 2026 · Uso interno Start Campus**

## Critério de leitura

O resultado distingue: (1) testes unitários/contratos com mocks; (2) ligações/processos/filesystem reais mas locais e sintéticos; (3) testes ainda necessários na infraestrutura IT. Um 401 de uma API sem credenciais prova resposta de conectividade, não login autorizado. Um arranque offline com readiness 503 sem base de dados não prova Galera saudável. Nenhum teste abaixo autoriza dizer que a app não pode crashar ou é 100% segura.

## Primeira execução global

A primeira suite integral, em ambiente sem segredos, produziu **3 483 testes aprovados, 82 falhas e 5 testes opt-in ignorados**, em 280 ficheiros. Não foi anunciada como aprovação. Parte das falhas era desfasamento acumulado de fixtures/mocks/source literals: nome antigo NorthStart, baseline59 em vez de86, antigo signedURL+fetch, ficheiros sintéticos truncados antes aceites, navegação anterior e hooks/componentes entretanto adicionados. Cada unidade foi atribuída a uma revisão específica, com permissão apenas para corrigir os testes associados; defeitos reais têm de ser corrigidos no código, nunca disfarçados por alterar um assert.

Os resultados finais e o commit da release são acrescentados ao resumo de entrega após o build isolado. Os logs pré-correção são evidência histórica, não a situação final. A release só pode ser promovida depois de install/check/test/build e smoke do tar extraído passarem; o builder recusa ignorar a validação.

## Drills por componente

| Componente | Prova local obtida | O que não ficou comprovado |
|---|---|---|
| Filesystem/storage | 50 testes focados, incluindo rotas HTTP/autorização, atomicidade, concorrência, traversal, symlinks/hardlinks, Range/HEAD, cancelamento, modos UNIX e importador. Linux/filesystem real; DB/remotos sintéticos. | Synology, NFSv4.1 e dois clientes reais, ACL/root-squash, stale handles, coerência/cache, NAS failover e durabilidade após power-loss. |
| Guard NFS corporativo | Pasta overlay/local existente e gravável foi recusada com STORAGE_REQUIRE_MOUNT=true. A validação é também aplicada na raiz já ancorada e no importador. | Montagem/export específicos da Start Campus e recuperação real. |
| Baseline MariaDB | Nove testes; importação DDL e instalador reais numa MariaDB10.11.14 isolada:86 tabelas app+1journal, InnoDB/PK/collation, preflight só leitura e reaplicação recusada. | Replicação/certificação Galera, garbd, quorum e VIP reais. |
| Pool mysql2 | 52 testes, incluindo três drills TCP com cliente/pool reais e protocolo MySQL simulado: reset, pausa4s, retry único, fila/teto, idle cleanup e recuperação da readiness sem reinício. | Failover keepalived/Galera real, carga concorrente de produção e comportamento de transações no cluster. |
| Valkey | 13 testes, incluindo Redis7.0.15 real local, ACL restritiva, sombra/fallback local, queda/retoma e dois estados independentes sem recriar clientes. | Valkey e os dois processos Apps/Workers reais; quota global durante a falha do Manager. |
| Release/deploy | 37 verificações de checksum, manifesto, tar seguro, traversal/links/devices, staging/locks, swap, rollback e falhas PM2/ready. PM2 e readiness simulados. | Rollout real, drain no balanceador, permissões PM2/systemd e zero-downtime de produção. |
| Watchdog | 19 testes, instalação num staging cercado, template/unit, nome pga, estado/permissões, cooldown e backup local desativado; PM2/systemctl/notifier simulados. | Serviço real iniciado e permissões/sandbox da infraestrutura IT. |
| SMTP/STARTTLS | 37 testes, incluindo três ligações SMTP/TLS reais locais: sem STARTTLS recusado, CA não confiável recusada e AUTH só após TLS. Nenhum MAIL/RCPT/DATA nem email real. | Postfix/CA/DNS/relay/remetente e entrega na caixa reais. |
| Proxy/egress | 42 testes com HTTP forward e HTTPS CONNECT/TLS locais, fetch/Axios/AWS/CLI reais, NO_PROXY, timeouts e falha sem bypass direto. Sem credenciais. | Squid/firewall/ACL/CAs reais e integrações autenticadas Graph/SharePoint/APS/Azure. |
| Autodesk/configuração | 13 testes com fetch mockado; redirect explícito, 503 sem configuração, sem fallback Host/domínio antigo e sem troca de token nessas falhas. | Login OAuth real, callback/cookies/embedding e acesso ACC aprovados no tenant. |
| Segurança/RBAC | 32 regressões focadas do auditor, complementadas com resumos, NFS e shutdown: recusas de conta, 2FA, módulo/projeto/empresa, metadata, CSRF/Origin, XFF e sanitização. Positivos autorizados locais também testados. | Pen-test externo independente, todos os payloads possíveis e todo o tráfego/header real do WAF. |

Os números desta tabela **não devem ser somados**: há sobreposição entre regressões, retestes e suite global.

## Vulnerabilidades concretas encontradas e tratadas

1. **Gates de conta divergentes nos ficheiros privados:** documentação, storage e PDF passaram a usar política comum de conta ativa, alteração de password e prazo 2FA. Os mesmos gates foram integrados também nas imagens de Operação e logos/figuras RDCD, antes dos bytes.
2. **Metadados fora do âmbito:** empresas e documentos históricos passam a respeitar projeto/empresa atribuídos; projeto nulo não é usado para escapar ao scope. PM aplica também as permissões documentais.
3. **PDF de fichas por medida:** exige módulo ficha, papel autorizado, projeto ativo e empresa própria para EE/RAP. Inclui cache privada/no-store e mensagens de erro genéricas.
4. **MIME declarado não suficiente:** imagens são descodificadas integralmente com limites; extensões/MIME incoerentes, truncados, conteúdo ativo, documentos ZIP inválidos e referências externas perigosas são recusados. PDF e DOCX usam inspeção limitada/fail-closed; isto não é antivírus/CDR universal.
5. **CSRF insuficiente:** mutations HTTP tRPC, incluindo públicas, exigem Origin/Referer autorizado. Corporate só admite APP_BASE_URL, sem confiar no Host recebido ou na mera existência de um Bearer. Chamada interna createCaller continua um contrato interno, não uma isenção HTTP externa.
6. **X-Forwarded-For bruto:** rate limiting usa req.ip já validado pelo Express. O IT tem de garantir que só o proxy alcança os Apps e que os Workers sobrescrevem os headers de origem; o teste local não valida a cadeia HAProxy/PROXY protocol.
7. **Segredo SMTP no frontend:** get/getAll filtram segredos para todos os perfis, incluindo Admin. A password administrativa fica vazia e não sobrescreve o segredo quando não há novo valor.
8. **Resumos repetidos/erros crús no scheduler:** claims persistentes por período evitam duas tentativas automáticas do mesmo resumo; erros/client responses não expõem detalhes internos. Retornos false do SMTP não contam como email enviado. Resultado ambíguo não liberta automaticamente claims: exige revisão operacional, não promessa exactly-once.
9. **Arranque/shutdown:** produção mantém a porta configurada em vez de saltar silenciosamente para outra. Falhas de arranque terminam com código não zero. SIGTERM/SIGINT drenam HTTP, fecham o pool/dispatcher e têm deadline de30s; recursos indisponíveis não podem prender indefinidamente o processo.
10. **Password temporária administrativa:** usa aleatoriedade criptográfica, mantendo alteração obrigatória e invalidação de sessões anteriores.

## Entregáveis e higiene

O ZIP é organizado pelas pastas00–08: orientação, fonte canónica completa, infra Fase1, baseline fresh start, BMS Fase2, documentação funcional, governança/provas, release offline e assets deliberadamente públicos. Não inclui .git, .env, dumps/dados Dev, uploads privados, logs operacionais reais ou QA antigo com pessoas. Não executar workflows GitHub de deploy/triagem nesta Fase1. Checksums dos assets, baseline, tar e pacote permitem conferir integridade; não substituem canal de entrega autenticado.

O build isolado gera o inventário de node_modules de produção/binários nativos. O round-trip extrai o tar com o verificador seguro e arranca o bundle apenas com dependências de produção, depois de apagar o source/store/runtime originais. Procura imports de Vite/plugins e testa live200, SPA/deep-link200, API404JSON e readiness503 esperada semDB. O estado final só é aprovado após essa execução, não por análise estática.

## Aceitação real antes do go-live

| Drill no IT | Condição mínima de aceite |
|---|---|
| Galera/VIP | Falhar o nó ativo numa janela controlada; confirmar quorum/replicação, tempo de recovery, falha previsível do pedido em curso, novas leituras/mutations sem duplicação e ready recuperado. |
| NFS dois Apps | Importar um asset público aprovado, verificar leitura em ambos; retirar montagem num nó e confirmar recusa sem escrita local; recuperar export e verificar hashes/permissões. |
| Valkey/WAF | Derrubar e recuperar Valkey; validar login/fallback e partilha recuperada, quotas dos dois Apps/Workers e proteção independente quando o Manager cai. |
| Rollout/rollback | Drenar um nó, instalar tar+SHA, validar localmente e devolver ao pool; só depois o outro. Provocar release não saudável em staging e confirmar recuperação da anterior. |
| Headers/firewall | Confirmar CSP/HSTS/ACC embedding, sem X-Frame-Options conflitante; preservar 4xx/5xx API JSON e impedir acesso direto aos Apps/scheduler público; testar spoof XFF/Host real. |
| Postfix/integrações | Verificar CA/STARTTLS/autorizações e email de teste previamente acordado; depois Graph/SharePoint/APS/Azure com identidades reais e scope mínimo. |
| Restauro | Num ambiente isolado, restaurar snapshot DB+NFS consistente, verificar owners/RBAC e documentos, registar RPO/RTO. Não restaurar por cima de produção como drill. |

Alterações destrutivas, submissões reais ou envios a pessoas não foram usados para simular sucesso. Os testes corporativos exigem janela e autorização do IT.
