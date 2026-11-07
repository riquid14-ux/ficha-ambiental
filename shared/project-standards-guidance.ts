import { getStandard } from "./standards-catalog";
import { LEED_MATERIAL_LIBRARY } from "./leed-material-library";
import { technicalMatrixChecks } from "./project-standards-technical";
import type { ProjectReferenceDefinition } from "./project-standards-definitions";
import {
  getMaterialGuides,
  LEED_MATERIAL_GUIDES,
} from "./leed-material-guides";
import {
  matrixHasMatch,
  orangeReference,
  type MatrixCellInput,
  type MatrixColumn,
  type MatrixRow,
} from "./project-standards-matrix";

export type MatrixGuidance = {
  scope: string;
  checks: {
    id: string;
    title: string;
    detail: string;
    reference: string;
    documents: string[];
  }[];
  sources: { title: string; url: string }[];
  documents: string[];
  reference: string;
  suggested: boolean;
};
const text = (value: { pt: string; en: string }, lang: "pt" | "en") =>
  value[lang];
const unique = (values: string[]) =>
  Array.from(new Set(values.filter(Boolean)));
/** These are bilingual display labels, never normative text translations. */
export function guideDocumentLabel(value: string, lang: "pt" | "en") {
  const parts = value.split(" / ");
  return parts.length === 2 ? parts[lang === "en" ? 1 : 0] : value;
}
function familiesFor(row: MatrixRow, standardId: string): string[] {
  const element = row.templateId || row.id;
  if (element === "induction")
    return ["competence", "communication", "document-control"];
  if (element === "climate") return ["risk", "technical-design", "objectives"];
  if (element === "waste")
    return ["risk", "operational-control", "procurement", "compliance"];
  if (element === "environment-handover")
    return [
      "operational-control",
      "competence",
      "document-control",
      "monitoring",
    ];
  if (standardId === "iso-50001") {
    if (["bms", "actuators-controls"].includes(element))
      return ["operational-control", "monitoring"];
    if (["energy-meters", "water-flowmeters"].includes(element))
      return ["monitoring", "inventory"];
    return ["technical-design", "procurement", "operational-control"];
  }
  if (standardId === "iso-14001") {
    if (["bms", "energy-meters", "water-flowmeters"].includes(element))
      return ["monitoring", "operational-control", "inventory"];
    if (
      ["estrutura", "fachada", "cobertura", "salas_servidores"].includes(
        row.area
      )
    )
      return ["risk", "technical-design", "procurement"];
    return ["risk", "operational-control", "procurement"];
  }
  if (["iso-14040", "iso-14064", "iso-14060"].includes(standardId))
    return ["inventory", "monitoring", "technical-design"];
  if (standardId === "iso-20400") return ["procurement", "risk", "inventory"];
  if (standardId === "iso-27001")
    return ["operational-control", "technical-design", "risk", "monitoring"];
  if (["iso-14090", "iso-31000", "iso-22301"].includes(standardId))
    return ["risk", "emergency", "operational-control"];
  return [
    "technical-design",
    "procurement",
    "operational-control",
    "inventory",
  ];
}
function elementAction(
  row: MatrixRow,
  standardId: string,
  family: string,
  lang: "pt" | "en"
) {
  const element = row.templateId || row.id;
  const en = lang === "en";
  if (standardId === "iso-50001" && element === "interior-lighting")
    return en
      ? "For these luminaires: record full-system input power, quantities, zones, operating hours and occupancy/daylight controls. Compare the specified and supplied solution in the lighting energy calculation; verify the installed control settings and tests. ISO 50001 does not prescribe a universal lm/W threshold."
      : "Para estas luminárias: registar potência de entrada do sistema completo, quantidades, zonas, horários e controlos de presença/luz natural. Comparar a solução especificada e fornecida no cálculo energético de iluminação; verificar parametrização e testes dos controlos instalados. A ISO 50001 não impõe um limiar universal de lm/W.";
  if (standardId === "iso-50001" && element === "bms")
    return en
      ? "For this BMS: identify the energy meters and controlled systems, points and units, collection interval, operating sequences, setpoints, alarms and trend retention. Demonstrate communication, reliable readings and functional tests; an installed BMS alone does not demonstrate energy improvement."
      : "Para este BMS: identificar os contadores e sistemas controlados, pontos e unidades, intervalo de recolha, sequências, setpoints, alarmes e retenção das tendências. Demonstrar comunicação, leituras fiáveis e testes funcionais; ter BMS instalado não comprova, por si só, melhoria energética.";
  if (standardId === "iso-14001" && element === "concrete")
    return en
      ? "For each concrete mix and plant: identify strength/exposure grade, volumes, binder/SCM composition, origin and delivery traceability. Evaluate environmental aspects, wash water and concrete waste, and document the approved environmental procurement/design criteria. A matching verified EPD may support life-cycle assessment; it is not a universal ISO 14001 product requirement."
      : "Para cada formulação e central de betão: identificar classe de resistência/exposição, volumes, composição do ligante/adições, origem e rastreabilidade das entregas. Avaliar aspetos ambientais, águas de lavagem e resíduos de betão e documentar os critérios ambientais aprovados para compras/projeto. Uma EPD verificada e correspondente pode apoiar a avaliação de ciclo de vida; não é uma exigência universal de produto da ISO 14001.";
  if (element === "induction")
    return en
      ? "Define the induction content for this project's activities, roles and controls; retain the version delivered, participant records and an appropriate competence/understanding assessment. A read acknowledgement alone is not evidence of learning."
      : "Definir o conteúdo da indução para as atividades, funções e controlos deste projeto; guardar versão ministrada, participantes e avaliação adequada de competência/compreensão. A confirmação de leitura não comprova aprendizagem.";
  const template = LEED_MATERIAL_LIBRARY.find(
    item => item.id === row.templateId
  );
  const description = template
    ? en
      ? template.descriptionEn || template.description
      : template.description
    : row.label;
  const materialData = template
    ? en
      ? template.evidenceEn || template.evidence
      : template.evidence
    : "";
  const action =
    family === "monitoring"
      ? en
        ? "Identify measurement points, units, methods, frequency, calibration and validation for this element."
        : "Identificar pontos de medição, unidades, métodos, frequência, calibração e validação deste elemento."
      : family === "procurement"
        ? en
          ? "Record this element's approved procurement criteria and verify the supplier evidence against the actual supplied model."
          : "Registar os critérios de compra aprovados para este elemento e verificar a evidência do fornecedor face ao modelo efetivamente fornecido."
        : family === "technical-design"
          ? en
            ? "Record the element's design criteria, alternatives, design review and acceptance tests."
            : "Registar os critérios de conceção do elemento, alternativas, revisão de projeto e ensaios de aceitação."
          : family === "risk"
            ? en
              ? "Assess the element's relevant environmental/safety/continuity aspects within the scope of this standard and record the necessary controls."
              : "Avaliar os aspetos ambientais/segurança/continuidade relevantes do elemento no âmbito desta norma e registar os controlos necessários."
            : en
              ? "Identify the actual supplied element, its operating controls, traceable records and handover evidence."
              : "Identificar o elemento efetivamente fornecido, os seus controlos operacionais, registos rastreáveis e evidências de entrega.";
  return `${description}\n${action}${materialData ? `\n${en ? "Data/evidence to collect for this material" : "Dados/evidências a recolher deste material"}: ${materialData}` : ""}`;
}
function elementDocuments(row: MatrixRow, lang: "pt" | "en") {
  const template = LEED_MATERIAL_LIBRARY.find(
    item => item.id === row.templateId
  );
  if (template)
    return [
      lang === "en"
        ? template.evidenceEn || template.evidence
        : template.evidence,
    ];
  if (row.id === "induction")
    return [
      lang === "en"
        ? "Induction presentation/version; attendance and competence assessment records."
        : "Apresentação/versão da indução; registo de participantes e avaliação de competência.",
    ];
  if (row.id === "waste")
    return [
      lang === "en"
        ? "Construction waste plan; collection records/e-GAR; weights, operators and destinations; calculation report."
        : "Plano de resíduos de construção; recolhas/e-GAR; pesagens, operadores e destinos; relatório de cálculo.",
    ];
  if (row.id === "environment-handover")
    return [
      lang === "en"
        ? "As-built records; operation/maintenance manuals; commissioning reports; training and handover records."
        : "As-built; manuais de operação/manutenção; relatórios de commissioning; formação e registo de entrega.",
    ];
  return [
    lang === "en"
      ? "Documented scope, criteria, design/operating records and reasoned applicability decision for this element."
      : "Âmbito documentado, critérios, registos de projeto/operação e decisão fundamentada de aplicabilidade deste elemento.",
  ];
}
function implementationDocuments(
  row: MatrixRow,
  family: string,
  lang: "pt" | "en"
) {
  const en = lang === "en";
  const element = row.templateId || row.id;
  const specific =
    element === "interior-lighting"
      ? family === "technical-design"
        ? en
          ? "Lighting design calculation: installed power, zones, schedules and controls; design review."
          : "Cálculo de projeto de iluminação: potência instalada, zonas, horários e controlos; revisão do projeto."
        : family === "procurement"
          ? en
            ? "Luminaire supplier comparison, energy/life-cycle criteria and acceptance of the supplied model."
            : "Comparação de fornecedores de luminárias, critérios energéticos/ciclo de vida e aceitação do modelo fornecido."
          : en
            ? "Lighting control settings, occupancy/daylight test records and operating schedule."
            : "Parametrização dos controlos de iluminação, testes de presença/luz natural e horário de operação."
      : element === "bms"
        ? family === "monitoring"
          ? en
            ? "BMS metering map, data dictionary/units, timestamped trends, validation/calibration and EnPI baseline methodology."
            : "Mapa de medição BMS, dicionário de dados/unidades, tendências datadas, validação/calibração e metodologia de linha de base dos EnPI."
          : en
            ? "BMS sequence descriptions, setpoints, alarm/trend configuration and signed functional test records."
            : "Descrição das sequências BMS, setpoints, configuração de alarmes/tendências e registos assinados dos testes funcionais."
        : element === "concrete"
          ? family === "risk"
            ? en
              ? "Concrete environmental aspects assessment, wash-water/waste controls and supplier/transport traceability."
              : "Avaliação dos aspetos ambientais do betão, controlos de águas de lavagem/resíduos e rastreabilidade de fornecedor/transporte."
            : en
              ? "Approved concrete mix design and environmental procurement criteria; volumes/delivery tickets and corresponding EPD if used in the project assessment."
              : "Mix design aprovado e critérios ambientais de compra do betão; volumes/guias de entrega e EPD correspondente se usada na avaliação do projeto."
          : family === "technical-design"
            ? en
              ? "Design criteria and review/acceptance records specifically for this element."
              : "Critérios de conceção e registos de revisão/aceitação específicos deste elemento."
            : family === "procurement"
              ? en
                ? "Supplier assessment, approved procurement specification and acceptance of this supplied element."
                : "Avaliação do fornecedor, especificação de compra aprovada e aceitação deste elemento fornecido."
              : family === "monitoring"
                ? en
                  ? "Measurement/validation plan and traceable monitoring records for this element."
                  : "Plano de medição/validação e registos de monitorização rastreáveis deste elemento."
                : en
                  ? "Relevant operating/risk controls and traceable implementation records for this element."
                  : "Controlos operacionais/de risco relevantes e registos rastreáveis da implementação deste elemento.";
  return unique([...elementDocuments(row, lang), specific]);
}
function catalogueMatrixGuidance(
  row: MatrixRow,
  column: MatrixColumn,
  cell: MatrixCellInput,
  projectCode: string,
  leedSystem: string | null,
  lang: "pt" | "en"
): MatrixGuidance {
  const en = lang === "en";
  const result: MatrixGuidance = {
    scope: "",
    checks: [],
    sources: [],
    documents: [],
    reference: "",
    suggested: true,
  };
  const template = LEED_MATERIAL_LIBRARY.find(
    item => item.id === row.templateId
  );
  const matched = matrixHasMatch(
    row,
    column,
    { ...cell, requirement: "", reference: "", status: "to_define" },
    projectCode,
    !!leedSystem
  );
  if (column.kind === "iso") {
    const standard = getStandard(column.standardId || "");
    result.scope = en
      ? "Project-level implementation guidance for the management system, not product certification or licensed normative text. Confirm the selected scope and edition."
      : "Orientação de aplicação ao projeto do sistema de gestão, não certificação do produto nem reprodução do texto normativo licenciado. Confirmar âmbito e edição selecionados.";
    if (!standard || !matched) {
      result.scope = en
        ? "No safe automatic relation is defined for this element and ISO. A project-specific requirement can be recorded after checking the scope; no requirement is invented."
        : "Não está definida uma relação automática segura entre este elemento e esta ISO. Pode registar um requisito específico após verificar o âmbito; não é inventado um requisito.";
      return result;
    }
    const families = familiesFor(row, standard.id);
    const requirements = standard.requirements.filter(requirement =>
      families.includes(requirement.familyKey)
    );
    result.checks = requirements.map(requirement => ({
      id: requirement.id,
      title: text(requirement.title, lang),
      reference: `${standard.edition} · ${requirement.clause}`,
      detail: `${elementAction(row, standard.id, requirement.familyKey, lang)}\n\n${text(requirement.guideline, lang)}`,
      documents: implementationDocuments(row, requirement.familyKey, lang),
    }));
    result.sources = standard.sources.filter(source =>
      source.title.includes(standard.code)
    );
    result.reference = `${standard.edition} · ${unique(requirements.map(requirement => requirement.clause)).join("; ")}`;
  } else if (column.kind === "leed") {
    result.scope = en
      ? `Registered system: ${leedSystem || "not set"}. Preparation guidance only: confirm the project's pursued credit, option, registration date and addenda. No automatic product eligibility or points.`
      : `Sistema registado: ${leedSystem || "por definir"}. Orientação preparatória: confirmar crédito perseguido, opção, data de registo e adendas do projeto. Sem elegibilidade automática do produto nem pontos.`;
    // Existing sources cover BD+C v4/v4.1, not future systems such as v5 or O+M.
    if (
      !leedSystem ||
      !/v4(?:\.1)?\b/i.test(leedSystem) ||
      !/BD\+?C|building design/i.test(leedSystem)
    ) {
      result.scope += en
        ? " No matching reviewed material guide is available for this system; consult the registered system before applying these requirements."
        : " Não existe guia material revisto correspondente a este sistema; consultar o referencial registado antes de aplicar requisitos.";
      result.documents = elementDocuments(row, lang);
      return result;
    }
    let guides = getMaterialGuides({
      buildingArea: row.area,
      elementName: template?.elementName || row.label,
      materialFamily: template?.materialFamily,
    });
    const id = row.templateId || row.id;
    if (id === "interior-lighting")
      guides = guides.filter(guide => guide.id === "lighting");
    else if (["bms", "energy-meters", "ups"].includes(id))
      guides = guides.filter(guide => guide.id === "electrical");
    else if (row.id === "environment-handover")
      guides = LEED_MATERIAL_GUIDES.filter(
        guide => guide.id === "delivery-gates"
      );
    else if (!template) guides = [];
    else if (["eletrico", "arrefecimento", "geradores"].includes(row.area))
      guides = guides.filter(guide => guide.id !== "epd-carbon");
    const electricalChecks: Record<string, string[]> = {
      bms: [
        "electrical-version-boundary",
        "electrical-advanced-metering-bms",
        "electrical-fundamental-commissioning",
        "electrical-enhanced-monitoring",
      ],
      "energy-meters": [
        "electrical-version-boundary",
        "electrical-building-metering",
        "electrical-advanced-metering-bms",
      ],
      ups: [
        "electrical-version-boundary",
        "electrical-energy-it-process",
        "electrical-ups-elc",
        "electrical-fundamental-commissioning",
      ],
    };
    result.checks = guides.flatMap(guide =>
      guide.checks
        .filter(
          check =>
            !electricalChecks[id] ||
            electricalChecks[id].some(key => check.id === `${guide.id}:${key}`)
        )
        .map(check => ({
          id: check.id,
          title: text(check.title, lang),
          detail: `${template ? `${en ? template.descriptionEn || template.description : template.description}\n\n` : ""}${text(check.detail, lang)}`,
          reference: `${leedSystem} · ${text(guide.title, lang)}`,
          documents: unique([
            ...elementDocuments(row, lang),
            ...check.documents.map(document =>
              guideDocumentLabel(document, lang)
            ),
          ]),
        }))
    );
    result.sources = guides
      .flatMap(guide => guide.sources)
      .filter(
        (source, index, sources) =>
          sources.findIndex(other => other.url === source.url) === index
      );
    result.reference = `${leedSystem} · ${template ? (en ? template.leedFocusEn || template.leedFocus : template.leedFocus) : row.label}`;
    if (!result.checks.length && row.id === "waste")
      result.checks.push({
        id: "waste",
        title: en
          ? "Construction waste management"
          : "Gestão de resíduos de construção",
        reference: leedSystem,
        detail: en
          ? "Document the project's waste streams, operators, destinations and calculation method against the pursued waste credit in the registered system; do not equate waste collection with recycling."
          : "Documentar fluxos de resíduos, operadores, destinos e método de cálculo face ao crédito de resíduos perseguido no sistema registado; não equiparar recolha a reciclagem.",
        documents: elementDocuments(row, lang),
      });
  } else if (column.kind === "standard" || column.kind === "directive") {
    const checks = technicalMatrixChecks(
      row.templateId || row.id,
      column,
      lang
    );
    result.scope = en
      ? "Technical preparation checklist. Confirm the edition, national annex, project design and legal applicability; this is not an approved specification. Project-specific limits must be sourced and reviewed."
      : "Lista técnica de preparação. Confirmar edição, anexo nacional, projeto e aplicabilidade legal; não é uma especificação aprovada. Os limites próprios do projeto exigem fonte e revisão.";
    result.checks = checks.map(({ sources: _sources, ...check }) => check);
    result.sources = checks
      .flatMap(check => check.sources)
      .filter(
        (source, index, sources) =>
          sources.findIndex(other => other.url === source.url) === index
      );
    result.reference = unique(checks.map(check => check.reference)).join("; ");
    if (!checks.length) {
      result.scope = en
        ? "No reviewed technical checklist is mapped to this reference and element. Record the exact document, edition and project scope; no limits are inferred."
        : "Não existe lista técnica revista ligada a esta referência e elemento. Registar o documento exato, edição e âmbito do projeto; não são inferidos limites.";
      result.documents = elementDocuments(row, lang);
    }
  } else if (
    column.id === "nscale" ||
    (column.kind === "client" && column.label.trim().toUpperCase() === "NSCALE")
  ) {
    result.scope = en
      ? "NSCALE is assigned to SIN02. The original customer specification and revision are not available in this catalogue; record them before defining project limits. Orange requirements are not reused."
      : "NSCALE está associado ao SIN02. O caderno original do cliente e a revisão não estão disponíveis neste catálogo; registar antes de definir limites do projeto. Não são reutilizados requisitos Orange.";
    result.documents = [
      en
        ? "NSCALE customer specification, revision and approved SIN02 applicability."
        : "Caderno de requisitos NSCALE, revisão e aplicabilidade aprovada ao SIN02.",
      ...elementDocuments(row, lang),
    ];
  } else if (column.id === "orange") {
    const orange = orangeReference(row, projectCode, lang);
    result.scope =
      orange?.scope ||
      (en
        ? "No specific customer requirement was identified in the supplied internal summary. Provide the original customer document and project applicability."
        : "Não foi identificado requisito cliente específico no resumo interno enviado. Indicar documento original do cliente e aplicabilidade ao projeto.");
    if (orange) {
      result.reference = `Orange ${orange.ids} · ${en ? "internal summary; customer scope unconfirmed" : "resumo interno; âmbito cliente por confirmar"}`;
      result.checks = [
        {
          id: "orange",
          title: en
            ? "Customer reference — verify original"
            : "Referência cliente — confirmar original",
          reference: result.reference,
          detail: orange.text,
          documents: [
            en
              ? "Original customer requirement, revision and project scope/approval."
              : "Requisito original do cliente, revisão e âmbito/aprovação do projeto.",
            ...elementDocuments(row, lang),
          ],
        },
      ];
    }
  } else {
    result.scope = en
      ? "This column has no authenticated standard/directive document attached. Record the exact reference, revision and applicability. The documents below support preparation, not a newly inferred legal obligation."
      : "Esta coluna não tem documento de norma/diretiva autenticado associado. Registar referência exata, revisão e aplicabilidade. Os documentos abaixo apoiam a preparação, não uma obrigação legal inferida.";
    result.documents = elementDocuments(row, lang);
  }
  result.documents = unique([
    ...result.documents,
    ...result.checks.flatMap(check => check.documents),
  ]);
  return result;
}
/** Project overrides replace one locale, never the corporate catalogue or an assessment. */
export function matrixGuidance(
  row: MatrixRow,
  column: MatrixColumn,
  cell: MatrixCellInput,
  projectCode: string,
  leedSystem: string | null,
  lang: "pt" | "en",
  definition?: ProjectReferenceDefinition
): MatrixGuidance {
  const content = definition?.[lang];
  if (!content)
    return catalogueMatrixGuidance(
      row,
      column,
      cell,
      projectCode,
      leedSystem,
      lang
    );
  return {
    ...structuredClone(content),
    documents: unique([
      ...content.documents,
      ...content.checks.flatMap(check => check.documents),
    ]),
    suggested: true,
  };
}
export function matrixGuidanceDraft(guidance: MatrixGuidance) {
  return {
    requirement: guidance.checks
      .map(check => `${check.reference}\n${check.title}\n${check.detail}`)
      .join("\n\n")
      .slice(0, 5000),
    reference: guidance.reference.slice(0, 1000),
    sourceUrl: guidance.sources[0]?.url || "",
    evidence: "",
  };
}
