import { useEffect, useId, useMemo, useState, type ReactNode } from "react";
import type { inferRouterOutputs } from "@trpc/server";
import type { AppRouter } from "../../../../server/routers";
import {
  Activity,
  ArrowRight,
  Building2,
  CalendarClock,
  CheckCheck,
  ClipboardCheck,
  Download,
  FileText,
  Image,
  Info,
  LockKeyhole,
  Plus,
  RefreshCw,
  RotateCcw,
  ShieldAlert,
  SlidersHorizontal,
} from "lucide-react";
import {
  buildSiteReportDashboard,
  siteReportPeriodOverlaps,
  type DashboardReport,
  type SiteReportInsight,
  type SiteReportAction,
} from "@shared/leed-site-report-dashboard";
import type { SiteReportType } from "@shared/leed-site-reports";
import "./leed-site-report-dashboard.css";

type ReportList = inferRouterOutputs<AppRouter>["leedSiteReports"]["list"];
type Report = ReportList["reports"][number];
type Tx = (pt: string, en: string) => string;
export interface LeedSiteReportDashboardProps {
  list: ReportList;
  tx: Tx;
  language: "pt" | "en";
  onOpenReport: (id: number, section?: number) => void;
  onConfigure: (companyId?: number, type?: SiteReportType) => void;
  onCreate: () => void;
  onRefresh: () => void;
  refreshing: boolean;
}

const insightFields = [
  "totalItems",
  "assessed",
  "pending",
  "incorrect",
  "missingCorrectiveComments",
  "photos",
  "uniquePhotos",
  "completePhotos",
  "missingPhotoMetadata",
  "declaredAttachments",
  "totalAttachments",
  "activeNC",
  "closedNC",
  "overdueNC",
  "undatedNC",
] as const;
/** Older cached responses have no insight. Unknown is never rendered as zero or complete. */
function getInsight(report: Report): SiteReportInsight | null {
  const value: unknown = "insight" in report ? report.insight : null;
  if (!value || typeof value !== "object") return null;
  if (
    !insightFields.every(
      key =>
        key in value &&
        typeof (value as Record<string, unknown>)[key] === "number" &&
        Number.isFinite((value as Record<string, number>)[key])
    )
  )
    return null;
  if (
    !("readyToFinalize" in value) ||
    typeof value.readyToFinalize !== "boolean" ||
    !("invalidContent" in value) ||
    typeof value.invalidContent !== "boolean"
  )
    return null;
  return value as SiteReportInsight;
}
function getActions(report: Report): SiteReportAction[] {
  const actions: unknown =
    "activeActions" in report ? report.activeActions : null;
  if (!Array.isArray(actions)) return [];
  return actions.filter(
    (action): action is SiteReportAction =>
      !!action &&
      typeof action.reference === "string" &&
      typeof action.description === "string" &&
      typeof action.owner === "string" &&
      typeof action.overdue === "boolean" &&
      (action.deadline === null ||
        (typeof action.deadline === "number" &&
          Number.isFinite(action.deadline)))
  );
}
function inputDate(value: string, end = false): number | null {
  if (!value) return null;
  const parsed = new Date(`${value}T00:00:00Z`);
  return Number.isFinite(parsed.getTime()) &&
    parsed.toISOString().slice(0, 10) === value
    ? parsed.getTime() + (end ? 86_400_000 - 1 : 0)
    : null;
}
/** Quotes all cells and neutralises spreadsheet formulas, including leading whitespace. */
export function siteReportSummaryCsv(
  rows: Array<Array<string | number | null>>
): string {
  return (
    "\uFEFF" +
    rows
      .map(row =>
        row
          .map(value => {
            const text = String(value ?? "");
            const safe =
              /^[\s\u0000-\u001f]*[=+\-@]/.test(text) || /^[\t\r\n]/.test(text)
                ? `'${text}`
                : text;
            return `"${safe.replace(/"/g, '""')}"`;
          })
          .join(";")
      )
      .join("\r\n") +
    "\r\n"
  );
}
function TypeBadge({ type }: { type: SiteReportType }) {
  return (
    <span className={`lsc-badge lsc-badge-${type}`}>
      {type === "iaq" ? "IAQ" : "ESQ / ESC"}
    </span>
  );
}
function Metric({
  title,
  icon,
  value,
  suffix,
  helper,
  footer,
  progress,
}: {
  title: string;
  icon: ReactNode;
  value: ReactNode;
  suffix?: ReactNode;
  helper: string;
  footer?: ReactNode;
  progress?: number | null;
}) {
  return (
    <article className="lsc-kpi">
      <div className="lsc-kpi-heading">
        <span>{title}</span>
        {icon}
      </div>
      <div className="lsc-kpi-value">
        <strong>{value}</strong>
        {suffix != null && <span>{suffix}</span>}
      </div>
      <p className="lsc-helper">{helper}</p>
      {progress != null && (
        <div className="lsc-meter" aria-hidden="true">
          <span style={{ width: `${Math.max(0, Math.min(100, progress))}%` }} />
        </div>
      )}
      {footer && <div className="lsc-kpi-footer">{footer}</div>}
    </article>
  );
}
function Empty({
  title,
  description,
  icon = <FileText size={28} aria-hidden="true" />,
}: {
  title: string;
  description: string;
  icon?: ReactNode;
}) {
  return (
    <div className="lsc-empty">
      {icon}
      <strong>{title}</strong>
      <p className="lsc-helper">{description}</p>
    </div>
  );
}

