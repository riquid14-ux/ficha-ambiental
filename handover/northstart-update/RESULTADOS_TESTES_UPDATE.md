# NorthStart — resultados da atualização de 16/12/2026

A atualização corrige a divergência entre módulos configurados, cartões, navegação, rotas e autorização backend. Acrescenta GHG à Operação e edição editorial exclusiva de Admin. O pacote destina-se à instalação existente: não recria a base nem substitui a conta do Ricardo.

## Resultado consolidado

| Verificação | Resultado | Evidência no ZIP |
| --- | --- | --- |
| Vitest, casos únicos | **1011 aprovados, 0 falhados, 1 ignorado**, em 49 ficheiros | `04-evidencias/RESUMO_FINAL.json` |
| tRPC + MariaDB real da aplicação | **75 aprovados**, já incluídos nos 1011 | `integration-final.json` (44), `studio-sql.json` (25), `ghg-sql.json` (6) |
| Atualizador aditivo, SQL real | **13/13 aprovados**, contagem separada | `update-final.log` |
| Deploy/rollback offline x64 | **37/37 verificações aprovadas**, contagem separada | `offline-x64.log` |
| Browser Chromium | **20 verificações aprovadas, zero erros JavaScript** | `browser-studio.json` e capturas |
| Runtime compilado em modo produção isolado | **5 verificações aprovadas**: saúde, manifesto, sessão GHG e séries dos gráficos | `runtime-smoke.json` |
| TypeScript | `pnpm check` aprovado | `typecheck-final.log` |
| Localização | Auditoria estrita aprovada; 1734 literais extraídos e 3919 mapeados | `build-final.log` |
| Build de produção | Aprovado, com avisos de tamanho/importação | `build-final.log` |

Os resultados sobrepostos foram deduplicados por **ficheiro + nome completo do teste**. Os 223 testes de regressão do Studio e os 381 do último grupo de segurança não são somados integralmente à bateria anterior. Testes não selecionados com `-t` não substituem aprovações anteriores. O caso ignorado é o wrapper Vitest do drill offline; o drill foi executado separadamente com sucesso.

Os casos incluem parametrizações negativas de papéis, projetos, módulos e aliases. A contagem mede cenários executados; não mede disponibilidade, volume de tráfego ou posição da aplicação face a outras plataformas.

## Coerência de projetos, módulos e acesso

O catálogo de módulos e a política de navegação são partilhados. Uma lista explícita, mesmo vazia, não ativa módulos omitidos. Configuração inválida fecha o acesso. SIN01 é operacional por defeito; SIN02–SIN07 são de construção. Operação não herda Fichas, Forecast ou LEED de construção.

Os testes SQL criaram e consultaram SIN01–SIN07 e projetos de generalização — ACP, LMAT1, LMAT2, NEST, SUB400 e CUSTOM — no laboratório. Verificaram a presença nas listagens autorizadas e a concordância de cartões/navegação com os módulos. Desativar e reativar LEED foi exercitado em todos os projetos de construção desse conjunto, juntamente com a recusa das APIs de Standards e Forecast quando desligados.

A bateria confirma atribuição pessoal e ACL para PM, âmbito da empresa e regras EEP. Admin e Dono de Obra conservam visão global. A criação de projetos e gestão de pessoas/associações são exclusivas de Admin. Um projeto novo não concede acesso automático aos restantes papéis. A mudança/revogação de contexto deixa de montar páginas proibidas e limpa o contexto de seleção anterior.

## Atualizador sobre a base com um utilizador

Cada cenário SQL começou numa base descartável. O cenário inicial com um utilizador sentinela e sem projetos preparou sete projetos, doze âmbitos de catálogos, 168 secções e 1902 medidas. A segunda aplicação inseriu zero registos. O utilizador e os seus campos sentinela foram preservados.

Foram exercitados modo SELECT, esquema incompatível, falha durante aplicação/rollback, projetos existentes, módulos editados, catálogos completos e catálogos parciais/divergentes. O atualizador só pode inserir em `projects`, `sections` e `measures`. Não tem operações de alteração de contas, 2FA ou associações. Catálogos parciais ficam intactos e são assinalados para revisão.

A instalação do IT não foi ligada a este laboratório. A preservação da conta real depende de o IT executar o atualizador contra a base correta, conforme a pré-validação e o backup do guia.

## Roldanas, conteúdos e abas operacionais

Os 25 testes SQL do Studio incluem escrita/leitura PT/EN, onze papéis não Admin sem escrita, âmbito e ACL, revogação de módulo, abas desativadas, revisões antigas, primeiras gravações concorrentes, conteúdo inválido e rollback quando falha a auditoria.

Os 30 testes frontend incluem o editor real, conflitos com rascunho preservado, mudança de contexto, preview privado e o provider montado acima da página. Confirmam que um componente que chama `useLanguage()` antes de devolver `AppLayout` recebe a tradução guardada e a pré-visualização.

Em browser foram guardados título, introdução, indicador e tradução do título core. Persistiram após recarregar. O editor foi aberto a 390 px. Um OP autorizado consultou os conteúdos sem roldana. Uma aba operacional foi criada, apareceu na lateral, recebeu conteúdo e foi consultada por OP. A desativação fechou a consulta para OP sem eliminar o conteúdo acessível ao Admin.

O editor acrescenta conteúdo manual. Não substitui arbitrariamente todos os gráficos existentes, não muda RBAC, não executa código e não cria conectores. As traduções usam chaves exatas `t(key)`; texto hardcoded ou inserido como dado não se torna editável automaticamente.

