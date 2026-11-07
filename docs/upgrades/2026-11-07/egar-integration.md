# Integração e-GAR — módulos isolados prontos

O namespace de resíduos e a página são `wasteEgars` e `client/src/pages/MIRR.tsx`. O botão original apenas informava que a importação estava em desenvolvimento. Este agente não modificou a página nem `routers.ts`, `schema` ou `db.ts`.

## Contrato de leitura do parent

O parent comunicou ter criado `wasteEgars.scanPdf({projectId,filename,data})`, com resposta `{extraction,prefill,sourceMode:'pdf_text',requiresReview:true}`. Este endpoint é leitura determinística do PDF, não modelo IA nem fallback de IA. O parent confirmou alinhar o router aos **10 MB** do parser/UI e base64 máximo 14 MB. Sem upload definitivo, inserção ou submissão.

## Integração proposta no MIRR (parent)

```tsx
import { WasteEgarScan } from '@/components/waste-egar/WasteEgarScan';

// Dentro de MIRR, junto das outras mutations:
const scanPdfMutation = trpc.wasteEgars.scanPdf.useMutation();

// No lugar do botão placeholder, apenas no âmbito já autorizado pelo parent:
{projectId && canContribute && isAdminOrDono && (
  <WasteEgarScan
    contextKey={`${projectId}-${subProject}`}
    onScan={input => scanPdfMutation.mutateAsync({ projectId, ...input })}
    onApply={draft => {
      setNewEgar(current => ({ ...current, ...draft, destination: '' }));
      setShowAddForm(true);
    }}
  />
)}
```

`onApply` **só preenche o editor**, não chama `createMutation`. O utilizador deve continuar a escolher/rever entidade contributora, subprojecto, destino e designação antes de um eventual registo. A pré-visualização não infere destino R13→reciclagem, não atribui NIF documental a companyId nem transportador a destinatário.

O parent confirmou limpar o destino anterior e exigir escolha de destino antes de criar; a validação obrigatória dessa escolha está na integração global do parent, não nos módulos de leitura.

`WasteEgarScan` trata seleção PDF, limite 10 MB, base64 via FileReader, loading, erro seguro sem detalhes internos, revisão, cancelamento e limpeza transitória. Invalida respostas antigas se `contextKey` mudar. `WasteEgarReview` mostra candidatos originais/finais com página/linha, máscara do código de verificação, aviso de limites documentais e checkbox obrigatório antes de preencher. Não usa `localStorage`, filesystem definitivo, chamadas diretas fetch/LLM, ou dependências novas. Herda Figtree/tokens existentes e tem PT europeu/EN e layout mobile/tema claro/escuro.

## API de parser

`parseWasteEgarPdf(buffer)` em `server/waste-egar-parser.ts` reutiliza `extractDocumentText`/`pdftotext -layout`; os temporários do extrator existente são removidos em `finally`. `parseWasteEgarText(text)` é puro. `wasteEgarPrefill(extraction)` em `shared/waste-egar.ts` devolve apenas draft editorial ou `null` em casos não seguros. A data selecionada é sempre `transportDate`; nunca emissão nem inferência a partir do número. Quantidade corrigida/final > recebida > inicial/estimada, incluindo zero, sem fallback silencioso quando a correção está inválida/pendente/conflitante.

## Valores do PDF real autorizado

Resultado confirmado manualmente: `transportDate=2026-10-23`, `month=10`, `year=2026`, LER original/final `200108`, massa original `0.72` t e final `0.94` t. Número documento corresponde ao nome do PDF. Código de verificação fica separado e mascarado na revisão. Emissão ausente e APA do transportador ausente permanecem `null`. Todos os 17 checks reais passaram. Relatório: `/home/ubuntu/nov07-upgrade/EGAR_REAL_VALIDACAO.md`.

## Teste focado executado

`pnpm exec vitest run server/waste-egar-parser.test.ts server/waste-egar-review.test.ts server/waste-egar-scan.test.ts` — **32/32 passaram**. Sem suite completa, build ou browser. Parent fica responsável por testes browser do endpoint integrado, editor, permissões já existentes, PT/EN, claro/escuro e mobile.
