/** GAMMA Excel 2.0 WIP contract. This module contains NO imported workbook records or contacts. */
export type GammaScalar = string | number | null;
export interface GammaLabel {
  pt: string;
  en: string;
}
export interface GammaColumn {
  key: string;
  label: GammaLabel;
  type: "text" | "number" | "date" | "status" | "longtext";
  editable: boolean;
  options?: string[];
  sourceColumn?: string;
  computed?: boolean;
  sensitive?: boolean;
}
export interface GammaFormula {
  text: string;
  kind: "standard" | "array";
  ref?: string;
}
export interface GammaSourceCell {
  sheet: string;
  address: string;
  value: GammaScalar;
  formula?: GammaFormula;
  type?: string;
  numberFormat?: string;
  hyperlink?: string | null;
  comment?: { text: string; author: string };
}
export interface GammaRecord {
  id: string;
  values: Record<string, GammaScalar>;
  /** Server-supplied exact-match catalogue labels; not part of the stored document. */
  displayLabels?: Record<string, GammaLabel>;
  provenance?: { sheet: string; row: number };
  cells?: Record<string, GammaSourceCell>;
  recordKind?:
    | "planning"
    | "historical"
    | "reference"
    | "source-fact"
    | "template";
  sourceLabel?: string;
  calculationState?: "source-cache" | "derived" | "pending";
}
export interface GammaSection {
  id: string;
  title: GammaLabel;
  columns: GammaColumn[];
  rows: GammaRecord[];
  sheet?: string;
  group?: "programme" | "planning" | "applications" | "delivery";
  description?: GammaLabel;
  access?: "authenticated" | "restricted";
  templateRows?: GammaRecord[];
  notes?: string[];
}
export const GAMMA_PARAMETER_KEYS = [
  "totalFund",
  "reserveRate",
  "projectCap",
  "minimumGrant",
  "maximumFundingRate",
  "minimumCofundingRate",
  "tranche1Rate",
  "tranche2Rate",
  "tranche3Rate",
  "contractDeadlineDays",
  "maximumDurationMonths",
  "projectsPerOrganisation",
  "committeeWeight",
  "publicVoteWeight",
  "priorityThreshold",
  "conditionalThreshold",
  "reworkThreshold",
  "openingDate",
  "applicationPeriodDays",
  "closingDate",
] as const;
export type GammaParameterKey = (typeof GAMMA_PARAMETER_KEYS)[number];
export interface GammaProgrammeParameter {
  key: GammaParameterKey;
  label: GammaLabel;
  value: GammaScalar;
  source: { sheet: "01_Programme"; cell: string; row: number };
  sourceStatus: string | null;
  formula?: GammaFormula;
}
export interface GammaCriterion {
  id: string;
  label: GammaLabel;
  weight: number;
  source: { sheet: "13_Assessment"; row: number; weightCell: string };
}
export interface GammaApplicationField {
  key: string;
  section: "A" | "B" | "C" | "D" | "E";
  label: GammaLabel;
  type: GammaColumn["type"];
  sourceCell: string;
  guidanceCell?: string;
  guidance?: GammaLabel;
  sensitive?: boolean;
  computed?: boolean;
  originalSection?: "A" | "B" | "C" | "D";
}
export interface GammaRules {
  parameters: Record<GammaParameterKey, GammaProgrammeParameter>;
  criteria: GammaCriterion[];
  status: "work-in-progress";
  sourceLabel: string;
  eligibilityChecks?: GammaRecord[];
  applicationFields?: GammaApplicationField[];
  supportTemplates?: Array<{
    id: string;
    phase: string;
    label: GammaLabel;
    support: GammaLabel;
    criterionId?: string;
  }>;
  lists?: Record<string, GammaScalar[]>;
  pendingDecisions?: string[];
  notes?: string[];
}
export interface GammaWorkbook {
  title: string;
  source: {
    filename: string;
    sha256: string;
    sheets: string[];
    revision?: string;
    status?: "work-in-progress";
    label?: string;
    cellCount?: number;
    formulaCount?: number;
  };
  sections: GammaSection[];
  rules?: GammaRules;
  /** Full lossless source snapshot: SERVER ONLY. Strip before serialising to the browser. */
  sourceSheets?: GammaSourceSheet[];
  calculation?: { asOf: string; pending: string[]; automaticApproval: false };
}
export interface GammaSourceSheet {
  sheet: string;
  state: string;
  maxRow: number;
  maxColumn: number;
  mergedRanges: string[];
  cells: Record<string, GammaSourceCell>;
  validations: Array<{
    range: string;
    type: string | null;
    formula1: string | null;
    formula2: string | null;
    allowBlank: boolean | null;
  }>;
  autoFilter: string | null;
  tables: Array<{ name: string; ref: string }>;
}

/** Stable navigation identifiers; metadata only, never source records. */
export const GAMMA_MODULES = [
  {
    id: "dashboard",
    sheet: "00_Dashboard",
    label: { pt: "Painel", en: "Dashboard" },
    group: "programme",
  },
  {
    id: "programme",
    sheet: "01_Programme",
    label: { pt: "Programa e regras", en: "Programme and rules" },
    group: "programme",
  },
  {
    id: "decisions",
    sheet: "02_Decisions",
    label: { pt: "Decisões", en: "Decisions" },
    group: "programme",
  },
  {
    id: "lessons",
    sheet: "03_Lessons_Ed1",
    label: { pt: "Lições da 1.ª edição", en: "Edition 1 lessons" },
    group: "programme",
  },
  {
    id: "timeline",
    sheet: "04_Timeline",
    label: { pt: "Cronograma", en: "Timeline" },
    group: "planning",
  },
  {
    id: "budget",
    sheet: "05_Budget",
    label: { pt: "Orçamento", en: "Budget" },
    group: "planning",
  },
  {
    id: "governance",
    sheet: "06_Governance",
    label: { pt: "Governança", en: "Governance" },
    group: "planning",
  },
  {
    id: "stakeholders",
    sheet: "07_Stakeholders",
    label: { pt: "Partes interessadas", en: "Stakeholders" },
    group: "planning",
  },
  {
    id: "communication",
    sheet: "08_Communication",
    label: { pt: "Comunicação", en: "Communication" },
    group: "planning",
  },
  {
    id: "checklist",
    sheet: "09_Checklist",
    label: { pt: "Lista de verificação", en: "Checklist" },
    group: "planning",
  },
  {
    id: "risks",
    sheet: "10_Risks",
    label: { pt: "Riscos", en: "Risks" },
    group: "planning",
  },
  {
    id: "needs",
    sheet: "11_Needs",
    label: { pt: "Radar de necessidades", en: "Needs radar" },
    group: "programme",
  },
  {
    id: "application",
    sheet: "12_Application",
    label: { pt: "Candidatura", en: "Application" },
    group: "applications",
  },
  {
    id: "assessment",
    sheet: "13_Assessment",
    label: { pt: "Avaliação", en: "Assessment" },
    group: "applications",
  },
  {
    id: "portfolio",
    sheet: "14_Portfolio",
    label: { pt: "Portefólio", en: "Portfolio" },
    group: "applications",
  },
  {
    id: "support-plan",
    sheet: "15_Support_Plan",
    label: { pt: "Plano de apoio", en: "Support plan" },
    group: "delivery",
  },
  {
    id: "question-bank",
    sheet: "16_Question_Bank",
    label: { pt: "Banco de perguntas", en: "Question bank" },
    group: "applications",
  },
  {
    id: "contracts-payments",
    sheet: "17_Contracts_Payments",
    label: { pt: "Contratos e pagamentos", en: "Contracts and payments" },
    group: "delivery",
  },
  {
    id: "monitoring",
    sheet: "18_Monitoring",
    label: { pt: "Monitorização e impacto", en: "Monitoring and impact" },
    group: "delivery",
  },
  {
    id: "sources",
    sheet: "19_Sources",
    label: { pt: "Fontes", en: "Sources" },
    group: "programme",
  },
  {
    id: "lists",
    sheet: "Lists",
    label: { pt: "Listas auxiliares", en: "Supporting lists" },
    group: "programme",
  },
] as const;
export type GammaModuleId = (typeof GAMMA_MODULES)[number]["id"];

