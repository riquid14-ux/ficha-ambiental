import { z } from "zod";
import seed from "./project-standards-workshop-source/matrix_seed.json";
import lists from "./project-standards-workshop-source/enums.json";
import references from "./project-standards-workshop-source/references.json";

export const WORKSHOP_KEY = "_constructionWorkshopV1";
export const WORKSHOP_SOURCE =
  "SIN04-07 Construction Requirements Workshop v0.1 · 30 Oct 2026";
export const WORKSHOP_THEMES = [
  "Governance",
  "Energy & efficiency",
  "Power & data",
  "Heat reuse",
  "Cooling & refrigerants",
  "Water",
  "Materials & carbon",
  "Noise & air",
  "Biodiversity & landscape",
  "Construction env. mgmt",
  "Reporting",
  "Certification & finance",
  "Client",
] as const;
export const WORKSHOP_THEME_CODES = [
  "GV",
  "EN",
  "PW",
  "HR",
  "RF",
  "WA",
  "MC",
  "NA",
  "BL",
  "CE",
  "RP",
  "CT",
  "CL",
] as const;
export const WORKSHOP_ENUMS = lists;
export const WORKSHOP_COLUMNS = [
  "id",
  "theme",
  "attribute",
  "industryStandard",
  "leedRequirements",
  "regulatory",
  "clientRequisites",
  "sin04Basis",
  "gapStatus",
  "stageFixed",
  "lead",
  "support",
  "cluster",
  "sin04",
  "sin05",
  "sin06",
  "sin07",
  "decisionNextStep",
] as const;
export const WORKSHOP_HEADERS = [
  "ID",
  "Theme",
  "Attribute (what must be defined)",
  "Industry standard / benchmark",
  "LEED Certification Requirements",
  "Regulatory & licensing (incl. DCAPE ref)",
  "Client requisites (Orange / tenant)",
  "SIN04 current basis (Jacobs DC 31-07-26, IFT/IFC register, CDP P01)",
  "Gap status",
  "Stage fixed",
  "Lead",
  "Support",
  "Cluster",
  "SIN04",
  "SIN05",
  "SIN06",
  "SIN07",
  "Decision / next step",
] as const;
const values = (items: string[]) => z.enum(items as [string, ...string[]]);
const text = z.string().max(5000).nullable();
export const workshopRowSchema = z.strictObject({
  id: z.string().regex(/^[A-Z]{2}-\d{2,4}$/),
  theme: z.enum(WORKSHOP_THEMES),
  attribute: z.string().min(1).max(5000),
  industryStandard: text,
  leedRequirements: text,
  regulatory: text,
  clientRequisites: text,
  sin04Basis: text,
  gapStatus: values(lists.gapStatus),
  stageFixed: values(lists.stageFixed).nullable(),
  lead: values(lists.lead).nullable(),
  support: text,
  cluster: values(lists.cluster).nullable(),
  sin04: values(lists.buildingState).nullable(),
  sin05: values(lists.buildingState).nullable(),
  sin06: values(lists.buildingState).nullable(),
  sin07: values(lists.buildingState).nullable(),
  decisionNextStep: text,
});
export const workshopRowsSchema = z
  .array(workshopRowSchema)
  .min(1)
  .max(500)
  .superRefine((rows, ctx) => {
    const ids = new Set<string>();
    rows.forEach((row, i) => {
      if (ids.has(row.id))
        ctx.addIssue({
          code: "custom",
          path: [i, "id"],
          message: `Duplicate ID: ${row.id}`,
        });
      ids.add(row.id);
      if (JSON.stringify(row).length > 50000)
        ctx.addIssue({
          code: "custom",
          path: [i],
          message: "Row exceeds 50 KB",
        });
    });
  });
