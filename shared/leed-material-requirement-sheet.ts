import { materialScanPreview } from "./leed-material-scan-preview";
import {
  procurementLeedVersion,
  type ProcurementCredit,
} from "./leed-material-procurement";

type Language = "pt" | "en";
type Text = { pt: string; en: string };
const text = (pt: string, en: string): Text => ({ pt, en });

export type MaterialRequirementRow = {
  id: string;
  parameter: string;
  expected: string;
  document: string;
  checkIds: string[];
  kind: "project" | "documentary" | "project_spec";
  sourceUrl?: string;
  fullText?: string;
};
export type MaterialRequirementCheck = {
  id: string;
  title: string;
  detail: string;
  documents: string[];
  kind: "project" | "documentary";
  sourceUrl: string;
  creditId?: number;
  revision?: string;
};
export type MaterialReferenceProfile = {
  id: string;
  title: string;
  value: number;
  unit: string;
  scope: string;
  sourceUrl: string;
  optional: true;
  binding: false;
};
export type MaterialRequirementSheet = {
  rows: MaterialRequirementRow[];
  referenceProfiles: MaterialReferenceProfile[];
  allChecks: MaterialRequirementCheck[];
  missing: {
    creditIds: number[];
    ambiguousCreditIds: number[];
    noProjectRequirements: boolean;
    unsupportedVersion: boolean;
    unknownCategory: boolean;
  };
  supportedVersion: boolean;
  hasProjectRequirements: boolean;
};

type Presentation = {
  id: string;
  checkIds: string[];
  parameter: Text;
  expected: Text;
  document: Text;
  kind?: "documentary" | "project_spec";
};
const row = (
  id: string,
  checkIds: string[],
  parameter: Text,
  expected: Text,
  document: Text,
  kind?: Presentation["kind"]
): Presentation => ({ id, checkIds, parameter, expected, document, kind });