/** Catalogue of assessment labels/weights (no applicant data). */
export const GAMMA_ASSESSMENT_CRITERIA: GammaCriterion[] = [
  {
    id: "C1",
    label: {
      pt: "Necessidade local e evidência",
      en: "Local need and evidence",
    },
    weight: 0.12,
    source: {
      sheet: "13_Assessment",
      row: 22,
      weightCell: "D22",
    },
  },
  {
    id: "C2",
    label: {
      pt: "Alinhamento com o pilar e radar",
      en: "Alignment with the pillar and the radar",
    },
    weight: 0.08,
    source: {
      sheet: "13_Assessment",
      row: 23,
      weightCell: "D23",
    },
  },
  {
    id: "C3",
    label: {
      pt: "Beneficiários, alcance e equidade",
      en: "Beneficiaries, reach and equity",
    },
    weight: 0.08,
    source: {
      sheet: "13_Assessment",
      row: 24,
      weightCell: "D24",
    },
  },
  {
    id: "C4",
    label: {
      pt: "Impacto esperado",
      en: "Expected impact",
    },
    weight: 0.12,
    source: {
      sheet: "13_Assessment",
      row: 25,
      weightCell: "D25",
    },
  },
  {
    id: "C5",
    label: {
      pt: "Metodologia e atividades",
      en: "Methodology and activities",
    },
    weight: 0.08,
    source: {
      sheet: "13_Assessment",
      row: 26,
      weightCell: "D26",
    },
  },
  {
    id: "C6",
    label: {
      pt: "Participação comunitária",
      en: "Community participation",
    },
    weight: 0.07,
    source: {
      sheet: "13_Assessment",
      row: 27,
      weightCell: "D27",
    },
  },
  {
    id: "C7",
    label: {
      pt: "Parcerias e complementaridade",
      en: "Partnerships and complementarity",
    },
    weight: 0.05,
    source: {
      sheet: "13_Assessment",
      row: 28,
      weightCell: "D28",
    },
  },
  {
    id: "C8",
    label: {
      pt: "Capacidade da equipa e viabilidade",
      en: "Team capacity and feasibility",
    },
    weight: 0.08,
    source: {
      sheet: "13_Assessment",
      row: 29,
      weightCell: "D29",
    },
  },
  {
    id: "C9",
    label: {
      pt: "Cronograma",
      en: "Timeline",
    },
    weight: 0.04,
    source: {
      sheet: "13_Assessment",
      row: 30,
      weightCell: "D30",
    },
  },
  {
    id: "C10",
    label: {
      pt: "Orçamento e custo-impacto",
      en: "Budget and cost-impact",
    },
    weight: 0.08,
    source: {
      sheet: "13_Assessment",
      row: 31,
      weightCell: "D31",
    },
  },
  {
    id: "C11",
    label: {
      pt: "Continuidade e escala",
      en: "Continuity and scale",
    },
    weight: 0.06,
    source: {
      sheet: "13_Assessment",
      row: 32,
      weightCell: "D32",
    },
  },
  {
    id: "C12",
    label: {
      pt: "Indicadores e monitorização",
      en: "Indicators and monitoring",
    },
    weight: 0.05,
    source: {
      sheet: "13_Assessment",
      row: 33,
      weightCell: "D33",
    },
  },
  {
    id: "C13",
    label: {
      pt: "Riscos, ética e salvaguardas",
      en: "Risks, ethics and safeguards",
    },
    weight: 0.05,
    source: {
      sheet: "13_Assessment",
      row: 34,
      weightCell: "D34",
    },
  },
  {
    id: "C14",
    label: {
      pt: "Inovação e abordagem",
      en: "Innovation and approach",
    },
    weight: 0.04,
    source: {
      sheet: "13_Assessment",
      row: 35,
      weightCell: "D35",
    },
  },
];

