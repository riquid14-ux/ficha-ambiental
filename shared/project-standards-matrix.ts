import { z } from "zod";
import { LEED_MATERIAL_LIBRARY } from "./leed-material-library";
import type { LocalText } from "./standards-types";
import { matrixNumericRequirementSchema } from "./project-standards-constraints";
import { projectReferenceDefinitionSchema } from "./project-standards-definitions";
import {
  TECHNICAL_MATRIX_ROWS,
  technicalMatrixRowLabel,
} from "./project-standards-technical";
export const MATRIX_STATUSES = [
  "to_define",
  "in_progress",
  "under_review",
  "verified",
  "not_applicable",
] as const;
export type MatrixStatus = (typeof MATRIX_STATUSES)[number];
export const MATRIX_AREAS: Record<string, LocalText> = {
  eletrico: { pt: "Energia e controlo", en: "Energy and controls" },
  estrutura: { pt: "Estrutura e materiais", en: "Structure and materials" },
  fachada: { pt: "Envolvente", en: "Envelope" },
  cobertura: { pt: "Cobertura", en: "Roofing" },
  salas_servidores: {
    pt: "Interiores e salas de servidores",
    en: "Interiors and server rooms",
  },
  arrefecimento: { pt: "Arrefecimento e climatização", en: "Cooling and HVAC" },
  geradores: { pt: "Energia de emergência", en: "Emergency power" },
  agua: { pt: "Água", en: "Water" },
  conectividade: { pt: "Conectividade", en: "Connectivity" },
  exterior: { pt: "Exterior e mobilidade", en: "Site and mobility" },
  gestao: { pt: "Gestão e entrega", en: "Management and handover" },
};
const key = z.string().regex(/^[a-z0-9][a-z0-9_-]{0,79}$/);
export const matrixRowSchema = z.strictObject({
  id: key,
  area: z.enum(Object.keys(MATRIX_AREAS) as [string, ...string[]]),
  label: z.string().trim().min(1).max(140),
  templateId: key.optional(),
});
export const matrixColumnSchema = z.strictObject({
  id: key,
  label: z.string().trim().min(1).max(140),
  kind: z.enum(["iso", "standard", "directive", "client"]),
  standardId: key.optional(),
});
export const matrixConfigSchema = z.strictObject({
  rows: z.array(matrixRowSchema).min(1).max(120),
  columns: z.array(matrixColumnSchema).max(28),
  includeLeed: z.boolean(),
  hiddenRowIds: z.array(key).max(120).optional(),
  referenceDefinitions: z
    .record(z.string().min(1).max(512), projectReferenceDefinitionSchema)
    .optional(),
});
export type MatrixConfig = z.infer<typeof matrixConfigSchema>;
export type MatrixRow = MatrixConfig["rows"][number];
export type MatrixColumn =
  | MatrixConfig["columns"][number]
  | { id: "leed"; label: string; kind: "leed" };
export const matrixCellSchema = z.strictObject({
  status: z.enum(MATRIX_STATUSES),
  requirement: z.string().trim().max(5000),
  reference: z.string().trim().max(1000),
  sourceUrl: z.string().trim().max(2048),
  evidence: z.string().trim().max(3000),
  gap: z.string().trim().max(3000),
  responsible: z.string().trim().max(255),
  humanReviewed: z.boolean().default(false),
  // Optional for existing JSON and empty-cell deep equality; never infer from prose.
  numericRequirements: z
    .array(matrixNumericRequirementSchema)
    .max(30)
    .optional(),
});
export type MatrixCellInput = z.infer<typeof matrixCellSchema>;
export type MatrixCell = MatrixCellInput & {
  updatedBy?: number;
  updatedAt?: number;
};
export type MatrixWorkspace = {
  config: MatrixConfig;
  cells: Record<string, MatrixCell>;
  revision: number;
  canConfigure: boolean;
  canWrite: boolean;
  leed: { id: number; name: string; leedSystem: string; status: string } | null;
  isoOptions: { id: string; code: string; edition: string }[];
  updatedAt: number | null;
};
export const matrixCellKey = (rowId: string, columnId: string) =>
  `${rowId}:${columnId}`;
