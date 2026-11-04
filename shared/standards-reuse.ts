import {
  assessmentFor,
  isStandardsScope,
  requirementIsVerified,
  safeIds,
} from "./standards-progress";
import type {
  LocalText,
  StandardAssessment,
  StandardDefinition,
  StandardEvidence,
  StandardFamily,
  StandardRequirement,
} from "./standards-types";

export type StandardsReuseLink = {
  sourceStandard: StandardDefinition;
  sourceRequirement: StandardRequirement;
  targetStandard: StandardDefinition;
  targetRequirement: StandardRequirement;
  commonBasis: LocalText;
  targetAdditions: LocalText;
  explicit: boolean;
};

export type StandardsReuseOffer = {
  link: StandardsReuseLink;
  assessment: StandardAssessment;
  documents: StandardEvidence[];
  unavailableIds: number[];
  sourceVerified: boolean;
};

const text = (pt: string, en: string): LocalText => ({ pt, en });
type PairGuidance = {
  qualityId: string;
  environmentalId: string;
  common: LocalText;
  toQuality: LocalText;
  toEnvironment: LocalText;
};

/**
 * Original preparation guidance grounded in the two standards-source catalogues.
 * These are opportunities to review and adapt documents, not normative clause
 * equivalence, a complete conformity checklist or transferable approval.
 * The thirteen explicit pairs exclude inventory: its asset overlap is partial.
 */
