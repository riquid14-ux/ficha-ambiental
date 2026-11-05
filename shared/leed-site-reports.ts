import { z } from "zod";

export type SiteReportType = "esq" | "iaq";
export type SiteReportCadence = "fortnightly" | "monthly";
export type SiteReportItemStatus = "pending" | "C" | "I" | "NA";

export interface SiteReportContent {
  identification: Record<string, string>;
  indicators: Array<{
    label: string;
    start: string;
    added: string;
    end: string;
    notes: string;
  }>;
  items: Array<{
    number: number;
    status: SiteReportItemStatus;
    comment: string;
  }>;
  nonConformities: Array<Record<string, string>>;
  closedActions: Array<Record<string, string>>;
  logs: Array<Record<string, string>>;
  attachments: Array<{ label: string; checked: boolean }>;
  signoff: Record<string, string>;
}

export interface SiteReportTemplate {
  type: SiteReportType;
  title: string;
  titleEn: string;
  credit: string;
  groups: Array<{
    id: string;
    title: string;
    titleEn: string;
    items: Array<{ number: number; text: string; fcRefs: string[] }>;
  }>;
  indicatorLabels: string[];
  logColumns: string[];
  attachmentLabels: string[];
}

export interface SiteReportPhoto {
  id: number;
  itemNumber: number;
  sourceKind: "image" | "file" | "own";
  sourceId: number | null;
  fileKey: string;
  url: string;
  filename: string;
  mimeType: string;
  caption: string;
  location: string;
  takenAt: number | null;
  weekYear: number | null;
  weekNumber: number | null;
  measureNumber: string | null;
  submissionId: number | null;
}

export const siteReportTypeSchema = z.enum(["esq", "iaq"]);
export const siteReportCadenceSchema = z.enum(["fortnightly", "monthly"]);
export const siteReportItemStatusSchema = z.enum(["pending", "C", "I", "NA"]);
const boundedText = z.string().max(10000);
const boundedRecord = z
  .record(z.string().min(1).max(200), boundedText)
  .superRefine((value, ctx) => {
    if (Object.keys(value).length > 60)
      ctx.addIssue({
        code: "custom",
        message: "At most 60 fields are allowed.",
      });
    if (
      Object.keys(value).some(key =>
        ["__proto__", "constructor", "prototype"].includes(key)
      )
    ) {
      ctx.addIssue({ code: "custom", message: "Invalid field name." });
    }
  });

/** Structural validation only. Conformity is always a human decision. */
export const siteReportContentSchema = z
  .object({
    identification: boundedRecord,
    indicators: z
      .array(
        z
          .object({
            label: z.string().min(1).max(500),
            start: boundedText,
            added: boundedText,
            end: boundedText,
            notes: boundedText,
          })
          .strict()
      )
      .max(40),
    items: z
      .array(
        z
          .object({
            number: z.number().int().min(1).max(56),
            status: siteReportItemStatusSchema,
            comment: boundedText,
          })
          .strict()
      )
      .max(56),
    nonConformities: z.array(boundedRecord).max(200),
    closedActions: z.array(boundedRecord).max(200),
    logs: z.array(boundedRecord).max(500),
    attachments: z
      .array(
        z
          .object({ label: z.string().min(1).max(1000), checked: z.boolean() })
          .strict()
      )
      .max(40),
    signoff: boundedRecord,
  })
  .strict()
  .superRefine((value, ctx) => {
    if (
      new Set(value.items.map(item => item.number)).size !== value.items.length
    ) {
      ctx.addIssue({
        code: "custom",
        path: ["items"],
        message: "Checklist item numbers must be unique.",
      });
    }
    if (JSON.stringify(value).length > 1_000_000) {
      ctx.addIssue({
        code: "custom",
        message: "Report content exceeds the size limit.",
      });
    }
  });

export const saveSiteReportInput = z
  .object({
    reportId: z.number().int().positive(),
    expectedRevision: z.number().int().positive(),
    content: siteReportContentSchema,
  })
  .strict();

/** Exact reference normalization; never parseInt or search for an integer inside
 * a description. Decimal FC 64.1 must not match FC 64 or FC 64.2. Invalid input
 * returns an empty reference, which must never be used as a candidate match. */
export function normalizeFcNumber(value: unknown): string {
  if (typeof value !== "string" && typeof value !== "number") return "";
  if (typeof value === "number" && !Number.isFinite(value)) return "";
  const normalized = String(value)
    .trim()
    .replace(/^FC\s*/i, "")
    .replace(/\s+/g, "")
    .replace(/,/g, ".");
  return /^\d+(?:\.\d+)?$/.test(normalized) ? normalized : "";
}

const DAY_MS = 86_400_000;
/** ISO 8601 Monday at midnight UTC. Invalid week 53 is rejected, not rolled into
 * week 1 of the next ISO year. */
export function isoWeekMonday(year: number, week: number): Date {
  if (
    !Number.isInteger(year) ||
    year < 100 ||
    year > 9999 ||
    !Number.isInteger(week) ||
    week < 1 ||
    week > 53
  ) {
    throw new RangeError("Invalid ISO week.");
  }
  const jan4 = new Date(Date.UTC(year, 0, 4));
  const monday = new Date(
    jan4.getTime() -
      ((jan4.getUTCDay() + 6) % 7) * DAY_MS +
      (week - 1) * 7 * DAY_MS
  );
  if (new Date(monday.getTime() + 3 * DAY_MS).getUTCFullYear() !== year)
    throw new RangeError("Invalid ISO week.");
  return monday;
}

type PeriodDate = number | string | Date;
function utcDay(value: PeriodDate): number {
  // Reject locale-dependent date strings. Date-only ISO inputs are UTC in JS.
  if (
    typeof value === "string" &&
    !/^\d{4}-\d{2}-\d{2}(?:T.*(?:Z|[+-]\d{2}:\d{2}))?$/.test(value)
  )
    return NaN;
  const date = value instanceof Date ? value : new Date(value);
  if (!Number.isFinite(date.getTime())) return NaN;
  if (
    typeof value === "string" &&
    /^\d{4}-\d{2}-\d{2}$/.test(value) &&
    date.toISOString().slice(0, 10) !== value
  )
    return NaN;
  return Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate());
}

/** Inclusive reporting dates, entire actual Monday–Sunday source week. Unlike
 * monthly compilation this intentionally includes weeks crossing period bounds. */
export function sourceWeekOverlapsPeriod(
  year: number,
  week: number,
  startDate: PeriodDate,
  endDate: PeriodDate
): boolean {
  const start = utcDay(startDate);
  const end = utcDay(endDate);
  if (!Number.isFinite(start) || !Number.isFinite(end) || end < start)
    return false;
  try {
    const monday = isoWeekMonday(year, week).getTime();
    return monday <= end && monday + 6 * DAY_MS >= start;
  } catch {
    return false;
  }
}