// These are display summaries tied to existing guide IDs, not a rule engine.
// No comparator, eligibility decision, pass status or product threshold is generated.
const concreteRows: Presentation[] = [
  row(
    "product-spec",
    ["concrete:project-version-and-supply-traceability"],
    text("Produto, mistura e classe", "Product, mix and grade"),
    text(
      "Identificar mistura/produto, central, resistência e exposição conforme a especificação do projeto.",
      "Identify mix/product, plant, strength and exposure according to the project specification."
    ),
    text(
      "Ficha técnica, composição da mistura e especificação aprovada",
      "Technical datasheet, mix composition and approved specification"
    ),
    "project_spec"
  ),
  row(
    "epd",
    [
      "concrete:epd-standard-verification-and-validity",
      "concrete:epd-product-and-plant-coverage",
    ],
    text("DAP: validade e cobertura", "EPD: validity and coverage"),
    text(
      "DAP Tipo III (ISO 14025), EN 15804 ou ISO 21930, verificação independente e validade documentadas; demonstrar cobertura do produto/mistura e central fornecidos.",
      "Type III EPD (ISO 14025), EN 15804 or ISO 21930, documented independent verification and validity; demonstrate coverage of the supplied product/mix and plant."
    ),
    text(
      "DAP integral, registo do operador, verificação e carta de correspondência produto–central",
      "Full EPD, operator registry, verification and product–plant mapping letter"
    )
  ),
  row(
    "recycled",
    ["concrete:recycled-content-and-raw-material-sourcing"],
    text("Conteúdo reciclado", "Recycled content"),
    text(
      "Se alegado, declarar frações pré e pós-consumo por massa do produto completo, origem e base de cálculo.",
      "If claimed, declare pre- and post-consumer fractions by mass of the whole product, origin and calculation basis."
    ),
    text(
      "Declaração assinada por mistura/produto e memória de cálculo de massas",
      "Signed mix/product declaration and mass calculation"
    )
  ),
  row(
    "gwp",
    ["concrete:carbon-data-and-comparability"],
    text("GWP A1–A3 e unidade", "A1–A3 GWP and unit"),
    text(
      "Declarar GWP A1–A3 em kg CO₂e por unidade declarada, método e conversões; não somar o agregado às parcelas nem tratar módulos ausentes como zero.",
      "Declare A1–A3 GWP in kg CO₂e per declared unit, method and conversions; do not add the aggregate to its components or treat missing modules as zero."
    ),
    text(
      "Tabelas da DAP, unidade declarada e densidade/massa para conversão",
      "EPD tables, declared unit and density/mass for conversion"
    )
  ),
];
const steelRows: Presentation[] = [
  row(
    "product-spec",
    ["steel:product-traceability"],
    text("Produto e classe do aço", "Steel product and grade"),
    text(
      "Identificar classe, secção/diâmetro, acabamento, siderurgia e lote conforme a especificação do projeto.",
      "Identify grade, section/diameter, finish, mill and batch according to the project specification."
    ),
    text(
      "Ficha técnica, especificação e certificados de siderurgia/lote",
      "Datasheet, specification and mill/batch certificates"
    ),
    "project_spec"
  ),
  row(
    "epd",
    ["steel:epd-verification", "steel:product-traceability"],
    text("DAP: verificação e cobertura", "EPD: verification and coverage"),
    text(
      "DAP Tipo III (ISO 14025), EN 15804 ou ISO 21930, validade e verificação/revisão identificadas; cobrir família, siderurgia e estágio de fornecimento efetivos.",
      "Type III EPD (ISO 14025), EN 15804 or ISO 21930, identified validity and verification/review; cover the actual product family, mill and delivery stage."
    ),
    text(
      "DAP integral, registo, declarações de verificação/revisão e vínculo ao fornecimento",
      "Full EPD, registry, verification/review statements and supply mapping"
    )
  ),
  row(
    "recycled",
    ["steel:recycled-sourcing"],
    text("Conteúdo reciclado", "Recycled content"),
    text(
      "Se alegado, separar percentagens pré e pós-consumo por massa, fábrica, período e método; não substituir dados do produto por média setorial.",
      "If claimed, separate pre- and post-consumer percentages by mass, facility, period and method; do not replace product data with an industry average."
    ),
    text(
      "Declaração assinada e base de cálculo com origem e fábrica",
      "Signed declaration and calculation basis with origin and facility"
    )
  ),
  row(
    "gwp",
    ["steel:carbon-data"],
    text("GWP A1–A3 e unidade", "A1–A3 GWP and unit"),
    text(
      "Declarar kg CO₂e por unidade e massa correspondente, módulos A1–A3 e operações incluídas; manter D separado e módulos ausentes como desconhecidos.",
      "Declare kg CO₂e per unit and corresponding mass, A1–A3 modules and included operations; keep D separate and missing modules unknown."
    ),
    text(
      "Tabelas de impactos da DAP, massas e âmbito de beneficiamento/revestimentos",
      "EPD impact tables, masses and fabrication/coating boundaries"
    )
  ),
];
const envelopeIdentity = row(
  "product-spec",
  ["envelope:version-product-and-installation-scope"],
  text("Produto e configuração", "Product and configuration"),
  text(
    "Identificar SKU, composição, espessura, acabamento, fábrica e montagem conforme a especificação do projeto.",
    "Identify SKU, composition, thickness, finish, manufacturing site and assembly according to the project specification."
  ),
  text(
    "Ficha técnica e detalhes de montagem aprovados",
    "Datasheet and approved assembly details"
  ),
  "project_spec"
);
const envelopeEpd = row(
  "epd",
  ["envelope:epd-verification-and-product-match"],
  text("DAP: validade e produto", "EPD: validity and product"),
  text(
    "DAP Tipo III (ISO 14025), EN 15804 ou ISO 21930, válida e com verificação identificada; demonstrar cobertura da configuração e fábrica fornecidas.",
    "Valid Type III EPD (ISO 14025), EN 15804 or ISO 21930, with identified verification; demonstrate coverage of the supplied configuration and manufacturing site."
  ),
  text(
    "DAP integral, registo e declaração de correspondência do fabricante",
    "Full EPD, registry and manufacturer mapping statement"
  )
);
const envelopeCarbon = row(
  "gwp",
  ["envelope:carbon-data-and-lca-boundaries"],
  text("GWP A1–A3 e unidade", "A1–A3 GWP and unit"),
  text(
    "Declarar kg CO₂e por unidade, método, módulos e fatores de massa/área; manter D separado e módulos ausentes identificados.",
    "Declare kg CO₂e per unit, method, modules and mass/area factors; keep D separate and identify missing modules."
  ),
  text(
    "Tabelas de impactos, massa por área, densidade e espessura",
    "Impact tables, mass per area, density and thickness"
  )
);
const envelopeThermal = row(
  "thermal",
  ["envelope:thermal-solar-and-air-performance"],
  text("Desempenho térmico", "Thermal performance"),
  text(
    "Fornecer U do conjunto e SHGC para vidro/caixilho, ou condutividade, resistência e espessura para partes opacas; o valor exigido é o da especificação do projeto.",
    "Provide assembly U-factor and SHGC for glazing/frames, or conductivity, resistance and thickness for opaque elements; the required value comes from the project specification."
  ),
  text(
    "Relatório térmico da configuração, ficha de isolamento e especificação aprovada",
    "Configuration-specific thermal report, insulation datasheet and approved specification"
  ),
  "project_spec"
);
const roofSolar = row(
  "solar",
  ["envelope:roof-solar-reflectance-and-heat-island"],
  text("SRI e propriedades solares", "SRI and solar properties"),
  text(
    "Declarar SRI, refletância e emissividade da cor/acabamento fornecidos, método e valores iniciais ou envelhecidos; verificar a exigência do projeto para inclinação e áreas aplicáveis.",
    "Declare SRI, reflectance and emittance for the supplied colour/finish, method and initial or aged values; check project requirements for slope and applicable areas."
  ),
  text(
    "Relatório de propriedades solares e planta de cobertura",
    "Solar-property report and roof plan"
  ),
  "project_spec"
);

