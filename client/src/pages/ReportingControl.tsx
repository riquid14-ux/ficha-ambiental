import { useEffect, useMemo, useState } from "react";
import { useLocation } from "wouter";
import {
  Activity,
  AlertTriangle,
  CalendarPlus,
  CheckCheck,
  ClipboardList,
  Download,
  FileCheck2,
  Settings2,
  ArrowUpRight,
  Recycle,
  RefreshCw,
} from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/_core/hooks/useAuth";
import { useBrandImage } from "@/hooks/useBrandImage";
import { ControlRoomDiagnostics } from "@/components/reporting-control/ControlRoomDiagnostics";
import { diagnosticsText } from "@/components/reporting-control/control-room-diagnostics-text";
import {
  temporalControlTasks,
  taskMatchesWeekMeasure,
  diagnosticsMetrics,
  type DeliveryMeasure,
  type DiagnosticsMetric,
} from "@/components/reporting-control/control-room-diagnostics-model";
import AppLayout from "@/components/AppLayout";
import { StandPageHeader } from "@/components/stand/StandPageHeader";
import { StandMetricCard } from "@/components/stand/StandMetricCard";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { useProject } from "@/contexts/ProjectContext";
import { useLanguage } from "@/contexts/LanguageContext";
import { trpc } from "@/lib/trpc";
import {
  controlDate,
  controlDecisionData,
  controlKindText,
  controlNextStep,
  controlStatusText,
  controlText,
  type ControlTextKey,
} from "@/lib/reporting-control-text";
import {
  CONTROL_DEFAULTS,
  REPORTING_KINDS,
  REPORTING_STATUSES,
  controlTasksCsv,
  endOfUtcDay,
  type ControlRequirement,
  type ControlTask,
  type ControlWorkspace,
  type ReportingKind,
  type ReportingStatus,
} from "@shared/reporting-control";
import "./reporting-control.css";
const dateValue = (date: number | null) =>
  date === null ? "" : new Date(date).toISOString().slice(0, 10);
