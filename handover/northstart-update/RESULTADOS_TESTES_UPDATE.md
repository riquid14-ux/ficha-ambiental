# NorthStart — resultados do UPDATE 2026-12-16 · R2

A R2 revê o Page Studio: área de trabalho em ecrã inteiro, textos existentes PT/EN, preview privado e navegação operacional. O backend permanece inalterado. O pacote `NORTH_START_UPDATE_IT_20261216_R2.zip` destina-se à instalação existente, sem reinstalação. Usa o atualizador aditivo existente e preserva utilizador, password, TOTP/2FA, configuração e ficheiros/media. A entrega não confirma instalação em produção.

## Resultados executados na R2

As evidências referidas nesta secção ficam em `04-evidencias/revisao-R2/` no pacote. `INVENTARIO.json` e `FICHEIROS.sha256` mantêm-se na raiz de `04-evidencias/`.

| Verificação | Resultado | Evidência |
| --- | --- | --- |
| Frontend, consolidado por ficheiro e nome de teste | **82 aprovados, 0 falhados, 0 ignorados**, em seis ficheiros | `studio-usability-frontend-final.json` |
| Browser Chromium, tarefas automatizadas | **15 aprovadas, 0 falhadas**, sem erros JavaScript | `studio-usability-browser.json` e capturas `studio-usability-*.png` |
| Runtime compilado R2 em produção isolada | **5 verificações aprovadas, 0 falhadas**, sem erros JavaScript ou escritas | `runtime-studio-usability-smoke.json` e `.log` |
| TypeScript | `pnpm check` aprovado | `typecheck-studio-usability-final.log` |
| Localização | Auditoria estrita aprovada; 1735 literais extraídos e 3920 mapeados | `build-studio-usability-final.log` |
| Build de produção | `pnpm build` aprovado, com os avisos existentes de tamanho/importação | `build-studio-usability-final.log` |

Os 82 testes frontend não são somados aos 1011 aprovados da entrega anterior: há sobreposição e não foi calculado um novo total global. A consolidação R2 usa o último resultado por ficheiro e nome completo do teste, sem somar execuções repetidas. Os seis ficheiros cobrem a fronteira de idioma, o workspace, a navegação operacional, a descoberta e edição de textos e o conteúdo editorial.

As 15 tarefas de browser são testes automatizados de fluxos. Não são um estudo de usabilidade com utilizadores, um benchmark de carga ou uma medição de disponibilidade.

## Evidência anterior preservada, não reexecutada na R2

Os ficheiros desta tabela ficam em `04-evidencias/revisao-anterior/`. O novo smoke do runtime R2 está identificado separadamente acima.

| Verificação anterior | Resultado preservado | Evidência |
| --- | --- | --- |
| Vitest, casos únicos | 1011 aprovados, 0 falhados, 1 ignorado, em 49 ficheiros | `RESUMO_FINAL.json` |
| tRPC + MariaDB real da aplicação | 75 aprovados, já incluídos nos 1011 | `integration-final.json` (44), `studio-sql.json` (25), `ghg-sql.json` (6) |
| Atualizador aditivo, SQL real | 13/13 aprovados | `update-final.log` |
| Deploy/rollback offline x64 | 37/37 verificações aprovadas | `offline-x64.log` |
| Browser Chromium | 20 verificações aprovadas, sem erros JavaScript | `browser-studio.json` e capturas anteriores |
| Runtime compilado em produção isolada | 5 verificações aprovadas: saúde, manifesto, sessão GHG e séries dos gráficos | `runtime-smoke.json` |

Estas baterias foram preservadas sem reexecução desnecessária. Os resultados anteriores já deduplicavam execuções sobrepostas por ficheiro e nome completo do teste. O caso ignorado era o wrapper Vitest do drill offline, executado separadamente com sucesso. As secções seguintes identificam a cobertura anterior de backend, SQL, GHG e recuperação, distinguindo-a da validação R2 do Studio.

## Coerência de projetos, módulos e acesso

O catálogo de módulos e a política de navegação são partilhados. Uma lista explícita, mesmo vazia, não ativa módulos omitidos. Configuração inválida fecha o acesso. SIN01 é operacional por defeito; SIN02–SIN07 são de construção. Operação não herda Fichas, Forecast ou LEED de construção.

Os testes SQL criaram e consultaram SIN01–SIN07 e projetos de generalização — ACP, LMAT1, LMAT2, NEST, SUB400 e CUSTOM — no laboratório. Verificaram a presença nas listagens autorizadas e a concordância de cartões/navegação com os módulos. Desativar e reativar LEED foi exercitado em todos os projetos de construção desse conjunto, juntamente com a recusa das APIs de Standards e Forecast quando desligados.