export const emptyMatrixCell = (): MatrixCellInput => ({
  status: "to_define",
  requirement: "",
  reference: "",
  sourceUrl: "",
  evidence: "",
  gap: "",
  responsible: "",
  humanReviewed: false,
});
const initialIds = [
  "interior-lighting",
  "bms",
  "energy-meters",
  "ups",
  "concrete",
  "rebar",
  "structural-steel",
  "facade-panels",
  "roof-membrane",
  "paint-flat",
  "adhesives",
  "chiller",
  "dry-cooler",
  "ventilation",
  "generator",
  "rainwater",
  "handwash-faucet",
  "water-flowmeters",
  "water-treatment",
  "evse",
];
export function projectMatrixClient(
  projectCode?: string | null
): "orange" | "nscale" | null {
  const code = projectCode?.trim().toUpperCase();
  return code === "SIN04" ? "orange" : code === "SIN02" ? "nscale" : null;
}
/** Known clients are recognized by id OR exact label; custom clients remain custom. */
export function knownMatrixColumnClients(
  column: MatrixConfig["columns"][number]
): ("orange" | "nscale")[] {
  const id = column.id.toLowerCase();
  const label = column.label.trim().toLowerCase();
  return (["orange", "nscale"] as const).filter(
    client => id === client || label === client
  );
}
/** Preserve non-client selections and never rename an old client's evidence key.
 * Cells are deliberately NOT transformed: removed client columns remain hidden.
 * Only new tech-* catalogue ids are additive; user-removed original rows stay removed.
 */
