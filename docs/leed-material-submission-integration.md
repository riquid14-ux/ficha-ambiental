# Submissão e verificação documental de materiais LEED

## Implementado

A entrada “Submeter ficha técnica / Verificar material” está visível no topo do `LeedMaterialWorkbench`, antes dos separadores Guia / Inventário. Permite selecionar uma área e um dossiê existente, ou abrir a criação de um único produto real. O percurso de submissão exige fabricante e produto/modelo; não semeia a biblioteca nem interpreta exemplos como inventário instalado.

A criação usa `trpc.leed.createMaterial`. O ID devolvido fica selecionado e o dossiê abre assim que `leed.workspace` contém o novo registo. Enquanto espera, a interface explica que o registo já foi guardado e oferece atualização, não uma repetição automática da criação. Guardas síncronas e estado de processamento evitam submissões repetidas por duplo clique.

O upload usa `trpc.leed.uploadMaterialDocument` e a verificação usa `trpc.leed.analyseMaterialDocument` com o ID do documento guardado, não com um URL enviado pelo utilizador. As respostas do servidor aparecem imediatamente no dossiê enquanto a atualização do workspace sincroniza os metadados persistidos. Não existe acesso direto ao storage, alteração de permissões ou nova API. A ligação do original usa exclusivamente `/api/storage/object/<fileKey>` e o caminho privado fica visível.

A matriz apresenta requisito, evidência com nome do PDF/página/citação exata guardada, parecer documental e lacunas. Estados: “Compatível documentalmente”, “Não corresponde”, “Evidência insuficiente”, “Fora do âmbito”. Mantém os rótulos antigos de IA em texto secundário. Distingue guias preparatórios de requisitos registados; análise de outra versão, citação em falta e identidade não demonstrada não produzem uma correspondência global positiva. Resultados anteriores preservados aparecem após falha, explicitamente identificados como anteriores.

A comparação de produto/modelo, fabricante, grau, número EPD e validade apresenta campos declarados e extraídos separadamente. VOC declarado e referência de ensaio de emissões permanecem separados. O parecer é indicativo, não certificação ISO nem aprovação LEED, não atribui pontos e não escreve a decisão técnica humana. Rastreabilidade, história e preparação para carbono foram preservadas. O edifício 3D e a página LEED não foram modificados.

## Ficheiros

Alterados:
- `client/src/components/leed/LeedMaterialWorkbench.tsx`
- `client/src/components/leed/LeedMaterialRecordForm.tsx`
- `client/src/components/leed/LeedMaterialEvidence.tsx`

Novos:
- `client/src/components/leed/LeedMaterialSubmission.tsx`
- `client/src/components/leed/LeedMaterialAnalysisMatrix.tsx`
- `client/src/components/leed/leed-material-analysis-view.ts`
- `client/src/components/leed/leed-material-submission-text.ts`
- `client/src/components/leed/leed-material-submission.css`
- `server/leed-material-submission.ui.test.ts`

## Integração

Nenhum passo backend, migração, seed ou nova propriedade em `Leed.tsx` é necessário. O workbench já está montado na página com materiais, documentos e versão LEED. O servidor continua a guardar o PDF, a análise e os eventos históricos através das APIs autorizadas existentes.

**Posição na página:** `Leed.tsx` atualmente monta `LeedBuildingExplorer` antes do workbench. A entrada nova está no topo do workbench, mas não acima do edifício 3D no separador “Edifício e materiais”. Se o parent quiser a entrada acima de todo o separador, terá de reposicionar esses componentes na página, que não foi alterada por esta tarefa.

## Verificações

Executado:

```sh
pnpm exec vitest run server/leed-material-submission.ui.test.ts server/leed-material-workbench.ui.test.ts server/leed-material-integration.test.ts
pnpm check
pnpm audit:i18n
```

Resultado: **21 testes passaram** (10 novos + 8 UI existentes + 3 integração); `tsc --noEmit` saiu com código 0; auditoria i18n sem literais PT não cobertos e verificação de cobertura passou. `git diff --check` dos ficheiros LEED passou.

Os testes exercitam entrada → seleção/criação → ID novo selecionado → upload tRPC → análise pelo ID guardado → matriz/citações, impedem duplo clique, cobrem erros de upload/análise, PDF-only, produto divergente, versão divergente, resultado anterior e estados documentais. As mutations são mockadas ao nível tRPC no teste UI. Não foi feita chamada LLM/storage real, execução de seed, browser, migração ou checkpoint; a validação backend fica com o parent.

## Limitações explícitas

- O contrato de análise existente **não extrai edição/versão da EPD nem valores VOC numéricos num snapshot estruturado**. A UI assinala esses campos como não extraídos e remete para as citações/PDF e verificações VOC existentes; não inventa resultados.
- O snapshot estruturado de identidade vem de `epdSnapshot`; quando estiver vazio, o parecer global permanece conservadoramente “Evidência insuficiente”, mesmo que uma verificação preparatória tenha apoio.
- Apenas PDF pesquisável até 12 MB/150 páginas/60 000 caracteres. DOCX e OCR não são suportados e isso é comunicado visivelmente.
- Uma comparação textual exata é só indicativa; não normaliza produtos diferentes nem confirma aplicação/lote/âmbito. A revisão humana continua obrigatória.
- O estado `queued` já existente pode permanecer bloqueado se um processo backend for interrompido antes da conclusão; não foi introduzido mecanismo backend de recuperação/polling nesta tarefa.
