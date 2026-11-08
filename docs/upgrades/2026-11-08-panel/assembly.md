# Fachadas / assemblies multicamada — implementação concluída

Projeto: `/home/ubuntu/ficha-ambiental`. Não foram executados commit, push, checkpoint ou publicação. Não há migração nem nova tabela. Não editei Journey, ElementRequirements, standards, routers ou funções de análise backend.

## Ficheiros da minha responsabilidade

- `shared/leed-material-assembly.ts` (novo): schemas estritos do conjunto e das camadas; tipos; limite de armazenamento de 20 camadas; helper de reordenação imutável.
- `shared/leed-material-record.ts`: `metadata.assembly` opcional no schema existente.
- `shared/leed-as-built.ts`: apenas `materialAnalysisContext`, documentando a inclusão integral de `metadata.assembly` e suportando metadata draft quando `metadataJson` não existe. O contexto dos registos JSON históricos sem assembly mantém exatamente a forma anterior. Nenhuma outra função foi alterada.
- `client/src/components/leed/LeedMaterialAssemblyEditor.tsx` (novo).
- `client/src/components/leed/LeedMaterialAssemblySummary.tsx` (novo, read-only, pronto para montar pelo parent).
- `client/src/components/leed/leed-material-assembly-text.ts` (novo, PT/EN).
- `client/src/components/leed/LeedMaterialRecordForm.tsx`: estado inicial a partir do metadata, editor sempre disponível, guarda no JSON já existente e omite assembly ao remover a última camada. Alterar camadas/notas retira `identityConfirmed`. Os restantes metadados são preservados.
- `server/leed-material-assembly.test.ts` (novo, 38 testes).
- `server/leed-material-assembly.ui.test.ts` (novo, 17 testes).

## Contrato e segurança documental

`metadata.assembly = { layers: [...], notes?: string }`. `layers` tem 1–20 itens, IDs únicos de 1–60 caracteres alfanuméricos/underscore/hífen e ordem exterior → interior. As funções são `cladding`, `insulation`, `membrane`, `frame`, `glazing`, `fixing`, `other`. Cada camada exige `categoryId` existente em `LEED_MATERIAL_LIBRARY`; fabricante/modelo não são preenchidos por labels da biblioteca.

Campos opcionais: `thicknessMM` e `weightKgM2` numéricos finitos positivos, `productName`, `manufacturer`, `productReference`, `finish`, `location`, `notes`, `evidenceReference`. O editor permite selecionar todas as categorias da biblioteca, inclusive revestimento, isolamento, membranas, caixilho, vidro e ancoragens. Não restringe a utilização real com regras LEED fictícias. Como a biblioteca atual não tem membrana específica de fachada, função e categoria são independentes; o utilizador escolhe a referência existente e descreve a aplicação real nas notas/localização. Isto não declara adequação técnica.

A ligação material/documento é **apenas metadata textual**, nunca FK, URL, fileKey, acesso a ficheiro ou prova de associação. `evidenceReference` é uma nota declarada de documento/revisão/página; rejeita URLs/protocolos e `www.`. Não se promete que esse texto corresponde a um documento verificado. Os schemas estritos rejeitam `projectId`, `certificationId`, `materialId`, `documentId`, `documentIds`, `fileKey`, `sourceUrl` tanto no conjunto como na camada. Não há caminho para associar documentos arbitrários de outro projeto/certificação, resolver referências ou fazer IO. O upload de PDFs continua sujeito ao backend/RBAC existente do dossiê.

Campos declarados nunca são evidência, cumprimento ou aprovação; há avisos explícitos PT/EN. Não há U inferido a partir das espessuras, conversões densidade/peso, totais automáticos, EPD universal ou critérios/limites LEED inventados. O limite 20 é identificado como limite da aplicação. A declaração de caixilho/fixação pode descrever um componente associado e não uma camada contínua; UI esclarece essa distinção.

## Invalidação confirmada, sem mexer routers

O `materialKey` já serializava todo o `metadataJson`, preservando a ordem de arrays. Assembly fica integralmente incluído nesse snapshot; mudar função, categoria, espessura, peso, modelo, fabricante, referência, acabamento, localização, notas, referência documental, ordem, quantidade de camadas ou remover o conjunto torna `isMaterialAnalysisCurrent` falso.

Os testes provam que `assertLeedMaterialConformEvidence` rejeita evidência com context antigo para uma camada alterada. Também exercitam `buildLeedMaterialUpdate`, que já devolve `technicalStatus: evidence_pending`, `assessorConclusion: null`, `assessorConfidence: null` para alteração dos metadados. O callback transacional e os snapshots do backend permanecem inalterados. Não é necessário adicionar outro ponto de invalidação ao router.