const ISO_PAIRS: Partial<Record<StandardFamily, PairGuidance>> = {
  context: {
    qualityId: "context-scope-interested-parties",
    environmentalId: "definir-contexto-e-ambito-sga",
    common: text(
      "Pode reutilizar o mapa do campus, os limites físicos e organizacionais, a lista de partes interessadas e o mapa de interfaces de projecto, obra e operação. Rever necessidades, entidades abrangidas, exclusões e data de revisão antes de adaptar a ficha de âmbito; o âmbito do SGA não define automaticamente o âmbito do SGQ.",
      "You may reuse the campus map, physical and organisational boundaries, interested-party list and design, construction and operations interface map. Review needs, covered entities, exclusions and review date before adapting the scope sheet; the EMS scope does not automatically define the QMS scope."
    ),
    toQuality: text(
      "Acrescentar necessidades e requisitos do cliente, contratos, serviços incluídos e modelo operacional que afectam a qualidade dos activos e serviços. Redigir a declaração de âmbito do SGQ com interfaces, exclusões justificadas, proprietário e data de revisão, e analisar o contexto do local e do contrato, além do contexto ambiental já registado.",
      "Add customer needs and requirements, contracts, included services and the operating model affecting asset and service quality. Write the QMS scope statement with interfaces, justified exclusions, owner and review date, and analyse the site and contract context in addition to the existing environmental context."
    ),
    toEnvironment: text(
      "Acrescentar condições de energia, água, clima, comunidade, licenças e cadeia de fornecimento, e as necessidades ambientais das partes interessadas. Delimitar controlo e influência do SGA por entidades, activos e fases, anexando mapa, interfaces, exclusões justificadas e data de aprovação; o âmbito da qualidade não cobre por si o contexto ambiental.",
      "Add energy, water, climate, community, permit and supply-chain conditions, and interested parties' environmental needs. Define EMS control and influence by entities, assets and phases, attaching a map, interfaces, justified exclusions and approval date; the quality scope alone does not cover environmental context."
    ),
  },
  leadership: {
    qualityId: "leadership-quality-policy-roles",
    environmentalId: "assegurar-lideranca-politica-responsabilidades",
    common: text(
      "Pode reutilizar a estrutura RACI, os intervenientes por fase, o circuito de aprovação e comunicação e o formato das actas de decisões e escalamentos. Confirmar a autoridade para cada domínio. Uma política ambiental não é uma política da qualidade, nem a política da qualidade substitui compromissos ambientais.",
      "You may reuse the RACI structure, phase stakeholders, approval and communication workflow and decision and escalation minute templates. Confirm authority for each domain. An environmental policy is not a quality policy, and a quality policy does not replace environmental commitments."
    ),
    toQuality: text(
      "Elaborar ou completar os compromissos específicos da política da qualidade: foco no cliente, cumprimento de requisitos, prevenção de falhas e melhoria. Obter aprovação e comunicação próprias; definir autoridade de aceitação, escalamento e substitutos por fase e registar decisões de qualidade.",
      "Prepare or complete quality-policy commitments: customer focus, fulfilment of requirements, failure prevention and improvement. Obtain its own approval and communication; define acceptance and escalation authority and phase alternates, and record quality decisions."
    ),
    toEnvironment: text(
      "Elaborar ou completar a política ambiental com protecção ambiental, prevenção da poluição, cumprimento das obrigações, melhoria e recursos. Obter assinatura e comunicação próprias; atribuir responsabilidades do SGA e documentar decisões de investimento que consideram impactes ambientais.",
      "Prepare or complete the environmental policy with environmental protection, pollution prevention, compliance obligations, improvement and resources. Obtain its own signature and communication; assign EMS responsibilities and document investment decisions considering environmental impacts."
    ),
  },
  risk: {
    qualityId: "quality-risks-opportunities",
    environmentalId: "identificar-aspectos-impactes-ciclo-vida",
    common: text(
      "Pode reutilizar a organização do registo por processo e fase, responsáveis, controlos existentes, acções e revisão. Aproveitar riscos de interfaces comuns, mas reavaliar causas, efeitos e critérios: significância ambiental e risco para a qualidade não são a mesma avaliação.",
      "You may reuse register organisation by process and phase, owners, existing controls, actions and review. Build on shared interface risks, but reassess causes, effects and criteria: environmental significance and quality risk are not the same assessment."
    ),
    toQuality: text(
      "Avaliar efeitos na disponibilidade, desempenho, segurança funcional, prazo e aceitação pelo cliente. Acrescentar probabilidade e impacto, FMEA ou análise de sistemas críticos, gatilhos, respostas e critérios de encerramento ligados ao pacote de trabalho; registar oportunidades e verificação de eficácia.",
      "Assess effects on availability, performance, functional safety, schedule and customer acceptance. Add likelihood and impact, FMEA or critical-system analysis, triggers, responses and closure criteria linked to the work package; record opportunities and effectiveness checks."
    ),
    toEnvironment: text(
      "Acrescentar aspectos, impactes e receptores em condições normais, anormais e de emergência ao longo do ciclo de vida. Definir pontuação e critérios de significância justificados para clima, biodiversidade, ruído, água, energia, refrigerantes e resíduos, incluindo impactes indirectos de fornecedores.",
      "Add aspects, impacts and receptors under normal, abnormal and emergency conditions across the life cycle. Define justified scoring and significance criteria for climate, biodiversity, noise, water, energy, refrigerants and waste, including indirect supplier impacts."
    ),
  },
  objectives: {
    qualityId: "quality-objectives-plans",
    environmentalId: "definir-objectivos-indicadores-plano",
    common: text(
      "Pode reutilizar a matriz de objectivos, indicadores, fórmulas, linha de base, metas, responsáveis, recursos e prazos, bem como o acompanhamento de desvios. Adaptar cada objectivo à sua origem e ao método de medição, em vez de transportar metas de um domínio para outro.",
      "You may reuse the objectives matrix, indicators, formulas, baselines, targets, owners, resources and deadlines, together with deviation tracking. Adapt each objective to its origin and measurement method rather than carrying targets from one domain to another."
    ),
    toQuality: text(
      "Ligar objectivos aos requisitos do cliente e critérios de aceitação por fase. Acrescentar plano da qualidade e ITPs, fontes e frequência de medição, registos face às metas e regras de reacção e aprovação para desvios de qualidade.",
      "Link objectives to customer requirements and phase acceptance criteria. Add the quality plan and inspection and test plans (ITPs), measurement sources and frequency, records against targets and response and approval rules for quality deviations."
    ),
    toEnvironment: text(
      "Ligar metas aos aspectos significativos e obrigações ambientais. Acrescentar linhas de base de energia, água, carbono, resíduos e fugas; distinguir métricas absolutas e de intensidade, unidades e regra para dados em falta, com progresso e decisões de recursos documentados.",
      "Link targets to significant aspects and environmental obligations. Add energy, water, carbon, waste and leak baselines; distinguish absolute and intensity metrics, units and missing-data rules, with documented progress and resource decisions."
    ),
  },
  competence: {
    qualityId: "competence-awareness-resourcing",
    environmentalId: "manter-competencia-consciencia",
    common: text(
      "Pode reutilizar a matriz de competências por função, os registos de formação e indução e a estrutura de pré-requisitos, experiência, autorização, avaliação e validade. Aproveitar qualificações comuns de equipas, empreiteiros e operadores apenas quando a actividade e a avaliação as suportam; presença em formação não prova por si competência noutro domínio.",
      "You may reuse the role-based competence matrix, training and induction records and the structure for prerequisites, experience, authorisation, assessment and validity. Reuse shared employee, contractor and operator qualifications only where the activity and assessment support them; training attendance alone does not prove competence in another domain."
    ),
    toQuality: text(
      "Acrescentar competências para tarefas críticas de instalação, inspecção, testes, comissionamento e operação que afectam a qualidade, com qualificação e avaliação prática demonstradas. Definir recursos, ferramentas e ambiente de trabalho, reciclagem e acção quando a competência não é demonstrada; autorizações ambientais não substituem estas qualificações.",
      "Add competence for critical installation, inspection, testing, commissioning and operational tasks affecting quality, with demonstrated qualifications and practical assessment. Define resources, tooling and work environment, refresher training and action when competence is not demonstrated; environmental authorisations do not replace these qualifications."
    ),
    toEnvironment: text(
      "Acrescentar consciência da política ambiental, riscos e resposta a incidentes, e competências ambientais para operação, manutenção, compras, obra e emergências. Documentar formação, avaliação e validade, incluindo autorizações específicas para manuseamento de refrigerantes, resíduos e químicos; qualificações técnicas de qualidade não as substituem.",
      "Add awareness of the environmental policy, risks and incident response, and environmental competence for operations, maintenance, procurement, construction and emergencies. Document training, assessment and validity, including specific refrigerant, waste and chemical handling authorisations; technical quality qualifications do not replace them."
    ),
  },
  "document-control": {
    qualityId: "documented-information-lifecycle",
    environmentalId: "controlar-informacao-documentada",
    common: text(
      "Pode reutilizar o procedimento de controlo documental, lista mestra, identificação, versões, aprovações, distribuição, acesso e retenção. Rever âmbito e locais de uso e proteger registos; o mesmo repositório não significa que os dossiers dos dois sistemas estejam completos.",
      "You may reuse the document-control procedure, master list, identification, versions, approvals, distribution, access and retention. Review scope and points of use and protect records; a shared repository does not mean both system dossiers are complete."
    ),
    toQuality: text(
      "Acrescentar desenhos, especificações, transmittals por revisão, as-built e índice do dossier de qualidade. Definir autor, verificador, aprovador, estado, alterações, disposição e regras para cópias impressas e retirada de versões obsoletas no ponto de uso.",
      "Add drawings, specifications, revision-controlled transmittals, as-built information and the quality dossier index. Define author, checker, approver, status, changes, disposition and rules for hard copies and removal of obsolete versions at point of use."
    ),
    toEnvironment: text(
      "Acrescentar procedimentos e formulários do SGA e registos protegidos de leituras, inspecções, incidentes e acções ambientais. Identificar âmbito, alterações e local de utilização de cada documento e distinguir documentos controlados de cópias informativas, com retenção adequada.",
      "Add EMS procedures and forms and protected environmental reading, inspection, incident and action records. Identify each document's scope, changes and place of use and distinguish controlled documents from information copies, with suitable retention."
    ),
  },
  "technical-design": {
    qualityId: "design-review-verification-validation",
    environmentalId: "integrar-ambiente-no-desenho",
    common: text(
      "Pode reutilizar a estrutura da matriz de requisitos rastreados para desenhos, premissas, interfaces, cálculos, revisões e controlo de alterações de projecto. Rever quais decisões e verificações cobrem efectivamente cada critério; aprovação ambiental não valida por si o desempenho técnico contratado.",
      "You may reuse the requirements-to-drawings matrix structure, assumptions, interfaces, calculations, reviews and design-change control. Review which decisions and checks actually cover each criterion; environmental approval alone does not validate contracted technical performance."
    ),
    toQuality: text(
      "Completar entradas e saídas de arquitectura, energia, refrigeração, rede, segurança e controlo com requisitos do cliente. Acrescentar verificações independentes e plano e relatórios de validação por cenário operacional, não conformidades, decisões técnicas e aprovação antes de libertar para construção.",
      "Complete architecture, power, cooling, network, security and controls inputs and outputs with customer requirements. Add independent verification and validation plans and reports by operational scenario, nonconformities, technical decisions and approval before construction release."
    ),
    toEnvironment: text(
      "Acrescentar critérios mínimos de energia, água, materiais, emissões, ruído, biodiversidade, manutenção e fim de vida. Documentar estudos de alternativas, especificação ambiental, verificações de desempenho, desvios e aprovações ambientais e requisitos para as-built e operação.",
      "Add minimum energy, water, material, emission, noise, biodiversity, maintenance and end-of-life criteria. Document alternatives studies, environmental specifications, performance checks, environmental deviations and approvals, and as-built and operational requirements."
    ),
  },
  procurement: {
    qualityId: "procurement-supplier-controls",
    environmentalId: "gerir-compras-fornecedores-cadeia",
    common: text(
      "Pode reutilizar o cadastro e avaliação de fornecedores, a estrutura de contratos, entregáveis, evidência exigida e controlo de subcontratação e alterações. Rever critérios de selecção e aceitação por domínio; certificados ou declarações ambientais não demonstram sozinhos qualidade técnica.",
      "You may reuse the supplier register and evaluation, contract structure, deliverables, required evidence and subcontracting and change control. Review domain-specific selection and acceptance criteria; environmental certificates or declarations alone do not demonstrate technical quality."
    ),
    toQuality: text(
      "Acrescentar pré-qualificação por risco e requisitos técnicos verificáveis nas ordens de compra, pontos de testemunho e critérios de aceitação. Exigir inspecções de fábrica, certificados de conformidade pertinentes, competências e registo de desempenho e tratamento de falhas.",
      "Add risk-based prequalification and verifiable technical purchase-order requirements, witness points and acceptance criteria. Require factory inspections, relevant conformity certificates, competence and performance and failure-treatment records."
    ),
    toEnvironment: text(
      "Acrescentar critérios ambientais obrigatórios e preferenciais para materiais, equipamentos, energia, água, transporte, serviços e resíduos. Exigir fichas técnicas, declarações de materiais e destinos de resíduos, cláusulas de desempenho/reporting, auditoria, incidentes e consequências por incumprimento.",
      "Add mandatory and preferred environmental criteria for materials, equipment, energy, water, transport, services and waste. Require technical sheets, material declarations and waste destinations, performance/reporting clauses, audit rights, incident handling and non-compliance consequences."
    ),
  },
  "operational-control": {
    qualityId: "construction-installation-process-control",
    environmentalId: "controlar-obra-e-comissionamento",
    common: text(
      "Pode reutilizar a organização dos métodos de trabalho por actividade, responsáveis, inspecções, evidência de testes e passagem formal à operação. Rever controlos e critérios de aceitação concretos: uma inspecção ambiental não é uma libertação técnica de um sistema.",
      "You may reuse activity-based work-method organisation, owners, inspections, test evidence and formal operational handover. Review actual controls and acceptance criteria: an environmental inspection is not a technical system release."
    ),
    toQuality: text(
      "Acrescentar ITPs, listas assinadas, pré-requisitos, sequência, instrumentos calibrados, testemunhas, tolerâncias e pontos de paragem. Documentar testes pré-funcionais, comissionamento, punch list e autorização de libertação e handover dos sistemas.",
      "Add ITPs, signed checklists, prerequisites, sequencing, calibrated instruments, witnesses, tolerances and hold points. Document pre-functional tests, commissioning, punch lists and system release and handover authorisations."
    ),
    toEnvironment: text(
      "Acrescentar plano de gestão ambiental da construção e controlos para escavação, poeiras, ruído, águas, solos, resíduos, derrames, refrigerantes e geradores. Registar incidentes, manifestos de resíduos, evidência fotográfica/medida, frequência, resposta a desvios e testes de desempenho ambiental.",
      "Add the construction environmental management plan and controls for excavation, dust, noise, water, soil, waste, spills, refrigerants and generators. Record incidents, waste manifests, photographic/measurement evidence, frequency, deviation responses and environmental performance tests."
    ),
  },
  monitoring: {
    qualityId: "performance-monitoring-customer-satisfaction",
    environmentalId: "monitorizar-medir-calibrar-desempenho",
    common: text(
      "Pode reutilizar a estrutura de KPIs com definição, fonte, responsável, periodicidade, validação, visualização, limiar de alerta e acção, e métodos de análise de tendências. Confirmar pertinência e fiabilidade dos dados; indicadores ambientais não medem por si satisfação do cliente.",
      "You may reuse the KPI structure with definition, source, owner, frequency, validation, visualisation, alert threshold and action, and trend-analysis methods. Confirm data relevance and reliability; environmental indicators alone do not measure customer satisfaction."
    ),
    toQuality: text(
      "Acrescentar dashboard de qualidade, prazo, testes e defeitos, metas e análise de tendências com acções. Recolher inquéritos, reclamações e feedback do cliente e proteger os seus dados, demonstrando desempenho e experiência do cliente além das medições ambientais.",
      "Add quality, schedule, test and defect dashboards, targets and trend analysis with actions. Collect customer surveys, complaints and feedback and protect their data, demonstrating quality performance and customer experience beyond environmental measurements."
    ),
    toEnvironment: text(
      "Acrescentar plano de pontos, frequência, método, unidades, limites e incerteza para energia, água, emissões, resíduos, efluentes, ruído e refrigerantes. Ligar dados de contadores, BMS e laboratório, cadeia de custódia, certificados de calibração e revisão da qualidade dos dados.",
      "Add a plan for points, frequency, methods, units, limits and uncertainty for energy, water, emissions, waste, effluent, noise and refrigerants. Link meter, BMS and laboratory data, chain of custody, calibration certificates and data-quality reviews."
    ),
  },
  audit: {
    qualityId: "internal-audit-qms",
    environmentalId: "executar-auditoria-interna",
    common: text(
      "Pode reutilizar o programa de auditorias baseado no risco, os formatos de planos e relatórios, a selecção de amostras e entrevistas e o seguimento de constatações. Manter auditores competentes e independentes, sem auditar o próprio trabalho. Um relatório só é aproveitável para os processos e critérios efectivamente auditados, não como aprovação automática do outro sistema.",
      "You may reuse the risk-based audit programme, plan and report templates, sampling and interview methods and findings follow-up. Keep competent, independent auditors who do not audit their own work. A report is reusable only for processes and criteria actually audited, not as automatic approval of the other system."
    ),
    toQuality: text(
      "Acrescentar âmbito e critérios dos processos do SGQ, requisitos do cliente e planos de projecto por processo, fase e risco. Adaptar listas de evidência e amostras de projecto, fornecedores, construção, testes e operação; documentar constatações de qualidade, classificação, responsáveis, prazos e verificação de encerramento e eficácia.",
      "Add the scope and criteria for QMS processes, customer requirements and project plans by process, phase and risk. Adapt evidence checklists and samples for design, suppliers, construction, testing and operations; document quality findings, grading, owners, deadlines and closure and effectiveness verification."
    ),
    toEnvironment: text(
      "Acrescentar âmbito e critérios do SGA, aspectos e impactes significativos, obrigações de conformidade e controlos ambientais nas fases e interfaces de maior risco. Justificar frequência anual, adaptar entrevistas, listas e amostras ambientais e registar não conformidades, causas, correcções, responsáveis, prazos e verificação de fecho e eficácia.",
      "Add EMS scope and criteria, significant aspects and impacts, compliance obligations and environmental controls at higher-risk phases and interfaces. Justify annual frequency, adapt environmental interviews, checklists and samples, and record nonconformities, causes, corrections, owners, deadlines and closure and effectiveness checks."
    ),
  },
  "management-review": {
    qualityId: "management-review-improvement-roadmap",
    environmentalId: "realizar-revisao-pela-gestao",
    common: text(
      "Pode reutilizar agenda, formato do pacote de entrada, actas e rastreio de decisões, recursos, responsáveis, prazos e critérios de sucesso. Uma reunião integrada pode organizar os dois domínios, mas deve identificar as entradas, avaliação de adequação/eficácia e saídas próprias de cada sistema.",
      "You may reuse the agenda, input-pack format, minutes and tracking of decisions, resources, owners, deadlines and success criteria. An integrated meeting can organise both domains, but must identify each system's own inputs, adequacy/effectiveness assessment and outputs."
    ),
    toQuality: text(
      "Acrescentar KPIs de qualidade, cliente, fornecedores, auditorias do SGQ, riscos e recursos. Registar avaliação do SGQ e decisões de alteração de objectivos, processos e prioridades, com responsáveis, prazos e verificação dos resultados de qualidade.",
      "Add quality KPIs, customer and supplier information, QMS audits, risks and resources. Record the QMS assessment and decisions changing objectives, processes and priorities, with owners, deadlines and verification of quality results."
    ),
    toEnvironment: text(
      "Acrescentar desempenho ambiental, obrigações de conformidade, auditorias do SGA, necessidades das partes interessadas, aspectos/riscos e mudanças do campus. Registar avaliação do SGA, decisões sobre metas ambientais e recursos e rastrear acções até ao fecho com critério de sucesso.",
      "Add environmental performance, compliance obligations, EMS audits, interested-party needs, aspects/risks and campus changes. Record the EMS assessment, environmental-target and resource decisions and track actions to closure with success criteria."
    ),
  },
  improvement: {
    qualityId: "nonconformity-corrective-action",
    environmentalId: "corrigir-nao-conformidades-melhorar",
    common: text(
      "Pode reutilizar a estrutura do registo de não conformidades e CAPA: facto, requisito afectado, contenção, causa, acção, responsável, prazo e verificação de eficácia. Aproveitar análises comuns apenas quando demonstram a causa do desvio de destino; encerrar uma acção num domínio não encerra a avaliação do outro.",
      "You may reuse the nonconformity and CAPA register structure: facts, affected requirement, containment, cause, action, owner, deadline and effectiveness verification. Reuse shared analyses only where they demonstrate the cause of the target deviation; closing an action in one domain does not close the other assessment."
    ),
    toQuality: text(
      "Acrescentar requisito de projecto, fornecimento, obra, teste ou operação violado, impacto na aceitação, disposição e concessões aprovadas. Exigir evidência de re-teste, aprovação de encerramento e controlo da recorrência das falhas de qualidade.",
      "Add the violated design, supply, construction, test or operational requirement, acceptance impact, disposition and approved concessions. Require retest evidence, closure approval and control of recurring quality failures."
    ),
    toEnvironment: text(
      "Acrescentar impacte ambiental, incidentes, incumprimentos e reclamações, contenção e requisito ambiental afectado. Demonstrar eficácia após implementação por tendências de KPI e evidência de desempenho ambiental, com lições aprendidas; não encerrar apenas por concluir a tarefa.",
      "Add environmental impacts, incidents, noncompliance and complaints, containment and the affected environmental requirement. Demonstrate post-implementation effectiveness through KPI trends and environmental performance evidence, with lessons learned; do not close solely because the task is complete."
    ),
  },
  inventory: {
    qualityId: "asset-material-traceability",
    environmentalId: "manter-inventario-activos-fluxos",
    common: text(
      "Oportunidade parcial: pode reutilizar identificadores de activos, localização, estado e histórico de manutenção, substituição e desactivação, reconciliados com as-built e CMMS. O inventário ambiental não serve sozinho para rastreabilidade da qualidade, e o registo de activos da qualidade não é um balanço ambiental de fluxos.",
      "Partial opportunity: you may reuse asset identifiers, location, status and maintenance, replacement and decommissioning history reconciled with as-built records and CMMS. The environmental inventory alone does not provide quality traceability, and the quality asset register is not an environmental flow balance."
    ),
    toQuality: text(
      "Acrescentar etiquetas, fabricante, modelo, números de série e lote, revisão e documentos associados desde recepção até operação. Exigir certificados de conformidade, calibração e cadeia de custódia dos instrumentos, incluindo regras de substituição e baixa. Consultar a guideline e a checklist completa do requisito de destino antes de confirmar cada evidência.",
      "Add labels, manufacturer, model, serial and batch numbers, revision and linked documents from receipt to operation. Require conformity certificates, calibration and instrument custody trails, including replacement and retirement rules. Consult the target requirement's guideline and complete checklist before confirming each evidence item."
    ),
    toEnvironment: text(
      "Acrescentar capacidade, refrigerantes, combustíveis e químicos, pontos de emissão/descarga, contadores, risco e requisito legal. Preparar balanços de energia, água, materiais e resíduos e histórico de fugas e manutenção. Consultar a guideline e a checklist completa do requisito de destino antes de confirmar cada evidência.",
      "Add capacity, refrigerants, fuels and chemicals, emission/discharge points, meters, risk and legal requirements. Prepare energy, water, material and waste balances and leak and maintenance history. Consult the target requirement's guideline and complete checklist before confirming each evidence item."
    ),
  },
};

