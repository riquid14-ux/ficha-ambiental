import type { SiteReportCadence, SiteReportType } from "./leed-site-reports";

/** Checklist progress is a record of human assessments, NOT LEED certification.
 * Declared attachments are checked form labels, NOT uploaded evidence. NC counts
 * count rows in each report, not globally unique NC references. */
export interface SiteReportInsight {
  totalItems: number;
  assessed: number;
  pending: number;
  incorrect: number;
  missingCorrectiveComments: number;
  photos: number;
  uniquePhotos: number;
  completePhotos: number;
  missingPhotoMetadata: number;
  declaredAttachments: number;
  totalAttachments: number;
  activeNC: number;
  closedNC: number;
  overdueNC: number;
  undatedNC: number;
  /** True only for a valid draft that meets the existing server finalize rules. */
  readyToFinalize: boolean;
  invalidContent: boolean;
}

export interface SiteReportAction {
  reference: string;
  description: string;
  owner: string;
  /** UTC epoch milliseconds; null means absent or invalid, never guessed. */
  deadline: number | null;
  overdue: boolean;
}

export interface DashboardReport {
  id: number;
  companyId: number;
  type: SiteReportType;
  cadence: SiteReportCadence;
  periodStart: number;
  periodEnd: number;
  reportNumber: number;
  status: "draft" | "finalized";
  revision: number;
  updatedAt: number;
  insight: SiteReportInsight;
  activeActions: SiteReportAction[];
}

const DAY = 86_400_000;
const isEpoch = (value: number) =>
  Number.isSafeInteger(value) && Math.abs(value) <= 8_640_000_000_000_000;

/** Calendar-validated ISO date / explicit-offset ISO timestamp / dd/mm/yyyy.
 * No locale parsing, ambiguous US dates, relative dates or calendar rollover. */
export function parseSiteReportActionDate(value: unknown): number | null {
  if (typeof value !== "string") return null;
  const text = value.trim();
  const iso =
    /^(\d{4})-(\d{2})-(\d{2})(?:T(\d{2}):(\d{2})(?::(\d{2})(?:\.(\d{1,3}))?)?(Z|[+-]\d{2}:\d{2}))?$/.exec(
      text
    );
  const civil = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(text);
  if (!iso && !civil) return null;
  const year = Number(iso ? iso[1] : civil![3]);
  const month = Number(iso ? iso[2] : civil![2]);
  const day = Number(iso ? iso[3] : civil![1]);
  if (
    year < 100 ||
    year > 9999 ||
    month < 1 ||
    month > 12 ||
    day < 1 ||
    day > 31
  )
    return null;
  const midnight = Date.UTC(year, month - 1, day);
  const date = new Date(midnight);
  if (
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month - 1 ||
    date.getUTCDate() !== day
  )
    return null;
  if (!iso?.[4]) return midnight;
  const hour = Number(iso[4]);
  const minute = Number(iso[5]);
  const second = Number(iso[6] ?? 0);
  const millis = Number((iso[7] ?? "").padEnd(3, "0"));
  if (hour > 23 || minute > 59 || second > 59) return null;
  const zone = iso[8];
  let offset = 0;
  if (zone !== "Z") {
    const hours = Number(zone.slice(1, 3));
    const minutes = Number(zone.slice(4, 6));
    if (hours > 14 || minutes > 59 || (hours === 14 && minutes !== 0))
      return null;
    offset = (hours * 60 + minutes) * 60_000 * (zone[0] === "+" ? 1 : -1);
  }
  return (
    midnight +
    hour * 3_600_000 +
    minute * 60_000 +
    second * 1000 +
    millis -
    offset
  );
}

/** A date-only deadline remains due throughout that UTC day. Explicit ISO
 * timestamps use their exact instant. Invalid dates and clocks never imply delay. */
export function isSiteReportActionOverdue(
  value: unknown,
  now: number
): boolean {
  const deadline = parseSiteReportActionDate(value);
  if (deadline === null || !isEpoch(now)) return false;
  const dateOnly = typeof value === "string" && !value.trim().includes("T");
  return deadline < (dateOnly ? Math.floor(now / DAY) * DAY : now);
}

const clippedText = (value: string) =>
  value.trim().replace(/\s+/g, " ").slice(0, 180);
const normalizedField = (value: string) =>
  value.trim().toLowerCase().replace(/\.$/, "").replace(/\s+/g, " ");
function rowField(row: Record<string, string>, ...keys: string[]): string {
  const fields = new Map(
    Object.entries(row).map(([key, value]) => [normalizedField(key), value])
  );
  for (const key of keys) {
    const value = fields.get(key);
    if (typeof value === "string" && value.trim()) return value;
  }
  return "";
}

/** Only identified NC/action records count: a template row containing nothing
 * except an owner/date/photo reference is not a non-conformity. Closure is a
 * valid Date closed, not the table name or arbitrary non-empty text. */
export function summarizeSiteReportActions(
  content: {
    nonConformities: Array<Record<string, string>>;
    closedActions: Array<Record<string, string>>;
  },
  now: number
): Pick<
  SiteReportInsight,
  "activeNC" | "closedNC" | "overdueNC" | "undatedNC"
