# NorthStart — Revisão as-built de materiais LEED

A revisão de materiais passa a ter um percurso único: identificar o produto real, definir o âmbito e os requisitos, anexar uma ficha técnica privada, comparar a evidência e registar a decisão humana. A área «Documentos e decisões» funciona como fila de revisão; «Edifício e materiais» mantém o modelo esquemático e abre os dossiês reais. A biblioteca não comprova produtos instalados.

## Utilização

No projeto SIN02–SIN07, escolha a certificação e a sua versão LEED. Em «Edifício e materiais», abra um material existente ou escolha «Novo material». Registe o modelo e fabricante reais, confirme a identidade e indique o sistema ou elemento. Para material instalado, complete a localização, data, referência corporativa da instalação e responsável. O ID guardado determina o dossiê onde o PDF ficará associado.

No «Caderno de requisitos as-built», transcreva cada exigência do projeto, cliente ou especificação aprovada. A fonte e a revisão são obrigatórias. Um requisito pode ser documental ou conter um mínimo, máximo ou valor exato, sempre com unidade e base de comparação. Estes requisitos não são automaticamente extraídos de um PDF as-built nem inventados pela IA. Os requisitos dos créditos LEED ligados são lidos separadamente da certificação atual.

Depois de guardar, anexe o PDF autorizado e inicie «Comparar evidência com requisitos». A matriz apresenta o exigido e a origem de um lado, e a citação da ficha do outro. Cada citação liga à página do PDF privado. As cores distinguem evidência de apoio, lacunas, conflitos e âmbito a confirmar; não representam aprovação. Os guias da biblioteca aparecem separados e não contam como requisitos comprovados.

O resumo conta requisitos, não PDFs, para evitar dupla contagem. A fila permite filtrar materiais por analisar, com lacunas/conflitos ou com decisão atual. Quando produto, revisão, requisitos ou versão mudam, as análises antigas ficam visíveis como histórico, mas deixam de ser elegíveis para fundamentar conformidade.

Na decisão humana, selecione explicitamente os documentos atuais, escreva a conclusão, cite a evidência e confirme a correspondência. O revisor autorizado pode contrariar uma lacuna ou conflito, mas deve justificar a decisão e identificar a evidência adicional. A IA nunca seleciona o estado humano. Um upload novo invalida o parecer vigente; a conclusão e as versões anteriores permanecem auditadas.

## Salvaguardas técnicas

A análise valida schema JSON, identificadores e requisitos literais. Uma citação deve existir na página indicada do texto extraído. Para valores numéricos, valor e unidade devem constar da mesma citação. A comparação é feita no servidor apenas com a unidade registada, sem conversões entre classes, módulos de carbono ou bases diferentes. Um número isolado não promove evidência com condições incertas a apoio documental. Dados zero e negativos são preservados quando declarados.

A identidade, metadados e requisitos atuais acompanham a análise num snapshot privado. O servidor repete as verificações dentro da transação de decisão e rejeita alterações concorrentes. Os eventos de análise, upload, edição e decisão preservam a origem e os snapshots anteriores. Falhas não eliminam o original nem o último resultado guardado. Não há novos PDFs públicos, tabelas ou migrações nesta alteração.

As permissões existentes por projeto e módulo mantêm-se. A análise e a decisão deste workspace continuam reservadas a Administração, DO e PM com acesso autorizado. EE e EEP mantêm os seus fluxos de reports, sem adquirirem permissão de aprovação de materiais.

## IA, privacidade e limites

O scan é leitura assistida de **PDF pesquisável**. Digitalizações sem camada de texto precisam de OCR no sistema de origem; a NorthStart não executa OCR nesta versão. Os limites continuam em 12 MB, 150 páginas e 60 000 caracteres de texto. O JSON final da análise, incluindo contexto, tem limite de 60 000 bytes; requisitos/documentos muito extensos podem precisar de ser divididos em excertos identificados.

A análise usa o modelo já configurado no servidor, confirmado no catálogo do projeto. Consome créditos do projeto e envia texto ao fornecedor de IA configurado. O IT deve aprovar o fornecedor, o tratamento de dados e a configuração corporativa antes de utilização em produção. O controlo de concorrência existente limita a três análises por processo e seis por utilizador em dez minutos; não é uma quota distribuída entre múltiplos servidores.

Uma ficha técnica não demonstra por si só a instalação e um resultado favorável não concede créditos ou certificação LEED. A revisão de compras, substituições e documentação por produto é coerente com a orientação USGBC consultada [1]. Os limiares de uma versão não são importados para outra.

## Validação realizada e pendente

Os testes focados cobrem o editor, ligação do PDF ao material, comparação por requisito, fontes/revisões, citações, unidades incompatíveis, dados ambíguos, versões antigas, confirmação humana, documentos alheios, RBAC, concorrência, rollback e preservação de histórico. Foram executados TypeScript, auditoria PT/EN e build. O build mantém os avisos anteriores sobre os bundles grandes; não foram adicionadas dependências pesadas.

O preview autenticado foi aberto em SIN02 com o perfil de administrador, confirmando a fila, o formulário, os cinco passos e o editor de requisitos. O projeto não tinha materiais nem fichas carregadas. **Ainda falta demonstrar upload → análise IA real → decisão → recarregamento/persistência no browser com uma ficha técnica real e autorizada**, e repetir a tentativa de aprovação num perfil de leitura. Os testes automatizados de backend usam LLM e base de dados simulados; não substituem essa demonstração. Não foi criado material fictício nem registada uma conformidade de teste no projeto.

A alteração não foi publicada no domínio oficial. O checkpoint serve para rever e restaurar a implementação, não como evidência de publicação.

## References

[1]: https://www.usgbc.org/node/2755924 "USGBC — Building product disclosure and optimization, environmental product declarations: product documentation and substitutions"

Resultado final em 6 de novembro de 2026: **163 testes aprovados em 11 ficheiros focados**; `pnpm check`, `pnpm audit:i18n`, `pnpm build` e `git diff --check` aprovados. PT e EN foram verificados no workbench autenticado; a fila foi inspecionada em tema escuro e o editor em tema claro. A captura automática móvel abriu o login, por usar uma sessão separada, pelo que não conta como validação móvel autenticada do LEED.