function genericGuidance(
  sourceStandard: StandardDefinition,
  sourceRequirement: StandardRequirement,
  targetStandard: StandardDefinition,
  targetRequirement: StandardRequirement
): Pick<StandardsReuseLink, "commonBasis" | "targetAdditions" | "explicit"> {
  return {
    explicit: false,
    commonBasis: text(
      `Oportunidade genérica de reutilização na família ${targetRequirement.familyKey}: rever os documentos de ${sourceStandard.code} — ${sourceRequirement.title.pt} para aproveitar estrutura, dados ou registos pertinentes a ${targetStandard.code} — ${targetRequirement.title.pt}. A família comum não prova equivalência normativa nem suficiência da evidência.`,
      `Generic reuse opportunity in the ${targetRequirement.familyKey} family: review documents for ${sourceStandard.code} — ${sourceRequirement.title.en} to reuse structure, data or records relevant to ${targetStandard.code} — ${targetRequirement.title.en}. A shared family does not establish normative equivalence or sufficient evidence.`
    ),
    targetAdditions: text(
      `Consultar a guideline e a checklist completa de ${targetStandard.code} — ${targetRequirement.title.pt}. Rever âmbito, critérios e todas as evidências esperadas; adaptar documentos e produzir os elementos em falta. Confirmar cada item e realizar a revisão de destino separadamente, sem copiar estado, checklist, aprovação ou notas da fonte.`,
      `Consult the guideline and complete checklist for ${targetStandard.code} — ${targetRequirement.title.en}. Review scope, criteria and all expected evidence; adapt documents and produce missing items. Confirm each item and perform the target review separately, without copying source status, checklist, approval or notes.`
    ),
  };
}