const vocRows: Presentation[] = [
  row(
    "identity",
    [
      "interior:identity-and-credit-version",
      "voc-profiles:category-and-boundary",
    ],
    text("Produto, categoria e aplicação", "Product, category and application"),
    text(
      "Identificar formulação, acabamento e categoria regulamentar do fabricante; localizar a aplicação em relação à membrana de impermeabilização.",
      "Identify formulation, finish and manufacturer regulatory category; locate the application relative to the waterproofing membrane."
    ),
    text(
      "Ficha técnica, rótulo, declaração de categoria e mapa de aplicação",
      "Datasheet, label, category declaration and application schedule"
    )
  ),
  row(
    "content",
    ["interior:voc-content", "voc-profiles:ready-to-use-content"],
    text("Teor de COV pronto a aplicar", "Ready-to-apply VOC content"),
    text(
      "Declarar teor regulamentar em g/L na mistura/diluição recomendada, método e edição; indicar a base descontando água e compostos isentos ou a base específica de baixo teor de sólidos.",
      "Declare regulatory content in g/L at recommended mixing/thinning, method and edition; state the basis excluding water and exempt compounds or the specific low-solids basis."
    ),
    text(
      "Declaração de teor, ensaio/cálculo e instruções de mistura/diluição",
      "Content statement, test/calculation and mixing/thinning instructions"
    )
  ),
  row(
    "emissions",
    ["interior:voc-emissions", "voc-profiles:cdph-emissions-evidence"],
    text("Emissões interiores", "Indoor emissions"),
    text(
      "Apresentar ensaio/certificado de emissões da formulação, método e edição aceites pelo projeto, cenário e data; baixo teor em g/L não substitui esta evidência.",
      "Provide formulation-specific emissions testing/certification, project-accepted method and edition, scenario and date; low g/L content does not replace this evidence."
    ),
    text(
      "Certificado, resumo laboratorial e prova de acreditação do método",
      "Certificate, laboratory summary and method accreditation evidence"
    )
  ),
  row(
    "edition",
    ["voc-profiles:version-and-addenda"],
    text("Edição do referencial", "Reference-standard edition"),
    text(
      "Confirmar edição do crédito, normas de teor/emissões, data de registo e adendas antes de escolher um perfil de referência opcional.",
      "Confirm credit release, content/emissions standards, registration date and addenda before selecting an optional reference profile."
    ),
    text(
      "Registo LEED, edição adotada e adendas/substituição autorizada",
      "LEED registration, adopted release and addenda/authorized substitution"
    )
  ),
];
function waterRows(categoryId: string): Presentation[] {
  const flush = ["wc", "urinals"].includes(categoryId);
  return [
    row(
      "use",
      ["water-fixtures:fixture-use-and-boundary"],
      text("Categoria e uso", "Category and use"),
      text(
        "Identificar tipo de aparelho, função, utilizadores e localização; classificar lavatório público/privado pelo uso, não pela propriedade do edifício.",
        "Identify fixture type, function, users and location; classify public/private lavatories by use, not building ownership."
      ),
      text(
        "Mapa de aparelhos e plantas com função e localização",
        "Fixture schedule and plans with function and location"
      )
    ),
    flush
      ? row(
          "flush",
          [
            "water-fixtures:flush-cycles-and-multiple-outlets",
            "water-fixtures:installed-evidence-and-process-separation",
          ],
          text("Volume de descarga", "Flush volume"),
          text(
            "Declarar L/descarga do conjunto compatível e volumes completo/reduzido, quando aplicáveis; o máximo de aquisição é o definido pelo projeto, não o baseline de cálculo.",
            "Declare L/flush for the compatible assembly and full/reduced volumes where applicable; the procurement maximum is defined by the project, not the calculation baseline."
          ),
          text(
            "Ficha de volumes, modelos de bacia/válvula/depósito e especificação do projeto",
            "Volume datasheet, bowl/valve/tank models and project specification"
          ),
          "project_spec"
        )
      : row(
          "flow",
          ["water-fixtures:pressure-evidence"],
          text("Caudal e pressão de ensaio", "Flow and test pressure"),
          text(
            "Declarar L/min à pressão dinâmica de ensaio e método; o máximo admissível é o da especificação do projeto, não o baseline LEED. Uma ficha a 3 bar não prova o caudal à pressão LEED.",
            "Declare L/min at flowing test pressure and method; the allowed maximum comes from the project specification, not the LEED baseline. A 3-bar datasheet does not establish flow at LEED pressure."
          ),
          text(
            "Ficha/ensaio caudal–pressão e especificação aprovada",
            "Flow–pressure datasheet/test and approved specification"
          ),
          "project_spec"
        ),
    row(
      "assembly",
      ["water-fixtures:installed-evidence-and-process-separation"],
      text("Modelo e acessórios", "Model and accessories"),
      text(
        "Relacionar a ficha ao modelo e configuração fornecidos, incluindo arejador, cabeça de duche ou componentes de descarga; documentar substituições.",
        "Map the datasheet to the supplied model and configuration, including aerator, showerhead or flush components; document substitutions."
      ),
      text(
        "Ficha do conjunto, aprovações e registo de substituições",
        "Assembly datasheet, approvals and substitution record"
      )
    ),
    row(
      "label",
      [
        "water-fixtures:watersense-product-evidence",
        "water-fixtures:regional-alternatives",
      ],
      text("Rótulo ou via regional", "Label or regional pathway"),
      text(
        "Quando aplicável à categoria e uso, comprovar WaterSense do modelo/conjunto ou alternativa internacional autorizada; rótulo europeu/CE não estabelece equivalência automática.",
        "Where applicable to the category and use, substantiate model/assembly WaterSense or an authorized international alternative; European/CE labels do not establish automatic equivalence."
      ),
      text(
        "Certificado/listagem do modelo e fundamento da via regional adotada",
        "Model certificate/listing and adopted regional-pathway basis"
      )
    ),
  ];
}
function lightingRows(interior: boolean): Presentation[] {
  return [
    row(
      "configuration",
      ["lighting:product-traceability"],
      text("Modelo e configuração", "Model and configuration"),
      text(
        "Identificar referência completa, ótica, driver, temperatura de cor (CCT), controlo e posição correspondentes ao fornecimento.",
        "Identify full reference, optics, driver, colour temperature (CCT), controls and position matching the supply."
      ),
      text(
        "Ficha técnica da configuração e mapa de luminárias",
        "Configuration-specific datasheet and luminaire schedule"
      )
    ),
    row(
      "power",
      ["lighting:energy-inputs"],
      text("Potência do conjunto", "Assembly input power"),
      text(
        "Declarar W do sistema completo, perdas do driver, fluxo e consumo em espera quando relevante; a potência requerida vem do projeto.",
        "Declare full-system W, driver losses, luminous flux and standby consumption where relevant; required power comes from the project."
      ),
      text(
        "Ensaio/ficha de potência, fluxo e driver",
        "Power, lumen-output and driver test/datasheet"
      ),
      "project_spec"
    ),
    interior
      ? row(
          "photometry",
          ["lighting:interior-quality-and-controls"],
          text(
            "Fotometria e reprodução cromática",
            "Photometry and colour rendering"
          ),
          text(
            "Fornecer IES/LDT, distribuição/luminância e CRI; TM-30 quando a via v4.1 adotada o exigir. Valores exigidos dependem da estratégia do projeto.",
            "Provide IES/LDT, distribution/luminance and CRI; TM-30 where required by the adopted v4.1 pathway. Required values depend on the project strategy."
          ),
          text(
            "IES/LDT da configuração e relatório CRI/TM-30 aplicável",
            "Configuration-specific IES/LDT and applicable CRI/TM-30 report"
          ),
          "project_spec"
        )
      : row(
          "photometry",
          ["lighting:exterior-light-pollution"],
          text(
            "Fotometria exterior e montagem",
            "Exterior photometry and mounting"
          ),
          text(
            "Fornecer IES/LDT, resguardos, orientação e inclinação reais; BUG quando usado. Limites de uplight/luz intrusiva dependem da zona e fronteira do projeto.",
            "Provide IES/LDT, shielding, actual orientation and tilt; BUG where used. Uplight/trespass limits depend on the project zone and boundary."
          ),
          text(
            "IES/LDT, relatório BUG aplicável e desenho de montagem",
            "IES/LDT, applicable BUG report and mounting drawing"
          ),
          "project_spec"
        ),
    row(
      "controls",
      ["lighting:commissioning-and-handover", "lighting:energy-inputs"],
      text("Controlos e funcionamento", "Controls and operation"),
      text(
        "Documentar regulação, sensores, horários e sequência de operação; entregar parametrização e ensaios funcionais da configuração prevista.",
        "Document dimming, sensors, schedules and operating sequence; provide settings and functional tests for the intended configuration."
      ),
      text(
        "Sequência de operação, esquemas e registos de ensaio",
        "Operating sequence, diagrams and test records"
      )
    ),
  ];
}
function evRows(categoryId: string, edition: "v4" | "v4.1"): Presentation[] {
  const ready = categoryId === "ev-ready";
  const pathId =
    edition === "v4"
      ? "v4-green-vehicles"
      : ready
        ? "v41-ev-ready"
        : "v41-installed-evse";
  return [
    row(
      "edition",
      ["ev-mobility:registration-version-addenda"],
      text("Edição e opção", "Release and option"),
      text(
        "Identificar a edição/opção registada e adendas; percentagens e condições da edição beta não substituem a edição adotada.",
        "Identify the registered release/option and addenda; beta-edition percentages and conditions do not replace the adopted release."
      ),
      text(
        "Registo LEED e texto da opção/adendas adotadas",
        "LEED registration and adopted option/addenda language"
      )
    ),
    row(
      "parking",
      ["ev-mobility:parking-denominator"],
      text("Lugares servidos", "Spaces served"),
      text(
        "Relacionar equipamento ou circuito com cada lugar servido e com o denominador de estacionamento do projeto, incluindo a parcela partilhada; não contar tomadas como lugares.",
        "Map equipment or circuits to each served space and the project parking denominator, including shared allocation; do not count outlets as spaces."
      ),
      text(
        "Planta e mapa de lugares/circuitos, cálculo do denominador",
        "Parking/circuit plan and schedule, denominator calculation"
      )
    ),
    row(
      "path",
      [`ev-mobility:${pathId}`],
      ready
        ? text("Infraestrutura preparada", "Ready infrastructure")
        : text("EVSE e capacidade por lugar", "EVSE and per-space capacity"),
      edition === "v4"
        ? text(
            "Na via elétrica v4, comprovar EVSE instalado e lugares separados dos preferenciais; quantidade e capacidade devem seguir a opção registada.",
            "For the v4 electric pathway, substantiate installed EVSE and spaces separate from preferred parking; quantities and capacity must follow the registered option."
          )
        : ready
          ? text(
              "Na edição de fevereiro de 2021, demonstrar circuito dedicado, tubagem e condutores para Level 2 ou superior, terminando em caixa junto a cada lugar; tubagem vazia não basta.",
              "Under the February 2021 release, demonstrate a dedicated circuit, conduit and conductors for Level 2 or greater, terminating in a box near each space; empty conduit is insufficient."
            )
          : text(
              "Na edição de fevereiro de 2021, demonstrar EVSE instalado, reserva dos lugares e Level 2 (208–240 V) ou superior por lugar; aplicar a quantidade da opção/edição registada.",
              "Under the February 2021 release, demonstrate installed EVSE, reserved spaces and Level 2 (208–240 V) or greater per space; apply the registered option/release quantity."
            ),
      ready
        ? text(
            "Unifilar, dimensionamento, telas finais e fotografias dos circuitos",
            "Single-line diagram, sizing, as-builts and circuit photographs"
          )
        : text(
            "Ficha de tensão/capacidade por lugar, planta, telas finais e ensaios",
            "Per-space voltage/capacity datasheet, plan, as-builts and tests"
          )
    ),
    ...(!ready
      ? [
          row(
            "connectors",
            ["ev-mobility:connectors-connected-controls"],
            text(
              "Conectores e gestão conectada",
              "Connectors and connected controls"
            ),
            edition === "v4"
              ? text(
                  "Comprovar norma regional de conectores, ligação em rede/endereçamento e capacidade de resposta à procura ou tarifação horária da via v4.",
                  "Substantiate regional connector standards, networking/addressability and demand-response or time-of-use capability under the v4 pathway."
                )
              : text(
                  "Comprovar norma regional de conectores e critérios ENERGY STAR de funcionalidade conectada/resposta a sinais horários da edição adotada; não impor V2G da edição beta.",
                  "Substantiate regional connector standards and ENERGY STAR connected-functionality/time-of-use response criteria under the adopted release; do not impose the beta edition's V2G requirement."
                ),
            text(
              "Relatórios de conectores, manual de interfaces e ensaio de resposta",
              "Connector reports, interface manual and response test"
            )
          ),
        ]
      : []),
  ];
}
function curatedRows(
  categoryId: string,
  edition: "v4" | "v4.1"
): Presentation[] | undefined {
  if (["concrete", "precast-concrete"].includes(categoryId))
    return concreteRows;
  if (["rebar", "structural-steel"].includes(categoryId)) return steelRows;
  if (
    [
      "facade-panels",
      "glazing",
      "facade-frames",
      "insulation",
      "external-doors",
      "roof-insulation",
      "metal-roof",
      "roof-membrane",
    ].includes(categoryId)
  )
    return [
      envelopeIdentity,
      envelopeEpd,
      envelopeCarbon,
      categoryId === "roof-membrane" ? roofSolar : envelopeThermal,
      ...(categoryId === "metal-roof" ? [roofSolar] : []),
    ];
  if (
    [
      "sealants",
      "paint",
      "paint-flat",
      "paint-nonflat",
      "primers",
      "adhesives",
      "floor-finish",
    ].includes(categoryId)
  )
    return vocRows;
  if (
    ["handwash-faucet", "kitchen-faucet", "showers", "wc", "urinals"].includes(
      categoryId
    )
  )
    return waterRows(categoryId);
  if (["lighting", "interior-lighting"].includes(categoryId))
    return lightingRows(categoryId === "interior-lighting");
  if (["evse", "ev-ready"].includes(categoryId))
    return evRows(categoryId, edition);
  return undefined;
}