> & { activeActions: SiteReportAction[] } {
  let activeNC = 0,
    closedNC = 0,
    overdueNC = 0,
    undatedNC = 0;
  const activeActions: SiteReportAction[] = [];
  for (const row of [...content.nonConformities, ...content.closedActions]) {
    const nc = rowField(row, "nc no", "nc no.");
    const bmp = rowField(row, "bmp no", "item no");
    const found = rowField(row, "non-compliance found", "found");
    const action = rowField(
      row,
      "corrective action",
      "action implemented",
      "action"
    );
    if (![nc, bmp, found, action].some(value => value.trim())) continue;
    if (parseSiteReportActionDate(rowField(row, "date closed")) !== null) {
      closedNC++;
      continue;
    }
    activeNC++;
    const rawDeadline = rowField(row, "deadline");
    const deadline = parseSiteReportActionDate(rawDeadline);
    const overdue = isSiteReportActionOverdue(rawDeadline, now);
    if (deadline === null) undatedNC++;
    if (overdue) overdueNC++;
    activeActions.push({
      reference: clippedText(nc || bmp),
      description: clippedText(action || found),
      owner: clippedText(rowField(row, "owner")),
      deadline,
      overdue,
    });
  }
  // Keep the most actionable records when a report exceeds the UI's 20-row cap.
  activeActions.sort(
    (a, b) =>
      Number(b.overdue) - Number(a.overdue) ||
      (a.deadline ?? Infinity) - (b.deadline ?? Infinity)
  );
  return {
    activeNC,
    closedNC,
    overdueNC,
    undatedNC,
    activeActions: activeActions.slice(0, 20),
  };
}

export function siteReportPeriodOverlaps(
  periodStart: number,
  periodEnd: number,
  start: number | null,
  end: number | null
): boolean {
  if (
    !isEpoch(periodStart) ||
    !isEpoch(periodEnd) ||
    periodEnd < periodStart ||
    (start !== null && !isEpoch(start)) ||
    (end !== null && !isEpoch(end)) ||
    (start !== null && end !== null && start > end)
  )
    return false;
  return (
    (end === null || periodStart <= end) &&
    (start === null || periodEnd >= start)
  );
}

export interface SiteReportDashboardInput {
  reports: DashboardReport[];
  companies: { id: number; name: string }[];
  settings: {
    companyId: number;
    type: SiteReportType;
    cadence: SiteReportCadence;
    nextDueAt: number | null;
    responsibleId: number | null;
  }[];
  responsibles: {
    id: number;
    fullName?: string | null;
    name?: string | null;
  }[];
  now: number;
  start: number | null;
  end: number | null;
  type: "all" | SiteReportType;
}

const MONTH_LABEL_KEYS = [
  "month.january",
  "month.february",
  "month.march",
  "month.april",
  "month.may",
  "month.june",
  "month.july",
  "month.august",
  "month.september",
  "month.october",
  "month.november",
  "month.december",
];

/** Filters inclusive period OVERLAP, never just periodStart. Trend uses the
 * reporting start month, not editing/finalization dates, and only observed
 * months: future reports are real records, not extrapolated expected periods.
 * This helper consumes already-authorized rows; it is not an RBAC boundary. */
export function buildSiteReportDashboard(input: SiteReportDashboardInput) {
  const reports = input.reports.filter(
    report =>
      (input.type === "all" || report.type === input.type) &&
      siteReportPeriodOverlaps(
        report.periodStart,
        report.periodEnd,
        input.start,
        input.end
      )
  );
  const totals = {
    reports: reports.length,
    drafts: 0,
    finalized: 0,
    totalItems: 0,
    assessed: 0,
    pending: 0,
    incorrect: 0,
    photos: 0,
    completePhotos: 0,
    activeNC: 0,
    overdueNC: 0,
    readyDrafts: 0,
    invalidReports: 0,
  };
  const months = new Map<
    string,
    { month: string; labelKey: string; drafts: number; finalized: number }
  >();
  for (const report of reports) {
    const insight = report.insight;
    if (report.status === "draft") totals.drafts++;
    else if (report.status === "finalized") totals.finalized++;
    for (const key of [
      "totalItems",
      "assessed",
      "pending",
      "incorrect",
      "photos",
      "completePhotos",
      "activeNC",
      "overdueNC",
    ] as const)
      totals[key] += insight[key];
    if (
      report.status === "draft" &&
      insight.readyToFinalize &&
      !insight.invalidContent
    )
      totals.readyDrafts++;
    if (insight.invalidContent) totals.invalidReports++;
    const date = new Date(report.periodStart);
    const month = date.toISOString().slice(0, 7);
    const bucket = months.get(month) ?? {
      month,
      labelKey: MONTH_LABEL_KEYS[date.getUTCMonth()],
      drafts: 0,
      finalized: 0,
    };
    if (report.status === "draft") bucket.drafts++;
    else if (report.status === "finalized") bucket.finalized++;
    months.set(month, bucket);
  }
  const companyNames = new Map(
    input.companies.map(company => [company.id, company.name])
  );
  const responsibleNames = new Map(
    input.responsibles.map(person => [
      person.id,
      person.fullName || person.name || "",
    ])
  );
  // Manual deadlines have NO formal link to a report. Never infer delivery
  // failure, fulfillment, or historical expected reports from nextDueAt.
  const schedules = input.settings
    .filter(
      setting =>
        companyNames.has(setting.companyId) &&
        (input.type === "all" || setting.type === input.type)
    )
    .map(setting => ({
      ...setting,
      companyName: companyNames.get(setting.companyId) ?? "",
      responsibleName:
        setting.responsibleId === null
          ? ""
          : (responsibleNames.get(setting.responsibleId) ?? ""),
      needsDeadlineReview:
        setting.nextDueAt !== null &&
        isEpoch(setting.nextDueAt) &&
        isEpoch(input.now) &&
        setting.nextDueAt < input.now,
    }));
  return {
    reports,
    totals,
    trend: Array.from(months.values()).sort((a, b) =>
      a.month.localeCompare(b.month)
    ),
    schedules,
  };
}
