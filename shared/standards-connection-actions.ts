import type { StandardsReuseLink } from "./standards-reuse";
import type { LocalText, StandardFamily } from "./standards-types";

export type ConnectionActionSummary = {
  reuseBullets: string[];
  extraBullets: string[];
  /** Partial inventory links and same-family suggestions are not equivalence. */
  possibleSupport: boolean;
};

type PairActions = {
  qualityId: string;
  environmentalId: string;
  reuse: LocalText[];
  toQuality: LocalText[];
  toEnvironment: LocalText[];
};
const text = (pt: string, en: string): LocalText => ({ pt, en });

/** Short preparation actions for the exact pairs in standards-reuse, not approval checks. */
const PAIR_ACTIONS: Partial<Record<StandardFamily, PairActions>> = {
  context: {
    qualityId: "context-scope-interested-parties",
    environmentalId: "definir-contexto-e-ambito-sga",
    reuse: [
      text(
        "Mapa, limites, partes interessadas e interfaces por fase.",
        "Map, boundaries, interested parties and phase interfaces."
      ),
    ],
    toQuality: [
      text(
        "Identificar requisitos do cliente, contratos e serviços incluídos.",
        "Identify customer requirements, contracts and included services."
      ),
      text(
        "Definir âmbito do SGQ, interfaces e exclusões justificadas.",
        "Define QMS scope, interfaces and justified exclusions."
      ),
    ],
    toEnvironment: [
      text(
        "Registar condições de energia, água, clima, comunidade e licenças.",
        "Record energy, water, climate, community and permit conditions."
      ),
      text(
        "Definir controlo e influência do SGA e necessidades ambientais das partes interessadas.",
        "Define EMS control and influence and interested parties' environmental needs."
      ),
    ],
  },
  leadership: {
    qualityId: "leadership-quality-policy-roles",
    environmentalId: "assegurar-lideranca-politica-responsabilidades",
    reuse: [
      text(
        "Matriz RACI, circuito de aprovação e registo de decisões.",
        "RACI matrix, approval workflow and decision register."
      ),
    ],
    toQuality: [
      text(
        "Aprovar e comunicar política da qualidade: cliente, requisitos e melhoria.",
        "Approve and communicate quality policy: customers, requirements and improvement."
      ),
      text(
        "Atribuir autoridade de aceitação, escalamento e substitutos por fase.",
        "Assign acceptance and escalation authority and phase alternates."
      ),
    ],
    toEnvironment: [
      text(
        "Aprovar e comunicar política ambiental: protecção, poluição, obrigações e melhoria.",
        "Approve and communicate environmental policy: protection, pollution, obligations and improvement."
      ),
      text(
        "Atribuir responsabilidades do SGA e registar recursos e decisões ambientais.",
        "Assign EMS responsibilities and record environmental resources and decisions."
      ),
    ],
  },
  risk: {
    qualityId: "quality-risks-opportunities",
    environmentalId: "identificar-aspectos-impactes-ciclo-vida",
    reuse: [
      text(
        "Estrutura do registo de riscos, responsáveis, controlos e acções.",
        "Risk-register structure, owners, controls and actions."
      ),
    ],
    toQuality: [
      text(
        "Avaliar probabilidade e impacto na disponibilidade, desempenho, prazo e aceitação.",
        "Assess likelihood and impact on availability, performance, schedule and acceptance."
      ),
      text(
        "Registar análise dos sistemas críticos, respostas, oportunidades e eficácia.",
        "Record critical-system analysis, responses, opportunities and effectiveness."
      ),
    ],
    toEnvironment: [
      text(
        "Identificar aspectos e impactes no ciclo de vida, incluindo emergências e fornecedores.",
        "Identify life-cycle aspects and impacts, including emergencies and suppliers."
      ),
      text(
        "Justificar critérios de significância e avaliar energia, água, emissões e resíduos.",
        "Justify significance criteria and assess energy, water, emissions and waste."
      ),
    ],
  },
  objectives: {
    qualityId: "quality-objectives-plans",
    environmentalId: "definir-objectivos-indicadores-plano",
    reuse: [
      text(
        "Matriz de metas, indicadores, linha de base, recursos, responsáveis e prazos.",
        "Matrix of targets, indicators, baselines, resources, owners and deadlines."
      ),
    ],
    toQuality: [
      text(
        "Ligar metas aos requisitos do cliente e critérios de aceitação por fase.",
        "Link targets to customer requirements and phase acceptance criteria."
      ),
      text(
        "Completar plano da qualidade, ITPs, medição e resposta aos desvios.",
        "Complete the quality plan, ITPs, measurement and deviation responses."
      ),
    ],
    toEnvironment: [
      text(
        "Ligar metas a aspectos significativos e obrigações ambientais.",
        "Link targets to significant aspects and environmental obligations."
      ),
      text(
        "Definir bases de energia, água, carbono, resíduos e fugas, unidades e dados em falta.",
        "Define energy, water, carbon, waste and leak baselines, units and missing-data rules."
      ),
    ],
  },
  competence: {
    qualityId: "competence-awareness-resourcing",
    environmentalId: "manter-competencia-consciencia",
    reuse: [
      text(
        "Matriz por função, formação, qualificações, avaliação e validade.",
        "Role matrix, training, qualifications, assessment and validity."
      ),
    ],
    toQuality: [
      text(
        "Demonstrar competência prática para instalação, inspecção, testes e comissionamento.",
        "Demonstrate practical competence for installation, inspection, testing and commissioning."
      ),
      text(
        "Definir ferramentas, recursos e acções para lacunas de competência.",
        "Define tools, resources and actions for competence gaps."
      ),
    ],
    toEnvironment: [
      text(
        "Formar em política ambiental, riscos e resposta a incidentes.",
        "Train on environmental policy, risks and incident response."
      ),
      text(
        "Demonstrar competências e autorizações para refrigerantes, resíduos e químicos.",
        "Demonstrate competence and authorisations for refrigerants, waste and chemicals."
      ),
    ],
  },
  "document-control": {
    qualityId: "documented-information-lifecycle",
    environmentalId: "controlar-informacao-documentada",
    reuse: [
      text(
        "Procedimento documental, lista mestra, versões, acesso, distribuição e retenção.",
        "Document procedure, master list, versions, access, distribution and retention."
      ),
    ],
    toQuality: [
      text(
        "Incluir desenhos, especificações, transmittals, as-built e índice do dossier de qualidade.",
        "Include drawings, specifications, transmittals, as-built and the quality dossier index."
      ),
      text(
        "Definir verificação, aprovação e retirada de versões obsoletas no ponto de uso.",
        "Define checking, approval and removal of obsolete versions at point of use."
      ),
    ],
    toEnvironment: [
      text(
        "Incluir procedimentos do SGA e registos de leituras, inspecções, incidentes e acções.",
        "Include EMS procedures and reading, inspection, incident and action records."
      ),
      text(
        "Identificar âmbito e local de uso; proteger registos e distinguir cópias informativas.",
        "Identify scope and point of use; protect records and distinguish information copies."
      ),
    ],
  },
  "technical-design": {
    qualityId: "design-review-verification-validation",
    environmentalId: "integrar-ambiente-no-desenho",
    reuse: [
      text(
        "Matriz de requisitos, desenhos, premissas, interfaces e alterações de projecto.",
        "Requirements matrix, drawings, assumptions, interfaces and design changes."
      ),
    ],
    toQuality: [
      text(
        "Completar entradas e saídas técnicas com requisitos do cliente.",
        "Complete technical inputs and outputs with customer requirements."
      ),
      text(
        "Documentar verificação independente, validação por cenário e aprovação para construção.",
        "Document independent verification, scenario validation and construction approval."
      ),
    ],
    toEnvironment: [
      text(
        "Definir critérios de energia, água, materiais, emissões, ruído, biodiversidade e fim de vida.",
        "Define energy, water, materials, emissions, noise, biodiversity and end-of-life criteria."
      ),
      text(
        "Registar alternativas, especificação ambiental, verificações e desvios aprovados.",
        "Record alternatives, environmental specifications, checks and approved deviations."
      ),
    ],
  },
  procurement: {
    qualityId: "procurement-supplier-controls",
    environmentalId: "gerir-compras-fornecedores-cadeia",
    reuse: [
      text(
        "Cadastro e avaliação de fornecedores, contratos, entregáveis e subcontratação.",
        "Supplier register and evaluation, contracts, deliverables and subcontracting."
      ),
    ],
    toQuality: [
      text(
        "Definir pré-qualificação por risco, requisitos técnicos e critérios de aceitação.",
        "Define risk-based prequalification, technical requirements and acceptance criteria."
      ),
      text(
        "Registar inspecções de fábrica, certificados pertinentes, desempenho e falhas.",
        "Record factory inspections, relevant certificates, performance and failures."
      ),
    ],
    toEnvironment: [
      text(
        "Definir critérios ambientais de materiais, equipamentos, transporte, serviços e resíduos.",
        "Define environmental criteria for materials, equipment, transport, services and waste."
      ),
      text(
        "Obter declarações de materiais e destinos de resíduos; incluir reporting e incidentes no contrato.",
        "Obtain material declarations and waste destinations; include reporting and incidents in contracts."
      ),
    ],
  },
  "operational-control": {
    qualityId: "construction-installation-process-control",
    environmentalId: "controlar-obra-e-comissionamento",
    reuse: [
      text(
        "Métodos de trabalho, responsáveis, inspecções, testes e passagem à operação.",
        "Work methods, owners, inspections, tests and operational handover."
      ),
    ],
    toQuality: [
      text(
        "Completar ITPs, listas assinadas, tolerâncias, instrumentos calibrados e pontos de paragem.",
        "Complete ITPs, signed checklists, tolerances, calibrated instruments and hold points."
      ),
      text(
        "Registar testes, comissionamento, punch list e autorização de libertação e handover.",
        "Record tests, commissioning, punch lists and release and handover authorisation."
      ),
    ],
    toEnvironment: [
      text(
        "Preparar plano de obra: poeiras, ruído, águas, solos, resíduos, derrames e refrigerantes.",
        "Prepare a construction plan: dust, noise, water, soil, waste, spills and refrigerants."
      ),
      text(
        "Registar incidentes, manifestos de resíduos e testes de desempenho ambiental.",
        "Record incidents, waste manifests and environmental performance tests."
      ),
    ],
  },
  monitoring: {
    qualityId: "performance-monitoring-customer-satisfaction",
    environmentalId: "monitorizar-medir-calibrar-desempenho",
    reuse: [
      text(
        "Estrutura de KPIs, fontes, periodicidade, validação, alertas e tendências.",
        "KPI structure, sources, frequency, validation, alerts and trends."
      ),
    ],
    toQuality: [
      text(
        "Monitorizar qualidade, prazos, testes e defeitos com metas e acções.",
        "Monitor quality, schedules, tests and defects with targets and actions."
      ),
      text(
        "Recolher satisfação, reclamações e feedback do cliente, protegendo os dados.",
        "Collect customer satisfaction, complaints and feedback, protecting the data."
      ),
    ],
    toEnvironment: [
      text(
        "Definir pontos, frequência, métodos, unidades e limites das medições ambientais.",
        "Define environmental measurement points, frequency, methods, units and limits."
      ),
      text(
        "Ligar contadores, BMS e laboratório; registar calibração e qualidade dos dados.",
        "Link meters, BMS and laboratories; record calibration and data quality."
      ),
    ],
  },
  audit: {
    qualityId: "internal-audit-qms",
    environmentalId: "executar-auditoria-interna",
    reuse: [
      text(
        "Programa baseado no risco, planos, relatórios, amostras e auditores independentes.",
        "Risk-based programme, plans, reports, samples and independent auditors."
      ),
    ],
    toQuality: [
      text(
        "Definir âmbito e critérios do SGQ, requisitos do cliente e amostras por processo.",
        "Define QMS scope and criteria, customer requirements and process samples."
      ),
      text(
        "Ajustar frequência ao risco; registar constatações, responsáveis, prazos e eficácia.",
        "Adjust frequency to risk; record findings, owners, deadlines and effectiveness."
      ),
    ],
    toEnvironment: [
      text(
        "Definir critérios do SGA, aspectos significativos e obrigações de conformidade.",
        "Define EMS criteria, significant aspects and compliance obligations."
      ),
      text(
        "Ajustar frequência ao risco e adaptar entrevistas e amostras ambientais.",
        "Adjust frequency to risk and adapt environmental interviews and samples."
      ),
      text(
        "Registar constatações, causas, correcções, responsáveis, prazos e eficácia.",
        "Record findings, causes, corrections, owners, deadlines and effectiveness."
      ),
    ],
  },
  "management-review": {
    qualityId: "management-review-improvement-roadmap",
    environmentalId: "realizar-revisao-pela-gestao",
    reuse: [
      text(
        "Agenda, pacote de entrada, actas e registo de decisões, recursos e prazos.",
        "Agenda, input pack, minutes and decision, resource and deadline register."
      ),
    ],
    toQuality: [
      text(
        "Incluir KPIs de qualidade, cliente, fornecedores, auditorias do SGQ e riscos.",
        "Include quality KPIs, customers, suppliers, QMS audits and risks."
      ),
      text(
        "Registar avaliação do SGQ e decisões sobre objectivos, processos, recursos e resultados.",
        "Record the QMS assessment and decisions on objectives, processes, resources and results."
      ),
    ],
    toEnvironment: [
      text(
        "Incluir desempenho ambiental, conformidade, auditorias do SGA, aspectos e mudanças.",
        "Include environmental performance, compliance, EMS audits, aspects and changes."
      ),
      text(
        "Registar avaliação do SGA, metas, recursos, responsáveis e seguimento até ao fecho.",
        "Record the EMS assessment, targets, resources, owners and follow-up to closure."
      ),
    ],
  },
  improvement: {
    qualityId: "nonconformity-corrective-action",
    environmentalId: "corrigir-nao-conformidades-melhorar",
    reuse: [
      text(
        "Registo CAPA: facto, requisito, contenção, causa, acção, prazo e eficácia.",
        "CAPA register: facts, requirement, containment, cause, action, deadline and effectiveness."
      ),
    ],
    toQuality: [
      text(
        "Identificar requisito técnico violado, impacto na aceitação e concessões aprovadas.",
        "Identify the breached technical requirement, acceptance impact and approved concessions."
      ),
      text(
        "Registar re-teste, aprovação de encerramento e controlo da recorrência.",
        "Record retesting, closure approval and recurrence control."
      ),
    ],
    toEnvironment: [
      text(
        "Registar impacte, incidentes, incumprimentos, reclamações e contenção ambiental.",
        "Record environmental impacts, incidents, noncompliance, complaints and containment."
      ),
      text(
        "Demonstrar eficácia com tendências de KPIs, desempenho ambiental e lições aprendidas.",
        "Demonstrate effectiveness through KPI trends, environmental performance and lessons learned."
      ),
    ],
  },
  inventory: {
    qualityId: "asset-material-traceability",
    environmentalId: "manter-inventario-activos-fluxos",
    reuse: [
      text(
        "Identificadores, localização, estado e manutenção dos activos, conciliados com as-built e CMMS.",
        "Asset identifiers, location, status and maintenance, reconciled with as-built and CMMS."
      ),
    ],
    toQuality: [
      text(
        "Completar fabricante, modelo, série, lote, revisão e documentos desde recepção até operação.",
        "Complete manufacturer, model, serial, batch, revision and documents from receipt to operation."
      ),
      text(
        "Ligar certificados de conformidade, calibração e cadeia de custódia dos instrumentos.",
        "Link conformity and calibration certificates and instrument custody trails."
      ),
      text(
        "Registar substituições e baixas dos activos.",
        "Record asset replacements and retirements."
      ),
    ],
    toEnvironment: [
      text(
        "Completar capacidade, refrigerantes, combustíveis, químicos, emissões, contadores e requisitos legais.",
        "Complete capacity, refrigerants, fuels, chemicals, emissions, meters and legal requirements."
      ),
      text(
        "Preparar balanços de energia, água, materiais e resíduos.",
        "Prepare energy, water, material and waste balances."
      ),
      text(
        "Registar fugas e histórico de manutenção.",
        "Record leaks and maintenance history."
      ),
    ],
  },
};

/** New arrays on every call. Generic links retain every actual target evidence item verbatim. */
export function connectionActionSummary(
  link: StandardsReuseLink,
  language: keyof LocalText
): ConnectionActionSummary {
  const pair = PAIR_ACTIONS[link.targetRequirement.familyKey];
  const toQuality =
    link.targetStandard.id === "iso-9001" &&
    link.sourceStandard.id === "iso-14001" &&
    link.targetRequirement.id === pair?.qualityId &&
    link.sourceRequirement.id === pair?.environmentalId;
  const toEnvironment =
    link.targetStandard.id === "iso-14001" &&
    link.sourceStandard.id === "iso-9001" &&
    link.targetRequirement.id === pair?.environmentalId &&
    link.sourceRequirement.id === pair?.qualityId;
  if (pair && (toQuality || toEnvironment)) {
    return {
      reuseBullets: pair.reuse.map(item => item[language]),
      extraBullets: (toQuality ? pair.toQuality : pair.toEnvironment).map(
        item => item[language]
      ),
      possibleSupport: link.targetRequirement.familyKey === "inventory",
    };
  }
  return {
    reuseBullets: [],
    extraBullets: link.targetRequirement.evidence.map(item => item[language]),
    possibleSupport: true,
  };
}