A bateria confirma atribuição pessoal e ACL para PM, âmbito da empresa e regras EEP. Admin e Dono de Obra conservam visão global. A criação de projetos e gestão de pessoas/associações são exclusivas de Admin. Um projeto novo não concede acesso automático aos restantes papéis. A mudança/revogação de contexto deixa de montar páginas proibidas e limpa o contexto de seleção anterior.

## Atualizador sobre a base com um utilizador

Cada cenário SQL começou numa base descartável. O cenário inicial com um utilizador sentinela e sem projetos preparou sete projetos, doze âmbitos de catálogos, 168 secções e 1902 medidas. A segunda aplicação inseriu zero registos. O utilizador e os seus campos sentinela foram preservados.

Foram exercitados modo SELECT, esquema incompatível, falha durante aplicação/rollback, projetos existentes, módulos editados, catálogos completos e catálogos parciais/divergentes. O atualizador só pode inserir em `projects`, `sections` e `measures`. Não tem operações de alteração de contas, 2FA ou associações. Catálogos parciais ficam intactos e são assinalados para revisão.

A instalação do IT não foi ligada a este laboratório. A preservação da conta real depende de o IT executar o atualizador contra a base correta, conforme a pré-validação e o backup do guia.

## Page Studio R2: página real, textos e abas

Os 82 testes frontend abrangem o `PageStudioFrame` em ecrã inteiro, com editor lateral e a mesma instância da página montada uma única vez. Exercitam preview automático privado, PT/EN local sem alterar a preferência, conflitos de revisão e limpeza ao mudar página, projeto, utilizador, papel ou sessão. Fechar ou Escape termina o preview e preserva o rascunho apenas no mesmo contexto em memória. Descartar alterações editoriais exige confirmação e não descarta a navegação.

Os testes de textos cobrem descoberta dos textos estáticos traduzíveis usados na página, pesquisa PT/EN, campos preenchidos, edição e **Repor original**. Não é necessário introduzir chaves técnicas. A seleção e pesquisa não gravam substituições. Dados de utilizadores não entram no catálogo. Mantêm-se limites, validação e renderização como texto, sem execução de HTML.

Os testes de abas verificam títulos antes do endereço, geração automática a partir do título PT e ajuste manual antes da primeira gravação. O endereço torna-se imutável após persistir. Incluem novas abas inativas, uma única ação **Guardar navegação**, ordem, visibilidade, conflitos, rascunhos entre separadores e abertura da página guardada. A gravação de navegação é distinta da gravação editorial.

### 15 tarefas automatizadas em browser

| Tarefa | Resultado |
| --- | --- |
| Abrir o workspace sem página vazia, duplicação ou remontagem da página real | Aprovada |
| Pesquisar texto existente e obter os campos PT/EN atuais sem chaves técnicas | Aprovada |
| Editar título existente e vê-lo imediatamente na página, antes de guardar | Aprovada |
| Pré-visualizar EN sem mudar a preferência nem publicar | Aprovada |
| Fechar, terminar o preview e reabrir com o rascunho no mesmo contexto | Aprovada |
| Guardar título por API real e confirmar persistência sem alterar eventos | Aprovada |
| Adicionar bloco, abri-lo automaticamente e mostrá-lo abaixo da página | Aprovada |
| Abrir o formulário nativo de eventos através de Dados e gráficos | Aprovada |
| Criar evento pelo fluxo nativo e vê-lo na página usada pelo editor | Aprovada |
| Repor texto original preservando o evento e os restantes blocos | Aprovada |
| Alternar editor/página a 390 px, sem campos cortados, sobreposição ou overflow horizontal da janela | Aprovada |
| Confirmar tema escuro real e superfícies coerentes do editor e página | Aprovada |
| Abrir a administração GHG existente, com inventário e fatores, sem fonte paralela | Aprovada |
| Criar aba pelo título, com endereço automático, inativa e um Guardar navegação | Aprovada |
| Consultar GHG como OP autorizado, sem editor nem administração | Aprovada |

O relatório final regista zero falhas e `pageErrors: []`. As capturas desktop, mobile e escura foram revistas visualmente. O tema escuro foi confirmado num contexto novo com `html.dark`. O contraste medido foi **11,6:1 apenas para o texto principal do editor**, branco sobre `rgb(16, 63, 65)`. Esta medição não é uma avaliação WCAG integral.

O workspace usa os tokens de tema da aplicação. Em mobile, alterna entre editor e página sem duplicar a instância. **Dados e gráficos** encaminha para ferramentas nativas, atualmente no Calendário, GHG e Operação. Abrir uma ferramenta termina o preview; ações que navegam exigem guardar previamente o rascunho. Gráficos e fórmulas core não foram reescritos. Blocos manuais continuam disponíveis como complemento, sem substituir dados do módulo.

