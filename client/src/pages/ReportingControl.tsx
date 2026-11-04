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
  controlKindText,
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
  const { language } = useLanguage();
  const t = (key: ControlTextKey) => controlText(language, key);
  const { activeProject, isAllProjects, setActiveProjectId } = useProject();
  const [, setLocation] = useLocation();
  const now = useMemo(() => new Date(), []);
  const [month, setMonth] = useState(() => now.toISOString().slice(0, 7));
  const [asOfDate, setAsOfDate] = useState(() =>
    now.toISOString().slice(0, 10)
  );
  const [kind, setKind] = useState<ReportingKind | "all">("all"),
    [status, setStatus] = useState<ReportingStatus | "all">("all"),
    [company, setCompany] = useState("all");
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
  const [defaults, setDefaults] = useState(CONTROL_DEFAULTS);
  useEffect(() => {
    if (query.data) setDefaults(query.data.defaults);
  }, [query.data?.defaults]);
  useEffect(() => {
    setCursor(undefined);
    setCompany("all");
  }, [projectId]);
  useEffect(() => {
    setTaskPage(0);
    setMetricPage(0);
  }, [
    kind,
    status,
    company,
    month,
    asOfDate,
    cursor,
    projectId,
    includeFuture,
    quickFilter,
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
      query.data?.tasks.filter(
        task =>
          (kind === "all" || task.kind === kind) &&
          (status === "all" || task.status === status) &&
          (company === "all" || task.companyId === Number(company)) &&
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
    [query.data, kind, status, company, quickFilter]
  );
  const listTasks = useMemo(
    () =>
      tasks
        .filter(task => includeFuture || task.status !== "upcoming")
        .sort((a, b) => {
          const priority: Record<ReportingStatus, number> = {
            late: 0,
            missing: 1,
            draft: 2,
            pending_review: 3,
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
  const metrics =
    query.data?.metrics.filter(
      metric =>
        (company === "all" || metric.companyId === Number(company)) &&
        (kind === "all" || kind === "weekly_kpi") &&
        (status === "all" || status === "delivered")
    ) ?? [];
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
    setKind("all");
    setStatus("all");
    setCompany("all");
    setQuickFilter("none");
    setIncludeFuture(false);
  }
  function summaryFilter(
    filter: typeof quickFilter,
    nextStatus: typeof status = "all",
    nextKind: typeof kind = "all"
  ) {
    clearFilters();
    setQuickFilter(filter);
    setStatus(nextStatus);
    setKind(nextKind);
    setView("tasks");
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
                setStatus(event.target.value as typeof status);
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
              {companies.map(company => (
                <option key={company.id} value={company.id}>
                  {company.name}
                </option>
              ))}
            </select>
          </Field>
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
              setQuickFilter(quickFilter === "action" ? "none" : "action");
              setStatus("all");
              setIncludeFuture(false);
            }}
          >
            <AlertTriangle size={16} />
            {t("needsAction")}
          </Button>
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
            onClick={() => query.refetch()}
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
                label={t("expected")}
                value={number(data.summary.expected)}
                detail={`${t("planned")}: ${number(data.summary.upcoming)}`}
                icon={ClipboardList}
                tone="brand"
                onClick={() => summaryFilter("none")}
              />
              <StandMetricCard
                label={t("delivered")}
                value={`${number(data.summary.delivered)} / ${number(data.summary.expected)}`}
                detail={`${t("approved")}: ${number(data.summary.approved)}`}
                icon={CheckCheck}
                tone="success"
                onClick={() => summaryFilter("delivered")}
              />
              <StandMetricCard
                label={t("late")}
                value={number(data.summary.late)}
                detail={`${t("missing")}: ${data.summary.missing}`}
                icon={AlertTriangle}
                tone={data.summary.late ? "danger" : "neutral"}
                onClick={() => summaryFilter("none", "late")}
              />
              <StandMetricCard
                label={t("review")}
                value={number(data.summary.pendingReview)}
                detail={`${t("draft")}: ${number(data.summary.draft)}`}
                icon={FileCheck2}
                tone="warning"
                onClick={() => summaryFilter("none", "pending_review")}
              />
              <StandMetricCard
                label={t("waste")}
                value={number(data.summary.wasteCount)}
                detail={`${number(data.summary.wasteTonnes, 3)} ${t("tonnes")}${data.summary.invalidWasteQuantities ? ` · ${data.summary.invalidWasteQuantities} ${t("invalidQuantity")}` : ""}`}
                icon={Recycle}
                tone="info"
                onClick={() => summaryFilter("none", "all", "waste")}
              />
            </div>
            <div className="rc-shortcuts" aria-label={t("shortcuts")}>
              {(
                [
                  ["weekly_gc", "shortcutGc", ClipboardList],
                  ["weekly_kpi", "shortcutKpi", Activity],
                  ["monthly_inspection", "shortcutInspection", FileCheck2],
                  ["waste", "shortcutWaste", Recycle],
                ] as const
              ).map(([value, key, Icon]) => {
                const scoped = data.tasks.filter(
                  task =>
                    task.kind === value &&
                    (company === "all" || task.companyId === Number(company)) &&
                    (includeFuture || task.status !== "upcoming")
                );
                return (
                  <button
                    type="button"
                    key={value}
                    className="rc-shortcut"
                    aria-pressed={kind === value}
                    onClick={() => {
                      setKind(kind === value ? "all" : value);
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
              <section className="rc-panel">
                <div className="rc-section-heading">
                  <div>
                    <h2>
                      {t("tasks")}{" "}
                      <span className="rc-count">{listTasks.length}</span>
                    </h2>
                    {quickFilter === "action" && <p>{t("actionHint")}</p>}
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
                                <td>{task.ownerName || t("noOwner")}</td>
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