const dateTimestamp = (value: string) => Date.parse(`${value}T00:00:00Z`);
function Status({
  task,
  language,
}: {
  task: ControlTask;
  language: "pt" | "en";
}) {
  return (
    <span
      className={`rc-status rc-status-${task.status}`}
      title={controlText(language, task.reason)}
    >
      {controlStatusText(language, task.status)}
    </span>
  );
}
function LeedReportingReadout({
  projectId,
  company,
  month,
  asOf,
  language,
  onOpen,
}: {
  projectId: number;
  company: string;
  month: string;
  asOf: number;
  language: "pt" | "en";
  onOpen: () => void;
}) {
  const t = (key: ControlTextKey) => controlText(language, key);
  const input = useMemo(() => ({ projectId }), [projectId]);
  // Parent renders this only for the existing Admin profile and active Ficha
  // project. The existing endpoint independently enforces project/company access.
  const query = trpc.leedSiteReports.list.useQuery(input, {
    staleTime: 30_000,
    refetchOnWindowFocus: false,
  });
  const start = Date.UTC(
    Number(month.slice(0, 4)),
    Number(month.slice(5, 7)) - 1,
    1
  );
  const end =
    Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5, 7)), 1) - 1;
  const current =
    new Date(asOf).toISOString().slice(0, 10) ===
    new Date().toISOString().slice(0, 10);
  const reports = (query.data?.reports ?? []).filter(
    report =>
      report.periodStart <= Math.min(end, asOf) &&
      report.periodEnd >= start &&
      report.createdAt <= asOf &&
      (company === "all" || report.companyId === Number(company))
  );
  const finalized = reports.filter(
    report => report.finalizedAt !== null && report.finalizedAt <= asOf
  ).length;
  const totals = reports.reduce(
    (sum, report) => ({
      assessed: sum.assessed + report.insight.assessed,
      items: sum.items + report.insight.totalItems,
      actions: sum.actions + report.insight.activeNC,
      photoGaps: sum.photoGaps + report.insight.missingPhotoMetadata,
    }),
    { assessed: 0, items: 0, actions: 0, photoGaps: 0 }
  );
  const settings = (query.data?.settings ?? []).filter(
    setting => company === "all" || setting.companyId === Number(company)
  );
  const companyName = (id: number) =>
    query.data?.companies.find(value => value.id === id)?.shortName ||
    query.data?.companies.find(value => value.id === id)?.name ||
    `#${id}`;
  return (
    <section className="rc-panel rc-leed-readout">
      <div className="rc-section-heading">
        <div>
          <p className="rc-kicker">{t("recorded")}</p>
          <h2>{t("leedReports")}</h2>
          <p>{t("leedHint")}</p>
        </div>
        <Button variant="outline" onClick={onOpen}>
          {t("openReports")}
          <ArrowUpRight size={16} />
        </Button>
      </div>
      {query.isLoading ? (
        <p className="rc-empty" role="status">
          {t("loading")}
        </p>
      ) : query.isError ? (
        <div className="rc-error" role="alert">
          <p>{query.error.message}</p>
          <Button variant="outline" onClick={() => query.refetch()}>
            {t("retry")}
          </Button>
        </div>
      ) : (
        <>
          <div className="rc-leed-metrics">
            <div>
              <span>{t("finalized")}</span>
              <strong>
                {finalized} / {reports.length}
              </strong>
            </div>
            <div>
              <span>{t("assessedItems")}</span>
              <strong>
                {current ? `${totals.assessed} / ${totals.items}` : "—"}
              </strong>
            </div>
            <div>
              <span>{t("activeActions")}</span>
              <strong>{current ? totals.actions : "—"}</strong>
            </div>
            <div>
              <span>{t("photosIncomplete")}</span>
              <strong>{current ? totals.photoGaps : "—"}</strong>
            </div>
          </div>
          <p className="rc-chart-footnote">{t("leedSnapshotHint")}</p>
          {!reports.length ? (
            <p className="rc-empty">{t("noLeedReports")}</p>
          ) : (
            <div className="rc-leed-list">
              {reports.slice(0, 6).map(report => (
                <article key={report.id}>
                  <div>
                    <span className="rc-kicker">
                      {report.type.toUpperCase()} · #{report.reportNumber}
                    </span>
                    <h3>{companyName(report.companyId)}</h3>
                    <p>
                      {controlDate(report.periodStart, language)} —{" "}
                      {controlDate(report.periodEnd, language)}
                    </p>
                  </div>
                  <div>
                    <span
                      className={`rc-status rc-status-${report.finalizedAt !== null && report.finalizedAt <= asOf ? "delivered" : "draft"}`}
                    >
                      {report.finalizedAt !== null && report.finalizedAt <= asOf
                        ? t("finalized")
                        : t("draft")}
                    </span>
                    <p>
                      {t("actualFinalized")}:{" "}
                      {controlDate(
                        report.finalizedAt !== null &&
                          report.finalizedAt <= asOf
                          ? report.finalizedAt
                          : null,
                        language
                      )}
                    </p>
                    <p>
                      {current
                        ? `${t("assessedItems")}: ${report.insight.assessed} / ${report.insight.totalItems}`
                        : t("snapshotUnavailable")}
                    </p>
                  </div>
                </article>
              ))}
            </div>
          )}
          <details className="rc-chart-data">
            <summary>
              {t("rules")} · {settings.length}
            </summary>
            <p className="rc-chart-footnote">{t("leedScheduleHint")}</p>
            <div className="rc-table-scroll">
              <table className="rc-table">
                <thead>
                  <tr>
                    <th>{t("company")}</th>
                    <th>{t("kind")}</th>
                    <th>{t("owner")}</th>
                    <th>{t("deadline")}</th>
                  </tr>
                </thead>
                <tbody>
                  {settings.map(setting => (
                    <tr key={setting.id}>
                      <th scope="row">{companyName(setting.companyId)}</th>
                      <td>{setting.type.toUpperCase()}</td>
                      <td>
                        {query.data?.responsibles.find(
                          owner => owner.id === setting.responsibleId
                        )?.fullName ||
                          query.data?.responsibles.find(
                            owner => owner.id === setting.responsibleId
                          )?.name ||
                          t("noOwner")}
                      </td>
                      <td>
                        {setting.dueAt === null
                          ? t("missingDeadline")
                          : controlDate(setting.dueAt, language)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </details>
        </>
      )}
    </section>
  );
}

function Field({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <label className="rc-field">
      <span>{label}</span>
      {children}
    </label>
  );
}
function RequirementEditor({
  workspace,
  initial,
  prefill,
  onClose,
  onSaved,
  projectId,
}: {
  workspace: ControlWorkspace;
  initial: ControlRequirement | null;
  prefill?: Partial<Omit<ControlRequirement, "id">>;
  projectId: number | null;
  onClose: () => void;
  onSaved: () => void;
}) {
  const { language } = useLanguage();
  const t = (key: ControlTextKey) => controlText(language, key);
  const [form, setForm] = useState<
    Omit<ControlRequirement, "id"> & { id?: number }
  >(
    () =>
      initial || {
        projectId: projectId ?? 0,
        kind: "weekly_gc" as ReportingKind,
        companyId: null,
        ownerId: null,
        label: "",
        active: true,
        dueDay: 1,
        graceDays: 0,
        cadence: "weekly" as const,
        startAt: Date.now(),
        endAt: null,
        expectedCount: 1,
        ...prefill,
      }
  );
  const [start, setStart] = useState(
      prefill && !initial ? "" : dateValue(form.startAt)
    ),
    [end, setEnd] = useState(dateValue(form.endAt));
  const mutation = trpc.reportingControl.saveRequirement.useMutation({
    onSuccess: () => {
      toast.success(t("saved"));
      onSaved();
      onClose();
    },
    onError: error => toast.error(error.message),
  });
  const owners = workspace.owners.filter(
    owner => owner.globalAdmin || owner.projectIds.includes(form.projectId)
  );
  const companies = workspace.companies.filter(
    company =>
      company.projectId === form.projectId &&
      (form.kind !== "weekly_gc" || company.companyType === "ee")
  );
  function changeKind(kind: ReportingKind) {
    setForm(old => ({
      ...old,
      kind,
      cadence:
        kind === "weekly_gc" || kind === "weekly_kpi"
          ? "weekly"
          : kind === "custom"
            ? "one_off"
            : "monthly",
      dueDay: kind === "weekly_gc" || kind === "weekly_kpi" ? 1 : 10,
      companyId: null,
      expectedCount: 1,
    }));
  }
  return (
    <Dialog open onOpenChange={open => !open && onClose()}>
      <DialogContent className="rc-dialog">
        <DialogHeader>
          <DialogTitle>{initial ? t("edit") : t("newRule")}</DialogTitle>
          <DialogDescription>{t("ruleHint")}</DialogDescription>
        </DialogHeader>
        <form
          onSubmit={event => {
            event.preventDefault();
            mutation.mutate({
              ...form,
              startAt:
                form.cadence === "one_off"
                  ? endOfUtcDay(dateTimestamp(start))
                  : dateTimestamp(start),
              endAt: end ? endOfUtcDay(dateTimestamp(end)) : null,
            });
          }}
          className="rc-form"
        >
          <Field label={t("project")}>
            <select
              required
              value={form.projectId || ""}
              disabled={!!initial}
              onChange={event =>
                setForm(old => ({
                  ...old,
                  projectId: Number(event.target.value),
                  companyId: null,
                  ownerId: null,
                }))
              }
            >
              <option value="">{t("chooseProject")}</option>
              {workspace.projects.map(project => (
                <option key={project.id} value={project.id}>
                  {project.code} — {project.name}
                </option>
              ))}
            </select>
          </Field>
          <Field label={t("kind")}>
            <select
              value={form.kind}
              disabled={!!initial}
              onChange={event =>
                changeKind(event.target.value as ReportingKind)
              }
            >
              {REPORTING_KINDS.map(kind => (
                <option key={kind} value={kind}>
                  {controlKindText(language, kind)}
                </option>
              ))}
            </select>
          </Field>
          <Field label={t("label")}>
            <Input
              required
              maxLength={255}
              value={form.label}
              onChange={event =>
                setForm(old => ({ ...old, label: event.target.value }))
              }
            />
          </Field>
          <Field label={t("company")}>
            <select
              value={form.companyId ?? ""}
              disabled={form.kind === "monthly_inspection"}
              onChange={event =>
                setForm(old => ({
                  ...old,
                  companyId: event.target.value
                    ? Number(event.target.value)
                    : null,
                }))
              }
            >
              <option value="">{t("noCompany")}</option>
              {companies.map(company => (
                <option
                  key={`${company.projectId}:${company.id}`}
                  value={company.id}
                >
                  {company.name}
                </option>
              ))}
            </select>
          </Field>
          <Field label={t("owner")}>
            <select
              value={form.ownerId ?? ""}
              onChange={event =>
                setForm(old => ({
                  ...old,
                  ownerId: event.target.value
                    ? Number(event.target.value)
                    : null,
                }))
              }
            >
              <option value="">{t("noOwner")}</option>
              {owners.map(owner => (
                <option key={owner.id} value={owner.id}>
                  {owner.name}
                </option>
              ))}
            </select>
          </Field>
          <Field label={t("cadence")}>
            <select
              value={form.cadence}
              disabled={form.kind !== "waste"}
              onChange={event =>
                setForm(old => ({
                  ...old,
                  cadence: event.target.value as ControlRequirement["cadence"],
                  dueDay: event.target.value === "weekly" ? 1 : 10,
                }))
              }
            >
              <option value="weekly">{t("weeklyCadence")}</option>
              <option value="monthly">{t("monthlyCadence")}</option>
              <option value="one_off">{t("oneOffCadence")}</option>
            </select>
          </Field>
          <Field label={t("start")}>
            <Input
              required
              type="date"
              value={start}
              onChange={event => setStart(event.target.value)}
            />
          </Field>
          <Field label={t("end")}>
            <Input
              type="date"
              min={start}
              value={end}
              onChange={event => setEnd(event.target.value)}
            />
          </Field>
          <Field label={t("dueDay")}>
            <Input
              required
              type="number"
              min={1}
              max={form.cadence === "weekly" ? 7 : 31}
              disabled={form.cadence === "one_off"}
              value={form.dueDay}
              onChange={event =>
                setForm(old => ({ ...old, dueDay: Number(event.target.value) }))
              }
            />
          </Field>
          <Field label={t("grace")}>
            <Input
              required
              type="number"
              min={0}
              max={60}
              value={form.graceDays}
              onChange={event =>
                setForm(old => ({
                  ...old,
                  graceDays: Number(event.target.value),
                }))
              }
            />
          </Field>
          <Field label={t("count")}>
            <Input
              required
              type="number"
              min={1}
              max={100}
              disabled={form.kind !== "waste"}
              value={form.expectedCount}
              onChange={event =>
                setForm(old => ({
                  ...old,
                  expectedCount: Number(event.target.value),
                }))
              }
            />
          </Field>
          <label className="rc-check">
            <input
              type="checkbox"
              checked={form.active}
              onChange={event =>
                setForm(old => ({ ...old, active: event.target.checked }))
              }
            />
            {t("active")}
          </label>
          <p className="rc-form-note">{t("defaultsHint")}</p>
          <div className="rc-form-actions">
            <Button type="button" variant="outline" onClick={onClose}>
              {t("cancel")}
            </Button>
            <Button
              type="submit"
              disabled={mutation.isPending || !form.projectId}
            >
              {t("save")}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
function EventEditor({
  workspace,
  initial,
  projectId,
  onClose,
  onSaved,
}: {
  workspace: ControlWorkspace;
  initial: { id: number; projectId: number } | null;
  projectId: number | null;
  onClose: () => void;
  onSaved: () => void;
}) {
  const { language } = useLanguage();
  const t = (key: ControlTextKey) => controlText(language, key);
  const [form, setForm] = useState({
    id: initial?.id,
    projectId: initial?.projectId ?? projectId ?? 0,
    name: "",
    description: "",
    due: "",
    ownerId: null as number | null,
    active: true,
    status: "pending" as "pending" | "reported" | "confirmed",
    delivered: "",
  });
  const query = trpc.reportingControl.event.useQuery(
    initial ?? { id: 1, projectId: 1 },
    { enabled: !!initial }
  );
  useEffect(() => {
    if (query.data)
      setForm({
        id: query.data.id,
        projectId: query.data.projectId!,
        name: query.data.name,
        description: query.data.description || "",
        due: dateValue(query.data.nextDate ?? query.data.firstDate),
        ownerId: query.data.ownerId,
        active: query.data.active === 1,
        status: query.data.status,
        delivered: dateValue(query.data.lastDeliveredDate),
      });
  }, [query.data]);
  const mutation = trpc.reportingControl.saveEvent.useMutation({
    onSuccess: () => {
      toast.success(t("eventSaved"));
      onSaved();
      onClose();
    },
    onError: error => toast.error(error.message),
  });
  return (
    <Dialog open onOpenChange={open => !open && onClose()}>
      <DialogContent className="rc-dialog">
        <DialogHeader>
          <DialogTitle>{initial ? t("edit") : t("newEvent")}</DialogTitle>
          <DialogDescription>{t("eventHint")}</DialogDescription>
        </DialogHeader>
        {query.isError ? (
          <p role="alert">{query.error.message}</p>
        ) : initial && query.isLoading ? (
          <p>{t("loading")}</p>
        ) : (
          <form
            className="rc-form"
            onSubmit={event => {
              event.preventDefault();
              mutation.mutate({
                id: form.id,
                projectId: form.projectId,
                name: form.name,
                description: form.description,
                dueAt: endOfUtcDay(dateTimestamp(form.due)),
                ownerId: form.ownerId,
                active: form.active,
                status: form.status,
                deliveredAt: form.delivered
                  ? dateTimestamp(form.delivered)
                  : null,
              });
            }}
          >
            <Field label={t("project")}>
              <select
                required
                disabled={!!initial}
                value={form.projectId || ""}
                onChange={event =>
                  setForm(old => ({
                    ...old,
                    projectId: Number(event.target.value),
                    ownerId: null,
                  }))
                }
              >
                <option value="">{t("chooseProject")}</option>
                {workspace.projects.map(project => (
                  <option key={project.id} value={project.id}>
                    {project.code} — {project.name}
                  </option>
                ))}
              </select>
            </Field>
            <Field label={t("label")}>
              <Input
                required
                maxLength={255}
                value={form.name}
                onChange={event =>
                  setForm(old => ({ ...old, name: event.target.value }))
                }
              />
            </Field>
            <Field label={t("deadline")}>
              <Input
                type="date"
                required
                value={form.due}
                onChange={event =>
                  setForm(old => ({ ...old, due: event.target.value }))
                }
              />
            </Field>
            <Field label={t("owner")}>
              <select
                value={form.ownerId ?? ""}
                onChange={event =>
                  setForm(old => ({
                    ...old,
                    ownerId: event.target.value
                      ? Number(event.target.value)
                      : null,
                  }))
                }
              >
                <option value="">{t("noOwner")}</option>
                {workspace.owners
                  .filter(
                    owner =>
                      owner.globalAdmin ||
                      owner.projectIds.includes(form.projectId)
                  )
                  .map(owner => (
                    <option key={owner.id} value={owner.id}>
                      {owner.name}
                    </option>
                  ))}
              </select>
            </Field>
            <Field label={t("status")}>
              <select
                value={form.status}
                onChange={event =>
                  setForm(old => ({
                    ...old,
                    status: event.target.value as typeof form.status,
                  }))
                }
              >
                <option value="pending">{t("pendingEvent")}</option>
                <option value="reported">{t("reportedEvent")}</option>
                <option value="confirmed">{t("confirmedEvent")}</option>
              </select>
            </Field>
            <Field label={t("deliveredDate")}>
              <Input
                type="date"
                required={form.status !== "pending"}
                max={dateValue(Date.now())}
                value={form.delivered}
                onChange={event =>
                  setForm(old => ({ ...old, delivered: event.target.value }))
                }
              />
            </Field>
            <Field label={t("eventDescription")}>
              <Input
                value={form.description}
                maxLength={3000}
                onChange={event =>
                  setForm(old => ({ ...old, description: event.target.value }))
                }
              />
            </Field>
            <label className="rc-check">
              <input
                type="checkbox"
                checked={form.active}
                onChange={event =>
                  setForm(old => ({ ...old, active: event.target.checked }))
                }
              />
              {t("active")}
            </label>
            <div className="rc-form-actions">
              <Button type="button" variant="outline" onClick={onClose}>
                {t("cancel")}
              </Button>
              <Button
                type="submit"
                disabled={mutation.isPending || !form.projectId}
              >
                {t("save")}
              </Button>
            </div>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}
export default function ReportingControl() {
  const { user, loading: authLoading } = useAuth();
  const reportingImage = useBrandImage("reporting");
  const [diagnosticsExpanded, setDiagnosticsExpanded] = useState(true);
  const [weekMeasure, setWeekMeasure] = useState<DeliveryMeasure | null>(null);
  const { language } = useLanguage();
  const t = (key: ControlTextKey) => controlText(language, key);
  const { activeProject, isAllProjects, setActiveProjectId } = useProject();
  const [, setLocation] = useLocation();
  const now = useMemo(() => new Date(), []);
  const utils = trpc.useUtils();
  const [month, setMonth] = useState(() => now.toISOString().slice(0, 7));
  const [asOfDate, setAsOfDate] = useState(() =>
    now.toISOString().slice(0, 10)
  );
  const [kind, setKind] = useState<ReportingKind | "all">("all"),
    [status, setStatus] = useState<ReportingStatus | "all">("all"),
    [company, setCompany] = useState("all");
  const [period, setPeriod] = useState("all");
  const [projectCut, setProjectCut] = useState("all");
  const [onlyOnTime, setOnlyOnTime] = useState(false);
  const [quickFilter, setQuickFilter] = useState<
    "action" | "delivered" | "review" | "none"
  >("action");
  const [view, setView] = useState<"tasks" | "matrix" | "metrics">("tasks");
  const [selectedTask, setSelectedTask] = useState<ControlTask | null>(null);
  const [rulePrefill, setRulePrefill] = useState<
    Partial<Omit<ControlRequirement, "id">> | undefined
  >();
  const [includeFuture, setIncludeFuture] = useState(false);
  const [cursor, setCursor] = useState<number | undefined>(),
    [taskPage, setTaskPage] = useState(0),
    [metricPage, setMetricPage] = useState(0);
  const [configOpen, setConfigOpen] = useState(false),
    [ruleEditor, setRuleEditor] = useState<ControlRequirement | "new" | null>(
      null
    ),
    [eventEditor, setEventEditor] = useState<
      { id: number; projectId: number } | "new" | null
    >(null);
  const projectId = isAllProjects ? null : (activeProject?.id ?? null);
  const queryInput = useMemo(
    () => ({
      projectId,
      year: Number(month.slice(0, 4)),
      month: Number(month.slice(5, 7)),
      asOf: endOfUtcDay(dateTimestamp(asOfDate)),
      projectCursor: cursor,
    }),
    [projectId, month, asOfDate, cursor]
  );
  const query = trpc.reportingControl.workspace.useQuery(queryInput, {
    enabled: user?.role === "admin" && !!month && !!asOfDate,
    staleTime: 30_000,
  });
  const diagnosticsScope = useMemo(
    () => ({ company, projectCut, kind, period }),
    [company, projectCut, kind, period]
  );
  const availableTasks = useMemo(
    () =>
      query.data
        ? temporalControlTasks(
            query.data.tasks,
            query.data.weeks,
            query.data.asOf
          )
        : [],
    [query.data]
  );
  const catalogQuery = trpc.kpi.metrics.useQuery(undefined, {
    enabled: user?.role === "admin" && diagnosticsExpanded && !!query.data,
    staleTime: 5 * 60_000,
    refetchOnWindowFocus: false,
    retry: 1,
  });
  const metricCatalog = useMemo(
    () =>
      (Array.isArray(catalogQuery.data)
        ? catalogQuery.data
        : []) as DiagnosticsMetric[],
    [catalogQuery.data]
  );
  useEffect(() => {
    setWeekMeasure(null);
  }, [projectId, month, cursor]);
  const [defaults, setDefaults] = useState(CONTROL_DEFAULTS);
  useEffect(() => {
    if (query.data) setDefaults(query.data.defaults);
  }, [query.data?.defaults]);
  useEffect(() => {
    setCursor(undefined);
    setCompany("all");
    setProjectCut("all");
  }, [projectId]);
  useEffect(() => {
    setPeriod("all");
  }, [month]);
  useEffect(() => {
    setProjectCut("all");
    setCompany("all");
  }, [cursor]);
  useEffect(() => {
    setTaskPage(0);
    setMetricPage(0);
  }, [
    kind,
    period,
    projectCut,
    onlyOnTime,
    status,
    company,
    month,
    asOfDate,
    cursor,
    projectId,
    includeFuture,
    quickFilter,
    weekMeasure,
  ]);
  const defaultsMutation = trpc.reportingControl.saveDefaults.useMutation({
    onSuccess: () => {
      toast.success(t("saved"));
      query.refetch();
    },
    onError: error => toast.error(error.message),
  });
  const archiveMutation = trpc.reportingControl.deleteRequirement.useMutation({
    onSuccess: () => {
      toast.success(t("saved"));
      query.refetch();
    },
    onError: error => toast.error(error.message),
  });
  const tasks = useMemo(
    () =>
      availableTasks.filter(
        task =>
          (kind === "all" || task.kind === kind) &&
          (status === "all" || task.status === status) &&
          (projectCut === "all" || task.projectId === Number(projectCut)) &&
          (company === "all" ||
            (company === "project"
              ? task.companyId === null
              : task.companyId === Number(company))) &&
          (period === "all" || task.period === period) &&
          (!weekMeasure || taskMatchesWeekMeasure(task, period, weekMeasure)) &&
          (!onlyOnTime ||
            (task.expectedCount === 1 &&
              task.deliveredCount >= 1 &&
              task.submittedAt !== null &&
              task.graceUntil !== null &&
              task.submittedAt <= task.graceUntil)) &&
          (quickFilter === "none" ||
            (quickFilter === "action" &&
              ["missing", "late", "draft", "pending_review"].includes(
                task.status
              )) ||
            (quickFilter === "delivered" &&
              ["delivered", "pending_review"].includes(task.status)) ||
            (quickFilter === "review" &&
              ["draft", "pending_review"].includes(task.status)))
      ) ?? [],
    [
      availableTasks,
      kind,
      status,
      company,
      period,
      projectCut,
      onlyOnTime,
      quickFilter,
      weekMeasure,
    ]
  );
  const listTasks = useMemo(
    () =>
      tasks
        .filter(task => includeFuture || task.status !== "upcoming")
        .sort((a, b) => {
          const priority: Record<ReportingStatus, number> = {
            late: 0,
            missing: 3,
            draft: 1,
            pending_review: 2,
            delivered: 4,
            not_expected: 5,
            upcoming: 6,
          };
          return (
            priority[a.status] - priority[b.status] ||
            (a.dueAt ?? Infinity) - (b.dueAt ?? Infinity)
          );
        }),
    [tasks, includeFuture]
  );
  const weeklyRows = useMemo(() => {
    const rows = new Map<
      string,
      {
        label: string;
        projectId: number;
        companyId: number;
        kind: ReportingKind;
        cells: Map<string, ControlTask>;
      }
    >();
    for (const task of listTasks.filter(
      task => task.weekKey && ["weekly_gc", "weekly_kpi"].includes(task.kind)
    )) {
      const key = `${task.projectId}:${task.companyId}:${task.kind}`;
      const row = rows.get(key) ?? {
        label: `${task.projectCode} · ${task.companyName}`,
        projectId: task.projectId,
        companyId: task.companyId!,
        kind: task.kind,
        cells: new Map<string, ControlTask>(),
      };
      row.cells.set(task.weekKey!, task);
      rows.set(key, row);
    }
    return Array.from(rows.values());
  }, [listTasks]);
  const metrics = query.data
    ? diagnosticsMetrics(query.data, diagnosticsScope).filter(
        metric =>
          (period === "all" || metric.weekKey === period) &&
          (status === "all" || status === "delivered")
      )
    : [];
  const decision = useMemo(
    () =>
      controlDecisionData(
        availableTasks.filter(
          task =>
            (kind === "all" || task.kind === kind) &&
            (projectCut === "all" || task.projectId === Number(projectCut)) &&
            (company === "all" ||
              (company === "project"
                ? task.companyId === null
                : task.companyId === Number(company))) &&
            (period === "all" || task.period === period)
        ),
        (query.data?.weeks ?? []).filter(
          week => period === "all" || week.key === period
        ),
        (query.data
          ? diagnosticsMetrics(query.data, diagnosticsScope)
          : []
        ).filter(
          metric =>
            (company === "all" || metric.companyId === Number(company)) &&
            (projectCut === "all" || metric.projectId === Number(projectCut)) &&
            (kind === "all" || kind === "weekly_kpi") &&
            (period === "all" || metric.weekKey === period)
        )
      ),
    [
      query.data,
      availableTasks,
      kind,
      company,
      period,
      projectCut,
      diagnosticsScope,
    ]
  );
  const recordedWasteCount = availableTasks.filter(
    task =>
      task.kind === "waste" &&
      task.reason === "recorded" &&
      (company === "all" ||
        (company === "project"
          ? task.companyId === null
          : task.companyId === Number(company))) &&
      (projectCut === "all" || task.projectId === Number(projectCut)) &&
      (period === "all" || task.period === period)
  ).length;
  const periods = Array.from(
    new Set((query.data?.tasks ?? []).map(task => task.period))
  ).sort();
  const percentage = (part: number, total: number) =>
    total ? `${Math.round((part / total) * 100)}%` : "—";
  const canReadLeed =
    user?.role === "admin" &&
    projectId !== null &&
    activeProject?.active !== 0 &&
    ["SIN02", "SIN03", "SIN04", "SIN05", "SIN06", "SIN07"].includes(
      activeProject?.code.trim().toUpperCase() ?? ""
    ) &&
    (() => {
      try {
        return JSON.parse(activeProject?.enabledModules ?? "[]").includes(
          "ficha"
        );
      } catch {
        return false;
      }
    })();
  const companies = Array.from(
    new Map(
      (query.data?.companies ?? []).map(company => [company.id, company])
    ).values()
  );
  const number = (value: number, decimals = 0) =>
    new Intl.NumberFormat(language === "en" ? "en-GB" : "pt-PT", {
      maximumFractionDigits: decimals,
    }).format(value);
  const openSource = (task: ControlTask) => {
    setSelectedTask(null);
    setActiveProjectId(task.projectId);
    const params = new URLSearchParams({
      year: month.slice(0, 4),
      month: String(Number(month.slice(5, 7))),
    });
    if (task.sourceId !== null) params.set("id", String(task.sourceId));
    if (task.weekKey) params.set("week", task.weekKey);
    if (task.companyId) params.set("companyId", String(task.companyId));
    setLocation(`${task.sourcePath}?${params}`);
  };
  const label = (task: ControlTask) =>
    task.label === task.kind
      ? controlKindText(language, task.kind)
      : task.label;
  function clearFilters() {
    setWeekMeasure(null);
    setKind("all");
    setStatus("all");
    setCompany("all");
    setPeriod("all");
    setProjectCut("all");
    setOnlyOnTime(false);
    setQuickFilter("none");
    setIncludeFuture(false);
  }
  function summaryFilter(
    filter: typeof quickFilter,
    nextStatus: typeof status = "all",
    nextKind: typeof kind = "all"
  ) {
    setWeekMeasure(null);
    setIncludeFuture(false);
    setOnlyOnTime(false);
    setQuickFilter(filter);
    setStatus(nextStatus);
    if (nextKind !== "all") setKind(nextKind);
    setView("tasks");
  }
  function drillWeek(
    weekKey: string,
    measure?: DeliveryMeasure,
    scopedCompany?: { projectId: number; companyId: number | null }
  ) {
    setPeriod(weekKey);
    setWeekMeasure(measure ?? null);
    setQuickFilter("none");
    setStatus("all");
    setOnlyOnTime(false);
    setIncludeFuture(true);
    if (scopedCompany) {
      setProjectCut(String(scopedCompany.projectId));
      setCompany(
        scopedCompany.companyId === null
          ? "project"
          : String(scopedCompany.companyId)
      );
    }
    setView("tasks");
  }
  function openMetricSource(metric: ControlWorkspace["metrics"][number]) {
    setActiveProjectId(metric.projectId);
    const params = new URLSearchParams({
      year: month.slice(0, 4),
      month: String(Number(month.slice(5, 7))),
      week: metric.weekKey,
      companyId: String(metric.companyId),
      id: String(metric.submissionId),
    });
    setLocation(`/kpi?${params}`);
  }
  function configureTask(task: ControlTask) {
    const workspace = query.data;
    if (!workspace) return;
    setSelectedTask(null);
    const requirementId = /^requirement:(\d+):/.exec(task.id)?.[1];
    const week = workspace.weeks.find(value => value.key === task.weekKey);
    const start =
      week?.startAt ??
      Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5, 7)) - 1, 1);
    const end =
      week?.endAt ??
      Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5, 7)), 1) - 1;
    const rule = workspace.requirements
      .filter(value =>
        requirementId
          ? value.id === Number(requirementId)
          : value.active &&
            value.projectId === task.projectId &&
            value.kind === task.kind &&
            (value.companyId === null || value.companyId === task.companyId) &&
            value.startAt <= end &&
            (value.endAt === null || value.endAt >= start)
      )
      .sort(
        (a, b) =>
          Number(b.companyId !== null) - Number(a.companyId !== null) ||
          b.id - a.id
      )[0];
    if (rule) {
      setRulePrefill(undefined);
      setRuleEditor(rule);
      return;
    }
    setRulePrefill({
      projectId: task.projectId,
      kind: task.kind,
      companyId: task.companyId,
      ownerId: task.ownerId,
      label: label(task),
      cadence: task.weekKey ? "weekly" : "monthly",
      dueDay:
        task.kind === "weekly_gc"
          ? workspace.defaults.weeklyGcDueDay
          : task.kind === "weekly_kpi"
            ? workspace.defaults.weeklyKpiDueDay
            : workspace.defaults.monthlyDueDay,
      graceDays: workspace.defaults.graceDays,
      expectedCount: Math.max(1, task.expectedCount),
    });
    setRuleEditor("new");
  }
  function exportCsv() {
    const blob = new Blob([controlTasksCsv(listTasks)], {
      type: "text/csv;charset=utf-8;",
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `stand-reporting-${month}-${asOfDate}.csv`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 0);
  }
  if (authLoading)
    return (
      <AppLayout>
        <p className="rc-empty">{t("loading")}</p>
      </AppLayout>
    );
  if (user?.role !== "admin")
    return (
      <AppLayout>
        <p className="rc-empty" role="alert">
          {t("restricted")}
        </p>
      </AppLayout>
    );
  const data = query.data;
  return (
    <AppLayout>
      <div className="reporting-control stand-page-enter">
        <StandPageHeader
          eyebrow={t("eyebrow")}
          title={t("title")}
          description={t("subtitle")}
          context={activeProject?.code ?? t("allProjects")}
          tone="operations"
          image={reportingImage.url}
          imagePosition={reportingImage.position}
          imageMode={reportingImage.mode}
          actions={
            <>
              <Button
                variant="outline"
                onClick={() => setConfigOpen(open => !open)}
              >
                <Settings2 size={16} />
                {t("configure")}
              </Button>
              <Button
                onClick={() => setEventEditor("new")}
                disabled={!data?.projects.length}
              >
                <CalendarPlus size={16} />
                {t("newEvent")}
              </Button>
            </>
          }
        />
        <section className="rc-toolbar" aria-label={t("configure")}>
          <Field label={t("month")}>
            <Input
              type="month"
              required
              min="2000-01"
              max="2099-12"
              value={month}
              onChange={event =>
                event.target.value && setMonth(event.target.value)
              }
            />
          </Field>
          <Field label={t("asOf")}>
            <Input
              type="date"
              required
              min="2000-01-01"
              max={now.toISOString().slice(0, 10)}
              value={asOfDate}
              onChange={event =>
                event.target.value && setAsOfDate(event.target.value)
              }
            />
          </Field>
          <Field label={t("kind")}>
            <select
              value={kind}
              onChange={event => setKind(event.target.value as typeof kind)}
            >
              <option value="all">{t("all")}</option>
              {REPORTING_KINDS.map(value => (
                <option key={value} value={value}>
                  {controlKindText(language, value)}
                </option>
              ))}
            </select>
          </Field>
          <Field label={t("status")}>
            <select
              value={status}
              onChange={event => {
                setWeekMeasure(null);
                setStatus(event.target.value as typeof status);
                setOnlyOnTime(false);
                setQuickFilter("none");
              }}
            >
              <option value="all">{t("all")}</option>
              {REPORTING_STATUSES.map(value => (
                <option key={value} value={value}>
                  {controlStatusText(language, value)}
                </option>
              ))}
            </select>
          </Field>
          <Field label={t("company")}>
            <select
              value={company}
              onChange={event => setCompany(event.target.value)}
            >
              <option value="all">{t("all")}</option>
              <option value="project">{t("noCompany")}</option>
              {companies.map(company => (
                <option key={company.id} value={company.id}>
                  {company.name}
                </option>
              ))}
            </select>
          </Field>
          <Field label={t("periodCut")}>
            <select
              value={period}
              onChange={event => {
                setPeriod(event.target.value);
                setWeekMeasure(null);
              }}
            >
              <option value="all">{t("allPeriods")}</option>
              {periods.map(value => (
                <option key={value} value={value}>
                  {value}
                </option>
              ))}
            </select>
          </Field>
          {projectId === null && (
            <Field label={t("project")}>
              <select
                value={projectCut}
                onChange={event => setProjectCut(event.target.value)}
              >
                <option value="all">{t("allProjects")}</option>
                {query.data?.projects.map(project => (
                  <option key={project.id} value={project.id}>
                    {project.code}
                  </option>
                ))}
              </select>
            </Field>
          )}
          <Button
            variant="outline"
            onClick={exportCsv}
            disabled={!listTasks.length}
          >
            <Download size={16} />
            {t("export")}
          </Button>
        </section>
        <div className="rc-quick-actions">
          <Button
            variant={quickFilter === "action" ? "default" : "outline"}
            aria-pressed={quickFilter === "action"}
            onClick={() => {
              setWeekMeasure(null);
              setQuickFilter(quickFilter === "action" ? "none" : "action");
              setOnlyOnTime(false);
              setStatus("all");
              setIncludeFuture(false);
            }}
          >
            <AlertTriangle size={16} />
            {t("needsAction")}
          </Button>
          {onlyOnTime && (
            <Button
              variant="default"
              aria-pressed
              onClick={() => setOnlyOnTime(false)}
            >
              <CheckCheck size={16} />
              {t("onTime")} ×
            </Button>
          )}
          <label className="rc-check">
            <input
              type="checkbox"
              checked={includeFuture}
              disabled={quickFilter === "action"}
              onChange={event => setIncludeFuture(event.target.checked)}
            />
            {t("includeFuture")}
          </label>
          <Button variant="ghost" onClick={clearFilters}>
            {t("clearFilters")}
          </Button>
          <Button
            variant="outline"
            onClick={() => {
              query.refetch();
              if (canReadLeed)
                utils.leedSiteReports.list.invalidate({
                  projectId: projectId!,
                });
            }}
            disabled={query.isFetching}
          >
            <RefreshCw
              size={16}
              className={query.isFetching ? "animate-spin" : ""}
            />
            {t("refresh")}
          </Button>
        </div>
        {query.isLoading && (
          <div className="rc-loading" role="status">
            {t("loading")}
          </div>
        )}
        {query.isError && (
          <div className="rc-error" role="alert">
            <AlertTriangle />
            <p>{query.error.message}</p>
            <Button variant="outline" onClick={() => query.refetch()}>
              {t("retry")}
            </Button>
          </div>
        )}
        {data && (
          <>
            <div className="rc-page-note">
              <p>{t("pageHint")}</p>
              {projectId === null && (
                <div>
                  {cursor && (
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => setCursor(undefined)}
                    >
                      {t("firstPage")}
                    </Button>
                  )}
                  {data.nextProjectCursor && (
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => setCursor(data.nextProjectCursor!)}
                    >
                      {t("nextPage")}
                    </Button>
                  )}
                </div>
              )}
            </div>
            <div className="rc-summary">
              <StandMetricCard
                label={t("operationalCoverage")}
                value={percentage(decision.delivered, decision.expected)}
                detail={`${number(decision.delivered)} / ${number(decision.expected)} ${t("coverage")}`}
                icon={ClipboardList}
                tone="brand"
                onClick={() => summaryFilter("none")}
              />
              <StandMetricCard
                label={t("onTime")}
                value={percentage(decision.onTime, decision.timed)}
                detail={
                  decision.timed
                    ? `${number(decision.onTime)} / ${number(decision.timed)} ${t("delivered").toLowerCase()}`
                    : t("noSample")
                }
                icon={CheckCheck}
                tone="success"
                onClick={() => {
                  summaryFilter("delivered");
                  setOnlyOnTime(true);
                }}
              />
              <StandMetricCard
                label={t("needsAction")}
                value={number(decision.actions)}
                detail={`${number(decision.expected - decision.delivered)} ${t("remaining")}`}
                icon={AlertTriangle}
                tone={decision.actions ? "danger" : "neutral"}
                onClick={() => summaryFilter("action")}
              />
              <StandMetricCard
                label={t("closed")}
                value={number(decision.closed)}
                detail={`${t("ownerCoverage")}: ${percentage(decision.ownerAssigned, decision.expectedTasks)}`}
                icon={FileCheck2}
                tone="info"
                onClick={() => summaryFilter("none", "delivered")}
              />
              <StandMetricCard
                label={t("waste")}
                value={number(recordedWasteCount)}
                detail={
                  company === "all" && projectCut === "all" && period === "all"
                    ? `${number(data.summary.wasteTonnes, 3)} ${t("tonnes")}${data.summary.invalidWasteQuantities ? ` · ${data.summary.invalidWasteQuantities} ${t("invalidQuantity")}` : ""}`
                    : t("source")
                }
                icon={Recycle}
                tone="info"
                onClick={() => summaryFilter("none", "all", "waste")}
              />
            </div>
            <ControlRoomDiagnostics
              workspace={data}
              scope={diagnosticsScope}
              language={language}
              catalog={metricCatalog}
              catalogUnavailable={catalogQuery.isError}
              expanded={diagnosticsExpanded}
              onExpanded={setDiagnosticsExpanded}
              onWeek={drillWeek}
              onResetWeek={() => {
                setPeriod("all");
                setWeekMeasure(null);
              }}
              onTask={setSelectedTask}
              onSource={openSource}
              onMetricSource={openMetricSource}
            />
            {kind === "all" &&
              period === "all" &&
              (canReadLeed ? (
                <LeedReportingReadout
                  projectId={projectId!}
                  company={company}
                  month={month}
                  asOf={data.asOf}
                  language={language}
                  onOpen={() => {
                    setActiveProjectId(projectId!);
                    setLocation("/leed?tab=reports");
                  }}
                />
              ) : (
                <section className="rc-panel">
                  <div className="rc-section-heading">
                    <div>
                      <h2>{t("leedReports")}</h2>
                      <p>{t("leedSelectProject")}</p>
                    </div>
                  </div>
                </section>
              ))}
            <div className="rc-shortcuts" aria-label={t("shortcuts")}>
              {(
                [
                  ["weekly_gc", "shortcutGc", ClipboardList],
                  ["weekly_kpi", "shortcutKpi", Activity],
                  ["monthly_inspection", "shortcutInspection", FileCheck2],
                  ["waste", "shortcutWaste", Recycle],
                ] as const
              ).map(([value, key, Icon]) => {
                const scoped = availableTasks.filter(
                  task =>
                    task.kind === value &&
                    (company === "all" ||
                      (company === "project"
                        ? task.companyId === null
                        : task.companyId === Number(company))) &&
                    (projectCut === "all" ||
                      task.projectId === Number(projectCut)) &&
                    (period === "all" || task.period === period) &&
                    (includeFuture || task.status !== "upcoming")
                );
                return (
                  <button
                    type="button"
                    key={value}
                    className="rc-shortcut"
                    aria-pressed={kind === value}
                    onClick={() => {
                      setWeekMeasure(null);
                      setKind(kind === value ? "all" : value);
                      setOnlyOnTime(false);
                      setStatus("all");
                      setView("tasks");
                    }}
                  >
                    <Icon size={20} />
                    <span>
                      <strong>{t(key)}</strong>
                      <small>
                        {number(
                          scoped.filter(task =>
                            [
                              "missing",
                              "late",
                              "draft",
                              "pending_review",
                            ].includes(task.status)
                          ).length
                        )}{" "}
                        {t("actionCount")}
                      </small>
                    </span>
                    <span className="rc-count">{number(scoped.length)}</span>
                  </button>
                );
              })}
            </div>
            <div className="rc-view-switch" aria-label={t("tasks")}>
              {(
                [
                  ["tasks", "listView"],
                  ["matrix", "matrixView"],
                  ["metrics", "metricsView"],
                ] as const
              ).map(([value, key]) => (
                <Button
                  key={value}
                  variant={view === value ? "default" : "outline"}
                  aria-pressed={view === value}
                  onClick={() => setView(value)}
                >
                  {t(key)}
                </Button>
              ))}
            </div>
            {configOpen && (
              <section className="rc-panel rc-config">
                <div className="rc-section-heading">
                  <div>
                    <h2>{t("defaultTitle")}</h2>
                    <p>{t("defaultsHint")}</p>
                  </div>
                </div>
                <form
                  className="rc-defaults"
                  onSubmit={event => {
                    event.preventDefault();
                    defaultsMutation.mutate(defaults);
                  }}
                >
                  <Field label={t("weekly_gc")}>
                    <Input
                      type="number"
                      min={1}
                      max={7}
                      required
                      value={defaults.weeklyGcDueDay}
                      onChange={event =>
                        setDefaults(old => ({
                          ...old,
                          weeklyGcDueDay: Number(event.target.value),
                        }))
                      }
                    />
                  </Field>
                  <Field label={t("weekly_kpi")}>
                    <Input
                      type="number"
                      min={1}
                      max={7}
                      required
                      value={defaults.weeklyKpiDueDay}
                      onChange={event =>
                        setDefaults(old => ({
                          ...old,
                          weeklyKpiDueDay: Number(event.target.value),
                        }))
                      }
                    />
                  </Field>
                  <Field label={t("monthly_inspection")}>
                    <Input
                      type="number"
                      min={1}
                      max={31}
                      required
                      value={defaults.monthlyDueDay}
                      onChange={event =>
                        setDefaults(old => ({
                          ...old,
                          monthlyDueDay: Number(event.target.value),
                        }))
                      }
                    />
                  </Field>
                  <Field label={t("grace")}>
                    <Input
                      type="number"
                      min={0}
                      max={60}
                      required
                      value={defaults.graceDays}
                      onChange={event =>
                        setDefaults(old => ({
                          ...old,
                          graceDays: Number(event.target.value),
                        }))
                      }
                    />
                  </Field>
                  <Button type="submit" disabled={defaultsMutation.isPending}>
                    {t("save")}
                  </Button>
                </form>
                <div className="rc-section-heading">
                  <h2>{t("rules")}</h2>
                  <Button
                    size="sm"
                    onClick={() => {
                      setRulePrefill(undefined);
                      setRuleEditor("new");
                    }}
                    disabled={!data.projects.length}
                  >
                    {t("newRule")}
                  </Button>
                </div>
                {!data.requirements.length ? (
                  <p className="rc-empty">{t("noRules")}</p>
                ) : (
                  <div className="rc-rule-list">
                    {data.requirements.map(rule => (
                      <div
                        key={rule.id}
                        className={`rc-rule ${!rule.active ? "rc-rule-inactive" : ""}`}
                      >
                        <div>
                          <strong>{rule.label}</strong>
                          <p>
                            {
                              data.projects.find(
                                project => project.id === rule.projectId
                              )?.code
                            }{" "}
                            · {controlKindText(language, rule.kind)} ·{" "}
                            {controlDate(rule.startAt, language)}
                            {rule.endAt !== null
                              ? ` — ${controlDate(rule.endAt, language)}`
                              : ""}
                          </p>
                          <small>
                            {data.owners.find(
                              owner => owner.id === rule.ownerId
                            )?.name || t("noOwner")}{" "}
                            ·{" "}
                            {rule.companyId === null
                              ? t("noCompany")
                              : data.companies.find(
                                  company => company.id === rule.companyId
                                )?.name}
                          </small>
                        </div>
                        <div>
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => setRuleEditor(rule)}
                          >
                            {t("edit")}
                          </Button>
                          {rule.active && (
                            <Button
                              size="sm"
                              variant="ghost"
                              disabled={archiveMutation.isPending}
                              onClick={() =>
                                archiveMutation.mutate({
                                  id: rule.id,
                                  projectId: rule.projectId,
                                })
                              }
                            >
                              {t("archive")}
                            </Button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            )}
            {view === "matrix" && (
              <section className="rc-panel">
                <div className="rc-section-heading">
                  <div>
                    <h2>{t("weekly")}</h2>
                    <p>{t("weeklyHint")}</p>
                  </div>
                  <Activity className="rc-section-icon" />
                </div>
                <div className="rc-legend" aria-label={t("legend")}>
                  {REPORTING_STATUSES.map(value => (
                    <span
                      key={value}
                      className={`rc-status rc-status-${value}`}
                    >
                      {controlStatusText(language, value)}
                    </span>
                  ))}
                </div>
                {!weeklyRows.length ? (
                  <p className="rc-empty">{t("empty")}</p>
                ) : (
                  <div className="rc-table-scroll">
                    <table className="rc-table rc-weekly">
                      <thead>
                        <tr>
                          <th>
                            {t("project")} / {t("company")}
                          </th>
                          <th>{t("kind")}</th>
                          {data.weeks.map(week => (
                            <th key={week.key}>
                              <span>{week.key}</span>
                              <small>
                                {controlDate(week.startAt, language)} —{" "}
                                {controlDate(week.endAt, language)}
                              </small>
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {weeklyRows.map(row => (
                          <tr
                            key={`${row.projectId}:${row.companyId}:${row.kind}`}
                          >
                            <th scope="row">{row.label}</th>
                            <td>{row.kind === "weekly_gc" ? "GC" : "KPI"}</td>
                            {data.weeks.map(week => {
                              const task = row.cells.get(week.key);
                              return (
                                <td key={week.key}>
                                  {task ? (
                                    <button
                                      type="button"
                                      className={`rc-week-cell rc-cell-${task.status}`}
                                      aria-label={`${t("details")}: ${row.label} · ${task.period} · ${controlStatusText(language, task.status)}`}
                                      onClick={() => setSelectedTask(task)}
                                    >
                                      <Status task={task} language={language} />
                                      <small>
                                        {task.expectedCount
                                          ? `${t("deadline")}: ${controlDate(task.dueAt, language)}`
                                          : t(task.reason)}
                                      </small>
                                      {task.lateDelivery && (
                                        <small className="rc-late-delivery">
                                          {t("lateDelivered")}
                                        </small>
                                      )}
                                    </button>
                                  ) : (
                                    "—"
                                  )}
                                </td>
                              );
                            })}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </section>
            )}
            {view === "tasks" && (
              <section className="rc-panel" id="rc-deliverables">
                <div className="rc-section-heading">
                  <div>
                    <h2>
                      {t("tasks")}{" "}
                      <span className="rc-count">{listTasks.length}</span>
                    </h2>
                    {quickFilter === "action" && <p>{t("actionHint")}</p>}
                    {weekMeasure && (
                      <p>
                        {period} · {diagnosticsText(language, weekMeasure)}
                      </p>
                    )}
                  </div>
                </div>
                {!listTasks.length ? (
                  <p className="rc-empty">{t("empty")}</p>
                ) : (
                  <>
                    <div className="rc-table-scroll">
                      <table className="rc-table">
                        <thead>
                          <tr>
                            <th>
                              {t("project")} / {t("company")}
                            </th>
                            <th>
                              {t("kind")} / {t("period")}
                            </th>
                            <th>{t("status")}</th>
                            <th>{t("deadline")}</th>
                            <th>{t("submitted")}</th>
                            <th>{t("owner")}</th>
                            <th>{t("source")}</th>
                          </tr>
                        </thead>
                        <tbody>
                          {listTasks
                            .slice(taskPage * 30, (taskPage + 1) * 30)
                            .map(task => (
                              <tr key={task.id}>
                                <td>
                                  <strong>{task.projectCode}</strong>
                                  <small>
                                    {task.companyName || t("noCompany")}
                                  </small>
                                </td>
                                <td>
                                  <strong>{label(task)}</strong>
                                  <small>
                                    {controlKindText(language, task.kind)} ·{" "}
                                    {task.period}
                                  </small>
                                </td>
                                <td>
                                  <Status task={task} language={language} />
                                  <small>
                                    {t("detail")}: {task.deliveredCount} /{" "}
                                    {task.expectedCount}
                                  </small>
                                  {task.lateDelivery && (
                                    <small className="rc-late-delivery">
                                      {t("lateDelivered")}
                                    </small>
                                  )}
                                </td>
                                <td>
                                  {task.dueAt === null
                                    ? t("missingDeadline")
                                    : controlDate(task.dueAt, language)}
                                  <small>{t(task.reason)}</small>
                                </td>
                                <td>
                                  {controlDate(task.submittedAt, language)}
                                  {task.collectionAt !== null && (
                                    <small>
                                      {t("collection")}:{" "}
                                      {controlDate(task.collectionAt, language)}
                                    </small>
                                  )}
                                </td>
                                <td>
                                  {task.ownerName || t("noOwner")}
                                  <small>{t(controlNextStep(task))}</small>
                                </td>
                                <td>
                                  <div className="rc-actions">
                                    <Button
                                      size="sm"
                                      variant="outline"
                                      onClick={() => setSelectedTask(task)}
                                    >
                                      {t("details")}
                                    </Button>
                                    {task.kind === "custom" &&
                                      task.sourceId && (
                                        <Button
                                          size="sm"
                                          variant="outline"
                                          onClick={() =>
                                            setEventEditor({
                                              id: task.sourceId!,
                                              projectId: task.projectId,
                                            })
                                          }
                                        >
                                          {t("edit")}
                                        </Button>
                                      )}
                                  </div>
                                </td>
                              </tr>
                            ))}
                        </tbody>
                      </table>
                    </div>
                    <div className="rc-pagination">
                      <Button
                        size="sm"
                        variant="ghost"
                        aria-label={t("previous")}
                        disabled={taskPage === 0}
                        onClick={() => setTaskPage(page => page - 1)}
                      >
                        ‹
                      </Button>
                      <span>
                        {taskPage + 1} / {Math.ceil(listTasks.length / 30)}
                      </span>
                      <Button
                        size="sm"
                        variant="ghost"
                        aria-label={t("next")}
                        disabled={(taskPage + 1) * 30 >= listTasks.length}
                        onClick={() => setTaskPage(page => page + 1)}
                      >
                        ›
                      </Button>
                    </div>
                  </>
                )}
              </section>
            )}
            {view === "metrics" && (
              <section className="rc-panel">
                <div className="rc-section-heading">
                  <div>
                    <h2>{t("metrics")}</h2>
                    <p>{t("metricsHint")}</p>
                  </div>
                </div>
                {!metrics.length ? (
                  <p className="rc-empty">{t("noMetrics")}</p>
                ) : (
                  <>
                    <div className="rc-table-scroll">
                      <table className="rc-table">
                        <thead>
                          <tr>
                            <th>
                              {t("project")} / {t("company")}
                            </th>
                            <th>{t("week")}</th>
                            <th>{t("metric")}</th>
                            <th>{t("value")}</th>
                            <th>{t("submitted")}</th>
                          </tr>
                        </thead>
                        <tbody>
                          {metrics
                            .slice(metricPage * 40, (metricPage + 1) * 40)
                            .map(metric => (
                              <tr
                                key={`${metric.submissionId}:${metric.metricId}`}
                              >
                                <td>
                                  {metric.projectCode} · {metric.companyName}
                                </td>
                                <td>{metric.weekKey}</td>
                                <td>
                                  {language === "en"
                                    ? metric.nameEn || metric.name
                                    : metric.name}
                                </td>
                                <td className="rc-metric-value">
                                  {metric.value || "—"}{" "}
                                  <small>{metric.unit}</small>
                                </td>
                                <td>
                                  {controlDate(metric.recordedAt, language)}
                                </td>
                              </tr>
                            ))}
                        </tbody>
                      </table>
                    </div>
                    <div className="rc-pagination">
                      <Button
                        size="sm"
                        variant="ghost"
                        disabled={metricPage === 0}
                        onClick={() => setMetricPage(page => page - 1)}
                      >
                        ‹
                      </Button>
                      <span>
                        {metricPage + 1} / {Math.ceil(metrics.length / 40)}
                      </span>
                      <Button
                        size="sm"
                        variant="ghost"
                        disabled={(metricPage + 1) * 40 >= metrics.length}
                        onClick={() => setMetricPage(page => page + 1)}
                      >
                        ›
                      </Button>
                    </div>
                  </>
                )}
              </section>
            )}
            <details className="rc-method">
              <summary>{t("methodology")}</summary>
              <strong>{t("defaultsHint")}</strong>
              <p>{t("activation")}</p>
              <p>{t("historical")}</p>
            </details>
            {selectedTask && (
              <Dialog
                open
                onOpenChange={open => !open && setSelectedTask(null)}
              >
                <DialogContent className="rc-dialog">
                  <DialogHeader>
                    <DialogTitle>{label(selectedTask)}</DialogTitle>
                    <DialogDescription>
                      {selectedTask.projectCode} ·{" "}
                      {selectedTask.companyName || t("noCompany")} ·{" "}
                      {controlKindText(language, selectedTask.kind)}
                    </DialogDescription>
                  </DialogHeader>
                  <div className="rc-task-details">
                    <div>
                      <span>{t("period")}</span>
                      <strong>{selectedTask.period}</strong>
                    </div>
                    <div>
                      <span>{t("status")}</span>
                      <Status task={selectedTask} language={language} />
                    </div>
                    <div>
                      <span>{t("deadline")}</span>
                      <strong>
                        {selectedTask.dueAt === null
                          ? t("missingDeadline")
                          : controlDate(selectedTask.dueAt, language)}
                      </strong>
                      <small>{t(selectedTask.reason)}</small>
                    </div>
                    <div>
                      <span>{t("owner")}</span>
                      <strong>{selectedTask.ownerName || t("noOwner")}</strong>
                    </div>
                    <div>
                      <span>{t("detail")}</span>
                      <strong>
                        {selectedTask.deliveredCount} /{" "}
                        {selectedTask.expectedCount}
                      </strong>
                    </div>
                    <div>
                      <span>{t("submitted")}</span>
                      <strong>
                        {controlDate(selectedTask.submittedAt, language)}
                      </strong>
                    </div>
                  </div>
                  <p className="rc-form-note">{t("taskConfigHint")}</p>
                  <div className="rc-form-actions">
                    <Button
                      variant="outline"
                      onClick={() => {
                        if (
                          selectedTask.kind === "custom" &&
                          selectedTask.sourceId &&
                          !selectedTask.id.startsWith("requirement:")
                        ) {
                          setEventEditor({
                            id: selectedTask.sourceId,
                            projectId: selectedTask.projectId,
                          });
                          setSelectedTask(null);
                        } else configureTask(selectedTask);
                      }}
                    >
                      {t("configureTask")}
                    </Button>
                    <Button onClick={() => openSource(selectedTask)}>
                      <ArrowUpRight size={16} />
                      {t("source")}
                    </Button>
                  </div>
                </DialogContent>
              </Dialog>
            )}
            {ruleEditor && (
              <RequirementEditor
                workspace={data}
                initial={ruleEditor === "new" ? null : ruleEditor}
                prefill={ruleEditor === "new" ? rulePrefill : undefined}
                projectId={projectId}
                onClose={() => setRuleEditor(null)}
                onSaved={() => query.refetch()}
              />
            )}
            {eventEditor && (
              <EventEditor
                workspace={data}
                initial={eventEditor === "new" ? null : eventEditor}
                projectId={projectId}
                onClose={() => setEventEditor(null)}
                onSaved={() => query.refetch()}
              />
            )}
          </>
        )}
      </div>
    </AppLayout>
  );
}