export type WorkshopRow = z.infer<typeof workshopRowSchema>;
export type WorkshopColumn = (typeof WORKSHOP_COLUMNS)[number];
export const WORKSHOP_SEED = workshopRowsSchema.parse(seed);
export const WORKSHOP_REFERENCES = references.map(ref => ({
  ...ref,
  themes:
    ref.matrixThemes === "All"
      ? [...WORKSHOP_THEMES]
      : ref.matrixThemes
          .split(",")
          .map(
            code =>
              WORKSHOP_THEMES[
                WORKSHOP_THEME_CODES.indexOf(
                  code.trim() as (typeof WORKSHOP_THEME_CODES)[number]
                )
              ]
          )
          .filter(Boolean),
}));
export type WorkshopOrigin = {
  source: string;
  sourceProject: "SIN04";
  targetProject: string;
  status: "PROPOSTA";
  humanReviewRequired: true;
  clientScope: "SIN04_ONLY_SOURCE_NOT_APPLICABILITY";
};
export function workshopOrigin(
  projectCode: string,
  source = WORKSHOP_SOURCE
): WorkshopOrigin {
  return {
    source,
    sourceProject: "SIN04",
    targetProject: projectCode,
    status: "PROPOSTA",
    humanReviewRequired: true,
    clientScope: "SIN04_ONLY_SOURCE_NOT_APPLICABILITY",
  };
}
export type WorkshopDraft = {
  id: string;
  rows: WorkshopRow[];
  origin: WorkshopOrigin;
  createdBy: number;
  createdAt: number;
};
export type WorkshopData = {
  version: 1;
  rows: WorkshopRow[];
  origin: WorkshopOrigin | null;
  draft: WorkshopDraft | null;
};
export type WorkshopWorkspace = WorkshopData & {
  projectCode: string;
  revision: number;
  canWrite: boolean;
  persisted: boolean;
  updatedAt: number | null;
};
export const workshopDataSchema = z.strictObject({
  version: z.literal(1),
  rows: z.array(workshopRowSchema).max(500),
  origin: z
    .object({
      source: z.string(),
      sourceProject: z.literal("SIN04"),
      targetProject: z.string(),
      status: z.literal("PROPOSTA"),
      humanReviewRequired: z.literal(true),
      clientScope: z.literal("SIN04_ONLY_SOURCE_NOT_APPLICABILITY"),
    })
    .nullable(),
  draft: z
    .object({
      id: z.string(),
      rows: workshopRowsSchema,
      origin: z.object({
        source: z.string(),
        sourceProject: z.literal("SIN04"),
        targetProject: z.string(),
        status: z.literal("PROPOSTA"),
        humanReviewRequired: z.literal(true),
        clientScope: z.literal("SIN04_ONLY_SOURCE_NOT_APPLICABILITY"),
      }),
      createdBy: z.number(),
      createdAt: z.number(),
    })
    .nullable(),
});
export function summarizeWorkshop(rows: WorkshopRow[]) {
  return WORKSHOP_THEMES.map(theme => {
    const counts = Object.fromEntries(
      lists.gapStatus.map(status => [status, 0])
    ) as Record<string, number>;
    const group = rows.filter(row => row.theme === theme);
    group.forEach(row => counts[row.gapStatus]++);
    return { theme, counts, total: group.length };
  });
}
export function filterWorkshop(
  rows: WorkshopRow[],
  filters: {
    theme?: string;
    gapStatus?: string;
    lead?: string;
    building?: "sin04" | "sin05" | "sin06" | "sin07";
    buildingState?: string;
    search?: string;
  }
) {
  const search = filters.search?.trim().toLocaleLowerCase();
  return rows.filter(
    row =>
      (!filters.theme || row.theme === filters.theme) &&
      (!filters.gapStatus || row.gapStatus === filters.gapStatus) &&
      (!filters.lead || row.lead === filters.lead) &&
      (!filters.building ||
        (filters.buildingState
          ? row[filters.building] === filters.buildingState
          : ["Core", "Option"].includes(row[filters.building] || ""))) &&
      (!search ||
        `${row.id} ${row.attribute} ${row.decisionNextStep || ""}`
          .toLocaleLowerCase()
          .includes(search))
  );
}
export function workshopChanges(before: WorkshopRow[], after: WorkshopRow[]) {
  const old = new Map(before.map(row => [row.id, row]));
  const next = new Map(after.map(row => [row.id, row]));
  return {
    added: after.filter(row => !old.has(row.id)).map(row => row.id),
    removed: before.filter(row => !next.has(row.id)).map(row => row.id),
    changed: after
      .filter(
        row =>
          old.has(row.id) &&
          JSON.stringify(old.get(row.id)) !== JSON.stringify(row)
      )
      .map(row => row.id),
  };
}