/** Read-only opportunities for the selected target; never creates an assessment. */
export function standardsReuseLinks(
  catalog: StandardDefinition[],
  targetStandardId: string,
  targetRequirement: StandardRequirement
): StandardsReuseLink[] {
  const targetStandard = catalog.find(item => item.id === targetStandardId);
  const target = targetStandard?.requirements.find(
    item => item.id === targetRequirement.id
  );
  if (!targetStandard || !target) return [];

  return catalog
    .filter(standard => standard.id !== targetStandardId)
    .flatMap(sourceStandard =>
      sourceStandard.requirements
        .filter(source => source.familyKey === target.familyKey)
        .map(sourceRequirement => {
          const pair = ISO_PAIRS[target.familyKey];
          const toQuality =
            targetStandardId === "iso-9001" &&
            sourceStandard.id === "iso-14001" &&
            target.id === pair?.qualityId &&
            sourceRequirement.id === pair?.environmentalId;
          const toEnvironment =
            targetStandardId === "iso-14001" &&
            sourceStandard.id === "iso-9001" &&
            target.id === pair?.environmentalId &&
            sourceRequirement.id === pair?.qualityId;
          const guidance =
            pair && (toQuality || toEnvironment)
              ? {
                  commonBasis: { ...pair.common },
                  targetAdditions: {
                    ...(toQuality ? pair.toQuality : pair.toEnvironment),
                  },
                  explicit: target.familyKey !== "inventory",
                }
              : genericGuidance(
                  sourceStandard,
                  sourceRequirement,
                  targetStandard,
                  target
                );
          return {
            sourceStandard,
            sourceRequirement,
            targetStandard,
            targetRequirement: target,
            ...guidance,
          };
        })
    );
}