## GHG e workbook recebido

Os 19 testes focados abrangem cálculos, lacunas, datas/pesos corrigidos e-GAR, deduplicação, fonte única de resíduos, validação de ficheiro, permissões e importação. A verificação do workbook privado foi executada com a variável opt-in; não foi ignorada nesta entrega.

O parser leu o inventário real: 21 meses de energia, 237 guias e-GAR únicas e 22 meses FINOPS de resíduos. O browser confirmou preview, bloqueio antes da confirmação, importação explícita, persistência e gráficos. Um OP atribuído leu sem administrar. Um EE que abriu a rota direta foi redirecionado sem montar GHG nem iniciar `ghg.workspace`.

| Período / fonte FINOPS | Scope 1, kgCO₂e | Scope 2, kgCO₂e | Scope 3.5, kgCO₂e | Total parcial, kgCO₂e |
| --- | ---: | ---: | ---: | ---: |
| 2025 | 1338,75 | 458791,344 | 14533,539976 | 474663,633976 |
| 2026, janeiro–setembro | 1388,34 | 1579826,094 | 16179,8276602 | 1597394,2616602 |
| 2026, todos os dados disponíveis | 1388,34 | 1579826,094 | 18480,7114542 | 1599695,1454542 |

Em 2026 há resíduos FINOPS de outubro, mas não energia de outubro–dezembro. Os totais acima têm essa cobertura explícita. A alternativa e-GAR dá 7332,978949 kgCO₂e em janeiro–setembro e 8316,250693 kgCO₂e em todos os dados de 2026; não é adicionada a FINOPS.

Os fatores aprovados HVO, gasóleo e eletricidade foram preservados. O fator de eliminação continua aproximado e pendente de confirmação. O total é parcial e não certificado. Não foram executados scripts do ZIP original nem criada ligação Microsoft 365.

Os seis testes SQL GHG comprovam permissões, módulo desligado, conflito de revisão, primeira gravação concorrente e rollback de inserção/atualização quando uma trigger provoca falha na auditoria. A trigger e os fixtures foram removidos. Dados, versão e auditoria são confirmados na mesma transação.

## Falhas encontradas e corrigidas nesta validação

| Falha reproduzida | Correção | Revalidação |
| --- | --- | --- |
| Aliases Unicode equivalentes na collation SQL contornavam os namespaces Studio/GHG | Identificadores ASCII sem controlos antes de SQL; mesma política na enumeração | Política e callers tRPC reais com DB externa substituída por stub |
| Maiúsculas contornavam o prefixo de recomendações Standards | Comparação case-insensitive e validação comum | Callers get/update/delete e getAll |
| Variantes maiúsculas de configurações administrativas e eliminação por não Admin | Classificação case-insensitive e guard também no delete | Quatro regressões adicionais de eliminação |
| Auditoria GHG fora da transação podia falhar após gravar dados | Auditoria na mesma transação | Falha injetada por trigger reverte inserção e atualização |
| Primeiras gravações GHG concorrentes podiam devolver erro de deadlock | Placeholder `INSERT IGNORE` e bloqueio de row antes do CAS | Um vencedor; outra operação recebe `CONFLICT` |
| Traduções do frame não chegavam aos hooks da própria página | Provider acima do router e preview partilhado | Testes renderizados e título core real em browser |

As primeiras tentativas de browser falharam por seletores do teste: os labels incluíam texto de ajuda e a aplicação redirecionava em vez de mostrar a mensagem esperada. Foram corrigidos os seletores e validada a continuação focada. A evidência final distingue os passos executados; essas tentativas não contam como aprovações.

## Resiliência, recuperação e limites operacionais

O drill offline correu com Node.js 22 x64 genuíno sob QEMU, separado do host ARM. Exercitou as ferramentas de release/rollback e os seus cenários de sucesso/falha. Não foi um teste de carga nem uma paragem real da infraestrutura corporativa. O build final mantém avisos de chunks grandes e importações simultaneamente estáticas/dinâmicas de `docx` e `exceljs`; a otimização de carregamento permanece trabalho de desempenho.

O `dist/index.js` final arrancou com `NODE_ENV=production` noutra porta de laboratório, sem segredos externos. Os endpoints live/ready e o manifesto devolveram HTTP 200. Uma sessão de laboratório abriu o inventário persistido e os gráficos com três séries de linhas e barras. Os novos gráficos GHG são apresentados sem animação progressiva, evitando estados visuais intermédios nas capturas e na leitura operacional.

Em falha após o update, o IT deve manter a manutenção, consultar os logs, repor o `dist` anterior e verificar saúde e login. Rollback de código não reverte inserções aditivas. Se for necessário reverter dados, usar o backup validado e considerar a informação criada entretanto. Não apagar registos por intervalos de IDs.

A criação de projeto e a cópia do catálogo não constituem uma operação integralmente atómica em todos os caminhos históricos. Uma falha parcial pode exigir revisão pelo Admin/IT. A transação do atualizador e as gravações do Studio/GHG têm testes próprios; isso não garante recuperação de qualquer falha possível.

Ficam para aceitação no ambiente do IT: balanceamento, Galera, Valkey, email real, autenticação corporativa, object storage, fotografias e ficheiros privados existentes, backups/restauro e conectores externos. O laboratório foi arrancado sem segredos externos; as capturas não demonstram disponibilidade do storage corporativo. Não houve escrita na base gerida nem na instalação do IT.
