# NorthStart — atualização da instalação existente

**UPDATE 2026-12-16 · revisão R2. Destinatário: equipa de IT.**

O pacote `NORTH_START_UPDATE_IT_20261216_R2.zip` destina-se a atualizar a instalação existente. Não reinstala a infraestrutura, não cria outra base de dados e não substitui a conta do Ricardo. Preserva utilizador, password, TOTP/2FA, configuração e ficheiros/media existentes. O código e a preparação aditiva dos projetos são duas operações distintas, executadas explicitamente pelo IT. A entrega não constitui confirmação de instalação em produção.

## 1. O que contém o ZIP

| Pasta | Utilização |
| --- | --- |
| `00-documentacao/` | Este guia, resultados dos testes e identificação da versão. |
| `01-runtime/` | `dist/` compilado: frontend e servidor. Para atualizar a instalação existente. |
| `02-codigo-fonte/` | Código da aplicação, configuração de build, dependências declaradas e testes. Sem credenciais, dumps ou `node_modules`. |
| `03-atualizacao-dados/` | Atualizador e as duas fontes JSON, mantendo a estrutura relativa `handover/`. |
| `04-evidencias/` | Resultados/capturas R2 em `revisao-R2/`, evidências anteriores em `revisao-anterior/`; `INVENTARIO.json` e `FICHEIROS.sha256` na raiz desta pasta. |

O runtime usa as dependências externas da instalação. `package.json` e `pnpm-lock.yaml` não mudaram face à versão de referência `f30cd5c95ab1`. Se a instalação do IT for anterior, comparar os dois ficheiros antes de avançar. Se diferirem, preparar uma release de código com as dependências desse lockfile no processo de build do IT. Não copiar dependências ARM do laboratório para os servidores x64.

As fotografias e os ficheiros privados continuam no storage existente. Este update não importa contas, dados pessoais, evidências de demonstração ou um dump da base de desenvolvimento.

## 2. Condições antes de executar

Confirmar Node.js 22, a instalação atual funcional, as dependências da aplicação e acesso ao seu ficheiro de ambiente. Validar o SHA-256 externo do ZIP e a integridade com `unzip -t`. Depois de extrair, validar também `04-evidencias/FICHEIROS.sha256` a partir da raiz extraída.

Os caminhos seguintes são exemplos. Substituir pelos que o IT já utiliza:

```bash
export CURRENT=/opt/pga/current
export APP_ENV_FILE=/etc/pga/app.env
export APP_NAME=pga
export UPDATE=/caminho/NORTH_START_UPDATE_IT_20261216_R2
export BACKUP=/caminho-seguro/northstart-antes-update-20261216-r2
node --version
```

Confirmar que `CURRENT` aponta para a aplicação correta e que o ambiente aponta para a base instalada, aquela que contém o utilizador do Ricardo. Não imprimir o conteúdo do ficheiro de ambiente nem colocar a password da base na linha de comandos. Manter as permissões restritas já aplicadas pelo IT.

Este update não introduz migrações de esquema. A base deve já ter o esquema da aplicação instalada, incluindo `projects`, `sections`, `measures`, `project_users`, `project_companies` e os restantes módulos. O atualizador valida as três tabelas onde pode inserir. Uma base sem tabelas é incompatível com um update: interromper e rever a instalação com o IT, sem importar uma baseline por tentativa.

**Não executar `db:push`, baseline SQL, fresh start, bootstrap de contas ou seed de demonstração. Não apagar tabelas nem recriar utilizadores.**

## 3. Pré-validação só de leitura

Executar a partir da instalação para resolver `mysql2` nas dependências já existentes. A cópia abaixo adiciona apenas ferramentas e JSON, não altera a aplicação em execução:

```bash
cd "$CURRENT"
mkdir -p handover/northstart-update handover/northstart-bootstrap handover/database-fresh-start
cp "$UPDATE/03-atualizacao-dados/handover/northstart-update/"*.mjs handover/northstart-update/
cp "$UPDATE/03-atualizacao-dados/handover/northstart-bootstrap/northstart-bootstrap-manifest.json" handover/northstart-bootstrap/
cp "$UPDATE/03-atualizacao-dados/handover/database-fresh-start/catalogue-template-SIN02.json" handover/database-fresh-start/

env -u DATABASE_URL node --env-file="$APP_ENV_FILE" \
  handover/northstart-update/update-data.mjs > /caminho-seguro/northstart-preflight.json
```