O prompt de `server/leed-material-analysis.ts` já recebe `material.metadata = readLeedMaterialMetadata(...)`, portanto passa automaticamente as camadas como contexto declarado. Não alterei o prompt nem acrescento checks/limites/EPD: um assembly sozinho produz zero expectedChecks. A avaliação continua dependente dos requisitos e das citações documentais existentes.

## Onde está o editor / integração mínima pendente para parent

### Formulário completo: já integrado

O editor está no `LeedMaterialRecordForm`, abaixo do âmbito/identidade e dos requisitos de procurement. Tanto criação manual a partir de `Journey.onCreate(template)` como criar/editar dossiê via Workbench usam esse formulário; recebem imediatamente as camadas. Não é necessário alterar Journey para o botão «Criar produto e anexar ficha». O parent pode anunciar que o registo de produto/conjunto tem agora «Conjunto multicamada».

### Dossiê read-only: parent monta

Montar o componente novo onde apresenta a identidade/metadata do dossiê (por exemplo LeedMaterialEvidence):

```tsx
import { readLeedMaterialMetadata } from "@shared/leed-material-record";
import { LeedMaterialAssemblySummary } from "./LeedMaterialAssemblySummary";

<LeedMaterialAssemblySummary
  value={readLeedMaterialMetadata(material.metadataJson)?.assembly}
  language={language}
/>
```

O componente não exibe nada sem assembly; mostra ordem/categoria/função, valores declarados, nomes/referências e aviso de não-evidência. Não tem links, botões nem estado de aprovação.

### Novo QuickUpload paralelo: se desejar camadas antes de «Submeter ficha», integrar lá

Durante as regressões apareceu `LeedMaterialQuickUpload.tsx`, criado por outro agente e montado no Journey. Esse novo caminho cria diretamente um material e não passa pelo formulário completo. Não o editei porque não me foi atribuído. Para disponibilizar camadas nesse submit rápido, o parent/agente dono deve adicionar:

```tsx
import type { LeedMaterialAssembly } from "@shared/leed-material-assembly";
import { leedMaterialAssemblySchema } from "@shared/leed-material-assembly";
import { LeedMaterialAssemblyEditor } from "./LeedMaterialAssemblyEditor";

const [assembly, setAssembly] = useState<LeedMaterialAssembly | undefined>();
// Antes do create.mutateAsync, dentro do try:
const parsedAssembly = assembly ? leedMaterialAssemblySchema.parse(assembly) : undefined;
// No metadata de create:
...(parsedAssembly ? { assembly: parsedAssembly } : {})
// No JSX, antes do botão submit:
<LeedMaterialAssemblyEditor
  value={assembly}
  onChange={setAssembly}
  language={language}
  disabled={busy || !!dossierId}
/>
```

Validar antes de criar o dossiê. Bloquear a edição após `dossierId` evita camadas visíveis alteradas que não seriam persistidas no retry de upload. Para edições posteriores deve abrir o dossiê e o formulário completo. Manter `identityConfirmed: false`. Não criar materiais separados por camada. Caso o parent opte por apenas o fluxo manual, o texto do Journey já encaminha para registar camadas no dossiê.

## Verificações

Comando final:

```sh
pnpm exec vitest run \
  server/leed-material-assembly.test.ts \
  server/leed-material-assembly.ui.test.ts \
  server/leed-as-built-backend.test.ts \
  server/leed-material-backend.test.ts \
  server/leed-material-analysis.test.ts \
  server/leed-material-procurement.ui.test.ts
```

Resultado: **6 ficheiros, 160 testes passaram** (incluindo os 55 novos). Logs: `/home/ubuntu/nov08-assembly-final-tests.log`.

`pnpm check`: passou. Log: `/home/ubuntu/nov08-assembly-tsc.log`.

`pnpm audit:i18n`: passou, zero literals PT fora das traduções e cobertura de 1668 literals. Log: `/home/ubuntu/nov08-assembly-i18n.log`.

`git diff --check` nos ficheiros modificados existentes de assembly: passou.

Uma bateria mais ampla de 8 ficheiros incluiu UI Journey/identity: 171 passaram e 7 falharam naquele momento, nas alterações paralelas fora do meu âmbito (4 identity/workbench: modo inicial/botão Novo material/seleção de dossiê; 3 Journey: mock antigo sem createMaterial.useMutation para novo QuickUpload). Log: `/home/ubuntu/nov08-assembly-regression.log`. Não alterei esses testes nem os módulos desses agentes. A bateria final acima está verde.

Não houve teste visual em browser; os testes UI usam jsdom/testing-library e cobrem criação/edição/remoção/reordenação, limite 20, escolha de biblioteca, valores independentes, ausência de autofill e read-only PT/EN.