function documentIsAvailable(document: StandardEvidence, now: number): boolean {
  if (!isStandardsScope(document, null)) return false;
  if (
    document.validUntil !== null &&
    (!Number.isFinite(document.validUntil) || document.validUntil <= now)
  )
    return false;
  try {
    const url = new URL(document.sourceUrl);
    return url.protocol === "https:" && !url.username && !url.password;
  } catch {
    return false;
  }
}

/**
 * Offers expose an existing corporate source assessment and its linked references
 * only. Missing or blocked references remain visible as IDs, never as documents.
 * No notes-only legacy offer and no transfer of checks, status or approval.
 */
export function standardsReuseOffers(
  catalog: StandardDefinition[],
  targetStandardId: string,
  targetRequirement: StandardRequirement,
  assessments: StandardAssessment[],
  evidence: StandardEvidence[],
  now = Date.now()
): StandardsReuseOffer[] {
  const corporateEvidence = evidence.filter(item =>
    isStandardsScope(item, null)
  );
  const availableEvidence = corporateEvidence.filter(item =>
    documentIsAvailable(item, now)
  );
  const offers = standardsReuseLinks(
    catalog,
    targetStandardId,
    targetRequirement
  ).flatMap(link => {
    const assessment = assessmentFor(
      assessments,
      null,
      link.sourceStandard.id,
      link.sourceRequirement.id
    );
    if (!assessment || assessment.status === "not_applicable") return [];
    const ids = safeIds(assessment.evidenceIdsJson);
    if (!ids.length) return [];
    const documents: StandardEvidence[] = [];
    const unavailableIds: number[] = [];
    for (const id of ids) {
      const document = availableEvidence.find(item => item.id === id);
      if (document) documents.push(document);
      else unavailableIds.push(id);
    }
    return [
      {
        link,
        assessment,
        documents,
        unavailableIds,
        sourceVerified: requirementIsVerified(
          link.sourceRequirement,
          assessment,
          availableEvidence,
          now
        ),
      },
    ];
  });
  return offers.sort(
    (left, right) =>
      Number(right.sourceVerified) - Number(left.sourceVerified) ||
      right.documents.length - left.documents.length ||
      Number(right.link.explicit) - Number(left.link.explicit)
  );
}