Sem `--apply`, a ferramenta só executa consultas `SELECT`. Rever `podeAplicar`, `planeado`, `projetos`, `catalogos`, `conflitos` e `avisos` no relatório. O código de saída é 0 quando pode aplicar, 2 para incompatibilidade detetada e 1 para erro de execução/argumentos. Um conflito de catálogo não bloqueante é preservado e exige revisão manual; código 0 não o declara resolvido.

Com esquema válido, apenas o utilizador existente e sem projetos, a primeira aplicação prepara SIN01–SIN07. Os seis projetos de construção recebem os catálogos separados `weekly` e `dcape`. O SIN01 não recebe esses catálogos de obra. Não são criados outros projetos como ACP, NEST ou SUB400: estes foram nomes usados nos testes de generalização; criar os projetos adicionais pretendidos na Administração.

Se um projeto já existe, mantém nome, módulos, estado e configurações. Se um âmbito tem qualquer catálogo parcial ou editado, fica intacto. A ferramenta não tenta adivinhar ou substituir as alterações do IT.

## 4. Backup e janela de manutenção

Guardar o código/runtime em uso, o ficheiro de ambiente, a configuração PM2 e um backup consistente da base. Usar o procedimento de backup já aprovado pelo IT, incluindo validação da cópia e capacidade de restauro. Não guardar estas cópias dentro do diretório público nem no ZIP de entrega.

Registar antes da alteração: versão em uso, quantidade de utilizadores/projetos/associações e identificação do utilizador existente, sem exportar hashes ou segredos. Confirmar que a conta do Ricardo tem o papel `admin` se pretende gerir a Administração; este update preserva o papel atual, não promove utilizadores silenciosamente.

Colocar o serviço em manutenção. Num ambiente PM2, por exemplo:

```bash
mkdir -p "$BACKUP"
cp -a "$CURRENT/dist" "$BACKUP/dist"
pm2 stop "$APP_NAME"
```

Adaptar o procedimento se existirem várias instâncias ou balanceamento. Não deixar código antigo e novo a responder simultaneamente durante a cópia.

## 5. Aplicar a preparação aditiva dos dados

```bash
cd "$CURRENT"
env -u DATABASE_URL node --env-file="$APP_ENV_FILE" \
  handover/northstart-update/update-data.mjs --apply \
  > /caminho-seguro/northstart-apply.json
```

Só continuar se o comando terminar com sucesso e o relatório apresentar `confirmado: true`. A aplicação volta a validar o esquema e executa os `INSERT` numa única transação SERIALIZABLE. Em erro, solicita rollback integral. Se houver erro ao confirmar rollback, interromper e verificar o estado da base antes de repetir.

Só são possíveis inserções em `projects`, `sections` e `measures`. A ferramenta não faz DDL, `UPDATE`, `DELETE`, `TRUNCATE`, criação de utilizadores, grants ou reposição de passwords. Preserva TOTP/2FA, sessões, associações e definições.

Repetir o comando sem `--apply` após o sucesso. Num cenário inicial vazio, `planeado` deve passar a zero. A segunda aplicação do mesmo conjunto não deve inserir mais registos. AUTO_INCREMENT pode avançar em transações revertidas; saltos de IDs não significam perda de dados.

## 6. Atualizar o runtime

O `dist` entregue foi compilado a partir do código desta entrega. O servidor mantém dependências externas, resolvidas no `node_modules` já instalado. Não há executáveis nativos novos neste ZIP.

```bash
cd "$CURRENT"
cp -a "$UPDATE/01-runtime/dist/." dist/
pm2 restart "$APP_NAME" --update-env
```

Manter `.env`, `/etc/pga/app.env`, certificados, proxy, armazenamento, PM2 e base de dados existentes. Não copiar ficheiros de configuração de exemplo por cima dos que o IT já definiu. Usar o procedimento normal do IT para carregar o ambiente no PM2; `--update-env` não lê sozinho um ficheiro arbitrário.