// Exact library IDs only. A missing category/edition profile is left absent,
// never aliased to a similar category or transported from a historical version.
const profileIds: Record<string, Partial<Record<"v4" | "v4.1", string[]>>> = {
  "paint-flat": { v4: ["r1113-2011-flats"] },
  "paint-nonflat": { v4: ["r1113-2011-nonflat"] },
  paint: { v4: ["r1113-2011-industrial-maintenance"] },
  primers: { v4: ["r1113-2011-primers-sealers-undercoaters"] },
  "floor-finish": { v4: ["r1113-2011-floor-coatings"] },
  adhesives: {
    v4: [
      "r1168-2005-carpet-adhesive",
      "r1168-2005-ceramic-tile-adhesive",
      "r1168-2005-rubber-floor-adhesive",
    ],
    "v4.1": ["r1168-2017-multipurpose-construction"],
  },
  sealants: {
    v4: ["r1168-2005-architectural-sealant"],
    "v4.1": ["r1168-2017-other-architectural-sealants-2019"],
  },
};

// Most guide evidence labels are PT / EN pairs. VOC-source labels are EN-only.
const portugueseEvidence: Record<string, string> = {
  "LEED registration record and rating-system adaptation":
    "Registo LEED e adaptação do sistema",
  "Selected credit release and applicable addenda":
    "Edição do crédito escolhida e adendas aplicáveis",
  "LEED Online credit-substitution record, if used":
    "Registo de substituição no LEED Online, se utilizado",
  "Dated standards and project-specific GBCI ruling, if needed":
    "Normas datadas e decisão GBCI específica do projeto, se necessária",
  "Manufacturer category declaration and product label":
    "Declaração de categoria do fabricante e rótulo do produto",
  "Technical data sheet describing intended uses":
    "Ficha técnica com usos previstos",
  "Drawings locating the waterproofing membrane and application areas":
    "Desenhos da membrana de impermeabilização e áreas de aplicação",
  "Product-category mapping for the selected LEED release":
    "Mapa de categorias de produto para a edição LEED escolhida",
  "Ready-to-use regulatory VOC declaration in g/L":
    "Declaração de teor regulamentar de COV em g/L pronto a usar",
  "Mix ratio, thinning instructions and tinting information":
    "Proporção de mistura, instruções de diluição e informação de tintagem",
  "VOC test report or manufacturer calculation with method and edition":
    "Relatório de ensaio de COV ou cálculo do fabricante com método e edição",
  "Low-solids and reactive-diluent determination, if applicable":
    "Determinação de baixo teor de sólidos e diluentes reativos, se aplicável",
  "Exempt-compound disclosure and safety data sheet":
    "Divulgação de compostos isentos e ficha de segurança",
  "Rule 1113 edition and applicable table row/date column":
    "Edição da regra 1113 e linha/coluna de data aplicável",
  "Manufacturer justification of coating classification":
    "Justificação do fabricante para a classificação do revestimento",
  "Ready-to-use regulatory VOC content and laboratory method":
    "Teor regulamentar de COV pronto a usar e método laboratorial",
  "Colorant declaration where relevant":
    "Declaração de corantes quando relevante",
  "Rule 1168 edition, category and effective-date column":
    "Edição da regra 1168, categoria e coluna de data efetiva",
  "Manufacturer adhesive-category declaration":
    "Declaração da categoria de adesivo pelo fabricante",
  "Regulatory VOC content of the ready-to-use adhesive":
    "Teor regulamentar de COV do adesivo pronto a usar",
  "Consumer-product or aerosol regulatory pathway, if applicable":
    "Via regulamentar de produto de consumo ou aerossol, se aplicável",
  "Sealant and separate primer technical data sheets":
    "Fichas técnicas do selante e do primário separado",
  "Manufacturer regulatory-category and substrate declaration":
    "Declaração do fabricante de categoria regulamentar e substrato",
  "Ready-to-use VOC values for each component/product":
    "Valores de COV prontos a usar por componente/produto",
  "Applicable Rule 1168 table and effective-date evidence":
    "Tabela aplicável da regra 1168 e prova da data efetiva",
  "Product-specific CDPH compliance certificate or manufacturer statement":
    "Certificado CDPH específico do produto ou declaração do fabricante",
  "Laboratory report/summary identifying version, date and modeled scenario":
    "Relatório/resumo laboratorial com versão, data e cenário modelado",
  "Wet-applied mass per area and 336-hour TVOC range":
    "Massa aplicada em húmido por área e intervalo de COV totais às 336 horas",
  "Laboratory and certification-body accreditation evidence":
    "Prova de acreditação do laboratório e da entidade certificadora",
  "Selected historical alternative pathway or ACP, if used":
    "Via histórica alternativa ou ACP escolhida, se utilizada",
  "Complete installed-product register for each pursued category":
    "Registo completo de produtos instalados por categoria pretendida",
  "Actual volumes or surface areas and denominator reconciliation":
    "Volumes ou áreas reais e conciliação do denominador",
  "Separate VOC-content budget, if needed":
    "Orçamento separado de teor de COV, se necessário",
  "Selected-version Low-Emitting Materials calculator":
    "Calculador de materiais de baixa emissão da versão escolhida",
  "Project-level category/assembly calculations and review outcome":
    "Cálculos de categorias/conjuntos do projeto e resultado da revisão",
  "Product-specific submittals and accepted substitutions":
    "Documentos específicos do produto e substituições aceites",
  "Delivery/install records and verified quantities when available":
    "Registos de entrega/instalação e quantidades verificadas quando disponíveis",
  "Document issue/expiry dates and covered product list":
    "Datas de emissão/validade e lista de produtos abrangidos",
  "GBCI project review decision, if available":
    "Decisão de revisão GBCI do projeto, se disponível",
  "Separate EPD and carbon-assessment records, if available":
    "Registos separados de DAP e avaliação de carbono, se disponíveis",
};
function evidenceLabel(label: string, language: Language): string {
  const divider = label.indexOf(" / ");
  if (divider >= 0)
    return (
      language === "pt" ? label.slice(0, divider) : label.slice(divider + 3)
    ).trim();
  return language === "pt" ? (portugueseEvidence[label] ?? label) : label;
}
function firstSentence(value: string): string {
  // Do not split decimals, version numbers or URLs at their full stops.
  return value.match(/^[\s\S]*?[.!?](?=\s|$)/)?.[0] ?? value;
}