export function scopeMatrixClientConfig(
  config: MatrixConfig,
  projectCode?: string | null
): MatrixConfig {
  const desired = projectMatrixClient(projectCode);
  const correct = desired
    ? config.columns.find(column => {
        const clients = knownMatrixColumnClients(column);
        return clients.length === 1 && clients[0] === desired;
      })
    : undefined;
  const columns = config.columns.filter(
    column => knownMatrixColumnClients(column).length === 0
  );
  if (desired && columns.length < 28) {
    // A conflicting id/label pair may already own the canonical evidence key.
    // Use a new key rather than reattribute that old evidence to another client.
    let clientId = correct?.id || desired;
    if (!correct) {
      let suffix = 1;
      while (config.columns.some(column => column.id === clientId))
        clientId = `${desired}-project-${suffix++}`;
    }
    columns.push({
      id: clientId,
      label: desired === "orange" ? "Orange" : "NSCALE",
      kind: "client",
    });
  }
  const rows = [...config.rows];
  for (const row of TECHNICAL_MATRIX_ROWS) {
    if (rows.length >= 120) break;
    if (config.hiddenRowIds?.includes(row.id)) continue;
    if (
      !rows.some(
        existing =>
          existing.id === row.id ||
          (row.templateId && existing.templateId === row.templateId)
      )
    )
      rows.push({ ...row });
  }
  return { ...config, rows, columns };
}
export function defaultMatrixConfig(projectCode?: string): MatrixConfig {
  const rows: MatrixRow[] = initialIds.flatMap(id => {
    const item = LEED_MATERIAL_LIBRARY.find(item => item.id === id);
    return item
      ? [
          {
            id,
            area: item.area,
            label:
              id === "interior-lighting"
                ? "LED"
                : id === "bms"
                  ? "BMS"
                  : item.elementName,
            templateId: id,
          },
        ]
      : [];
  });
  rows.push(
    { id: "waste", area: "gestao", label: "Resíduos de construção" },
    {
      id: "environment-handover",
      area: "gestao",
      label: "Ambiente e passagem a operação",
    },
    { id: "climate", area: "gestao", label: "Adaptação climática" },
    { id: "induction", area: "gestao", label: "Indução e comunicação" }
  );
  return scopeMatrixClientConfig(
    {
      rows,
      columns: [
        { id: "standards", label: "Standards técnicos", kind: "standard" },
        {
          id: "directives",
          label: "Diretivas e obrigações",
          kind: "directive",
        },
      ],
      includeLeed: true,
    },
    projectCode
  );
}
export function matrixRowLabel(row: MatrixRow, language: "pt" | "en") {
  const technicalDefault = technicalMatrixRowLabel(row.id, "pt");
  if (row.id.startsWith("tech-") && row.label === technicalDefault)
    return technicalMatrixRowLabel(row.id, language) || row.label;
  const original = LEED_MATERIAL_LIBRARY.find(
    item => item.id === row.templateId
  );
  if (language === "en" && original && row.label === original.elementName)
    return original.elementNameEn || row.label;
  const names: Record<string, string> = {
    waste: "Construction waste",
    "environment-handover": "Environment and operational handover",
    climate: "Climate adaptation",
    induction: "Induction and communication",
  };
  return language === "en" &&
    names[row.id] &&
    defaultMatrixConfig().rows.find(r => r.id === row.id)?.label === row.label
    ? names[row.id]
    : row.label;
}
/** Supplied internal BRIEF, lines 20–30. Not an authenticated customer contract. */
export function orangeReference(
  row: MatrixRow,
  projectCode: string,
  language: "pt" | "en"
): { ids: string; text: string; scope: string } | null {
  // Orange has no customer applicability outside SIN04, even for legacy data.
  if (projectMatrixClient(projectCode) !== "orange") return null;
  const en = language === "en";
  const scope = en
    ? "Source: StartCampus_Standard.zip / arena/BRIEF.md, lines 20–30. Internal summary; confirm the original customer document, revision and project applicability."
    : "Fonte: StartCampus_Standard.zip / arena/BRIEF.md, linhas 20–30. Resumo interno; confirmar documento original do cliente, revisão e aplicabilidade ao projeto.";
  const element = row.templateId || row.id;
  if (["concrete", "rebar", "structural-steel"].includes(element))
    return {
      ids: "311",
      text: en
        ? "Collect material data and assess low-carbon concrete and steel. No verified numerical customer threshold in this summary."
        : "Recolher dados dos materiais e avaliar betão e aço de baixo carbono. O resumo não estabelece um limiar numérico do cliente verificável.",
      scope,
    };
  if (["bms", "water-flowmeters"].includes(element))
    return {
      ids: "498",
      text: en
        ? "Water meters by source and main end use, connected to the BMS; design demand by use. Confirm customer scope."
        : "Contadores de água por origem e utilização principal ligados ao BMS; procura de projeto por uso. Confirmar âmbito do cliente.",
      scope,
    };
  if (element === "rainwater")
    return {
      ids: "498",
      text:
        projectCode === "SIN04"
          ? en
            ? "SIN04: rainwater catchment, storage, treatment and end uses; distinguish rainwater from stormwater."
            : "SIN04: captação, armazenamento, tratamento e usos de água pluvial; distinguir rainwater de stormwater."
          : en
            ? "The internal summary explicitly names SIN04. Applicability to this project is unconfirmed."
            : "O resumo interno identifica especificamente SIN04. A aplicação a este projeto está por confirmar.",
      scope,
    };
  if (element === "energy-meters")
    return {
      ids: "354 · submetering",
      text: en
        ? "Energy review at each design gate (ISO 50001); energy submetering by hall and tenant. Verify the customer baseline."
        : "Revisão energética em cada gate de projeto (ISO 50001); subcontagem energética por hall e cliente. Validar a base do cliente.",
      scope,
    };
  if (row.id === "waste")
    return {
      ids: "355",
      text: en
        ? "Verify waste operators: APA licence, e-GAR/SILiAmb, monthly recycling certificates, LEED waste plan, audit rights and monthly reporting clauses."
        : "Verificar operadores de resíduos: licença APA, e-GAR/SILiAmb, certificados mensais de reciclagem, plano LEED, direitos de auditoria e reporte mensal.",
      scope,
    };
  if (row.id === "environment-handover")
    return {
      ids: "313",
      text: en
        ? "ISO 14001: construction aspects on an operational campus, licensing conditions in the obligations register and environmental handover to Operations."
        : "ISO 14001: aspetos da construção num campus operacional, condições de licenciamento no registo de obrigações e passagem dos registos ambientais a Operações.",
      scope,
    };
  if (row.id === "climate")
    return {
      ids: "353",
      text: en
        ? "Climate adaptation actions; internal summary names SIN01/SIN04 design basis. Confirm scope, hazards and updated dates."
        : "Ações de adaptação climática; o resumo refere a base de projeto SIN01/SIN04. Confirmar âmbito, riscos e datas atualizadas.",
      scope,
    };
  if (row.id === "induction")
    return {
      ids: "314",
      text: en
        ? "Communicate the grievance / whistleblowing channel to contractor workers through induction and posters."
        : "Comunicar o canal de reclamação/denúncia aos trabalhadores dos empreiteiros através de indução e cartazes.",
      scope,
    };
  return null;
}
/** A LEED decision belongs to an exact certification AND system/version. */
export function matrixLeedColumnKey(id: number | null, system: string | null) {
  return `leed-${id}:${system || ""}`;
}