Se o IT compila em CI/CD, usar `02-codigo-fonte/`, o seu segredo de ambiente e o lockfile entregue. Os comandos de verificação são `pnpm install --frozen-lockfile`, `pnpm check` e `pnpm build`. São operações de código, não reinstalação da base. Não executar a suite de testes de escrita contra a base de produção.

## 7. Aceitação pelo IT

Verificar os endpoints de saúde conforme o runtime já instalado:

```bash
curl --fail --noproxy '*' http://127.0.0.1:3000/api/health/live
curl --fail --noproxy '*' http://127.0.0.1:3000/api/health/ready
```

Abrir uma sessão nova da conta existente. Confirmar SIN01 em Operação e SIN02–SIN07 em Construção. O Admin e o Dono de Obra mantêm visão global, mas só o Admin gere projetos e pessoas.

Em SIN04, desligar LEED, guardar e confirmar que desaparece do cartão e da lateral; abrir `/leed` diretamente deve ser bloqueado. Reativar e repetir. Fazer o mesmo para Standards e Forecast. Uma lista explícita não ativa módulos omitidos.

Criar um projeto de teste pela Administração e confirmar a presença no seletor e na visão global. Não dar acesso automático a PM, empresas ou outros cargos. Atribuir apenas as pessoas de teste autorizadas e confirmar a revogação. Desativar o projeto de teste quando terminar; preservar o histórico.

A conta do Ricardo deve continuar a autenticar-se com as mesmas credenciais e estado 2FA. Os novos utilizadores devem ser convidados/criados pelo Admin. Não reutilizar passwords históricas de demonstração.

## 8. Rollback

Se o novo código não ficar saudável, manter manutenção e repor o runtime anterior:

```bash
pm2 stop "$APP_NAME"
# Confirmar primeiro que BACKUP contém a cópia validada de dist.
mv "$CURRENT/dist" "$CURRENT/dist-update-a-investigar"
cp -a "$BACKUP/dist" "$CURRENT/dist"
pm2 restart "$APP_NAME" --update-env
```

Voltar a verificar saúde e login. As inserções de projetos/catálogos são aditivas e podem permanecer com o código anterior; rollback de código não é rollback de dados. Para reverter dados, usar apenas o backup validado e o plano de restauro do IT, considerando qualquer informação criada após a janela. Não eliminar projetos ou medidas por intervalo de IDs.

## 9. O que não é alterado

O update não concede acesso automaticamente a terceiros, não muda email de envio/SMTP, não remove 2FA, não recria utilizadores e não repõe a base de desenvolvimento. Mantém a separação entre fichas semanais GC, relatório mensal da fiscalização e DCAPE. Não cria leituras BMS, submissões, certificações ou evidências fictícias.

O resultado dos testes de laboratório está no relatório incluído. A validação de rede, autenticação corporativa, email, storage e backups da instalação do IT deve ser feita no seu ambiente, sem assumir que um teste local substitui essa aceitação.

## 10. GHG na Operação

O menu do projeto operacional inclui **GHG**, também acessível no cockpit de Operação. O módulo mantém o mesmo âmbito e autorização da Operação. Só o Admin importa ou altera configurações. Abrir GHG sem dados mostra o inventário por preencher; não são criadas emissões fictícias no deploy.

O inventário GHG fornecido por Ricardo está na pasta privada `03-atualizacao-dados/GHG/`, fora do runtime. O Admin deve abrir **SIN01 → GHG → Administrar**, selecionar `01_GHG_Inventario_StartCampus.xlsx`, rever a pré-visualização e confirmar a substituição. Ficheiros com «exemplo», «example» ou «demo» no nome são recusados pelo importador. Os originais não devem ser copiados para `dist/public` nem publicados no Git.

A roldana GHG permite escolher a fonte de resíduos e o método Scope 2, ajustar fatores de resíduos/location/market e registar referências e metadados. As fórmulas e os avisos de qualidade ficam visíveis no inventário. Manter explícito o fator de eliminação aproximado e as lacunas dos scopes. Os fatores FINOPS aprovados de HVO, gasóleo e eletricidade são constantes preservadas no código; alterá-los exige revisão técnica, não o editor genérico.

As referências a SharePoint/OneDrive identificam a origem; não representam uma conexão Microsoft 365 ativa. As credenciais, permissões Microsoft Graph, política de acesso e rotina de sincronização devem ser configuradas numa intervenção de IT própria. O update não instala Power Automate, tarefas agendadas ou scripts Windows do pacote recebido. Até existir uma conexão validada, a atualização de dados faz-se por importação explícita.

