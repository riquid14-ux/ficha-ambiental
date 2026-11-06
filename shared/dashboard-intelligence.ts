import type { DashboardCertificationSummary } from "./dashboard-certification-summary";

export type DashboardSourceState =
  | "ready"
  | "disabled"
  | "restricted"
  | "unavailable"
  | "limited"
  | "empty";
export interface DashboardSource<T> {
  state: DashboardSourceState;
  data: T | null;
}
export interface DashboardPhaseData {
  rows: {
    key: string;
    name: string;
    nameEn: string;
    total: number;
    completed: number;
    pending: number;
  }[];
  current: string | null;
  next: string | null;
  pending: {
    id: number;
    number: string;
    label: string;
    status: string;
    owner: string | null;
    update: string | null;
    updatedAt: number | null;
  }[];
}
export interface DashboardWeeklyData {
  total: number;
  approved: number;
  review: number;
  rejected: number;
  draft: number;
  series: {
    week: number;
    approved: number;
    review: number;
    rejected: number;
    draft: number;
  }[];
  companies: {
    id: number;
    name: string;
    approved: number;
    review: number;
    rejected: number;
    draft: number;
    lastWeek: number | null;
  }[];
}
export interface DashboardMonthlyData {
  reports: {
    id: number;
    month: number;
    status: string;
    evaluated: number;
    total: number;
    nc: number;
    dueAt: number | null;
    updatedAt: number | null;
  }[];
}
export interface DashboardKpiData {
  metrics: {
    id: number;
    name: string;
    nameEn: string;
    unit: string;
    category: string;
    aggregation: "sum" | "average" | "none";
    series: { week: number; value: number | null; contributors: number }[];
    latestValue: number | null;
    latestWeek: number | null;
  }[];
  submittedWeeks: number;
  contributionCount: number;
}
export interface DashboardWasteData {
  records: number;
  tonnes: number;
  invalid: number;
  destinations: { key: string; tonnes: number }[];
  months: { month: number; tonnes: number; records: number }[];
  streams: { code: string; name: string; tonnes: number }[];
}
export interface DashboardLeedData {
  certificationId: number;
  version: string;
  targetLevel: string | null;
  plannedPoints: number;
  confirmedPoints: number;
  maxPoints: number;
  areas: {
    key: string;
    name: string;
    planned: number;
    confirmed: number;
    max: number;
  }[];
}
export interface DashboardSiteReportsData {
  total: number;
  draft: number;
  finalized: number;
  reports: {
    id: number;
    kind: string;
    companyName: string;
    start: number;
    end: number;
    status: string;
    assessed: number;
    items: number;
    nc: number;
    photos: number;
  }[];
}
export interface DashboardOperationData {
  metrics: {
    code: string;
    value: number | null;
    unit: string;
    measuredAt: number | null;
    isDemo: boolean;
  }[];
  pueSeries: { date: number; value: number; isDemo: boolean }[];
  series?: {
    code: string;
    unit: string;
    granularity: string;
    points: { date: number; value: number | null; isDemo: boolean }[];
    totalPoints: number;
    truncated: boolean;
  }[];
  hasDemo: boolean;
  coverage: number | null;
}
export interface DashboardReportingTask {
  id: string;
  kind: string;
  label: string;
  company: string | null;
  owner: string | null;
  dueAt: number | null;
  status: string;
  sourcePath: string;
  period: string;
}
export interface DashboardReportingData {
  expected: number;
  delivered: number;
  approved: number;
  late: number;
  missing: number;
  pendingReview: number;
  draft: number;
  upcoming: number;
  tasks: DashboardReportingTask[];
}
export interface DashboardCalendarData {
  events: {
    id: number;
    name: string;
    date: number | null;
    status: string;
    owner: string | null;
    sourceType: string | null;
    corporate: boolean;
  }[];
}
export interface DashboardProjectSnapshot {
  id: number;
  code: string;
  name: string;
  enabledModules: string;
  pmAccessModules: string | null;
  phases: DashboardSource<DashboardPhaseData>;
  weekly: DashboardSource<DashboardWeeklyData>;
  monthly: DashboardSource<DashboardMonthlyData>;
  kpi: DashboardSource<DashboardKpiData>;
  waste: DashboardSource<DashboardWasteData>;
  leed: DashboardSource<DashboardLeedData>;
  siteReports: DashboardSource<DashboardSiteReportsData>;
  operation: DashboardSource<DashboardOperationData>;
  /** Real SIN01 form aggregates only; independent of demo operation telemetry. */
  certifications?: DashboardSource<DashboardCertificationSummary>;
  reporting: DashboardSource<DashboardReportingData>;
  calendar: DashboardSource<DashboardCalendarData>;
}
export interface DashboardCorporateData {
  iso: {
    code: string;
    title: string;
    assessed: number;
    verified: number;
    pending: number;
  }[];
  calendar: DashboardCalendarData;
}
export interface DashboardIntelligenceWorkspace {
  scope: "portfolio" | "project";
  year: number;
  month: number;
  asOf: number;
  projects: DashboardProjectSnapshot[];
  corporate: DashboardSource<DashboardCorporateData>;
  nextProjectCursor: number | null;
  totalAccessibleProjects: number;
}
export interface DashboardIntelligenceInput {
  projectId: number | null;
  year: number;
  month: number;
  projectCursor?: number;
}