/** Cross = a relation to investigate, never verified compliance or certification points. */
export function matrixHasMatch(
  row: MatrixRow,
  column: MatrixColumn,
  cell: MatrixCellInput,
  projectCode: string,
  hasLeed: boolean
): boolean {
  if (cell.status === "not_applicable") return false;
  if (column.kind !== "leed") {
    const clients = knownMatrixColumnClients(column);
    if (
      clients.length &&
      (clients.length !== 1 || clients[0] !== projectMatrixClient(projectCode))
    )
      return false;
  }
  if (cell.numericRequirements?.length) return true;
  if (cell.requirement.trim() || cell.reference.trim()) return true;
  if (column.id === "orange")
    return orangeReference(row, projectCode, "pt") !== null;
  const template = LEED_MATERIAL_LIBRARY.find(
    item => item.id === row.templateId
  );
  if (column.kind === "leed")
    return (
      hasLeed &&
      (!!template || row.id === "waste" || row.id === "environment-handover")
    );
  if (column.kind === "iso") {
    const standard = column.standardId;
    if (standard === "iso-50001")
      return (
        ["eletrico", "arrefecimento", "geradores"].includes(row.area) ||
        row.id === "environment-handover"
      );
    if (standard === "iso-14001")
      return (
        !!template ||
        ["waste", "environment-handover", "climate", "induction"].includes(
          row.id
        )
      );
    if (standard === "iso-9001")
      return (
        !!template || ["environment-handover", "induction"].includes(row.id)
      );
    if (standard === "iso-27001")
      return (
        ["bms", "fiber", "network"].includes(template?.id || row.id) ||
        row.area === "conectividade"
      );
    if (standard === "iso-22237") return !!template;
    if (
      ["iso-14040", "iso-14064", "iso-14060", "iso-20400"].includes(
        standard || ""
      )
    )
      return !!template;
    if (standard === "iso-45001")
      return (
        ["eletrico", "arrefecimento", "geradores"].includes(row.area) ||
        row.id === "induction"
      );
    if (["iso-14090", "iso-31000", "iso-22301"].includes(standard || ""))
      return (
        row.id === "climate" ||
        ["geradores", "arrefecimento"].includes(row.area)
      );
    return false;
  }
  return false;
}