/** Application field metadata. E displays original D annexes; it adds no normative requirement. */
export const GAMMA_APPLICATION_FIELDS: GammaApplicationField[] = [
  {
    key: "field_8",
    section: "A",
    label: {
      pt: "ID da candidatura",
      en: "Application ID",
    },
    type: "text",
    sourceCell: "B8",
    guidanceCell: "C8",
    sensitive: false,
    computed: false,
    originalSection: "A",
  },
  {
    key: "field_9",
    section: "A",
    label: {
      pt: "Nome do projeto",
      en: "Project name",
    },
    type: "text",
    sourceCell: "B9",
    guidanceCell: "C9",
    sensitive: false,
    computed: false,
    originalSection: "A",
  },
  {
    key: "field_10",
    section: "A",
    label: {
      pt: "Organização candidata",
      en: "Applicant organisation",
    },
    type: "text",
    sourceCell: "B10",
    guidanceCell: "C10",
    sensitive: true,
    computed: false,
    originalSection: "A",
  },
  {
    key: "field_11",
    section: "A",
    label: {
      pt: "NIF da organização",
      en: "Organisation tax number (NIF)",
    },
    type: "text",
    sourceCell: "B11",
    guidanceCell: "C11",
    sensitive: true,
    computed: false,
    originalSection: "A",
  },
  {
    key: "field_12",
    section: "A",
    label: {
      pt: "Tipo de organização",
      en: "Organisation type",
    },
    type: "status",
    sourceCell: "B12",
    guidanceCell: "C12",
    sensitive: false,
    computed: false,
    originalSection: "A",
  },
  {
    key: "field_13",
    section: "A",
    label: {
      pt: "Pessoa de contacto",
      en: "Contact person",
    },
    type: "text",
    sourceCell: "B13",
    guidanceCell: "C13",
    sensitive: true,
    computed: false,
    originalSection: "A",
  },
  {
    key: "field_14",
    section: "A",
    label: {
      pt: "Email",
      en: "Email",
    },
    type: "text",
    sourceCell: "B14",
    guidanceCell: "C14",
    sensitive: true,
    computed: false,
    originalSection: "A",
  },
  {
    key: "field_15",
    section: "A",
    label: {
      pt: "Telefone",
      en: "Phone",
    },
    type: "text",
    sourceCell: "B15",
    guidanceCell: "C15",
    sensitive: true,
    computed: false,
    originalSection: "A",
  },
  {
    key: "field_16",
    section: "A",
    label: {
      pt: "Município(s) beneficiado(s)",
      en: "Municipality(ies) benefiting",
    },
    type: "status",
    sourceCell: "B16",
    guidanceCell: "C16",
    sensitive: false,
    computed: false,
    originalSection: "A",
  },
  {
    key: "field_17",
    section: "A",
    label: {
      pt: "Localidade(s) / área de intervenção",
      en: "Locality(ies) / area of intervention",
    },
    type: "text",
    sourceCell: "B17",
    guidanceCell: "C17",
    sensitive: false,
    computed: false,
    originalSection: "A",
  },
  {
    key: "field_18",
    section: "A",
    label: {
      pt: "Pilar principal",
      en: "Main pillar",
    },
    type: "status",
    sourceCell: "B18",
    guidanceCell: "C18",
    sensitive: false,
    computed: false,
    originalSection: "A",
  },
  {
    key: "field_19",
    section: "A",
    label: {
      pt: "Pilar secundário",
      en: "Secondary pillar",
    },
    type: "status",
    sourceCell: "B19",
    guidanceCell: "C19",
    sensitive: false,
    computed: false,
    originalSection: "A",
  },
  {
    key: "field_20",
    section: "A",
    label: {
      pt: "Duração estimada (meses)",
      en: "Estimated duration (months)",
    },
    type: "number",
    sourceCell: "B20",
    guidanceCell: "C20",
    sensitive: false,
    computed: false,
    originalSection: "A",
  },
  {
    key: "field_21",
    section: "A",
    label: {
      pt: "Data de início prevista",
      en: "Planned start date",
    },
    type: "date",
    sourceCell: "B21",
    guidanceCell: "C21",
    sensitive: false,
    computed: false,
    originalSection: "A",
  },
  {
    key: "field_22",
    section: "A",
    label: {
      pt: "Data de fim prevista",
      en: "Planned end date",
    },
    type: "date",
    sourceCell: "B22",
    guidanceCell: "C22",
    sensitive: false,
    computed: false,
    originalSection: "A",
  },
  {
    key: "field_23",
    section: "A",
    label: {
      pt: "Orçamento total (€)",
      en: "Total project budget (€)",
    },
    type: "number",
    sourceCell: "B23",
    guidanceCell: "C23",
    sensitive: false,
    computed: false,
    originalSection: "A",
  },
  {
    key: "field_24",
    section: "A",
    label: {
      pt: "Financiamento GAMMA solicitado (€)",
      en: "Funding requested from GAMMA (€)",
    },
    type: "number",
    sourceCell: "B24",
    guidanceCell: "C24",
    sensitive: false,
    computed: false,
    originalSection: "A",
  },
  {
    key: "field_25",
    section: "A",
    label: {
      pt: "Cofinanciamento / recursos próprios (€)",
      en: "Co-funding / own resources (€)",
    },
    type: "number",
    sourceCell: "B25",
    guidanceCell: "C25",
    sensitive: false,
    computed: true,
    originalSection: "A",
  },
  {
    key: "field_26",
    section: "A",
    label: {
      pt: "Verificação automática",
      en: "Automatic check",
    },
    type: "status",
    sourceCell: "B26",
    guidanceCell: "C26",
    sensitive: false,
    computed: true,
    originalSection: "A",
  },
  {
    key: "field_27",
    section: "A",
    label: {
      pt: "Outro financiamento ou apoio",
      en: "Other funding or support",
    },
    type: "longtext",
    sourceCell: "B27",
    guidanceCell: "C27",
    sensitive: false,
    computed: false,
    originalSection: "A",
  },
  {
    key: "field_31",
    section: "B",
    label: {
      pt: "Resumo executivo",
      en: "1. Executive summary",
    },
    type: "longtext",
    sourceCell: "B31",
    guidanceCell: "C31",
    sensitive: false,
    computed: false,
    originalSection: "B",
  },
  {
    key: "field_32",
    section: "B",
    label: {
      pt: "Necessidade local",
      en: "2. Local need",
    },
    type: "longtext",
    sourceCell: "B32",
    guidanceCell: "C32",
    sensitive: false,
    computed: false,
    originalSection: "B",
  },
  {
    key: "field_33",
    section: "B",
    label: {
      pt: "Evidência da necessidade",
      en: "3. Evidence of need",
    },
    type: "longtext",
    sourceCell: "B33",
    guidanceCell: "C33",
    sensitive: false,
    computed: false,
    originalSection: "B",
  },
  {
    key: "field_34",
    section: "B",
    label: {
      pt: "Beneficiários",
      en: "4. Beneficiaries",
    },
    type: "longtext",
    sourceCell: "B34",
    guidanceCell: "C34",
    sensitive: false,
    computed: false,
    originalSection: "B",
  },
  {
    key: "field_35",
    section: "B",
    label: {
      pt: "Equidade e grupos prioritários",
      en: "5. Equity and priority groups",
    },
    type: "longtext",
    sourceCell: "B35",
    guidanceCell: "C35",
    sensitive: false,
    computed: false,
    originalSection: "B",
  },
  {
    key: "field_36",
    section: "B",
    label: {
      pt: "Objetivos gerais e específicos",
      en: "6. General and specific objectives",
    },
    type: "longtext",
    sourceCell: "B36",
    guidanceCell: "C36",
    sensitive: false,
    computed: false,
    originalSection: "B",
  },
  {
    key: "field_37",
    section: "B",
    label: {
      pt: "Mudanças esperadas",
      en: "7. Expected changes",
    },
    type: "longtext",
    sourceCell: "B37",
    guidanceCell: "C37",
    sensitive: false,
    computed: false,
    originalSection: "B",
  },
  {
    key: "field_38",
    section: "B",
    label: {
      pt: "Atividades e metodologia",
      en: "8. Activities and methodology",
    },
    type: "longtext",
    sourceCell: "B38",
    guidanceCell: "C38",
    sensitive: false,
    computed: false,
    originalSection: "B",
  },
  {
    key: "field_39",
    section: "B",
    label: {
      pt: "Participação comunitária",
      en: "9. Community participation",
    },
    type: "longtext",
    sourceCell: "B39",
    guidanceCell: "C39",
    sensitive: false,
    computed: false,
    originalSection: "B",
  },
  {
    key: "field_40",
    section: "B",
    label: {
      pt: "Parcerias e complementaridade",
      en: "10. Partnerships and complementarity",
    },
    type: "longtext",
    sourceCell: "B40",
    guidanceCell: "C40",
    sensitive: false,
    computed: false,
    originalSection: "B",
  },
  {
    key: "field_41",
    section: "B",
    label: {
      pt: "Acessibilidade e inclusão",
      en: "11. Accessibility and inclusion",
    },
    type: "longtext",
    sourceCell: "B41",
    guidanceCell: "C41",
    sensitive: false,
    computed: false,
    originalSection: "B",
  },
  {
    key: "field_42",
    section: "B",
    label: {
      pt: "Equipa e governança",
      en: "12. Team and governance",
    },
    type: "longtext",
    sourceCell: "B42",
    guidanceCell: "C42",
    sensitive: false,
    computed: false,
    originalSection: "B",
  },
  {
    key: "field_43",
    section: "B",
    label: {
      pt: "Cronograma e marcos",
      en: "13. Timeline and milestones",
    },
    type: "longtext",
    sourceCell: "B43",
    guidanceCell: "C43",
    sensitive: false,
    computed: false,
    originalSection: "B",
  },
  {
    key: "field_44",
    section: "B",
    label: {
      pt: "Orçamento e custo-impacto",
      en: "14. Budget and cost-impact",
    },
    type: "longtext",
    sourceCell: "B44",
    guidanceCell: "C44",
    sensitive: false,
    computed: false,
    originalSection: "B",
  },
  {
    key: "field_45",
    section: "B",
    label: {
      pt: "Riscos e salvaguardas",
      en: "15. Risks and safeguards",
    },
    type: "longtext",
    sourceCell: "B45",
    guidanceCell: "C45",
    sensitive: false,
    computed: false,
    originalSection: "B",
  },
  {
    key: "field_46",
    section: "B",
    label: {
      pt: "Continuidade",
      en: "16. Continuity",
    },
    type: "longtext",
    sourceCell: "B46",
    guidanceCell: "C46",
    sensitive: false,
    computed: false,
    originalSection: "B",
  },
  {
    key: "field_47",
    section: "B",
    label: {
      pt: "Indicadores e monitorização",
      en: "17. Indicators and monitoring",
    },
    type: "longtext",
    sourceCell: "B47",
    guidanceCell: "C47",
    sensitive: false,
    computed: false,
    originalSection: "B",
  },
  {
    key: "field_48",
    section: "B",
    label: {
      pt: "Inovação e abordagem",
      en: "17-A. Innovation and approach",
    },
    type: "longtext",
    sourceCell: "B48",
    guidanceCell: "C48",
    sensitive: false,
    computed: false,
    originalSection: "B",
  },
  {
    key: "field_49",
    section: "B",
    label: {
      pt: "Apoio não financeiro solicitado",
      en: "18. Non-financial support requested from GAMMA",
    },
    type: "longtext",
    sourceCell: "B49",
    guidanceCell: "C49",
    sensitive: false,
    computed: false,
    originalSection: "B",
  },
  {
    key: "field_50",
    section: "B",
    label: {
      pt: "Visibilidade GAMMA",
      en: "19. GAMMA visibility",
    },
    type: "longtext",
    sourceCell: "B50",
    guidanceCell: "C50",
    sensitive: false,
    computed: false,
    originalSection: "B",
  },
  {
    key: "field_53",
    section: "C",
    label: {
      pt: "Educação",
      en: "Education",
    },
    type: "longtext",
    sourceCell: "B53",
    guidanceCell: "C53",
    sensitive: false,
    computed: false,
    originalSection: "C",
  },
  {
    key: "field_54",
    section: "C",
    label: {
      pt: "Saúde mental e bem-estar",
      en: "Mental health and wellbeing",
    },
    type: "longtext",
    sourceCell: "B54",
    guidanceCell: "C54",
    sensitive: false,
    computed: false,
    originalSection: "C",
  },
  {
    key: "field_55",
    section: "C",
    label: {
      pt: "Inclusão e integração social",
      en: "Social inclusion and integration",
    },
    type: "longtext",
    sourceCell: "B55",
    guidanceCell: "C55",
    sensitive: false,
    computed: false,
    originalSection: "C",
  },
  {
    key: "field_56",
    section: "C",
    label: {
      pt: "Sustentabilidade e bem-estar animal",
      en: "Sustainability and animal welfare",
    },
    type: "longtext",
    sourceCell: "B56",
    guidanceCell: "C56",
    sensitive: false,
    computed: false,
    originalSection: "C",
  },
  {
    key: "field_60",
    section: "D",
    label: {
      pt: "A informação prestada é verdadeira e pode ser verificada.",
      en: "The information provided is true and can be verified.",
    },
    type: "status",
    sourceCell: "B60",
    guidanceCell: "C60",
    sensitive: false,
    computed: false,
    originalSection: "D",
  },
  {
    key: "field_61",
    section: "D",
    label: {
      pt: "A organização declara quaisquer potenciais conflitos de interesses.",
      en: "The organisation declares any potential conflicts of interest.",
    },
    type: "status",
    sourceCell: "B61",
    guidanceCell: "C61",
    sensitive: false,
    computed: false,
    originalSection: "D",
  },
  {
    key: "field_62",
    section: "D",
    label: {
      pt: "A proteção de dados e os consentimentos foram considerados.",
      en: "Data protection and consents have been considered.",
    },
    type: "status",
    sourceCell: "B62",
    guidanceCell: "C62",
    sensitive: false,
    computed: false,
    originalSection: "D",
  },
  {
    key: "field_63",
    section: "D",
    label: {
      pt: "Existem políticas e procedimentos adequados para crianças, pessoas vulneráveis e/ou animais, quando aplicável.",
      en: "Appropriate policies/procedures are in place for children, vulnerable people and/or animals, where applicable.",
    },
    type: "status",
    sourceCell: "B63",
    guidanceCell: "C63",
    sensitive: false,
    computed: false,
    originalSection: "D",
  },
  {
    key: "field_64",
    section: "E",
    label: {
      pt: "Anexos recomendados: orçamento detalhado, cronograma, cartas de parceria, estatutos/identificação, evidências do diagnóstico e indicadores.",
      en: "Recommended annexes: detailed budget, timeline, partnership letters, articles/identification, evidence for the diagnosis and indicators.",
    },
    type: "status",
    sourceCell: "B64",
    guidanceCell: "C64",
    sensitive: false,
    computed: false,
    originalSection: "D",
  },
  {
    key: "field_65",
    section: "D",
    label: {
      pt: "A organização compromete-se a assinar o contrato em 30 dias e a comprovar o cofinanciamento antes da 1.ª tranche.",
      en: "The organisation undertakes to sign the contract within 30 days and to prove co-funding before the 1st tranche.",
    },
    type: "status",
    sourceCell: "B65",
    guidanceCell: "C65",
    sensitive: false,
    computed: false,
    originalSection: "D",
  },
  {
    key: "field_66",
    section: "D",
    label: {
      pt: "A organização aceita comunicar indicadores e apresentar relatórios intermédios, finais e de impacto.",
      en: "The organisation agrees to report indicators and submit interim, final and impact reports.",
    },
    type: "status",
    sourceCell: "B66",
    guidanceCell: "C66",
    sensitive: false,
    computed: false,
    originalSection: "D",
  },
  {
    key: "field_67",
    section: "D",
    label: {
      pt: "Nenhum dirigente ou colaborador da organização integra o Comité GAMMA 2.0 (ou a relação é declarada).",
      en: "No manager or employee of the organisation sits on the GAMMA 2.0 Committee (or the relationship is declared).",
    },
    type: "status",
    sourceCell: "B67",
    guidanceCell: "C67",
    sensitive: false,
    computed: false,
    originalSection: "D",
  },
];

