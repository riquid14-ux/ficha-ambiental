# egar-validation — implementação e validação

**Projeto:** `/home/ubuntu/ficha-ambiental`, checkpoint de partida indicado `8004dc25`. **Estado:** módulos implementados e testes focados concluídos; integração da página/router a cargo do parent. **Data:** 7 de novembro de 2026.

## Análise do código atual

A página real `/residuos` é `client/src/pages/MIRR.tsx`. O botão «Importar e-GAR» só abria seleção de ficheiro e mostrava um aviso «em desenvolvimento». Não havia parser/prompt de importação e-GAR ou endpoint de leitura dedicado no código inspecionado. A precedência de `correctedQuantity`, incluindo zero e sem fallback quando inválida, já era correta no módulo `waste-model.ts` e foi preservada. Não foi inventado um diagnóstico de regressão num parser inexistente: foi implementada a leitura que faltava.

## O que foi implementado

- `shared/waste-egar.ts`: contrato de extração transitória com candidatos, labels, valores, páginas/linhas, unidades, bases original/recebida/corrigida/proposta, estado e avisos; mapper para draft editorial sem companyId, destino, código de acesso ou criação de registo.
- `server/waste-egar-parser.ts`: parser puro de texto e invólucro PDF local que reutiliza o extrator `pdftotext -layout` existente; limite 10 MB e 500 000 carateres de texto. Não chama IA, storage, arquivo, BD nem transportes alternativos.
- `server/fixtures/waste-egar.synthetic.ts`: fixtures **integralmente sintéticas**, marcadas não válidas, para texto linear e layout APA de duas colunas. Não contém nomes, NIF, matrícula, código de verificação ou resíduos reais.
- `client/src/components/waste-egar/WasteEgarReview.tsx`: revisão PT europeu/EN, herda Figtree e tokens claro/escuro, layout mobile, candidatos e proveniência, código de verificação mascarado, estados de conflito/pendência e confirmação explícita. Apenas devolve draft para editor; não guarda.
- `client/src/components/waste-egar/WasteEgarScan.tsx`: carregador PDF via callback do parent, loading, erro seguro, limite 10 MB, seleção/base64, revisão e cancelamento. Invalida resultados tardios ao mudar o contexto de projeto/subprojecto. Sem estado definitivo local ou chamadas de rede próprias.
- Três ficheiros de testes dedicados para parser, revisão DOM e carregador.

## Precedência e limites documentais

A data de transporte é usada para data/mês/ano do draft; a emissão fica separada, sem substituição nem dedução a partir do identificador. LER corrigido/final prevalece sobre inicial. A quantidade corrigida/final prevalece sobre recebida, que prevalece sobre inicial/estimada; zero corrigido não é perdido. Correções ilegíveis, propostas sem aceitação, e valores de igual precedência em conflito bloqueiam pré-preenchimento em vez de esconder problemas com dados antigos. Se o LER corrigido muda, uma designação apenas inicial não é reutilizada.

A conversão kg→t só existe com unidade explícita no valor ou label. Volume/unidade ausente ou incompatível e separadores ambíguos são sinalizados. N.º/código documento e código de verificação são separados. Produtor, transportador e destinatário não são intercambiados e não definem automaticamente entidade contributora/subprojecto ou operação de tratamento.

## Defeitos demonstrados durante os testes e corrigidos

Os primeiros testes sintéticos demonstraram uma captura de «Nome» como «N.º» devido ao prefixo regex, corrigida com delimitador obrigatório. A validação real demonstrou o formato APA de duas colunas original/final, quantidade com texto por extenso, LER com descrição, códigos documento/verificação no cabeçalho, organização/NIF/APA em secções e transporte em tabela; foi implementado suporte específico conservador. O cabeçalho decorativo e-GAR era um falso código inválido; foi excluído. Uma regressão sintética de variação de largura da coluna demonstrou truncagem da designação; passou a usar as células delimitadas por múltiplos espaços.

## Testes efetivamente executados

Comando final: `pnpm exec vitest run server/waste-egar-parser.test.ts server/waste-egar-review.test.ts server/waste-egar-scan.test.ts`.

**Resultado: 3 ficheiros passaram, 32 testes passaram.**

