import { z } from "zod";
import type {
  MonthlyInspectionCatalog,
  MonthlyInspectionReport,
  MonthlyInspectionItem,
  MonthlyInspectionEvidence,
} from "../drizzle/schema";

export const inspectionStatuses = ["C", "NC", "NA", "pendente"] as const;
export type InspectionStatus = (typeof inspectionStatuses)[number];
export const MONTHLY_PHOTO_MAX_BYTES = 5 * 1024 * 1024;
export const MONTHLY_SOURCE_STATUSES = [
  "submitted",
  "under_review",
  "approved",
] as const;
export const monthlyId = z.number().int().positive();
export const monthlyPeriod = z.object({
  projectId: monthlyId,
  year: z.number().int().min(2000).max(2100),
  month: z.number().int().min(1).max(12),
});
export const monthlyReportInput = z.object({ reportId: monthlyId });
export const monthlyWriteInput = monthlyReportInput.extend({
  expectedRevision: z.number().int().positive(),
});
export const monthlyCompileInput = z
  .object({
    projectId: monthlyId,
    startMonth: z
      .string()
      .regex(/^20\d{2}-(0[1-9]|1[0-2])$|^2100-(0[1-9]|1[0-2])$/),
    endMonth: z
      .string()
      .regex(/^20\d{2}-(0[1-9]|1[0-2])$|^2100-(0[1-9]|1[0-2])$/),
    reportIds: z.array(monthlyId).max(120).optional(),
  })
  .superRefine((value, ctx) => {
    if (value.startMonth > value.endMonth)
      ctx.addIssue({
        code: "custom",
        message: "Período invertido.",
        path: ["endMonth"],
      });
    if (monthDistance(value.startMonth, value.endMonth) > 119)
      ctx.addIssue({
        code: "custom",
        message: "Selecione até 120 meses.",
        path: ["endMonth"],
      });
  });
export const catalogueFields = z.object({
  number: z.string().trim().min(1).max(50),
  description: z.string().trim().min(1).max(30000),
  sectionName: z.string().trim().min(1).max(500),
  active: z.boolean().default(true),
  orderIndex: z.number().int().min(0).max(100000).default(0),
  linkedWeeklyMeasureId: monthlyId.nullable().optional(),
});
export const saveMonthlyInput = monthlyWriteInput.extend({
  conclusion: z.string().max(30000).nullable().optional(),
  ownerId: monthlyId.nullable().optional(),
  dueAt: z
    .number()
    .int()
    .min(0)
    .max(Date.UTC(2101, 0, 1))
    .nullable()
    .optional(),
  items: z
    .array(
      z.object({
        itemId: monthlyId,
        status: z.enum(inspectionStatuses),
        comment: z.string().max(30000),
      })
    )
    .max(2000),
});
export const uploadMonthlyInput = monthlyWriteInput.extend({
  itemId: monthlyId,
  filename: z.string().trim().min(1).max(255),
  mimeType: z.enum(["image/jpeg", "image/png"]),
  base64: z
    .string()
    .min(4)
    .max(Math.ceil(MONTHLY_PHOTO_MAX_BYTES / 3) * 4),
  caption: z.string().max(2000).default(""),
});
export function canEditMonthly(role: string) {
  return role === "admin" || role === "raa";
}
export function canReadMonthly(role: string) {
  return canEditMonthly(role) || role === "dono_obra" || role === "pm";
}
export function monthKey(year: number, month: number) {
  return `${year}-${String(month).padStart(2, "0")}`;
}
export function monthDistance(start: string, end: string) {
  const [sy, sm] = start.split("-").map(Number);
  const [ey, em] = end.split("-").map(Number);
  return (ey - sy) * 12 + em - sm;
}
export function monthsInPeriod(start: string, end: string) {
  const [year, month] = start.split("-").map(Number);
  return Array.from({ length: monthDistance(start, end) + 1 }, (_, index) => {
    const d = new Date(Date.UTC(year, month - 1 + index, 1));
    return monthKey(d.getUTCFullYear(), d.getUTCMonth() + 1);
  });
}
/** ISO 8601 week starts Monday UTC. A weekly photo belongs to the month of
 * that Monday, including weeks crossing month/year boundaries. Never parse
 * weekStartDate strings: legacy imports contain multiple display formats. */
export function isoMondayUtc(weekYear: number, weekNumber: number) {
  const jan4 = new Date(Date.UTC(weekYear, 0, 4));
  const monday = new Date(jan4);
  monday.setUTCDate(
    jan4.getUTCDate() - ((jan4.getUTCDay() + 6) % 7) + (weekNumber - 1) * 7
  );
  return monday;
}
export function sourceWeekInMonth(
  weekYear: number,
  weekNumber: number,
  year: number,
  month: number
) {
  if (weekNumber < 1 || weekNumber > 53) return false;
  const monday = isoMondayUtc(weekYear, weekNumber);
  const thursday = new Date(monday.getTime() + 3 * 86400000);
  return (
    thursday.getUTCFullYear() === weekYear &&
    monday.getUTCFullYear() === year &&
    monday.getUTCMonth() + 1 === month
  );
}
export function monthlySummary(
  items: Pick<MonthlyInspectionItem, "status" | "comment">[]
) {
  const counts = {
    total: items.length,
    evaluated: 0,
    C: 0,
    NC: 0,
    NA: 0,
    pendente: 0,
  };
  for (const item of items) {
    counts[item.status]++;
    if (item.status !== "pendente" && (item.comment ?? "").trim().length >= 2)
      counts.evaluated++;
  }
  return counts;
}
export function finalizationProblems(
  items: Pick<MonthlyInspectionItem, "id" | "status" | "comment">[]
) {
  if (!items.length) return ["O relatório não tem medidas PAAO."];
  return items
    .filter(
      item =>
        item.status === "pendente" || (item.comment ?? "").trim().length < 2
    )
    .map(
      item =>
        `Medida ${item.id}: avaliação e comentário mínimo de 2 caracteres necessários.`
    );
}
export interface MonthlyCandidate {
  id: number;
  sourceKind?: "image" | "file";
  responseId: number;
  measureId: number;
  submissionId: number;
  fileKey: string;
  url: string;
  filename: string | null;
  mimeType: string | null;
  weekYear: number;
  weekNumber: number;
  sourceStatus: string;
  measureNumber: string;
  companyName: string;
}
/** Uploaded raster photos only; never treat SVG/PDF or an explicit foreign MIME
 * as a photo just because its filename resembles one. Legacy missing MIME may
 * be recovered from the server-owned filename/key, not from client URLs. */
