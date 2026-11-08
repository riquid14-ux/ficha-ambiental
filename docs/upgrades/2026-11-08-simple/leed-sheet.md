# Helper de ficha de requisitos de materiais — 8 de novembro

## Entrega e escopo

Criados somente `shared/leed-material-requirement-sheet.ts` e `server/leed-material-requirement-sheet.test.ts` no projeto `/home/ubuntu/ficha-ambiental`. Nenhum arquivo existente, backend, resolver ou UI foi alterado por esta sub-tarefa. Não houve pesquisas externas, commit ou publicação. Os demais arquivos modificados no workspace pertencem à integração paralela.

## Contrato para a UI

```ts
materialRequirementSheet(
  categoryId: string,
  version: string,
  credits: ProcurementCredit[],
  certificationId: number,
  language: "pt" | "en",
): MaterialRequirementSheet
```

Retorno:

```ts
{
  rows: {
    id: string;
    parameter: string;
    expected: string;
    document: string;
    checkIds: string[];
    kind: "project" | "documentary" | "project_spec";
    sourceUrl?: string;
    fullText?: string;
  }[];
  referenceProfiles: {
    id: string;
    title: string;
    value: number;
    unit: string;
    scope: string;
    sourceUrl: string;
    optional: true;
    binding: false;
  }[];
  allChecks: {
    id: string;
    title: string;
    detail: string;
    documents: string[];
    kind: "project" | "documentary";
    sourceUrl: string;
    creditId?: number;
    revision?: string;
  }[];
  missing: {
    creditIds: number[];
    ambiguousCreditIds: number[];
    noProjectRequirements: boolean;
    unsupportedVersion: boolean;
    unknownCategory: boolean;
  };
  supportedVersion: boolean;
  hasProjectRequirements: boolean;
}
```

A tabela principal pode renderizar diretamente **`parameter | expected | document`**. `kind` distingue requisito registado, evidência documental e parâmetro cujo valor vem da especificação do projeto. `fullText` permite expandir o texto-fonte completo; `sourceUrl` usa a mesma referência do preview. `allChecks` contém os checks completos do preview, incluindo todos os guias já filtrados pelo resolver; não é uma segunda biblioteca de regras.

`missing` é um objeto, não array. `creditIds` conserva `preview.missingRequirements`; `ambiguousCreditIds` conserva os conflitos identificados pelo resolver. `noProjectRequirements` permanece verdadeiro mesmo quando existem linhas documentais disponíveis. Não existe campo de aprovação, comparador numérico ou status `pass`/`conform`.

## Comportamento

O helper chama `materialScanPreview` diretamente. Não replica rotas de créditos, critérios de elegibilidade, resolução de aliases, filtro por certificação ou filtro de versão. Mapeia somente apresentações compactas a IDs de checks que precisam existir no preview atual. Categorias não curadas apresentam no máximo cinco linhas derivadas da primeira frase de checks existentes, com o próprio ID, mantendo os textos integrais em `fullText` e a biblioteca completa em `allChecks`.

As categorias curadas oferecem três a cinco linhas de fornecedor, além dos requisitos registados: betão estrutural/prefabricado; aço estrutural/armaduras; fachada/vidro/isolamento/cobertura; tintas/primários/colas/selantes; aparelhos sanitários; iluminação interior/exterior; EVSE/EV-ready. Requisitos registados são linhas `project`, com o texto original integral em `expected` e `fullText`, incluindo espaços e qualificações, sem extração insegura de um limite numérico. Quando o servidor divide um requisito em blocos de 2.400 caracteres, a linha aponta a todos os seus `credit:*` IDs.

Betão e aço não recebem classe, percentagem reciclada ou teto de GWP inventados. A ficha de betão explicita DAP Tipo III/ISO 14025, EN 15804 ou ISO 21930, verificação independente, validade e cobertura produto/mistura–central. Reciclado exige frações pré/pós-consumo por massa com base de cálculo; GWP exige unidade e A1–A3 com preservação de módulos desconhecidos. Fachada/cobertura pede U do conjunto, desempenho térmico ou SRI conforme o produto, sem impor valor universal. Água pede caudal à pressão dinâmica ou volume de descarga do conjunto, deixando o máximo de aquisição ao projeto e sem converter baseline LEED em máximo. Iluminação pede potência, fotometria, CCT e CRI/TM-30 conforme os checks aplicáveis, sem valores universais.

EVSE recebe somente a via v4/v4.1 mapeada pelo resolver, sem água, bicicletas ou MR; as condições de conectividade distinguem as versões. EV-ready tem sua via própria, sem apresentar conectores de um carregador como parâmetro obrigatório de infraestrutura preparada.

## Perfis VOC

Perfis são **referências opcionais não vinculativas**, separados das linhas e dos checks enviados ao servidor. IDs, valores, unidades, escopos e URLs são copiados da fonte existente, filtrados por categoria e versão. O ID real de tinta mate é **`r1113-2011-flats`** (plural); não foi criado o alias inexistente `r1113-2011-flat`.

Tintas mate, não mate, primários, revestimentos de pavimento e manutenção industrial possuem somente os exemplos v4 de 2011 efetivamente disponíveis. Para v4.1, esses perfis ficam ausentes em vez de importar silenciosamente os valores históricos. Adesivos mostram exemplos 2005 em v4 e multiusos 2017 em v4.1; selantes mostram arquitetónico 2005 em v4 e outros arquitetónicos/fase 2019 em v4.1. Primários de tinta não herdam o perfil de primário de selante poroso. Produtos de fachada não herdam o perfil de revestimento de envolvente da biblioteca VOC apenas por afinidade de nome. A classificação regulamentar, o limite interior e a separação entre teor e emissões permanecem nas condições.

Documentos bilingues são divididos PT/EN. Os rótulos VOC que estavam somente em inglês na fonte recebem tradução PT local, sem apresentar as duas línguas concatenadas. Títulos/requisitos registados pelo projeto não são traduzidos para não modificar seu texto.

## Validação

Executado:

```bash
./node_modules/.bin/vitest run \
  server/leed-material-requirement-sheet.test.ts \
  server/leed-material-scan-preview.test.ts \
  server/leed-material-procurement-applicability.test.ts
./node_modules/.bin/tsc --noEmit
```

**Resultado: 3 arquivos de testes, 44 testes aprovados; 30 testes novos; TypeScript sem erros.** A checagem cobre condições compactas para betão, aço, fachada e iluminação, requisitos integrais longos, perfis VOC exatos/condicionais, água/pressão sem máximo universal, EVSE/EV-ready por versão/opção, lacunas e conflitos de regras e paridade de IDs com `buildLeedExpectedChecks` para todas as categorias em PT/EN e v4/v4.1.

Os dois novos arquivos foram formatados isoladamente com Prettier. Ajustes de alvo TypeScript usam `Array.from(new Set(...))` e regex `[\s\S]`, sem flag `s` nem alterações à configuração do projeto.