Cobertura: data transporte vs emissão; data impossível e ausência de emissão/transporte; LER alterado e perigosidade textual; massa final/corrigida vs estimada/recebida; zero corrigido; correção vazia/inválida/pendente/conflitante; descrição inicial incompatível; unidades/formatos numéricos; número documento vs código verificação; entidades/NIF/APA distintos; páginas repetidas; prosa não interpretada como campo; múltiplos transportadores/datas em conflito; PDF sintético gerado em memória e processado por `pdftotext` com `fetch` proibido; PDF inválido/oversized; DOM PT/EN, máscara, confirmação, cancelamento e reset de reconhecimento; upload/callback base64 sem auto-apply; erros sem detalhes/fallback; resposta tardia ignorada por mudança de contexto.

O teste PDF usa `pdfkit`, já disponível no projeto; não se instalaram dependências. Os testes DOM usam as dependências existentes e um stand-in de Button apenas dentro do teste. Testes não importam router, DB ou arquivo.

## PDF real autorizado

Os quatro PDFs inicialmente existentes em upload não eram guias e-GAR (um relatório mencionava e-GAR sem rótulos da guia); os três ZIP autorizados não continham PDFs. Posteriormente o parent forneceu `/home/ubuntu/upload/PT20261022358359.pdf`, inspecionado visualmente e comparado manualmente com a extração real local.

**17 checks reais passaram:** número documento e código de verificação distintos; transporte `2026-10-23`; emissão ausente preservada; LER original/final `200108`; designação `RESIDUO ORGANICO`; massa original `720,0 kg`→`0.72 t`; final `940,0 kg`→`0.94 t`; correspondência de organização/NIF/APA do produtor e destinatário, organização/NIF transportador, APA transportador ausente preservado. Resultado `readyForPrefill=true`, `requiresReview=true`, sem avisos. Não foram reproduzidos dados identificadores pessoais ou código de verificação no relatório detalhado.

Relatório comparativo: `/home/ubuntu/nov07-upgrade/EGAR_REAL_VALIDACAO.md`.

## Integração e entrega ao parent

O parent comunicou implementar `wasteEgars.scanPdf({projectId,filename,data})` com sanitização/RBAC e resposta `{extraction,prefill,sourceMode:'pdf_text',requiresReview:true}`. O scanner implementado aceita esse contrato por callback, sem coupling para router ainda em evolução. Integração no MIRR a cargo do parent via `onScan={input => scanPdfMutation.mutateAsync({projectId,...input})}` e `onApply` que apenas faça `setNewEgar`/abra o editor. O parent confirmou o limite alinhado de 10 MB no router/parser/UI, base64 máximo 14 MB, e limpeza do destino anterior para exigir escolha manual antes da criação. Guia exato em `/home/ubuntu/nov07-upgrade/egar-integration.md`.

Este agente não alterou `routers.ts`, schema, `db.ts`, `Waste.tsx` ou `MIRR.tsx`, nem ficheiros de outros agentes. Não publicou, commitou/pushou, modificou auth/permissões/credenciais/evidências, inseriu resíduos ou submeteu registos.

## Limitações honestas

Apenas um PDF real foi validado, textual e com peso corrigido mas LER igual. Alteração real de LER, propostas pendentes ou múltiplos transportadores não foram demonstrados por outro PDF real; estes casos têm testes sintéticos. Sem OCR, QR ou consulta SILIAMB/APA, sem validação de vigência, pesagem ou tratamento. Sem chamadas Azure/modelo IA, prompts novos ou fallback. Parser determinístico é a funcionalidade autorizada de leitura de texto, não fallback de um gateway em falha. Layouts novos ou OCR degradado podem exigir entrada manual. PDFs em duas colunas com LER fisicamente separado/em linha extra podem permanecer não interpretáveis; o formato observado foi validado.

Não foram executados suite completa, build, typecheck completo ou browser, conforme pedido. O watch TypeScript externo chegou a sinalizar erros próprios iniciais (cast/Set) que foram corrigidos; os diagnósticos posteriores não apresentaram erros dos módulos deste agente. A verificação integrada, mobile/temas/browser e política do endpoint continuam com o parent. Nada foi guardado como estado de negócio definitivo local; os temporários PDF reutilizados são removidos pelo extrator existente.

## Atualização pedida: peso final único

Após validação do PDF real, o utilizador determinou que apenas se deve guardar o peso final/corrigido. O pré-preenchimento atual envia `quantity=0.94` t e já não contém `correctedQuantity` nem o peso inicial de 0.72 t. O editor tem um único campo de quantidade final. Os candidatos originais permanecem apenas na revisão transitória/PDF de origem, não no novo registo. Os históricos anteriores não foram alterados.