## 11. Page Studio em ecrã inteiro

Nas páginas autenticadas elegíveis, o Admin encontra **Editar página**. O `PageStudioFrame` abre uma área de trabalho em ecrã inteiro, com editor lateral e a mesma instância da página real. Não abre uma página vazia nem duplica os dados. Durante a edição, as ações da página ficam suspensas para evitar alterações acidentais.

Em **Textos existentes**, pesquisar o texto português ou inglês, selecioná-lo e editar os campos PT/EN já preenchidos. O catálogo é descoberto a partir dos textos estáticos traduzíveis usados na página; não exige conhecer chaves técnicas. **Repor original** remove a substituição desse texto nas duas línguas. Não altera dados de negócio, documentos ou evidências, nem disponibiliza todos os textos de qualquer origem.

A pré-visualização privada é automática na página real. Os botões PT/EN mudam apenas o idioma do preview, sem alterar a preferência de idioma. **Guardar alterações** publica o conteúdo editorial apenas para quem já tem acesso à página. Também é necessário guardar para publicar uma reposição do original.

**Fechar**, **Voltar à página** ou Escape terminam o preview e repõem a versão publicada, mas conservam o rascunho em memória no mesmo contexto. Reabrir permite continuar. O rascunho não é persistente entre recarregamentos e é limpo ao mudar página, projeto, utilizador ou papel, ou ao terminar sessão. Guardar antes de navegar. **Descartar alterações editoriais** exige confirmação e não descarta a navegação das abas.

**Adicionar conteúdo** permite acrescentar um cabeçalho, textos, indicadores, gráficos manuais e tabelas, com a respetiva fonte/referência. Estes blocos complementam a página; não substituem os dados ou gráficos do módulo.

**Dados e gráficos** abre as ferramentas nativas já disponibilizadas pela página. Nesta revisão, existem atalhos no Calendário, GHG e Operação, sujeitos às permissões existentes. O Calendário mantém os seus eventos; GHG usa a administração do inventário e fatores; Operação abre as definições de limites e fórmulas existentes. Abrir uma ferramenta termina o preview. Guardar o rascunho antes de uma ação que navegue para outra página. O Studio não reescreve gráficos ou fórmulas core, nem cria fontes paralelas ou integrações externas.

Em **Abas Operação**, preencher primeiro os títulos PT/EN. O endereço é gerado automaticamente a partir do título PT. Pode ser ajustado nas opções avançadas antes da primeira gravação; após um ajuste manual deixa de acompanhar o título. Depois de persistido, o endereço é imutável para manter a ligação ao conteúdo. Os títulos continuam editáveis.

As novas abas começam inativas. Há uma única ação **Guardar navegação**, que guarda títulos, ordem e visibilidade, separada de **Guardar alterações** do conteúdo editorial. Guardar a navegação, usar **Abrir página guardada**, preparar e guardar o conteúdo e só depois ativar a aba. Desativar preserva o conteúdo e impede a enumeração e consulta por URL/API aos restantes utilizadores. O Admin mantém acesso dentro do contexto autorizado.

O editor usa os tokens de tema da aplicação. Em mobile, alternar entre **Ver página com o rascunho** e **Editar**, sem criar outra instância da página. A aceitação deve incluir tema claro/escuro e os dois modos móveis.

O backend não muda na R2. Mantém a persistência em `app_settings`, revisão e auditoria em `audit_log`, sem migração. Uma gravação com revisão antiga é recusada e conserva o rascunho no contexto atual; recarregar a versão guardada exige uma ação explícita. Na navegação, **Recarregar lista** pede confirmação antes de substituir o rascunho. Conteúdo inválido continua a ser assinalado, sem substituição silenciosa.

Na aceitação do IT, usar uma página de laboratório autorizada. Confirmar edição e reposição PT/EN, preview privado, fechar/Escape e reabrir, gravação e persistência após recarregar. Testar uma ferramenta nativa e o fluxo de aba inativa → conteúdo → ativação. Confirmar ausência do editor numa sessão não Admin e bloqueio de GHG/abas quando Operação é desativada. Não introduzir dados de demonstração nas páginas definitivas.