/** Presentation-only supplier sheet. All routing and check identities come from
 * materialScanPreview. Never use rows/referenceProfiles to determine a pass.
 * Project text remains verbatim and is not converted into a numeric comparator.
 */
export function materialRequirementSheet(
  categoryId: string,
  version: string,
  credits: ProcurementCredit[],
  certificationId: number,
  language: Language
): MaterialRequirementSheet {
  const preview = materialScanPreview(
    categoryId,
    version,
    credits,
    certificationId,
    language
  );
  const edition = procurementLeedVersion(version);
  const projectRows: MaterialRequirementRow[] = preview.suggestedCredits
    .filter(credit => preview.creditIds.includes(credit.id))
    .map(credit => ({
      id: `project:${credit.id}`,
      parameter: `${credit.itemCode || ""} ${credit.title || ""}`.trim(),
      expected: credit.requirements!,
      document: text(
        "Evidência do fornecedor para o requisito registado do projeto",
        "Supplier evidence for the project's registered requirement"
      )[language],
      checkIds: preview.registered
        .filter(check => check.creditId === credit.id)
        .map(check => check.id),
      kind: "project",
      sourceUrl: credit.sourceEvidenceUrl || "",
      fullText: credit.requirements!,
    }));
  const allChecks: MaterialRequirementCheck[] = [
    ...preview.registered.map(check => ({
      id: check.id,
      title: check.title,
      detail: check.requirement,
      documents: [],
      kind: "project" as const,
      sourceUrl: check.sourceUrl,
      creditId: check.creditId,
    })),
    ...preview.preparatory.map(check => ({
      id: check.id,
      title: check.title,
      detail: check.detail,
      documents: check.documents.map(label => evidenceLabel(label, language)),
      kind: "documentary" as const,
      sourceUrl: check.sourceUrl,
      revision: check.revision,
    })),
  ];
  const checkById = new Map(allChecks.map(check => [check.id, check]));
  const curated = edition ? curatedRows(categoryId, edition) : undefined;
  const supplierRows: MaterialRequirementRow[] = curated
    ? curated
        .filter(item => item.checkIds.every(id => checkById.has(id)))
        .map(item => ({
          id: `sheet:${categoryId}:${item.id}`,
          parameter: item.parameter[language],
          expected: item.expected[language],
          document: item.document[language],
          checkIds: [...item.checkIds],
          kind: item.kind ?? "documentary",
          sourceUrl: checkById.get(item.checkIds[0])!.sourceUrl,
          fullText: item.checkIds
            .map(id => checkById.get(id)!.detail)
            .join("\n\n"),
        }))
    : allChecks
        .filter(check => check.kind === "documentary")
        .slice(0, 5)
        .map(check => ({
          id: check.id,
          parameter: check.title,
          expected: firstSentence(check.detail),
          document: check.documents.join("; "),
          checkIds: [check.id],
          kind: "documentary",
          sourceUrl: check.sourceUrl,
          fullText: check.detail,
        }));
  const allowedProfiles = edition
    ? (profileIds[categoryId]?.[edition] ?? [])
    : [];
  const referenceProfiles: MaterialReferenceProfile[] = preview.guides
    .flatMap(guide => guide.profiles ?? [])
    .filter(profile => allowedProfiles.includes(profile.id))
    .map(profile => ({
      id: profile.id,
      title: profile.title[language],
      value: profile.value,
      unit: profile.unit,
      scope: profile.scope[language],
      sourceUrl: profile.sourceUrl,
      optional: true,
      binding: false,
    }));
  return {
    rows: [...projectRows, ...supplierRows],
    referenceProfiles,
    allChecks,
    missing: {
      creditIds: [...preview.missingRequirements],
      ambiguousCreditIds: Array.from(
        new Set(preview.ambiguousCredits.map(credit => credit.id))
      ),
      noProjectRequirements: projectRows.length === 0,
      unsupportedVersion: !preview.supportedVersion,
      unknownCategory: !preview.category,
    },
    supportedVersion: preview.supportedVersion,
    hasProjectRequirements: projectRows.length > 0,
  };
}
