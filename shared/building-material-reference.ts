import type { LocalText } from "./standards-types";

export type BuildingReferenceCheck = {
  id: string;
  title: LocalText;
  intent: LocalText;
  evidence: LocalText[];
  boundary: LocalText;
  sourceUrl: string;
};
const concreteSource =
  "https://sustainabilityexchange.amazon.com/focus-areas/buildings/approach/amazons-position-on-decarbonizing-building-materials/chapter-1";
const steelSource =
  "https://sustainabilityexchange.amazon.com/focus-areas/buildings/approach/amazons-position-on-decarbonizing-building-materials/chapter-2";
/** Publisher's dated position, not a law, ISO certification or an Orange requirement. */
export const AMAZON_BUILDING_REFERENCE = {
  id: "amazon-building-materials-2025-09",
  publisher: "Amazon Sustainability Exchange",
  published: "2025-09",
  checkedAt: "2026-11-04",
  sources: [concreteSource, steelSource],
  title: {
    pt: "Materiais de construção de baixo carbono",
    en: "Low-carbon building materials",
  },
  boundary: {
    pt: "Orientações públicas da Amazon, não requisitos da Orange nem obrigações automáticas da Start Campus. A Administração deve confirmar o contrato, região, baseline e âmbito antes de adotar metas. Estes pontos não alteram avaliações ISO ou créditos LEED.",
    en: "Amazon's public guidance, not Orange requirements or automatic Start Campus obligations. Administration must confirm contract, region, baseline and scope before adopting targets. These checks do not change ISO assessments or LEED credits.",
  },
  checks: [
    {
      id: "concrete-baseline",
      title: {
        pt: "Betão: baseline e redução comparáveis",
        en: "Concrete: comparable baseline and reduction",
      },
      intent: {
        pt: "Na Europa, a posição publicada aponta para reduções de 30–45% face a soluções tradicionais CEM I/OPC. Na América do Norte refere níveis 10–35% abaixo da baseline NRMCA publicada em 2020.",
        en: "For Europe, the published position targets 30–45% reductions relative to traditional CEM I/OPC. For North America it references levels 10–35% below the 2020 published NRMCA baseline.",
      },
      evidence: [
        {
          pt: "EPD ou declaração verificável da mistura, identificação da central e unidade declarada.",
          en: "Mix EPD or verifiable declaration, plant identity and declared unit.",
        },
        {
          pt: "Baseline identificada e aprovada; mesma resistência, função, unidade e fronteira de cálculo.",
          en: "Identified and approved baseline; same strength, function, unit and calculation boundary.",
        },
        {
          pt: "Quantidade efetivamente aplicada, lote, localização e registos de entrega.",
          en: "Actual installed quantity, batch, location and delivery records.",
        },
      ],
      boundary: {
        pt: "Não existe um limite universal em kgCO₂e/m³ nesta página. Uma percentagem sem baseline compatível não demonstra cumprimento.",
        en: "This page supplies no universal kgCO₂e/m³ limit. A percentage without a compatible baseline does not demonstrate compliance.",
      },
      sourceUrl: concreteSource,
    },
    {
      id: "concrete-scm",
      title: {
        pt: "Betão: clínquer e adições cimentícias",
        en: "Concrete: clinker and supplementary cementitious materials",
      },
      intent: {
        pt: "A posição prioriza adições alternativas, produção de clínquer de menor carbono e componentes que armazenem carbono. Cinzas volantes e escórias continuam como soluções de transição, sem dispensar avaliação técnica.",
        en: "The position prioritizes alternative SCMs, lower-carbon clinker production and components that store carbon. Fly ash and slag remain transition solutions, without replacing technical evaluation.",
      },
      evidence: [
        {
          pt: "Composição da mistura e origem das adições; requisitos de resistência, durabilidade e cura.",
          en: "Mix composition and SCM origin; strength, durability and curing requirements.",
        },
        {
          pt: "Ensaios e aprovação técnica aplicáveis ao uso previsto.",
          en: "Tests and technical approval applicable to the intended use.",
        },
        {
          pt: "Dados ambientais verificáveis, sem contar duas vezes carbono armazenado ou atributos.",
          en: "Verifiable environmental data, without double-counting stored carbon or attributes.",
        },
      ],
      boundary: {
        pt: "Tecnologia promissora não equivale a aprovação do produto, fornecimento disponível ou crédito LEED.",
        en: "A promising technology is not product approval, available supply or a LEED credit.",
      },
      sourceUrl: concreteSource,
    },
    {
      id: "steel-reinforcement",
      title: {
        pt: "Aço de armadura: emissões A1–A3",
        en: "Reinforcing steel: A1–A3 emissions",
      },
      intent: {
        pt: "Na Europa e Ásia, a posição pública indica metas entre 0,5–0,8 tCO₂e/t de armadura, variáveis por região e unidade de negócio.",
        en: "For Europe and Asia, the public position gives reinforcing-steel targets between 0.5–0.8 tCO₂e/t, varying by region and business unit.",
      },
      evidence: [
        {
          pt: "EPD do fabricante e rota de fabrico, com GWP A1–A3 e unidade por tonelada de aço.",
          en: "Manufacturer EPD and production route, with A1–A3 GWP and a per-tonne-of-steel unit.",
        },
        {
          pt: "Meta contratual específica confirmada; toneladas, fabricante e lotes realmente aplicados.",
          en: "Confirmed specific contractual target; actual installed tonnes, manufacturer and batches.",
        },
      ],
      boundary: {
        pt: "O intervalo não permite escolher automaticamente o valor mais permissivo. 0,5 tCO₂e/t equivale a 500 kgCO₂e/t; não confundir com kgCO₂e/kg.",
        en: "The range does not authorize automatic selection of its most permissive value. 0.5 tCO₂e/t equals 500 kgCO₂e/t; do not confuse it with kgCO₂e/kg.",
      },
      sourceUrl: steelSource,
    },
    {
      id: "steel-structural",
      title: {
        pt: "Aço estrutural: aplicação e rota produtiva",
        en: "Structural steel: application and production route",
      },
      intent: {
        pt: "Na Europa e Ásia, a posição refere 0,7–1,2 tCO₂e/t para produtos longos estruturais. Não publica o mesmo intervalo para todos os produtos planos europeus.",
        en: "For Europe and Asia, the position references 0.7–1.2 tCO₂e/t for structural longs. It does not publish the same range for all European flat products.",
      },
      evidence: [
        {
          pt: "Identificação do formato e função: armadura, perfil longo, chapa ou equipamento.",
          en: "Identification of format and function: reinforcement, long section, plate or equipment.",
        },
        {
          pt: "GWP A1–A3, conteúdo reciclado e origem da eletricidade, sem assumir emissões só pela percentagem reciclada.",
          en: "A1–A3 GWP, recycled content and electricity source; never infer emissions from recycled percentage alone.",
        },
      ],
      boundary: {
        pt: "Metas americanas de produtos planos ou longos não são automaticamente transferíveis para um projeto português.",
        en: "American flat or long product targets are not automatically transferable to a Portuguese project.",
      },
      sourceUrl: steelSource,
    },
    {
      id: "steel-near-zero",
      title: {
        pt: "Aço quase zero: fronteira e trajetória",
        en: "Near-zero steel: boundary and pathway",
      },
      intent: {
        pt: "A definição de trajetória nZE apresentada considera produto laminado a quente e emissões Scope 1+2+3 abaixo de 0,50 tCO₂e/t para 100% primário e 0,20 tCO₂e/t para 100% sucata.",
        en: "The presented nZE pathway definition considers hot-rolled product and Scope 1+2+3 emissions below 0.50 tCO₂e/t for 100% primary content and 0.20 tCO₂e/t for 100% scrap.",
      },
      evidence: [
        {
          pt: "Plano do fornecedor com evidência científica e estudos de engenharia.",
          en: "Supplier plan supported by scientific evidence and engineering studies.",
        },
        {
          pt: "Conteúdo primário/sucata e fronteira Scope 1+2+3 explicitados no documento.",
          en: "Primary/scrap content and Scope 1+2+3 boundary explicitly stated in the document.",
        },
      ],
      boundary: {
        pt: "Não comparar diretamente a trajetória nZE Scope 1+2+3 com um valor EPD A1–A3 sem verificar a equivalência de âmbito. A página não fornece aqui uma fórmula universal para misturas.",
        en: "Do not directly compare a Scope 1+2+3 nZE pathway with an A1–A3 EPD value without checking equivalent scope. The page supplies no universal blend formula here.",
      },
      sourceUrl: steelSource,
    },
  ] satisfies BuildingReferenceCheck[],
};