/** All calculations below are explicitly implemented. Formula text is audit data, never executable. */
const finite = (value: unknown): value is number =>
  typeof value === "number" && Number.isFinite(value);
const roundGamma = (value: number, places = 8): number =>
  Math.round((value + Number.EPSILON) * 10 ** places) / 10 ** places;
const dayMilliseconds = 86_400_000;
function gammaDay(value: unknown): number | null {
  if (value instanceof Date)
    return Number.isFinite(value.getTime())
      ? Math.floor(value.getTime() / dayMilliseconds)
      : null;
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}(?:T.*)?$/.test(value))
    return null;
  const time = Date.parse(value.slice(0, 10) + "T00:00:00Z");
  return Number.isFinite(time) ? Math.floor(time / dayMilliseconds) : null;
}
function gammaDate(day: number | null): string | null {
  return day === null || !Number.isFinite(day)
    ? null
    : new Date(day * dayMilliseconds).toISOString().slice(0, 10);
}
export function gammaAddDays(value: GammaScalar, days: number): string | null {
  const day = gammaDay(value);
  return day === null || !finite(days) ? null : gammaDate(day + days);
}
export function gammaWeightedScore(
  scores: readonly (number | null | undefined)[],
  criteria: readonly GammaCriterion[] = GAMMA_ASSESSMENT_CRITERIA
): number | null {
  if (
    scores.length !== 14 ||
    criteria.length !== 14 ||
    scores.some(s => !finite(s) || s < 1 || s > 5)
  )
    return null;
  if (
    criteria.some(c => !finite(c.weight) || c.weight < 0) ||
    Math.abs(criteria.reduce((s, c) => s + c.weight, 0) - 1) > 0.000001
  )
    return null;
  return roundGamma(
    scores.reduce<number>(
      (sum, score, i) =>
        sum + ((score as number) / 5) * criteria[i].weight * 100,
      0
    )
  );
}
export function gammaEligibility(
  answers: readonly GammaScalar[]
): "ELIGIBLE" | "PENDING CONFIRMATION" | "NOT ELIGIBLE — REVIEW" {
  if (answers.some(a => a === "No")) return "NOT ELIGIBLE — REVIEW";
  return answers.length === 7 && answers.every(a => a === "Yes")
    ? "ELIGIBLE"
    : "PENDING CONFIRMATION";
}
export function gammaVoteIndex(
  votes: number | null,
  maximumValidVotes: number | null
): number | null {
  if (
    !finite(votes) ||
    !finite(maximumValidVotes) ||
    votes < 0 ||
    maximumValidVotes <= 0 ||
    votes > maximumValidVotes
  )
    return null;
  return roundGamma((votes / maximumValidVotes) * 100);
}
export function gammaFinalScore(
  committeeScore: number | null,
  voteIndex: number | null,
  committeeWeight: number,
  voteWeight: number
): number | null {
  if (
    !finite(committeeScore) ||
    committeeScore < 0 ||
    committeeScore > 100 ||
    !finite(committeeWeight) ||
    !finite(voteWeight) ||
    committeeWeight < 0 ||
    voteWeight < 0 ||
    Math.abs(committeeWeight + voteWeight - 1) > 0.000001
  )
    return null;
  // Excel AD uses the technical score when voting has not taken place: explicitly provisional.
  if (voteIndex === null) return committeeScore;
  if (!finite(voteIndex) || voteIndex < 0 || voteIndex > 100) return null;
  return roundGamma(committeeScore * committeeWeight + voteIndex * voteWeight);
}
export function gammaRecommendation(
  score: number | null,
  eligible: boolean,
  financialRulesOk: boolean,
  thresholds: { priority: number; conditional: number; rework: number },
  conflictsResolved = false
): string {
  if (score === null) return "por calcular";
  if (!eligible) return "NO DECISION — ELIGIBILITY";
  if (!financialRulesOk) return "REVIEW FINANCIAL RULES";
  if (!conflictsResolved) return "NO DECISION — CONFLICTS";
  if (
    ![thresholds.priority, thresholds.conditional, thresholds.rework].every(
      finite
    ) ||
    thresholds.priority < thresholds.conditional ||
    thresholds.conditional < thresholds.rework
  )
    return "por calcular";
  return score >= thresholds.priority
    ? "PRIORITY FOR SUPPORT"
    : score >= thresholds.conditional
      ? "CONDITIONAL SUPPORT"
      : score >= thresholds.rework
        ? "REWORK"
        : "NOT A PRIORITY";
}
export function gammaFinancialCheck(
  budget: number | null,
  request: number | null,
  duration: number | null,
  rules: {
    cap: number;
    minimum: number;
    maximumRate: number;
    maximumMonths: number;
  }
): string {
  if (!finite(budget) || !finite(request)) return "Fill in budget and request";
  if (budget <= 0 || request < 0) return "REVIEW INVALID AMOUNTS";
  if (
    ![rules.cap, rules.minimum, rules.maximumRate, rules.maximumMonths].every(
      finite
    )
  )
    return "por calcular";
  if (request > rules.cap) return "Above the fund limit";
  if (request < rules.minimum) return "Below the minimum";
  if (request / budget > rules.maximumRate + 0.000000001)
    return "Above the maximum %";
  if (
    duration !== null &&
    (!finite(duration) || duration <= 0 || duration > rules.maximumMonths)
  )
    return "Duration above the maximum";
  return "OK";
}
export function gammaTranches(
  amount: number | null,
  rates: readonly number[]
): [number | null, number | null, number | null] {
  if (
    !finite(amount) ||
    amount < 0 ||
    rates.length !== 3 ||
    rates.some(r => !finite(r) || r < 0) ||
    Math.abs(rates.reduce((s, r) => s + r, 0) - 1) > 0.000001
  )
    return [null, null, null];
  // Forecast monetary amounts only; release requires separate human/report authorisation.
  return [
    roundGamma(amount * rates[0], 2),
    roundGamma(amount * rates[1], 2),
    roundGamma(amount * rates[2], 2),
  ];
}
export function gammaRisk(
  probability: number | null,
  impact: number | null
): { level: number | null; class: string | null } {
  if (
    !finite(probability) ||
    !finite(impact) ||
    !Number.isInteger(probability) ||
    !Number.isInteger(impact) ||
    probability < 1 ||
    probability > 5 ||
    impact < 1 ||
    impact > 5
  )
    return { level: null, class: null };
  const level = probability * impact;
  return { level, class: level >= 15 ? "High" : level >= 8 ? "Medium" : "Low" };
}
export function gammaIndicatorProgress(
  baseline: number | null,
  target: number | null,
  current: number | null
): number | null {
  if (
    !finite(baseline) ||
    !finite(target) ||
    !finite(current) ||
    target === baseline
  )
    return null;
  return roundGamma((current - baseline) / (target - baseline));
}
export function gammaSupportPriority(score: number | null): {
  activate: boolean | null;
  priority: string | null;
} {
  if (!finite(score) || score < 1 || score > 5)
    return { activate: null, priority: null };
  return {
    activate: score <= 3,
    priority: score <= 2 ? "High" : score <= 3 ? "Medium" : "Low",
  };
}