export function monthlyPhotoMime(mimeType: string | null, filename: string | null, fileKey: string) {
  const mime = mimeType?.trim().toLowerCase();
  if (mime === "image/jpg") return "image/jpeg";
  if (["image/jpeg", "image/png", "image/webp", "image/gif"].includes(mime ?? "")) return mime!;
  if (mime && mime !== "application/octet-stream") return null;
  const extension = (filename || fileKey).split(".").pop()?.toLowerCase();
  return extension === "jpg" || extension === "jpeg" ? "image/jpeg"
    : extension === "png" ? "image/png"
    : extension === "webp" ? "image/webp"
    : extension === "gif" ? "image/gif" : null;
}
export function candidateSourceKey(photo: Pick<MonthlyCandidate, "id" | "sourceKind">) {
  return `${photo.sourceKind ?? "image"}:${photo.id}`;
}
export function isCandidateSelected(photo: MonthlyCandidate, selected: MonthlyInspectionEvidence[]) {
  return selected.some(row => row.fileKey === photo.fileKey ||
    (photo.sourceKind === "file" ? row.sourceFileId === photo.id : row.sourceEvidenceId === photo.id));
}
export interface MonthlyWorkspace {
  report: MonthlyInspectionReport;
  items: MonthlyInspectionItem[];
  catalogue: MonthlyInspectionCatalog[];
  evidence: MonthlyInspectionEvidence[];
  candidates: MonthlyCandidate[];
  canEdit: boolean;
}
export interface MonthlySnapshot {
  formatVersion: 1;
  report: MonthlyInspectionReport;
  items: MonthlyInspectionItem[];
  evidence: MonthlyInspectionEvidence[];
}
export interface MonthlyCompilation {
  project: { id: number; code: string; name: string };
  period: { startMonth: string; endMonth: string };
  months: {
    id: number;
    year: number;
    month: number;
    revision: number;
    finalizedAt: number | null;
    conclusion: string | null;
  }[];
  missingMonths: string[];
  measures: {
    id: number;
    number: string;
    description: string;
    sectionName: string;
    monthly: {
      reportId: number;
      year: number;
      month: number;
      status: InspectionStatus;
      comment: string | null;
      number: string;
      description: string;
      sectionName: string;
    }[];
    evidence: {
      fileKey: string;
      url: string;
      caption: string | null;
      sourceReportId: number;
      year: number;
      month: number;
      mimeType: string;
      filename: string;
      sourceStatus: string | null;
    }[];
  }[];
}
export function compileMonthlySnapshots(
  project: MonthlyCompilation["project"],
  period: MonthlyCompilation["period"],
  snapshots: MonthlySnapshot[]
): MonthlyCompilation {
  const valid = snapshots
    .filter(
      s =>
        s.report.status === "finalized" &&
        s.report.projectId === project.id &&
        monthKey(s.report.year, s.report.month) >= period.startMonth &&
        monthKey(s.report.year, s.report.month) <= period.endMonth
    )
    .sort(
      (a, b) => a.report.year - b.report.year || a.report.month - b.report.month
    );
  const measures = new Map<number, MonthlyCompilation["measures"][number]>();
  for (const snapshot of valid) {
    const r = snapshot.report;
    for (const item of snapshot.items) {
      let measure = measures.get(item.catalogId);
      if (!measure) {
        measure = {
          id: item.catalogId,
          number: item.numberSnapshot,
          description: item.descriptionSnapshot,
          sectionName: item.sectionNameSnapshot,
          monthly: [],
          evidence: [],
        };
        measures.set(item.catalogId, measure);
      }
      measure.monthly.push({
        reportId: r.id,
        year: r.year,
        month: r.month,
        status: item.status,
        comment: item.comment,
        number: item.numberSnapshot,
        description: item.descriptionSnapshot,
        sectionName: item.sectionNameSnapshot,
      });
      for (const photo of snapshot.evidence.filter(e => e.itemId === item.id)) {
        measure.evidence.push({
          fileKey: photo.fileKey,
          url: photo.url,
          caption: photo.caption,
          sourceReportId: r.id,
          year: r.year,
          month: r.month,
          mimeType: photo.mimeType,
          filename: photo.filename,
          sourceStatus: photo.sourceStatus,
        });
      }
    }
  }
  const present = new Set(
    valid.map(s => monthKey(s.report.year, s.report.month))
  );
  return {
    project,
    period,
    months: valid.map(({ report: r }) => ({
      id: r.id,
      year: r.year,
      month: r.month,
      revision: r.revision,
      finalizedAt: r.finalizedAt,
      conclusion: r.conclusion,
    })),
    missingMonths: monthsInPeriod(period.startMonth, period.endMonth).filter(
      key => !present.has(key)
    ),
    measures: Array.from(measures.values()),
  };
}