export function LeedSiteReportDashboard({
  list,
  tx,
  language,
  onOpenReport,
  onConfigure,
  onCreate,
  onRefresh,
  refreshing,
}: LeedSiteReportDashboardProps) {
  const uid = useId();
  const [company, setCompany] = useState("all");
  const [type, setType] = useState<"all" | SiteReportType>("all");
  const [period, setPeriod] = useState<"all" | "six" | "custom">("all");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [tab, setTab] = useState<"agenda" | "evidence">("agenda");
  const [expandedPriorities, setExpandedPriorities] = useState(false);
  const [expandedReports, setExpandedReports] = useState(false);
  const [expandedAgenda, setExpandedAgenda] = useState(false);
  const [expandedTrend, setExpandedTrend] = useState(false);
  const [receivedAt, setReceivedAt] = useState(() => Date.now());
  useEffect(() => {
    setReceivedAt(Date.now());
  }, [list]);
  const locale = language === "en" ? "en-GB" : "pt-PT";
  const date = (value: number | null | undefined) =>
    value != null && Number.isFinite(value)
      ? new Date(value).toLocaleDateString(locale, {
          day: "2-digit",
          month: "short",
          year: "numeric",
          timeZone: "UTC",
        })
      : tx("Sem data", "No date");
  const cadence = (value: string) =>
    value === "monthly"
      ? tx("Mensal", "Monthly")
      : tx("Quinzenal · 14 dias", "Fortnightly · 14 days");
  const reportLabel = (report: Report) =>
    `${report.type === "iaq" ? "IAQ" : "ESQ / ESC"} · ${tx("Relatório", "Report")} #${report.reportNumber}`;
  // The list is already project/RBAC-scoped. Never fetch or combine another project here.
  const selectedCompany = list.companies.some(c => String(c.id) === company)
    ? company
    : "all";
  const scopedCompanies = list.companies.filter(
    c => selectedCompany === "all" || String(c.id) === selectedCompany
  );
  const companyIds = new Set(scopedCompanies.map(c => c.id));
  const companyName = (id: number) =>
    list.companies.find(c => c.id === id)?.name ||
    tx("Empresa não disponível", "Company unavailable");
  const bounds = useMemo(() => {
    if (period === "six") {
      const now = new Date(receivedAt);
      return {
        start: Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 5, 1),
        end: receivedAt,
      };
    }
    return {
      start: period === "custom" ? inputDate(startDate) : null,
      end: period === "custom" ? inputDate(endDate, true) : null,
    };
  }, [period, receivedAt, startDate, endDate]);
  const invalidRange =
    period === "custom" &&
    ((!!startDate && bounds.start === null) ||
      (!!endDate && bounds.end === null) ||
      (bounds.start !== null &&
        bounds.end !== null &&
        bounds.start > bounds.end));
  const reports = useMemo(
    () =>
      list.reports
        .filter(
          report =>
            (selectedCompany === "all" ||
              String(report.companyId) === selectedCompany) &&
            list.companies.some(c => c.id === report.companyId) &&
            (type === "all" || report.type === type) &&
            !invalidRange &&
            siteReportPeriodOverlaps(
              report.periodStart,
              report.periodEnd,
              bounds.start,
              bounds.end
            )
        )
        .sort((a, b) => b.periodStart - a.periodStart || b.id - a.id),
    [list, selectedCompany, type, invalidRange, bounds]
  );
  const dashboard = useMemo(() => {
    const known: DashboardReport[] = [];
    for (const report of reports) {
      const insight = getInsight(report);
      if (insight)
        known.push({ ...report, insight, activeActions: getActions(report) });
    }
    return buildSiteReportDashboard({
      reports: known,
      companies: list.companies.filter(
        c => selectedCompany === "all" || String(c.id) === selectedCompany
      ),
      settings: list.settings,
      responsibles: list.responsibles,
      now: receivedAt,
      start: bounds.start,
      end: bounds.end,
      type,
    });
  }, [reports, list, selectedCompany, receivedAt, bounds, type]);
  const knownCount = reports.filter(
    report => getInsight(report) !== null
  ).length;
  const insightsAvailable = knownCount === reports.length;
  const drafts = reports.filter(report => report.status === "draft");
  const draftInsights = drafts.map(getInsight);
  const draftDataAvailable = draftInsights.every(
    insight => insight !== null && !insight.invalidContent
  );
  const draftAssessed = draftInsights.reduce(
    (sum, insight) => sum + (insight?.assessed ?? 0),
    0
  );
  const draftItems = draftInsights.reduce(
    (sum, insight) => sum + (insight?.totalItems ?? 0),
    0
  );
  const readyDrafts = draftInsights.filter(
    insight => insight?.readyToFinalize && !insight.invalidContent
  ).length;
  const validEvidence =
    insightsAvailable && dashboard.totals.invalidReports === 0;
  const total = (value: number) => (insightsAvailable ? value : "—");
  const trend = useMemo(() => {
    const months = new Map<
      string,
      { month: string; drafts: number; finalized: number }
    >();
    // Status and period are metadata: this chart stays truthful for old cached responses.
    for (const report of reports) {
      const month = new Date(report.periodStart).toISOString().slice(0, 7);
      const point = months.get(month) || { month, drafts: 0, finalized: 0 };
      if (report.status === "draft") point.drafts++;
      if (report.status === "finalized") point.finalized++;
      months.set(month, point);
    }
    return Array.from(months.values()).sort((a, b) =>
      a.month.localeCompare(b.month)
    );
  }, [reports]);
  const displayedTrend = expandedTrend ? trend : trend.slice(-6);
  const chartScale = Math.max(
    2,
    Math.ceil(
      Math.max(
        0,
        ...displayedTrend.flatMap(point => [point.drafts, point.finalized])
      ) / 2
    ) * 2
  );
  const agenda = scopedCompanies.flatMap(c =>
    (type === "all" ? (["esq", "iaq"] as const) : [type]).map(reportType => {
      const schedule = dashboard.schedules.find(
        s => s.companyId === c.id && s.type === reportType
      );
      const lastReport = reports.find(
        r => r.companyId === c.id && r.type === reportType
      );
      return { company: c, type: reportType, schedule, lastReport };
    })
  );
  const reviewCount = dashboard.schedules.filter(
    schedule => schedule.needsDeadlineReview
  ).length;
  const visibleAgenda = expandedAgenda ? agenda : agenda.slice(0, 8);
  type Priority = {
    key: string;
    rank: number;
    report: Report;
    section: number;
    title: string;
    detail: string;
    action: string;
    alert?: boolean;
  };
  const priorities: Priority[] = [];
  for (const report of reports) {
    const insight = getInsight(report);
    if (!insight) {
      priorities.push({
        key: `${report.id}-unknown`,
        rank: 7,
        report,
        section: 2,
        title: tx("Atualizar dados de análise", "Refresh analysis data"),
        detail: tx(
          "Este relatório ainda não tem análise disponível nesta resposta.",
          "Analysis is not available for this report in this response."
        ),
        action: tx("Abrir relatório", "Open report"),
      });
      continue;
    }
    if (insight.invalidContent)
      priorities.push({
        key: `${report.id}-invalid`,
        rank: 1,
        report,
        section: 2,
        title: tx("Rever estrutura do relatório", "Review report structure"),
        detail: tx(
          "Conteúdo inválido: as métricas de preparação não podem ser interpretadas como completas.",
          "Invalid content: preparation metrics cannot be interpreted as complete."
        ),
        action: tx("Rever checklist", "Review checklist"),
        alert: true,
      });
    const actions = getActions(report);
    for (const [index, action] of Array.from(actions.entries()))
      priorities.push({
        key: `${report.id}-nc-${index}`,
        rank: action.overdue ? 0 : 6,
        report,
        section: 3,
        title: `${action.overdue ? tx("Prazo NC vencido", "NC deadline overdue") : tx("Registo NC em aberto", "Open NC record")}${action.reference ? ` · ${action.reference}` : ""}`,
        detail: [
          action.description,
          action.owner || tx("Sem responsável", "No owner"),
          action.deadline === null
            ? tx("Sem prazo válido", "No valid deadline")
            : date(action.deadline),
        ]
          .filter(Boolean)
          .join(" · "),
        action: tx("Abrir NC", "Open NC"),
        alert: action.overdue,
      });
    if (insight.activeNC > actions.length)
      priorities.push({
        key: `${report.id}-nc-more`,
        rank: insight.overdueNC > 0 ? 0 : 6,
        report,
        section: 3,
        title: tx("Rever registos NC em aberto", "Review open NC records"),
        detail: `${insight.activeNC} ${tx("registos neste relatório", "records in this report")} · ${insight.overdueNC} ${tx("com prazo vencido", "with overdue deadlines")}`,
        action: tx("Abrir NC", "Open NC"),
      });
    if (report.status === "draft" && !insight.invalidContent) {
      if (insight.missingCorrectiveComments > 0)
        priorities.push({
          key: `${report.id}-comments`,
          rank: 2,
          report,
          section: 2,
          title: tx(
            "Documentar ações corretivas",
            "Document corrective actions"
          ),
          detail: `${insight.missingCorrectiveComments} ${tx("itens incorretos sem comentário corretivo", "incorrect items without corrective comments")}`,
          action: tx("Rever checklist", "Review checklist"),
        });
      if (insight.pending > 0)
        priorities.push({
          key: `${report.id}-pending`,
          rank: 3,
          report,
          section: 2,
          title: tx(
            "Concluir avaliação do checklist",
            "Complete checklist assessment"
          ),
          detail: `${insight.pending} ${tx("itens por avaliar", "items not assessed")} · ${insight.assessed}/${insight.totalItems} ${tx("avaliados", "assessed")}`,
          action: tx("Avaliar itens", "Assess items"),
        });
      if (insight.missingPhotoMetadata > 0)
        priorities.push({
          key: `${report.id}-photos`,
          rank: 4,
          report,
          section: 5,
          title: tx(
            "Completar metadados das fotografias",
            "Complete photo metadata"
          ),
          detail: `${insight.missingPhotoMetadata} ${tx("referências sem legenda, data válida ou localização", "references without caption, valid date or location")}`,
          action: tx("Rever fotografias", "Review photos"),
        });
      if (insight.readyToFinalize)
        priorities.push({
          key: `${report.id}-ready`,
          rank: 5,
          report,
          section: 2,
          title: tx(
            "Rascunho preparado para revisão final",
            "Draft ready for final review"
          ),
          detail: tx(
            "Cumpre as validações de finalização da aplicação; requer decisão humana.",
            "Meets the application's finalization checks; a human decision is required."
          ),
          action: tx("Rever relatório", "Review report"),
        });
    }
  }
  priorities.sort(
    (a, b) => a.rank - b.rank || b.report.periodStart - a.report.periodStart
  );
  const displayedPriorities = expandedPriorities
    ? priorities
    : priorities.slice(0, 4);
  const visibleReports = expandedReports ? reports : reports.slice(0, 8);
  const reset = () => {
    setCompany("all");
    setType("all");
    setPeriod("all");
    setStartDate("");
    setEndDate("");
    setExpandedPriorities(false);
    setExpandedReports(false);
    setExpandedAgenda(false);
    setExpandedTrend(false);
  };
  const exportCsv = () => {
    const header = [
      tx("Empresa EE", "Contractor"),
      tx("Tipo", "Type"),
      tx("Relatório", "Report"),
      tx("Início", "Start"),
      tx("Fim", "End"),
      tx("Estado", "Status"),
      tx("Revisão", "Revision"),
      tx("Itens avaliados", "Assessed items"),
      tx("Total de itens", "Total items"),
      tx("Por avaliar", "Not assessed"),
      tx("Incorretos", "Incorrect"),
      tx("Referências fotográficas", "Photo references"),
      tx("Originais distintos no relatório", "Distinct originals in report"),
      tx("Metadados completos", "Complete metadata"),
      tx("Anexos declarados", "Declared attachments"),
      tx("Total de anexos do modelo", "Total template attachments"),
      tx("Registos NC em aberto", "Open NC records"),
      tx("Registos NC vencidos", "Overdue NC records"),
      tx("Validação do conteúdo", "Content validation"),
    ];
    const rows = reports.map(report => {
      const insight = getInsight(report);
      return [
        companyName(report.companyId),
        report.type.toUpperCase(),
        report.reportNumber,
        new Date(report.periodStart).toISOString().slice(0, 10),
        new Date(report.periodEnd).toISOString().slice(0, 10),
        report.status === "draft"
          ? tx("Rascunho", "Draft")
          : tx("Finalizado", "Finalized"),
        report.revision,
        insight?.assessed ?? "—",
        insight?.totalItems ?? "—",
        insight?.pending ?? "—",
        insight?.incorrect ?? "—",
        insight?.photos ?? "—",
        insight?.uniquePhotos ?? "—",
        insight?.completePhotos ?? "—",
        insight?.declaredAttachments ?? "—",
        insight?.totalAttachments ?? "—",
        insight?.activeNC ?? "—",
        insight?.overdueNC ?? "—",
        !insight
          ? tx("Não disponível", "Unavailable")
          : insight.invalidContent
            ? tx("Inválido", "Invalid")
            : tx("Estrutura válida", "Valid structure"),
      ];
    });
    const url = URL.createObjectURL(
      new Blob([siteReportSummaryCsv([header, ...rows])], {
        type: "text/csv;charset=utf-8;",
      })
    );
    const link = document.createElement("a");
    link.href = url;
    link.download = `leed-site-reports-${new Date(receivedAt).toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  return (
    <section
      className="leed-site-dashboard"
      aria-label={tx(
        "Sala de controlo dos relatórios LEED",
        "LEED reports control room"
      )}
      aria-busy={refreshing}
    >
      <header className="lsc-hero">
        <div>
          <p className="lsc-eyebrow">
            <Activity size={18} aria-hidden="true" />
            {tx(
              "Start Campus · Relatórios de obra LEED",
              "Start Campus · LEED site reports"
            )}
          </p>
          <h2>{tx("Sala de controlo", "Control room")}</h2>
          <p className="lsc-hero-copy">
            {tx(
              "Da evidência à ação: acompanhe a preparação dos relatórios, os registos NC e a agenda das empresas EE.",
              "From evidence to action: track report preparation, NC records and contractor schedules."
            )}
          </p>
          <div className="lsc-scope">
            <span>
              <Building2 size={16} aria-hidden="true" />
              {scopedCompanies.length}{" "}
              {tx("empresas EE no âmbito", "contractors in scope")}
            </span>
            {(type === "all" || type === "esq") && <TypeBadge type="esq" />}
            {(type === "all" || type === "iaq") && <TypeBadge type="iaq" />}
            <span>
              {tx(
                "Só dados autorizados deste projeto",
                "Only authorized data for this project"
              )}
            </span>
          </div>
        </div>
        <div className="lsc-hero-tools">
          <div className="lsc-refresh">
            <span>
              {tx("Dados recebidos", "Data received")}
              <br />
              <time dateTime={new Date(receivedAt).toISOString()}>
                {new Date(receivedAt).toLocaleString(locale, {
                  day: "2-digit",
                  month: "short",
                  hour: "2-digit",
                  minute: "2-digit",
                })}
              </time>
            </span>
            <button
              className="lsc-button lsc-icon-button"
              type="button"
              onClick={onRefresh}
              disabled={refreshing}
              aria-label={tx("Atualizar dados", "Refresh data")}
            >
              <RefreshCw
                size={18}
                aria-hidden="true"
                className={refreshing ? "lsc-refreshing" : ""}
              />
            </button>
          </div>
          {list.canCreate ? (
            <button
              type="button"
              className="lsc-button lsc-button-primary"
              onClick={onCreate}
            >
              <Plus size={18} aria-hidden="true" />
              {tx("Novo relatório", "New report")}
            </button>
          ) : (
            <span className="lsc-helper lsc-scope">
              <LockKeyhole size={16} aria-hidden="true" />
              {tx("Acesso de consulta", "Read-only access")}
            </span>
          )}
        </div>
      </header>

      <div
        className="lsc-toolbar"
        role="group"
        aria-label={tx("Filtros da sala de controlo", "Control room filters")}
      >
        <label className="lsc-field">
          {tx("Empresa EE", "Contractor company")}
          <select
            value={selectedCompany}
            onChange={event => setCompany(event.target.value)}
          >
            <option value="all">
              {tx("Todas as empresas", "All companies")}
            </option>
            {list.companies.map(c => (
              <option key={c.id} value={String(c.id)}>
                {c.name}
              </option>
            ))}
          </select>
        </label>
        <label className="lsc-field">
          {tx("Tipo de relatório", "Report type")}
          <select
            value={type}
            onChange={event =>
              setType(event.target.value as "all" | SiteReportType)
            }
          >
            <option value="all">
              {tx("ESQ / ESC e IAQ", "ESQ / ESC and IAQ")}
            </option>
            <option value="esq">
              {tx("ESQ / ESC · Construção", "ESQ / ESC · Construction")}
            </option>
            <option value="iaq">
              {tx("IAQ · Ar interior", "IAQ · Indoor air")}
            </option>
          </select>
        </label>
        <label className="lsc-field">
          {tx("Período dos relatórios", "Report period")}
          <select
            value={period}
            onChange={event =>
              setPeriod(event.target.value as "all" | "six" | "custom")
            }
          >
            <option value="all">
              {tx("Todos os períodos", "All periods")}
            </option>
            <option value="six">
              {tx("Últimos 6 meses", "Last 6 months")}
            </option>
            <option value="custom">
              {tx("Intervalo de datas", "Date range")}
            </option>
          </select>
        </label>
        <button type="button" className="lsc-button" onClick={reset}>
          <RotateCcw size={16} aria-hidden="true" />
          {tx("Limpar filtros", "Reset filters")}
        </button>
        {period === "custom" && (
          <div className="lsc-date-filters">
            <label className="lsc-field">
              {tx("Desde", "From")}
              <input
                type="date"
                min="2000-01-01"
                max="2100-12-31"
                value={startDate}
                onChange={event => setStartDate(event.target.value)}
                aria-invalid={invalidRange}
              />
            </label>
            <label className="lsc-field">
              {tx("Até", "To")}
              <input
                type="date"
                min="2000-01-01"
                max="2100-12-31"
                value={endDate}
                onChange={event => setEndDate(event.target.value)}
                aria-invalid={invalidRange}
              />
            </label>
          </div>
        )}
        <p
          className={`lsc-filter-note${invalidRange ? " lsc-error" : ""}`}
          role={invalidRange ? "alert" : undefined}
        >
          {invalidRange
            ? tx(
                "Indique um intervalo válido: a data final não pode ser anterior à inicial.",
                "Enter a valid range: the end date cannot precede the start date."
              )
            : tx(
                "Inclui relatórios cujo período cruza as datas selecionadas. A agenda mantém os prazos manuais, sem inferir entregas esperadas.",
                "Includes reports whose periods overlap the selected dates. The schedule retains manual deadlines, without inferring expected submissions."
              )}
        </p>
      </div>

      <div
        className="lsc-kpis"
        aria-label={tx("Resumo do âmbito visível", "Visible scope summary")}
      >
        <Metric
          title={tx("Relatórios", "Reports")}
          icon={<FileText size={21} aria-hidden="true" />}
          value={reports.length}
          suffix={tx("no âmbito", "in scope")}
          helper={tx(
            "Estado dos registos guardados",
            "Status of saved records"
          )}
          footer={
            <>
              <span>
                <strong>
                  {reports.filter(r => r.status === "finalized").length}
                </strong>{" "}
                {tx("finalizados", "finalized")}
              </span>
              <span>
                <strong>{drafts.length}</strong> {tx("rascunhos", "drafts")}
              </span>
            </>
          }
        />
        <Metric
          title={tx("Preparação dos rascunhos", "Draft preparation")}
          icon={<ClipboardCheck size={21} aria-hidden="true" />}
          value={draftDataAvailable ? draftAssessed : "—"}
          suffix={draftDataAvailable ? `/ ${draftItems}` : undefined}
          helper={tx(
            "Itens avaliados / total do checklist",
            "Assessed items / total checklist items"
          )}
          progress={
            draftDataAvailable && draftItems > 0
              ? (draftAssessed / draftItems) * 100
              : null
          }
          footer={
            <span>
              <strong>{draftDataAvailable ? readyDrafts : "—"}</strong>{" "}
              {tx("prontos para revisão final", "ready for final review")}
            </span>
          }
        />
        <Metric
          title={tx("Registos NC em aberto", "Open NC records")}
          icon={<ShieldAlert size={21} aria-hidden="true" />}
          value={validEvidence ? dashboard.totals.activeNC : "—"}
          helper={tx(
            "Soma dos registos nos relatórios; não são NC únicas",
            "Sum of records across reports; not unique NCs"
          )}
          footer={
            <span className={dashboard.totals.overdueNC > 0 ? "lsc-alert" : ""}>
              <strong>
                {validEvidence ? dashboard.totals.overdueNC : "—"}
              </strong>{" "}
              {tx("com prazo vencido", "with overdue deadlines")}
            </span>
          }
        />
        <Metric
          title={tx("Evidência fotográfica", "Photo evidence")}
          icon={<Image size={21} aria-hidden="true" />}
          value={total(dashboard.totals.photos)}
          suffix={tx("referências", "references")}
          helper={tx(
            "Fotografias associadas aos itens",
            "Photos linked to checklist items"
          )}
          footer={
            <span>
              <strong>{total(dashboard.totals.completePhotos)}</strong>{" "}
              {tx(
                "com legenda, data e localização válidas",
                "with caption, valid date and location"
              )}
            </span>
          }
        />
      </div>
      {!insightsAvailable && (
        <p className="lsc-helper" role="status">
          {tx(
            "A análise de alguns relatórios ainda não está disponível. «—» significa dados desconhecidos, não zero; atualize os dados.",
            "Analysis is not yet available for some reports. “—” means unknown data, not zero; refresh the data."
          )}
        </p>
      )}

      <div className="lsc-main-grid">
        <article className="lsc-panel">
          <div className="lsc-panel-head">
            <div>
              <h3>{tx("Ritmo de reporting", "Reporting activity")}</h3>
              <p className="lsc-helper">
                {tx(
                  "Relatórios por mês de início do período, não por data de finalização.",
                  "Reports by period start month, not by finalization date."
                )}
              </p>
            </div>
          </div>
          <div className="lsc-panel-body">
            {displayedTrend.length ? (
              <>
                <div className="lsc-legend">
                  <span>
                    <i
                      className="lsc-swatch lsc-swatch-draft"
                      aria-hidden="true"
                    />
                    {tx("Rascunhos", "Drafts")}
                  </span>
                  <span>
                    <i className="lsc-swatch" aria-hidden="true" />
                    {tx("Finalizados", "Finalized")}
                  </span>
                </div>
                <div
                  className="lsc-chart-rows"
                  role="img"
                  aria-label={`${tx("Gráfico de barras dos relatórios mensais", "Monthly reports bar chart")}. ${displayedTrend.map(point => `${point.month}: ${point.drafts} ${tx("rascunhos", "drafts")}, ${point.finalized} ${tx("finalizados", "finalized")}`).join("; ")}`}
                >
                  {displayedTrend.map(point => (
                    <div
                      className="lsc-chart-row"
                      key={point.month}
                      aria-label={`${point.month}: ${point.drafts} ${tx("rascunhos", "drafts")}, ${point.finalized} ${tx("finalizados", "finalized")}`}
                    >
                      <span className="lsc-chart-date">
                        {new Date(
                          `${point.month}-01T00:00:00Z`
                        ).toLocaleDateString(locale, {
                          month: "short",
                          year: "2-digit",
                          timeZone: "UTC",
                        })}
                      </span>
                      <div className="lsc-chart-pair">
                        {(["drafts", "finalized"] as const).map(state => (
                          <div className="lsc-chart-line" key={state}>
                            <span
                              className={`lsc-chart-bar${state === "drafts" ? " lsc-chart-bar-draft" : ""}`}
                              style={{
                                width: `${(point[state] / chartScale) * 100}%`,
                              }}
                            />
                            <span
                              className="lsc-chart-count"
                              style={{
                                left: `${(point[state] / chartScale) * 100}%`,
                              }}
                            >
                              {point[state]}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
                <div className="lsc-chart-axis" aria-hidden="true">
                  <span>0</span>
                  <span>{chartScale / 2}</span>
                  <span>{chartScale}</span>
                </div>
                <p className="lsc-helper lsc-chart-unit">
                  {tx(
                    "N.º de relatórios · só meses com registos",
                    "Report count · only months with records"
                  )}
                </p>
                {trend.length > 6 && (
                  <button
                    type="button"
                    className="lsc-text-button"
                    onClick={() => setExpandedTrend(!expandedTrend)}
                    aria-expanded={expandedTrend}
                  >
                    {expandedTrend
                      ? tx(
                          "Mostrar os últimos 6 meses com registos",
                          "Show last 6 recorded months"
                        )
                      : tx(
                          "Ver todos os meses com registos",
                          "Show all recorded months"
                        )}
                    <ArrowRight size={16} aria-hidden="true" />
                  </button>
                )}
              </>
            ) : (
              <Empty
                title={tx(
                  "Ainda sem dados de reporting",
                  "No reporting data yet"
                )}
                description={tx(
                  "Não existem relatórios neste âmbito. Não são calculados períodos em falta nem valores estimados.",
                  "There are no reports in this scope. Missing periods and estimated values are not calculated."
                )}
              />
            )}
          </div>
        </article>
        <article className="lsc-panel">
          <div className="lsc-panel-head">
            <div>
              <h3>{tx("Prioridades de trabalho", "Work priorities")}</h3>
              <p className="lsc-helper">
                {tx(
                  "Abra diretamente o ponto que precisa de atenção.",
                  "Open the section that needs attention directly."
                )}
              </p>
            </div>
            <span className="lsc-count">{priorities.length}</span>
          </div>
          <div className="lsc-panel-body">
            {displayedPriorities.length ? (
              <>
                <ul className="lsc-priorities">
                  {displayedPriorities.map(priority => (
                    <li className="lsc-priority" key={priority.key}>
                      <div className="lsc-priority-top">
                        <span
                          className={`lsc-priority-icon${priority.alert ? " lsc-alert" : ""}`}
                        >
                          <ShieldAlert size={18} aria-hidden="true" />
                        </span>
                        <div>
                          <h4 className={priority.alert ? "lsc-alert" : ""}>
                            {priority.title}
                          </h4>
                          <p className="lsc-helper">
                            {companyName(priority.report.companyId)} ·{" "}
                            {reportLabel(priority.report)}
                          </p>
                          <p className="lsc-helper">{priority.detail}</p>
                        </div>
                      </div>
                      <button
                        type="button"
                        className="lsc-text-button lsc-priority-action"
                        onClick={() =>
                          onOpenReport(priority.report.id, priority.section)
                        }
                        aria-label={`${priority.action} · ${reportLabel(priority.report)}`}
                      >
                        {priority.action}
                        <ArrowRight size={16} aria-hidden="true" />
                      </button>
                    </li>
                  ))}
                </ul>
                {priorities.length > 4 && (
                  <button
                    type="button"
                    className="lsc-text-button"
                    onClick={() => setExpandedPriorities(!expandedPriorities)}
                    aria-expanded={expandedPriorities}
                  >
                    {expandedPriorities
                      ? tx("Mostrar menos prioridades", "Show fewer priorities")
                      : tx(
                          `Ver todas as ${priorities.length} prioridades`,
                          `Show all ${priorities.length} priorities`
                        )}
                  </button>
                )}
              </>
            ) : (
              <Empty
                title={
                  reports.length
                    ? tx(
                        "Sem prioridades identificadas",
                        "No priorities identified"
                      )
                    : tx(
                        "Comece pela agenda EE",
                        "Start with the contractor schedule"
                      )
                }
                description={
                  reports.length
                    ? tx(
                        "Os dados visíveis não sinalizam tarefas nesta lista. Isto não confirma conformidade LEED.",
                        "The visible data flags no tasks in this list. This does not confirm LEED compliance."
                      )
                    : tx(
                        "Configure responsáveis e prazos manuais; crie um relatório quando houver um período a documentar.",
                        "Configure owners and manual deadlines; create a report when there is a period to document."
                      )
                }
                icon={<CheckCheck size={28} aria-hidden="true" />}
              />
            )}
          </div>
        </article>
      </div>

      <section
        className="lsc-panel"
        aria-label={tx("Detalhe operacional", "Operational detail")}
      >
        <div
          className="lsc-tabs"
          role="tablist"
          aria-label={tx("Vistas do detalhe", "Detail views")}
        >
          {(["agenda", "evidence"] as const).map((value, index) => (
            <button
              key={value}
              id={`${uid}-${value}-tab`}
              type="button"
              role="tab"
              className="lsc-tab"
              aria-selected={tab === value}
              aria-controls={`${uid}-detail`}
              tabIndex={tab === value ? 0 : -1}
              onClick={() => setTab(value)}
              onKeyDown={event => {
                if (
                  ["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)
                ) {
                  event.preventDefault();
                  const next =
                    event.key === "Home"
                      ? "agenda"
                      : event.key === "End"
                        ? "evidence"
                        : index === 0
                          ? "evidence"
                          : "agenda";
                  setTab(next);
                  document.getElementById(`${uid}-${next}-tab`)?.focus();
                }
              }}
            >
              {value === "agenda" ? (
                <CalendarClock size={18} aria-hidden="true" />
              ) : (
                <ClipboardCheck size={18} aria-hidden="true" />
              )}
              {value === "agenda"
                ? tx("Agenda EE", "Contractor schedule")
                : tx("Qualidade da evidência", "Evidence quality")}
              <span className="lsc-count">
                {value === "agenda" ? agenda.length : reports.length}
              </span>
            </button>
          ))}
        </div>
        <div
          id={`${uid}-detail`}
          role="tabpanel"
          aria-labelledby={`${uid}-${tab}-tab`}
          tabIndex={0}
        >
          {tab === "agenda" ? (
            <>
              <div className="lsc-panel-head">
                <div>
                  <h3>
                    {tx(
                      "Empresas, responsáveis e prazos",
                      "Companies, owners and deadlines"
                    )}
                  </h3>
                  <p className="lsc-helper">
                    {tx(
                      "Matriz EE × ESQ / ESC e IAQ. Um prazo manual não comprova uma entrega em atraso nem está ligado a um relatório específico.",
                      "Contractor × ESQ / ESC and IAQ matrix. A manual deadline does not establish an overdue submission and is not linked to a specific report."
                    )}
                  </p>
                </div>
              </div>
              <div className="lsc-agenda-summary">
                <span>
                  <strong>{reviewCount}</strong>{" "}
                  {tx(
                    "prazos ultrapassados a rever",
                    "past deadlines to review"
                  )}
                </span>
                <span>
                  <strong>{agenda.filter(row => !row.schedule).length}</strong>{" "}
                  {tx("sem configuração", "not configured")}
                </span>
              </div>
              {agenda.length ? (
                <>
                  <div
                    className="lsc-table-scroll"
                    tabIndex={0}
                    aria-label={tx(
                      "Agenda EE — deslocar horizontalmente em ecrãs pequenos",
                      "Contractor schedule — scroll horizontally on small screens"
                    )}
                  >
                    <table className="lsc-table lsc-agenda-table">
                      <thead>
                        <tr>
                          <th scope="col">
                            {tx("Empresa / tipo", "Company / type")}
                          </th>
                          <th scope="col">
                            {tx(
                              "Último relatório no filtro",
                              "Latest report in filter"
                            )}
                          </th>
                          <th scope="col">
                            {tx(
                              "Periodicidade / prazo manual",
                              "Cadence / manual deadline"
                            )}
                          </th>
                          <th scope="col">{tx("Responsável", "Owner")}</th>
                          <th scope="col">{tx("Ações", "Actions")}</th>
                        </tr>
                      </thead>
                      <tbody>
                        {visibleAgenda.map(row => (
                          <tr key={`${row.company.id}-${row.type}`}>
                            <td>
                              <div className="lsc-table-title">
                                {row.company.name}
                              </div>
                              <span className="lsc-helper">
                                <TypeBadge type={row.type} />
                              </span>
                            </td>
                            <td>
                              {row.lastReport ? (
                                <>
                                  <strong>
                                    #{row.lastReport.reportNumber}
                                  </strong>
                                  <span className="lsc-helper">
                                    {date(row.lastReport.periodStart)} –{" "}
                                    {date(row.lastReport.periodEnd)}
                                  </span>
                                  <span className="lsc-helper">
                                    {row.lastReport.status === "draft"
                                      ? tx("Rascunho", "Draft")
                                      : tx("Finalizado", "Finalized")}
                                  </span>
                                </>
                              ) : (
                                <>
                                  <span>
                                    {period === "all"
                                      ? tx("Sem relatório", "No report")
                                      : tx(
                                          "Sem relatório neste período",
                                          "No report in this period"
                                        )}
                                  </span>
                                  <span className="lsc-helper">
                                    {tx(
                                      "Não implica incumprimento",
                                      "Does not imply non-compliance"
                                    )}
                                  </span>
                                </>
                              )}
                            </td>
                            <td>
                              {row.schedule ? (
                                <>
                                  <span>{cadence(row.schedule.cadence)}</span>
                                  <span className="lsc-helper">
                                    {row.schedule.nextDueAt === null
                                      ? tx(
                                          "Sem prazo manual",
                                          "No manual deadline"
                                        )
                                      : date(row.schedule.nextDueAt)}
                                  </span>
                                  {row.schedule.needsDeadlineReview && (
                                    <span className="lsc-helper lsc-alert">
                                      {tx(
                                        "Prazo ultrapassado a rever",
                                        "Past deadline to review"
                                      )}
                                    </span>
                                  )}
                                </>
                              ) : (
                                <span className="lsc-helper">
                                  {tx("Sem configuração", "Not configured")}
                                </span>
                              )}
                            </td>
                            <td>
                              {row.schedule?.responsibleName ||
                                (row.schedule?.responsibleId
                                  ? tx(
                                      `Responsável #${row.schedule.responsibleId} · nome indisponível`,
                                      `Owner #${row.schedule.responsibleId} · name unavailable`
                                    )
                                  : tx("Sem responsável", "No owner"))}
                            </td>
                            <td>
                              <div className="lsc-table-actions">
                                {row.lastReport && (
                                  <button
                                    type="button"
                                    className="lsc-text-button"
                                    onClick={() =>
                                      onOpenReport(row.lastReport!.id)
                                    }
                                    aria-label={`${tx("Abrir", "Open")} ${reportLabel(row.lastReport)} · ${row.company.name}`}
                                  >
                                    {tx("Abrir", "Open")}
                                    <ArrowRight size={15} aria-hidden="true" />
                                  </button>
                                )}
                                {list.canCreate &&
                                  companyIds.has(row.company.id) && (
                                    <button
                                      type="button"
                                      className="lsc-text-button"
                                      onClick={() =>
                                        onConfigure(row.company.id, row.type)
                                      }
                                      aria-label={`${tx("Configurar", "Configure")} ${row.company.name} · ${row.type.toUpperCase()}`}
                                    >
                                      <SlidersHorizontal
                                        size={15}
                                        aria-hidden="true"
                                      />
                                      {tx("Configurar", "Configure")}
                                    </button>
                                  )}
                              </div>
                              {!row.lastReport && !list.canCreate && (
                                <span className="lsc-helper">
                                  {tx("Consulta", "Read-only")}
                                </span>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  {agenda.length > 8 && (
                    <div className="lsc-table-foot">
                      <span className="lsc-helper">
                        {visibleAgenda.length} / {agenda.length}{" "}
                        {tx(
                          "combinações empresa / tipo",
                          "company / type combinations"
                        )}
                      </span>
                      <button
                        type="button"
                        className="lsc-text-button"
                        onClick={() => setExpandedAgenda(!expandedAgenda)}
                        aria-expanded={expandedAgenda}
                      >
                        {expandedAgenda
                          ? tx("Mostrar menos", "Show fewer")
                          : tx("Ver toda a agenda", "Show full schedule")}
                      </button>
                    </div>
                  )}
                </>
              ) : (
                <div className="lsc-panel-body">
                  <Empty
                    title={tx(
                      "Sem empresas EE neste âmbito",
                      "No contractors in this scope"
                    )}
                    description={tx(
                      "Apenas as empresas ativas e autorizadas deste projeto podem aparecer aqui.",
                      "Only active, authorized contractors for this project can appear here."
                    )}
                    icon={<Building2 size={28} aria-hidden="true" />}
                  />
                </div>
              )}
            </>
          ) : (
            <>
              <div className="lsc-panel-head">
                <div>
                  <h3>
                    {tx(
                      "Qualidade da evidência por relatório",
                      "Evidence quality by report"
                    )}
                  </h3>
                  <p className="lsc-helper">
                    {tx(
                      "Referências por item; originais distintos apenas dentro de cada relatório. Anexos são declarações do formulário, não ficheiros carregados.",
                      "References per item; distinct originals within each report only. Attachments are form declarations, not uploaded files."
                    )}
                  </p>
                </div>
                <button
                  type="button"
                  className="lsc-button"
                  onClick={exportCsv}
                  disabled={!reports.length}
                >
                  <Download size={17} aria-hidden="true" />
                  {tx("Exportar resumo CSV", "Export CSV summary")}
                </button>
              </div>
              {reports.length ? (
                <>
                  <div
                    className="lsc-table-scroll"
                    tabIndex={0}
                    aria-label={tx(
                      "Qualidade da evidência — deslocar horizontalmente em ecrãs pequenos",
                      "Evidence quality — scroll horizontally on small screens"
                    )}
                  >
                    <table className="lsc-table lsc-evidence-table">
                      <thead>
                        <tr>
                          <th scope="col">{tx("Relatório", "Report")}</th>
                          <th scope="col">{tx("Checklist", "Checklist")}</th>
                          <th scope="col">{tx("Fotografias", "Photos")}</th>
                          <th scope="col">
                            {tx("Anexos declarados", "Declared attachments")}
                          </th>
                          <th scope="col">{tx("Ações", "Actions")}</th>
                        </tr>
                      </thead>
                      <tbody>
                        {visibleReports.map(report => {
                          const insight = getInsight(report);
                          const invalid = insight?.invalidContent;
                          return (
                            <tr key={report.id}>
                              <td>
                                <div className="lsc-table-title">
                                  <TypeBadge type={report.type} />
                                  <strong>#{report.reportNumber}</strong>
                                </div>
                                <span className="lsc-helper">
                                  {companyName(report.companyId)}
                                </span>
                                <span className="lsc-helper">
                                  {date(report.periodStart)} –{" "}
                                  {date(report.periodEnd)}
                                </span>
                                <span className="lsc-helper">
                                  {report.status === "draft"
                                    ? tx("Rascunho", "Draft")
                                    : tx("Finalizado", "Finalized")}{" "}
                                  · {tx("rev.", "rev.")} {report.revision}
                                </span>
                              </td>
                              <td>
                                {insight && !invalid ? (
                                  <>
                                    <strong>
                                      {insight.assessed}/{insight.totalItems}
                                    </strong>{" "}
                                    {tx("avaliados", "assessed")}
                                    <div className="lsc-check-status">
                                      <span>
                                        {insight.pending}{" "}
                                        {tx("por avaliar", "not assessed")}
                                      </span>
                                      <span
                                        className={
                                          insight.incorrect > 0
                                            ? "lsc-alert"
                                            : ""
                                        }
                                      >
                                        {insight.incorrect}{" "}
                                        {tx("incorretos", "incorrect")}
                                      </span>
                                    </div>
                                    {insight.missingCorrectiveComments > 0 && (
                                      <span className="lsc-helper lsc-alert">
                                        {insight.missingCorrectiveComments}{" "}
                                        {tx(
                                          "sem comentário corretivo",
                                          "without corrective comment"
                                        )}
                                      </span>
                                    )}
                                    {report.status === "draft" &&
                                      insight.readyToFinalize && (
                                        <span className="lsc-helper">
                                          <span className="lsc-badge lsc-badge-good">
                                            {tx(
                                              "Pronto para revisão",
                                              "Ready for review"
                                            )}
                                          </span>
                                        </span>
                                      )}
                                  </>
                                ) : (
                                  <span
                                    className={
                                      invalid ? "lsc-alert" : "lsc-helper"
                                    }
                                  >
                                    {invalid
                                      ? tx(
                                          "Conteúdo inválido · rever",
                                          "Invalid content · review"
                                        )
                                      : tx(
                                          "— Análise não disponível",
                                          "— Analysis unavailable"
                                        )}
                                  </span>
                                )}
                              </td>
                              <td>
                                {insight ? (
                                  <>
                                    <strong>{insight.photos}</strong>{" "}
                                    {tx("referências", "references")}
                                    <span className="lsc-helper">
                                      {insight.uniquePhotos}{" "}
                                      {tx(
                                        "originais distintos",
                                        "distinct originals"
                                      )}
                                    </span>
                                    <span className="lsc-helper">
                                      {insight.completePhotos}/{insight.photos}{" "}
                                      {tx(
                                        "com legenda / data / localização",
                                        "with caption / date / location"
                                      )}
                                    </span>
                                    {insight.missingPhotoMetadata > 0 && (
                                      <span className="lsc-helper lsc-alert">
                                        {insight.missingPhotoMetadata}{" "}
                                        {tx(
                                          "metadados em falta",
                                          "missing metadata"
                                        )}
                                      </span>
                                    )}
                                  </>
                                ) : (
                                  "—"
                                )}
                              </td>
                              <td>
                                {insight && !invalid ? (
                                  <>
                                    <strong>
                                      {insight.declaredAttachments}/
                                      {insight.totalAttachments}
                                    </strong>
                                    <span className="lsc-helper">
                                      {tx(
                                        "marcados no modelo",
                                        "checked in template"
                                      )}
                                    </span>
                                  </>
                                ) : (
                                  "—"
                                )}
                              </td>
                              <td>
                                <div className="lsc-table-actions">
                                  <button
                                    type="button"
                                    className="lsc-text-button"
                                    onClick={() => onOpenReport(report.id, 2)}
                                    aria-label={`${tx("Checklist", "Checklist")} · ${reportLabel(report)}`}
                                  >
                                    {tx("Checklist", "Checklist")}
                                    <ArrowRight size={15} aria-hidden="true" />
                                  </button>
                                  <button
                                    type="button"
                                    className="lsc-text-button"
                                    onClick={() => onOpenReport(report.id, 5)}
                                    aria-label={`${tx("Fotografias", "Photos")} · ${reportLabel(report)}`}
                                  >
                                    {tx("Fotografias", "Photos")}
                                    <ArrowRight size={15} aria-hidden="true" />
                                  </button>
                                  <button
                                    type="button"
                                    className="lsc-text-button"
                                    onClick={() => onOpenReport(report.id, 7)}
                                    aria-label={`${tx("Anexos", "Attachments")} · ${reportLabel(report)}`}
                                  >
                                    {tx("Anexos", "Attachments")}
                                    <ArrowRight size={15} aria-hidden="true" />
                                  </button>
                                </div>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                  {reports.length > 8 && (
                    <div className="lsc-table-foot">
                      <span className="lsc-helper">
                        {visibleReports.length} / {reports.length}{" "}
                        {tx("relatórios", "reports")}
                      </span>
                      <button
                        type="button"
                        className="lsc-text-button"
                        onClick={() => setExpandedReports(!expandedReports)}
                        aria-expanded={expandedReports}
                      >
                        {expandedReports
                          ? tx("Mostrar menos", "Show fewer")
                          : tx("Ver todos os relatórios", "Show all reports")}
                      </button>
                    </div>
                  )}
                </>
              ) : (
                <div className="lsc-panel-body">
                  <Empty
                    title={tx(
                      "Sem relatórios neste âmbito",
                      "No reports in this scope"
                    )}
                    description={tx(
                      "Altere os filtros ou crie um relatório. A agenda EE permanece disponível mesmo sem relatórios.",
                      "Change the filters or create a report. The contractor schedule remains available even without reports."
                    )}
                  />
                </div>
              )}
            </>
          )}
        </div>
      </section>
      <div className="lsc-disclaimer">
        <Info size={18} aria-hidden="true" />
        <p className="lsc-helper">
          {tx(
            "Leitura operacional, não certificação: a avaliação do checklist, a finalização e os anexos declarados não confirmam conformidade ou créditos LEED. Os registos NC podem repetir-se entre relatórios. Prazos manuais devem ser revistos pela equipa.",
            "Operational view, not certification: checklist assessments, finalization and declared attachments do not confirm compliance or LEED credits. NC records may repeat across reports. Manual deadlines must be reviewed by the team."
          )}
          {!validEvidence && reports.length > 0 && (
            <>
              {" "}
              {tx(
                "Consulte as limitações de análise assinaladas acima.",
                "Review the analysis limitations noted above."
              )}
            </>
          )}
        </p>
      </div>
    </section>
  );
}

export default LeedSiteReportDashboard;