/**
 * Recompute recognised operational fields, never imported Excel formula strings.
 * Keys in tabular sections are Excel column letters; application/assessment are horizontal forms.
 * Input and its source caches stay immutable. Unimplemented calculated cells are null + pending.
 * No code path writes portfolio AF (human decision), AG (human award) or releases a payment.
 */
export function deriveGammaWorkbook(
  input: GammaWorkbook,
  nowUTC: Date | string = new Date()
): GammaWorkbook {
  const workbook = structuredClone(input);
  const today = gammaDay(nowUTC);
  if (today === null)
    throw new Error("GAMMA calculation requires a valid UTC date");
  const pending = new Set<string>();
  const sections = new Map(workbook.sections.map(s => [s.id, s]));
  const rows = (id: string) => sections.get(id)?.rows ?? [];
  const set = (
    section: GammaSection | undefined,
    row: GammaRecord,
    key: string,
    value: GammaScalar
  ) => {
    row.values[key] = value;
    row.calculationState = "derived";
    if (value === null)
      pending.add(`${section?.id ?? "unknown"}/${row.id}/${key}: por calcular`);
    else
      pending.delete(
        `${section?.id ?? "unknown"}/${row.id}/${key}: por calcular`
      );
  };
  // Stale source caches cannot be shown as current operational calculations.
  for (const section of workbook.sections)
    for (const row of section.rows)
      for (const column of section.columns) {
        const cell = row.cells?.[column.key];
        if (cell?.formula || (column.computed && !cell))
          set(section, row, column.key, null);
      }
  const parameters = workbook.rules?.parameters;
  const programmeRows = rows("programme");
  if (parameters) {
    for (const key of GAMMA_PARAMETER_KEYS) {
      const p = parameters[key];
      if (!p) continue;
      const r = programmeRows.find(r => r.provenance?.row === p.source.row);
      if (r && !p.formula) p.value = r.values.C ?? null;
    }
    const calculateParameter = (key: GammaParameterKey, value: GammaScalar) => {
      if (!parameters[key]) return;
      parameters[key].value = value;
      const r = programmeRows.find(
        r => r.provenance?.row === parameters[key].source.row
      );
      if (r) set(sections.get("programme"), r, "C", value);
    };
    const pNumber = (key: GammaParameterKey) =>
      finite(parameters[key]?.value) ? (parameters[key].value as number) : null;
    calculateParameter("projectCap", pNumber("totalFund"));
    calculateParameter(
      "minimumCofundingRate",
      pNumber("maximumFundingRate") === null
        ? null
        : roundGamma(1 - pNumber("maximumFundingRate")!)
    );
    calculateParameter(
      "tranche3Rate",
      pNumber("tranche1Rate") === null || pNumber("tranche2Rate") === null
        ? null
        : roundGamma(1 - pNumber("tranche1Rate")! - pNumber("tranche2Rate")!)
    );
    calculateParameter(
      "publicVoteWeight",
      pNumber("committeeWeight") === null
        ? null
        : roundGamma(1 - pNumber("committeeWeight")!)
    );
    calculateParameter(
      "closingDate",
      pNumber("applicationPeriodDays") === null
        ? null
        : gammaAddDays(
            parameters.openingDate?.value,
            pNumber("applicationPeriodDays")!
          )
    );
  }
  const pN = (key: GammaParameterKey): number | null =>
    finite(parameters?.[key]?.value)
      ? (parameters![key].value as number)
      : null;
  const opening = parameters?.openingDate?.value ?? null;
  const closing = parameters?.closingDate?.value ?? null;
  const threshold = {
    priority: pN("priorityThreshold") ?? NaN,
    conditional: pN("conditionalThreshold") ?? NaN,
    rework: pN("reworkThreshold") ?? NaN,
  };
  const financialRules = {
    cap: pN("projectCap") ?? NaN,
    minimum: pN("minimumGrant") ?? NaN,
    maximumRate: pN("maximumFundingRate") ?? NaN,
    maximumMonths: pN("maximumDurationMonths") ?? NaN,
  };
  const criterionSet = workbook.rules?.criteria ?? GAMMA_ASSESSMENT_CRITERIA;
  const n = (r: GammaRecord, k: string): number | null =>
    finite(r.values[k]) ? (r.values[k] as number) : null;
  const notBlank = (v: GammaScalar | undefined) =>
    v !== null && v !== undefined && v !== "";
  const sum = (
    data: GammaRecord[],
    key: string,
    nullable = false
  ): number | null => {
    const numbers = data.map(r => n(r, key)).filter(finite);
    return numbers.length
      ? roundGamma(numbers.reduce((a, b) => a + b, 0))
      : nullable
        ? null
        : 0;
  };
  const at = (id: string, sourceRow: number) =>
    rows(id).find(r => r.provenance?.row === sourceRow);
  const setAt = (
    id: string,
    sourceRow: number,
    key: string,
    value: GammaScalar
  ) => {
    const row = at(id, sourceRow);
    if (row) set(sections.get(id), row, key, value);
  };
  const assessments = rows("assessment");
  for (const r of rows("application")) {
    const s = sections.get("application");
    const budget = n(r, "field_23"),
      request = n(r, "field_24");
    set(
      s,
      r,
      "field_25",
      budget === null || request === null
        ? null
        : Math.max(0, roundGamma(budget - request, 2))
    );
    set(
      s,
      r,
      "field_26",
      gammaFinancialCheck(budget, request, n(r, "field_20"), financialRules)
    );
  }
  for (const r of assessments) {
    const s = sections.get("assessment");
    const eligibility = gammaEligibility(
      Array.from({ length: 7 }, (_, i) => r.values[`E${i + 1}`] ?? null)
    );
    const score = gammaWeightedScore(
      criterionSet.map(c => n(r, c.id)),
      criterionSet
    );
    set(s, r, "eligibility", eligibility);
    set(s, r, "score", score);
    const evidenceComplete = criterionSet.every(
      c =>
        typeof r.values[`${c.id}_rationale`] === "string" &&
        (r.values[`${c.id}_rationale`] as string).trim().length > 0
    );
    const app = rows("application").find(
      a =>
        a.id === r.values.applicationId ||
        a.values.field_8 === r.values.applicationId
    );
    const financialOk = app
      ? app.values.field_26 === "OK"
      : r.values.financialRules === "OK";
    set(
      s,
      r,
      "recommendation",
      !evidenceComplete
        ? "NO DECISION — MISSING RATIONALE"
        : gammaRecommendation(
            score,
            eligibility === "ELIGIBLE",
            financialOk,
            threshold,
            r.values.noConflict === "Yes"
          )
    );
  }
  const portfolio = rows("portfolio");
  const maxVotes = Math.max(0, ...portfolio.map(r => n(r, "AB") ?? 0));
  for (const r of portfolio) {
    const s = sections.get("portfolio");
    const linked = assessments.filter(
      a =>
        a.values.applicationId === r.values.B || a.values.applicationId === r.id
    );
    // Only complete, evidenced, non-conflicted assessments feed averages. Preserve manual source averages if no assessments exist.
    const validLinked = linked.filter(
      a =>
        a.values.noConflict === "Yes" &&
        n(a, "score") !== null &&
        criterionSet.every(c => notBlank(a.values[`${c.id}_rationale`]))
    );
    if (linked.length)
      for (let i = 0; i < criterionSet.length; i++) {
        const scores = validLinked
          .map(a => n(a, criterionSet[i].id))
          .filter(finite);
        set(
          s,
          r,
          String.fromCharCode(77 + i),
          scores.length
            ? roundGamma(scores.reduce((a, b) => a + b, 0) / scores.length)
            : null
        );
      }
    const committee = gammaWeightedScore(
      Array.from({ length: 14 }, (_, i) => n(r, String.fromCharCode(77 + i))),
      criterionSet
    );
    const vote = gammaVoteIndex(n(r, "AB"), maxVotes);
    const final = gammaFinalScore(
      committee,
      vote,
      pN("committeeWeight") ?? NaN,
      pN("publicVoteWeight") ?? NaN
    );
    const financial = gammaFinancialCheck(
      n(r, "H"),
      n(r, "I"),
      n(r, "durationMonths"),
      financialRules
    );
    set(
      s,
      r,
      "J",
      n(r, "H") !== null && n(r, "H")! > 0 && n(r, "I") !== null
        ? roundGamma(n(r, "I")! / n(r, "H")!)
        : null
    );
    set(s, r, "K", financial);
    set(s, r, "AA", committee);
    set(s, r, "AC", vote);
    set(s, r, "AD", final);
    const conflictsResolved = linked.length
      ? validLinked.length === linked.length &&
        linked.every(a => a.values.noConflict === "Yes")
      : r.values.noConflict === "Yes";
    set(
      s,
      r,
      "AE",
      gammaRecommendation(
        final,
        r.values.L === "ELIGIBLE",
        financial === "OK",
        threshold,
        conflictsResolved
      )
    );
    r.calculationState =
      final === null || vote === null ? "pending" : "derived";
  }
  const scores = portfolio.map(r => n(r, "AD")).filter(finite);
  for (const r of portfolio)
    set(
      sections.get("portfolio"),
      r,
      "A",
      n(r, "AD") === null
        ? null
        : 1 + scores.filter(s => s > n(r, "AD")!).length
    );
  for (const r of portfolio) {
    const eligibleForEnvelope =
      r.values.AE === "PRIORITY FOR SUPPORT" ||
      r.values.AE === "CONDITIONAL SUPPORT";
    const rank = n(r, "A");
    const candidateRows = portfolio.filter(
      x =>
        n(x, "A") !== null &&
        rank !== null &&
        n(x, "A")! <= rank &&
        (x.values.AE === "PRIORITY FOR SUPPORT" ||
          x.values.AE === "CONDITIONAL SUPPORT")
    );
    const cumulative =
      !eligibleForEnvelope ||
      rank === null ||
      candidateRows.some(x => n(x, "I") === null)
        ? null
        : sum(candidateRows, "I");
    set(sections.get("portfolio"), r, "AI", cumulative);
    const fund = pN("totalFund"),
      reserve = pN("reserveRate");
    set(
      sections.get("portfolio"),
      r,
      "AJ",
      cumulative === null || fund === null || reserve === null
        ? null
        : cumulative <= fund * (1 - reserve)
          ? "Fits — advisory only"
          : "Fund exhausted"
    );
  }
  for (const r of rows("risks")) {
    const risk = gammaRisk(n(r, "C"), n(r, "D"));
    set(sections.get("risks"), r, "E", risk.level);
    set(sections.get("risks"), r, "F", risk.class);
  }
  // Registered source offsets, NOT a general formula parser.
  const timelineOffsets: Record<number, [number, number]> = {
    12: [-70, -45],
    13: [-77, -45],
    14: [-49, -17],
    15: [-21, -17],
    16: [-70, -17],
    17: [-49, -10],
    18: [-28, -3],
    19: [-21, -3],
    20: [14, 81],
    21: [0, 2],
    23: [7, 39],
    24: [14, 51],
    25: [59, 72],
    26: [70, 88],
    27: [91, 95],
    28: [95, 102],
    29: [105, 109],
    30: [112, 125],
    31: [126, 130],
    32: [140, 144],
    33: [133, 151],
    34: [147, 158],
    35: [161, 172],
    36: [161, 179],
    37: [175, 515],
    38: [303, 348],
    39: [486, 546],
    40: [516, 607],
    41: [578, 622],
  };
  const timeline = rows("timeline");
  for (const r of timeline) {
    const s = sections.get("timeline"),
      sourceRow = r.provenance?.row;
    if (sourceRow && timelineOffsets[sourceRow]) {
      set(s, r, "E", gammaAddDays(opening, timelineOffsets[sourceRow][0]));
      set(s, r, "F", gammaAddDays(opening, timelineOffsets[sourceRow][1]));
    } else if (sourceRow === 22) {
      set(s, r, "E", gammaDate(gammaDay(opening)));
      set(s, r, "F", gammaDate(gammaDay(closing)));
    }
    const start = gammaDay(r.values.E),
      end = gammaDay(r.values.F);
    set(s, r, "G", start === null || end === null ? null : end - start + 1);
    set(
      s,
      r,
      "I",
      r.values.H === "Completed"
        ? ""
        : end !== null && end < today
          ? "Overdue"
          : r.values.H === "Not started" && start !== null && start <= today
            ? "Should have started"
            : ""
    );
  }
  // Baseline K:L deliberately never shifts with opening date. Recursive dependency handling detects cycles.
  const resolved = new Set<string>(),
    visiting = new Set<string>();
  const tolerance =
    n(
      rows("dashboard").find(r => r.id === "dashboard-F49") ?? {
        id: "",
        values: {},
      },
      "value"
    ) ?? 7;
  function forecast(r: GammaRecord): boolean {
    if (resolved.has(r.id)) return true;
    const s = sections.get("timeline");
    if (visiting.has(r.id)) {
      pending.add(`timeline/${r.id}: cyclic dependency — por calcular`);
      return false;
    }
    visiting.add(r.id);
    const baselineStart = gammaDay(r.values.K),
      baselineEnd = gammaDay(r.values.L);
    const actualStart = gammaDay(r.values.M),
      actualEnd = gammaDay(r.values.N);
    let dependencyEnd: number | null = null;
    if (notBlank(r.values.P)) {
      const dependency = timeline.find(
        x => String(x.values.A) === String(r.values.P)
      );
      if (
        !dependency ||
        !forecast(dependency) ||
        gammaDay(dependency.values.R) === null
      ) {
        for (const k of ["Q", "R", "S", "T"]) set(s, r, k, null);
        visiting.delete(r.id);
        return false;
      }
      dependencyEnd = gammaDay(dependency.values.R);
    }
    if (baselineStart === null || baselineEnd === null) {
      for (const k of ["Q", "R", "S", "T"]) set(s, r, k, null);
      visiting.delete(r.id);
      return false;
    }
    const completed = r.values.H === "Completed";
    const forecastStart =
      actualStart ??
      Math.max(
        baselineStart,
        completed ? 0 : today!,
        dependencyEnd === null ? 0 : dependencyEnd + 1
      );
    const progress = n(r, "O");
    const forecastEnd =
      actualEnd ??
      (completed
        ? baselineEnd
        : actualStart === null
          ? forecastStart + baselineEnd - baselineStart
          : progress === null
            ? Math.max(baselineEnd, today!)
            : progress >= 0 && progress <= 1
              ? today! +
                Math.round((baselineEnd - baselineStart + 1) * (1 - progress))
              : null);
    const variance = forecastEnd === null ? null : forecastEnd - baselineEnd;
    set(s, r, "Q", gammaDate(forecastStart));
    set(s, r, "R", gammaDate(forecastEnd));
    set(s, r, "S", variance);
    set(
      s,
      r,
      "T",
      variance === null
        ? null
        : completed || actualEnd !== null
          ? variance > 0
            ? "Completed late"
            : "Completed"
          : variance <= 0
            ? "On track"
            : variance <= tolerance
              ? "At risk"
              : "Recover"
    );
    visiting.delete(r.id);
    resolved.add(r.id);
    return true;
  }
  for (const r of timeline) forecast(r);
  const communicationOffsets: Record<number, ["opening" | "closing", number]> =
    {
      7: ["opening", -21],
      8: ["opening", -14],
      9: ["opening", 0],
      10: ["opening", 3],
      11: ["opening", 1],
      12: ["opening", 2],
      13: ["opening", 7],
      14: ["closing", -14],
      15: ["opening", 108],
      16: ["opening", 112],
      17: ["opening", 140],
      18: ["opening", 170],
      19: ["opening", 260],
      20: ["opening", 575],
    };
  const checklistOffsets: Record<number, number> = {
    9: -21,
    10: -17,
    11: -17,
    12: -10,
    13: -17,
    14: -3,
    15: -17,
    16: 30,
    17: -17,
    18: -17,
    20: -21,
    21: -10,
    22: -10,
    23: -10,
    24: 55,
    25: 90,
    26: -3,
    27: -3,
    28: -3,
    29: 105,
    30: -17,
    31: 60,
  };
  for (const r of rows("communication")) {
    const offset = communicationOffsets[r.provenance?.row ?? 0];
    if (offset)
      set(
        sections.get("communication"),
        r,
        "F",
        gammaAddDays(offset[0] === "opening" ? opening : closing, offset[1])
      );
  }
  for (const r of rows("checklist")) {
    const offset = checklistOffsets[r.provenance?.row ?? 0];
    if (offset !== undefined)
      set(sections.get("checklist"), r, "E", gammaAddDays(opening, offset));
  }
  const contracts = rows("contracts-payments");
  for (const r of contracts) {
    const s = sections.get("contracts-payments");
    const decision = gammaDay(r.values.E),
      signed = gammaDay(r.values.F),
      deadline = pN("contractDeadlineDays");
    set(
      s,
      r,
      "G",
      decision === null || deadline === null
        ? null
        : signed === null
          ? today - decision > deadline
            ? "Late"
            : "Pending"
          : signed < decision
            ? "REVIEW INVALID DATES"
            : signed - decision <= deadline
              ? "Yes"
              : "No"
    );
    const tranches = gammaTranches(n(r, "D"), [
      pN("tranche1Rate") ?? NaN,
      pN("tranche2Rate") ?? NaN,
      pN("tranche3Rate") ?? NaN,
    ]);
    for (let i = 0; i < 3; i++) set(s, r, ["H", "K", "N"][i], tranches[i]);
    set(s, r, "I", gammaAddDays(r.values.F, 15));
    set(s, r, "L", gammaAddDays(r.values.F, 180));
    set(
      s,
      r,
      "O",
      pN("maximumDurationMonths") === null
        ? null
        : gammaAddDays(r.values.F, pN("maximumDurationMonths")! * 30 + 30)
    );
    const paidDates = ["J", "M", "P"];
    const totalPaid = tranches.every(finite)
      ? roundGamma(
          tranches.reduce<number>(
            (total, amount, i) =>
              total + (gammaDay(r.values[paidDates[i]]) === null ? 0 : amount!),
            0
          ),
          2
        )
      : null;
    set(s, r, "Q", totalPaid);
    set(
      s,
      r,
      "R",
      n(r, "D") === null || totalPaid === null
        ? null
        : roundGamma(n(r, "D")! - totalPaid, 2)
    );
  }
  for (const r of rows("monitoring")) {
    const s = sections.get("monitoring");
    set(s, r, "H", gammaIndicatorProgress(n(r, "E"), n(r, "F"), n(r, "G")));
    const period =
      r.values.I === "Monthly"
        ? 30
        : r.values.I === "Half-yearly"
          ? 182
          : r.values.I === "Quarterly"
            ? 91
            : null;
    set(s, r, "L", period === null ? null : gammaAddDays(r.values.K, period));
  }
  for (const r of rows("support-plan")) {
    const s = sections.get("support-plan");
    const sourceCriterion =
      r.values.criterionId ??
      (r.provenance?.row && r.provenance.row <= 21
        ? `C${r.provenance.row - 7}`
        : null);
    const linked = assessments.filter(
      a =>
        a.values.applicationId === r.values.applicationId &&
        a.values.noConflict === "Yes"
    );
    const criterionScores =
      typeof sourceCriterion === "string"
        ? linked.map(a => n(a, sourceCriterion)).filter(finite)
        : [];
    const score = criterionScores.length
      ? criterionScores.reduce((a, b) => a + b, 0) / criterionScores.length
      : null;
    if (sourceCriterion) {
      const support = gammaSupportPriority(score);
      set(
        s,
        r,
        "D",
        score === null
          ? "To be assessed"
          : support.activate
            ? `Activate support — score ${roundGamma(score)}`
            : `No priority — score ${roundGamma(score)}`
      );
      set(s, r, "G", support.priority);
    }
  }
  const totalFund = pN("totalFund"),
    reserve = pN("reserveRate");
  const available =
    totalFund === null || reserve === null
      ? null
      : roundGamma(totalFund * (1 - reserve), 2);
  const awarded = sum(portfolio, "AG");
  const budgetAmounts: Record<number, number | null> = {
    8: totalFund,
    9:
      totalFund === null || reserve === null
        ? null
        : roundGamma(totalFund * reserve, 2),
    10: available,
    11: awarded,
    12:
      available === null || awarded === null
        ? null
        : roundGamma(available - awarded, 2),
    13: portfolio.filter(r => r.values.AJ === "Fits — advisory only").length,
  };
  for (const [sourceRow, amount] of Object.entries(budgetAmounts)) {
    setAt("budget", Number(sourceRow), "B", amount);
    if (Number(sourceRow) !== 13)
      setAt(
        "budget",
        Number(sourceRow),
        "C",
        amount === null || !totalFund ? null : roundGamma(amount / totalFund)
      );
  }
  const operations = rows("budget-operations").filter(
    r => (r.provenance?.row ?? 0) < 23
  );
  const operatingBase = sum(operations, "B", true);
  const contingency =
    operatingBase === null ? null : Math.round(operatingBase * 0.1);
  setAt("budget-operations", 23, "B", contingency);
  const operatingItems = rows("budget-operations").filter(
    r => (r.provenance?.row ?? 0) < 24
  );
  for (const r of operatingItems)
    set(
      sections.get("budget-operations"),
      r,
      "D",
      n(r, "C") === null || n(r, "B") === null
        ? null
        : roundGamma(n(r, "C")! - n(r, "B")!, 2)
    );
  const operationTotal = sum(operatingItems, "B", true),
    operationActual = sum(operatingItems, "C", true);
  setAt("budget-operations", 24, "B", operationTotal);
  setAt("budget-operations", 24, "C", operationActual);
  setAt(
    "budget-operations",
    24,
    "D",
    operationTotal === null || operationActual === null
      ? null
      : roundGamma(operationActual - operationTotal, 2)
  );
  for (const r of rows("budget-payments").filter(
    r => r.provenance?.row !== 31
  )) {
    const year = Number(r.values.A);
    let predicted = 0,
      paid = 0,
      hasForecast = false,
      hasPaid = false;
    for (const c of contracts)
      for (let i = 0; i < 3; i++) {
        const amount = n(c, ["H", "K", "N"][i]),
          forecastDate = gammaDay(c.values[["I", "L", "O"][i]]),
          paidDate = gammaDay(c.values[["J", "M", "P"][i]]);
        if (
          amount !== null &&
          forecastDate !== null &&
          new Date(forecastDate * dayMilliseconds).getUTCFullYear() === year
        ) {
          predicted += amount;
          hasForecast = true;
        }
        if (
          amount !== null &&
          paidDate !== null &&
          new Date(paidDate * dayMilliseconds).getUTCFullYear() === year
        ) {
          paid += amount;
          hasPaid = true;
        }
      }
    set(
      sections.get("budget-payments"),
      r,
      "B",
      hasForecast ? roundGamma(predicted, 2) : null
    );
    set(
      sections.get("budget-payments"),
      r,
      "C",
      hasPaid ? roundGamma(paid, 2) : null
    );
    set(
      sections.get("budget-payments"),
      r,
      "D",
      hasForecast ? roundGamma(predicted - paid, 2) : null
    );
  }
  for (const key of ["B", "C", "D"])
    setAt(
      "budget-payments",
      31,
      key,
      sum(
        rows("budget-payments").filter(r => r.provenance?.row !== 31),
        key,
        true
      )
    );
  // Historical Ed.1 = documented total, not an Ed.2 award. Subsequent flat trajectory remains WIP.
  setAt("budget-commitment", 35, "B", 100000);
  setAt("budget-commitment", 35, "D", 100000);
  let cumulative: number | null = 100000,
    previous = totalFund;
  for (const r of rows("budget-commitment").filter(
    r => (r.provenance?.row ?? 0) > 35
  )) {
    const amount: number | null =
      r.provenance?.row === 36
        ? totalFund
        : previous === null || n(r, "C") === null
          ? null
          : roundGamma(previous * (1 + n(r, "C")!), 2);
    cumulative =
      cumulative === null || amount === null
        ? null
        : roundGamma(cumulative + amount, 2);
    set(sections.get("budget-commitment"), r, "B", amount);
    set(sections.get("budget-commitment"), r, "D", cumulative);
    previous = amount;
  }
  const targetValues: Record<number, GammaScalar> = {
    48: portfolio.filter(r => r.values.L === "ELIGIBLE").length,
    49: portfolio.length
      ? portfolio.filter(r => r.values.F === "Santiago do Cacém").length /
        portfolio.length
      : null,
    50: sum(portfolio, "AB", true),
    51: portfolio.filter(
      r => r.values.AF === "Fund" || r.values.AF === "Fund with conditions"
    ).length,
    52: contracts.length
      ? contracts.filter(r => r.values.G === "Yes").length / contracts.length
      : null,
    53: contracts.length
      ? contracts.filter(r => r.values.T === "Yes").length / contracts.length
      : null,
  };
  for (const [row, value] of Object.entries(targetValues))
    setAt("programme-targets", Number(row), "E", value);
  const baselineEnds = timeline.map(r => gammaDay(r.values.L)).filter(finite),
    forecastEnds = timeline.map(r => gammaDay(r.values.R)).filter(finite);
  const baselineEnd = baselineEnds.length ? Math.max(...baselineEnds) : null;
  const forecastEnd =
    forecastEnds.length === timeline.length && timeline.length
      ? Math.max(...forecastEnds)
      : null;
  const dashboardValues: Record<string, GammaScalar> = {
    B12:
      gammaDay(opening) === null
        ? null
        : Math.max(0, gammaDay(opening)! - today),
    D12: totalFund,
    F12: rows("decisions").filter(
      r => notBlank(r.values.B) && r.values.H !== "Decided"
    ).length,
    H12: timeline.length
      ? timeline.filter(r => r.values.H === "Completed").length /
        timeline.length
      : null,
    B16: rows("checklist").length
      ? rows("checklist").filter(r => r.values.F === "Ready").length /
        rows("checklist").length
      : null,
    D16: rows("governance").filter(
      r => r.provenance?.row !== 13 && r.values.F === "Confirmed"
    ).length,
    F16: rows("risks").filter(r => r.values.F === "High").length,
    H16: portfolio.length,
    B47: gammaDate(baselineEnd),
    D47: gammaDate(forecastEnd),
    F47:
      baselineEnd === null || forecastEnd === null
        ? null
        : forecastEnd - baselineEnd,
    H47:
      forecastEnd === null
        ? "por calcular"
        : timeline.some(r => r.values.T === "Recover")
          ? "RECOVER"
          : timeline.some(r => r.values.T === "At risk")
            ? "AT RISK"
            : "ON TRACK",
    F49: tolerance,
  };
  for (const r of rows("dashboard")) {
    const key = r.id.replace("dashboard-", "");
    if (key in dashboardValues)
      set(sections.get("dashboard"), r, "value", dashboardValues[key]);
  }
  workbook.calculation = {
    asOf: gammaDate(today)!,
    pending: Array.from(pending),
    automaticApproval: false,
  };
  return workbook;
}