Os 25 testes SQL anteriores do Studio mantêm a cobertura de escrita/leitura PT/EN, onze papéis não Admin sem escrita, âmbito/ACL e revogação de módulo. Incluem abas desativadas, revisões antigas, concorrência, conteúdo inválido e rollback da auditoria. Não foram reexecutados na R2; o backend permanece inalterado.

## GHG e workbook recebido

Na validação anterior, os 19 testes focados abrangeram cálculos, lacunas, datas/pesos corrigidos e-GAR, deduplicação, fonte única de resíduos, validação de ficheiro, permissões e importação. A verificação do workbook privado foi executada com a variável opt-in; não foi ignorada nessa execução.

O parser leu o inventário real: 21 meses de energia, 237 guias e-GAR únicas e 22 meses FINOPS de resíduos. O browser confirmou preview, bloqueio antes da confirmação, importação explícita, persistência e gráficos. Um OP atribuído leu sem administrar. Um EE que abriu a rota direta foi redirecionado sem montar GHG nem iniciar `ghg.workspace`.

| Período / fonte FINOPS | Scope 1, kgCO₂e | Scope 2, kgCO₂e | Scope 3.5, kgCO₂e | Total parcial, kgCO₂e |
| --- | ---: | ---: | ---: | ---: |
| 2025 | 1338,75 | 458791,344 | 14533,539976 | 474663,633976 |
| 2026, janeiro–setembro | 1388,34 | 1579826,094 | 16179,8276602 | 1597394,2616602 |
| 2026, todos os dados disponíveis | 1388,34 | 1579826,094 | 18480,7114542 | 1599695,1454542 |

Em 2026 há resíduos FINOPS de outubro, mas não energia de outubro–dezembro. Os totais acima têm essa cobertura explícita. A alternativa e-GAR dá 7332,978949 kgCO₂e em janeiro–setembro e 8316,250693 kgCO₂e em todos os dados de 2026; não é adicionada a FINOPS.

Os fatores aprovados HVO, gasóleo e eletricidade foram preservados. O fator de eliminação continua aproximado e pendente de confirmação. O total é parcial e não certificado. Não foram executados scripts do ZIP original nem criada ligação Microsoft 365.

Os seis testes SQL GHG comprovam permissões, módulo desligado, conflito de revisão, primeira gravação concorrente e rollback de inserção/atualização quando uma trigger provoca falha na auditoria. A trigger e os fixtures foram removidos. Dados, versão e auditoria são confirmados na mesma transação.

## Correções anteriores preservadas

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

O drill offline anterior correu com Node.js 22 x64 genuíno sob QEMU, separado do host ARM. Exercitou as ferramentas de release/rollback e os seus cenários de sucesso/falha. Não foi um teste de carga nem uma paragem real da infraestrutura corporativa. O build R2 mantém avisos existentes de chunks grandes e importações simultaneamente estáticas/dinâmicas de `docx` e `exceljs`; a otimização de carregamento permanece trabalho de desempenho.

No smoke anterior, o `dist/index.js` arrancou com `NODE_ENV=production` noutra porta de laboratório, sem segredos externos. Os endpoints live/ready e o manifesto devolveram HTTP 200. Uma sessão de laboratório abriu o inventário persistido e os gráficos com três séries de linhas e barras. Os gráficos GHG mantêm a apresentação sem animação progressiva, evitando estados visuais intermédios nas capturas e na leitura operacional.

O smoke R2 arrancou o `dist/index.js` final com `NODE_ENV=production`, na porta 3002 e com base exclusiva de laboratório. As cinco verificações passaram: live/ready e manifesto HTTP 200, workspace sobre uma única instância da página e textos reais preenchidos com tema escuro ativo. Foi apenas de leitura, sem credenciais externas nem erros JavaScript. O processo de teste foi encerrado automaticamente.

Em falha após o update, o IT deve manter a manutenção, consultar os logs, repor o `dist` anterior e verificar saúde e login. Rollback de código não reverte inserções aditivas. Se for necessário reverter dados, usar o backup validado e considerar a informação criada entretanto. Não apagar registos por intervalos de IDs.

A criação de projeto e a cópia do catálogo não constituem uma operação integralmente atómica em todos os caminhos históricos. Uma falha parcial pode exigir revisão pelo Admin/IT. A transação do atualizador e as gravações do Studio/GHG têm testes próprios; isso não garante recuperação de qualquer falha possível.

Ficam para aceitação no ambiente do IT: balanceamento, Galera, Valkey, email real, autenticação corporativa, object storage, fotografias e ficheiros privados existentes, backups/restauro e conectores externos. O laboratório foi arrancado sem segredos externos; as capturas não demonstram disponibilidade do storage corporativo.

A validação R2 usou a base isolada e descartável `northstart_studio_test`. Não houve escritas na base gerida ou do IT, nem alterações às contas existentes. As gravações de teste ficaram no laboratório. A instalação continua a exigir pré-validação, backup e aceitação pelo IT conforme o guia.
