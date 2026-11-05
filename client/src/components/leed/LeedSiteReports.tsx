import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type ReactNode,
} from "react";
import {
  AlertTriangle,
  ArrowLeft,
  CalendarClock,
  Check,
  ChevronDown,
  Download,
  Eye,
  FileText,
  ImagePlus,
  LoaderCircle,
  LockKeyhole,
  Plus,
  Save,
  Search,
  Trash2,
  Upload,
} from "lucide-react";
import { useLanguage } from "@/contexts/LanguageContext";
import { useProject } from "@/contexts/ProjectContext";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { trpc } from "@/lib/trpc";
import { toast } from "sonner";
import type {
  SiteReportCadence,
  SiteReportContent,
  SiteReportItemStatus,
  SiteReportPhoto,
  SiteReportType,
} from "@shared/leed-site-reports";
import {
  getSiteReportTemplate,
  SITE_REPORT_MODEL_FIELDS,
  siteReportSignoffKey,
} from "@shared/leed-site-reports-templates";
import { LeedSiteReportDashboard } from "./LeedSiteReportDashboard";
import "./leed-site-reports.css";

import type { inferRouterOutputs } from "@trpc/server";
import type { AppRouter } from "../../../../server/routers";
type RouterOutputs = inferRouterOutputs<AppRouter>;
type Tx = (pt: string, en: string) => string;
type ReportList = RouterOutputs["leedSiteReports"]["list"];
type ReportDetail = RouterOutputs["leedSiteReports"]["get"];
type Candidate = RouterOutputs["leedSiteReports"]["candidates"][number];
type PhotoDraft = { caption: string; location: string; date: string };
const DAY = 86_400_000;
const emptyPhoto: PhotoDraft = { caption: "", location: "", date: "" };

/** Calendar periods use UTC inclusive endpoints, matching the server contract. */
export function siteReportPeriod(cadence: SiteReportCadence, date: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return null;
  const parsed = new Date(`${date}T00:00:00Z`);
  if (
    !Number.isFinite(parsed.getTime()) ||
    parsed.toISOString().slice(0, 10) !== date
  )
    return null;
  const periodStart =
    cadence === "monthly"
      ? Date.UTC(parsed.getUTCFullYear(), parsed.getUTCMonth(), 1)
      : parsed.getTime();
  const periodEnd =
    cadence === "monthly"
      ? Date.UTC(parsed.getUTCFullYear(), parsed.getUTCMonth() + 1, 1) - 1
      : periodStart + 14 * DAY - 1;
  if (periodStart < Date.UTC(2000, 0, 1) || periodEnd >= Date.UTC(2101, 0, 1))
    return null;
  return { periodStart, periodEnd };
}
function dateInput(ms: number | null | undefined) {
  return ms != null && Number.isFinite(ms)
    ? new Date(ms).toISOString().slice(0, 10)
    : "";
}
function captureTimestamp(date: string) {
  return date
    ? (siteReportPeriod("fortnightly", date)?.periodStart ?? null)
    : null;
}
function photoDraft(
  photo: Pick<SiteReportPhoto, "caption" | "location" | "takenAt">
): PhotoDraft {
  return {
    caption: photo.caption || "",
    location: photo.location || "",
    date: dateInput(photo.takenAt),
  };
}
function samePhoto(a: PhotoDraft, b: PhotoDraft) {
  return (
    a.caption === b.caption && a.location === b.location && a.date === b.date
  );
}
function errorMessage(error: unknown, tx: Tx) {
  return error instanceof Error
    ? error.message
    : tx(
        "Não foi possível concluir a operação.",
        "The operation could not be completed."
      );
}
function sourceStatus(status: string, tx: Tx) {
  const known: Record<string, string> = {
    submitted: tx("Submetida", "Submitted"),
    under_review: tx("Em revisão", "Under review"),
    approved: tx("Aprovada", "Approved"),
    draft: tx("Rascunho", "Draft"),
    rejected: tx("Rejeitada", "Rejected"),
  };
  return known[status] || status;
}
function itemStatus(status: SiteReportItemStatus, tx: Tx) {
  return {
    pending: tx("Por avaliar", "Not assessed"),
    C: tx("C · Correto", "C · Correct"),
    I: tx("I · Incorreto", "I · Incorrect"),
    NA: tx("NA · Não aplicável", "NA · Not applicable"),
  }[status];
}
function Field({
  label,
  children,
  hint,
}: {
  label: string;
  children: ReactNode;
  hint?: string;
}) {
  return (
    <label className="lsr-field">
      <span>{label}</span>
      {children}
      {hint && <small>{hint}</small>}
    </label>
  );
}
function SelectField({
  label,
  value,
  onChange,
  children,
  disabled,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  children: ReactNode;
  disabled?: boolean;
}) {
  return (
    <Field label={label}>
      <select
        className="lsr-select"
        value={value}
        onChange={e => onChange(e.target.value)}
        disabled={disabled}
      >
        {children}
      </select>
    </Field>
  );
}
function CadenceOptions({ tx }: { tx: Tx }) {
  return (
    <>
      <option value="fortnightly">
        {tx("Quinzenal · 14 dias", "Fortnightly · 14 days")}
      </option>
      <option value="monthly">
        {tx("Mensal · mês civil", "Monthly · calendar month")}
      </option>
    </>
  );
}
function TypeOptions({ tx }: { tx: Tx }) {
  return (
    <>
      <option value="esq">
        {tx(
          "ESQ / ESC · Poluição da construção",
          "ESQ / ESC · Construction pollution"
        )}
      </option>
      <option value="iaq">
        {tx("IAQ · Qualidade do ar interior", "IAQ · Indoor air quality")}
      </option>
    </>
  );
}
function modelLabel(key: string, tx: Tx): string {
  const labels: Record<string, [string, string]> = {
    "GC — company name": ["EE — nome da empresa", "GC — company name"],
    "GC — contract / package": ["Contrato / pacote", "Contract / package"],
    "Report no.": ["N.º do relatório (referência)", "Report no. (reference)"],
    "Date of issue": ["Data de emissão", "Date of issue"],
    "Prepared by (name / signature)": [
      "Preparado por (nome)",
      "Prepared by (name)",
    ],
    "Submitted to": ["Destinatário", "Recipient"],
    Project: ["Projeto", "Project"],
    "LEED project ID": ["ID do projeto LEED", "LEED project ID"],
    Address: ["Morada", "Address"],
    "LEED rating system / version": [
      "Sistema / versão LEED",
      "LEED rating system / version",
    ],
    "ESC Plan rev. inspected": [
      "Revisão do plano ESC inspecionada",
      "ESC plan revision inspected",
    ],
    "IAQ Plan rev. inspected": [
      "Revisão do plano IAQ inspecionada",
      "IAQ plan revision inspected",
    ],
    "Construction phase": ["Fase de construção", "Construction phase"],
    "NC no.": ["N.º NC", "NC no."],
    "Date identified": ["Data identificada", "Date identified"],
    "BMP no.": ["N.º BMP", "BMP no."],
    "Item no.": ["N.º do item", "Item no."],
    "Non-compliance found": ["Não conformidade", "Non-compliance found"],
    "Corrective action": ["Ação corretiva", "Corrective action"],
    Owner: ["Responsável", "Owner"],
    Deadline: ["Prazo", "Deadline"],
    "Date closed": ["Data de fecho", "Date closed"],
    "Photo ref.": ["Referência da foto", "Photo ref."],
    "Month raised": ["Mês de abertura", "Month raised"],
    "Action implemented": ["Ação implementada", "Action implemented"],
    "Verified by": ["Verificado por", "Verified by"],
    "Effective?": ["Eficaz?", "Effective?"],
    "LER code": ["Código LER", "LER code"],
    "Waste stream": ["Fluxo de resíduos", "Waste stream"],
    "Quantity (t)": ["Quantidade (t)", "Quantity (t)"],
    "Licensed operator / destination": [
      "Operador licenciado / destino",
      "Licensed operator / destination",
    ],
    "R / D operation code": [
      "Código da operação R / D",
      "R / D operation code",
    ],
    "Diverted from landfill?": [
      "Desviado de aterro?",
      "Diverted from landfill?",
    ],
    "e-GAR ref.": ["Referência e-GAR", "e-GAR ref."],
    "AHU / unit ref.": ["Referência UTA / unidade", "AHU / unit ref."],
    "Filter MERV rating": [
      "Classificação MERV do filtro",
      "Filter MERV rating",
    ],
    "In use? (Y/N)": ["Em uso? (S/N)", "In use? (Y/N)"],
    "Zone served / location": [
      "Zona servida / localização",
      "Zone served / location",
    ],
    "Openings sealed? (Y/N)": [
      "Aberturas seladas? (S/N)",
      "Openings sealed? (Y/N)",
    ],
    "Date installed / replaced": [
      "Data de instalação / substituição",
      "Date installed / replaced",
    ],
  };
  return labels[key] ? tx(...labels[key]) : key;
}
function sectionLabels(type: SiteReportType, tx: Tx) {
  return [
    tx("Identificação", "Identification"),
    type === "esq"
      ? tx("Terreno e estabilização", "Site & stabilization")
      : tx("Edifício e condições IAQ", "Building & IAQ conditions"),
    tx("Checklist de medidas", "Measures checklist"),
    tx("NC e ações necessárias", "NCs & required actions"),
    tx("Ações fechadas", "Closed actions"),
    tx("Registo fotográfico", "Photographic record"),
    type === "esq"
      ? tx("Resíduos e valorização", "Waste & diversion")
      : tx("UTAs e filtros", "AHUs & filters"),
    tx("Anexos e planos", "Attachments & plans"),
    tx("Identificação dos signatários", "Sign-off details"),
  ];
}

export type LeedSiteReportsProps = {
  projectId: number;
  onDirtyChange?: (dirty: boolean) => void;
};
/** No certification/scorecard dependency. Authorization is supplied by the backend. */
export function LeedSiteReports({
  projectId,
  onDirtyChange,
}: LeedSiteReportsProps) {
  const { language } = useLanguage();
  const tx: Tx = (pt, en) => (language === "en" ? en : pt);
  const { setActiveProjectId } = useProject();
  const root = useRef<HTMLElement>(null);
  const dirty = useRef(false);
  const busy = useRef(false);
  const [workspaceProjectId, setWorkspaceProjectId] = useState(projectId);
  const [companyId, setCompanyId] = useState<string>("all");
  const [typeFilter, setTypeFilter] = useState("all");
  const [search, setSearch] = useState("");
  const [selected, setSelected] = useState<number | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [scheduleOpen, setScheduleOpen] = useState(false);
  const [showControlRoom, setShowControlRoom] = useState(true);
  const [editorSection, setEditorSection] = useState(0);
  const [scheduleTarget, setScheduleTarget] = useState<{ companyId?: number; type: SiteReportType }>({ type: "esq" });
  const queryInput = useMemo(
    () => ({
      projectId: workspaceProjectId,
      companyId: companyId === "all" ? undefined : Number(companyId),
    }),
    [workspaceProjectId, companyId]
  );
  const listQuery = trpc.leedSiteReports.list.useQuery(queryInput, {
    enabled: workspaceProjectId > 0,
    refetchOnWindowFocus: false,
  });
  const list = listQuery.data;
  const changeDirty = useCallback(
    (value: boolean) => {
      dirty.current = value;
      onDirtyChange?.(value);
    },
    [onDirtyChange]
  );
  const confirmLeave = useCallback(() => {
    if (busy.current) {
      toast.info(
        language === "en"
          ? "Wait for the current operation to finish."
          : "Aguarde o fim da operação em curso."
      );
      return false;
    }
    return (
      !dirty.current ||
      window.confirm(
        language === "en"
          ? "There are unsaved changes. Discard them and leave?"
          : "Há alterações por guardar. Descartar e sair?"
      )
    );
  }, [language]);
  const navigate = (action: () => void) => {
    if (confirmLeave()) {
      changeDirty(false);
      action();
    }
  };
  useEffect(() => {
    if (projectId === workspaceProjectId) return;
    if (!confirmLeave()) {
      setActiveProjectId(workspaceProjectId);
      return;
    }
    changeDirty(false);
    setSelected(null);
    setCompanyId("all");
    setCreateOpen(false);
    setScheduleOpen(false);
    setShowControlRoom(true);
    setEditorSection(0);
    setScheduleTarget({ type: "esq" });
    setWorkspaceProjectId(projectId);
  }, [
    projectId,
    workspaceProjectId,
    confirmLeave,
    setActiveProjectId,
    changeDirty,
  ]);
  useEffect(() => {
    const unload = (e: BeforeUnloadEvent) => {
      if (dirty.current || busy.current) {
        e.preventDefault();
        e.returnValue = "";
      }
    };
    // Intercept parent navigation before it can unmount this tab. Project changes
    // are also checked above, with the old workspace retained on cancellation.
    const navigation = (e: Event) => {
      if (!dirty.current && !busy.current) return;
      const target = e.target instanceof Element ? e.target : null;
      if (!target || root.current?.contains(target)) return;
      const control = target.closest(
        'a[href], [role="tab"], [data-sidebar="menu-button"], .stand-sidebar-project [role="combobox"]'
      );
      if (
        !control ||
        (control instanceof HTMLAnchorElement &&
          (control.target === "_blank" ||
            control.getAttribute("href")?.startsWith("#") ||
            (control.hasAttribute("download") &&
              control.href.startsWith(`blob:${window.location.origin}/`))))
      )
        return;
      if (!confirmLeave()) {
        e.preventDefault();
        e.stopPropagation();
        e.stopImmediatePropagation();
      } else changeDirty(false);
    };
    window.addEventListener("beforeunload", unload);
    document.addEventListener("click", navigation, true);
    document.addEventListener("pointerdown", navigation, true);
    const keyboardNavigation = (e: KeyboardEvent) => {
      if (
        ["Enter", " ", "ArrowLeft", "ArrowRight", "Home", "End"].includes(e.key)
      )
        navigation(e);
    };
    document.addEventListener("keydown", keyboardNavigation, true);
    return () => {
      window.removeEventListener("beforeunload", unload);
      document.removeEventListener("click", navigation, true);
      document.removeEventListener("pointerdown", navigation, true);
      document.removeEventListener("keydown", keyboardNavigation, true);
      onDirtyChange?.(false);
    };
  }, [confirmLeave, changeDirty, onDirtyChange]);
  const companies = list?.companies || [];
  const filtered = (list?.reports || []).filter(
    report =>
      (typeFilter === "all" || report.type === typeFilter) &&
      `${report.reportNumber} ${companies.find(c => c.id === report.companyId)?.name || ""} ${dateInput(report.periodStart)} ${report.type}`
        .toLowerCase()
        .includes(search.toLowerCase())
  );
  const drafts = list?.reports.filter(r => r.status === "draft").length || 0;
  return (
    <section
      ref={root}
      className="leed-site-reports"
      aria-label={tx("Relatórios de obra LEED", "LEED site reports")}
    >
      <header className="lsr-header">
        <div className="lsr-heading">
          <span className="lsr-icon">
            <FileText size={22} aria-hidden="true" />
          </span>
          <div>
            <p className="lsr-eyebrow">
              {tx("LEED · CONTROLO DE OBRA", "LEED · SITE CONTROL")}
            </p>
            <h2>{tx("Relatórios de obra", "Site reports")}</h2>
            <p>
              {tx(
                "ESQ / ESC e IAQ · evidência da própria Entidade Executante",
                "ESQ / ESC and IAQ · evidence from the report's own contractor"
              )}
            </p>
          </div>
        </div>
        <div className="lsr-actions">
          <Button
            variant="outline"
            size="sm"
            onClick={() =>
              navigate(() => {
                setSelected(null);
                setShowControlRoom(true);
              })
            }
            disabled={!list || (list.canCreate && !companies.length)}
            aria-pressed={showControlRoom && !selected}
          >
            <CalendarClock size={15} />
            {tx("Sala de controlo", "Control room")}
          </Button>
          <Button variant="outline" size="sm" aria-pressed={!showControlRoom && !selected} onClick={() => navigate(() => { setSelected(null); setShowControlRoom(false); })}>
            <FileText size={15} />{tx("Lista de relatórios", "Report list")}
          </Button>
          <Button variant="outline" size="sm" disabled={!list || !companies.length} onClick={() => navigate(() => { setSelected(null); setScheduleTarget({ companyId: companyId === "all" ? undefined : Number(companyId), type: "esq" }); setScheduleOpen(true); })}>
            <CalendarClock size={15} />{tx("Prazos e responsáveis", "Deadlines & owners")}
          </Button>
          {list?.canCreate && (
            <Button
              size="sm"
              onClick={() =>
                navigate(() => {
                  setSelected(null);
                  setCreateOpen(true);
                })
              }
            >
              <Plus size={15} />
              {tx("Novo relatório", "New report")}
            </Button>
          )}
        </div>
      </header>
      {workspaceProjectId <= 0 ? (
        <div className="lsr-empty">
          <FileText size={30} />
          <h3>{tx("Selecione um projeto", "Select a project")}</h3>
          <p>
            {tx(
              "Os relatórios e evidências são separados por projeto e empresa EE.",
              "Reports and evidence are isolated by project and contractor company."
            )}
          </p>
        </div>
      ) : listQuery.isLoading ? (
        <div className="lsr-loading" role="status">
          <LoaderCircle className="animate-spin" size={20} />
          {tx("A carregar relatórios…", "Loading reports…")}
        </div>
      ) : listQuery.error ? (
        <div className="lsr-alert" role="alert">
          <AlertTriangle size={18} />
          <div>
            {listQuery.error.message}
            <Button
              variant="outline"
              size="sm"
              onClick={() => void listQuery.refetch()}
            >
              {tx("Tentar novamente", "Try again")}
            </Button>
          </div>
        </div>
      ) : (
        <>
          {showControlRoom && !selected && list && <LeedSiteReportDashboard
            list={list}
            tx={tx}
            language={language}
            onOpenReport={(id, section = 0) => navigate(() => { setEditorSection(section); setSelected(id); })}
            onConfigure={(targetCompany, type = "esq") => navigate(() => { setScheduleTarget({ companyId: targetCompany, type }); setScheduleOpen(true); })}
            onCreate={() => navigate(() => setCreateOpen(true))}
            onRefresh={() => { void listQuery.refetch(); }}
            refreshing={listQuery.isFetching}
          />}
          <div style={{ display: showControlRoom || selected ? "none" : undefined }}>
          <div className="lsr-summary">
            <span>
              <strong>{list?.reports.length || 0}</strong>
              {tx("relatórios", "reports")}
            </span>
            <span>
              <strong>{drafts}</strong>
              {tx("rascunhos", "drafts")}
            </span>
            <span>
              <strong>{(list?.reports.length || 0) - drafts}</strong>
              {tx("finalizados", "finalized")}
            </span>
            <p>
              <LockKeyhole size={13} />
              {list?.canCreate
                ? tx(
                    "EE própria / administrador · edição autorizada",
                    "Own contractor / administrator · authorized editing"
                  )
                : tx(
                    "Consulta · PM / RAA / Dono de Obra",
                    "Read-only · PM / RAA / Owner"
                  )}
            </p>
          </div>
          <div className="lsr-filters">
            <Field label={tx("Pesquisar relatórios", "Search reports")}>
              <div className="lsr-search">
                <Search size={15} />
                <Input
                  type="search"
                  value={search}
                  placeholder={tx("N.º, empresa, data…", "No., company, date…")}
                  onChange={e => setSearch(e.target.value)}
                />
              </div>
            </Field>
            <SelectField
              label={tx("Empresa EE", "Contractor company")}
              value={companyId}
              onChange={value =>
                navigate(() => {
                  setCompanyId(value);
                  setSelected(null);
                })
              }
            >
              <option value="all">
                {companies.length === 1
                  ? companies[0].name
                  : tx("Todas as empresas", "All companies")}
              </option>
              {companies.length > 1 &&
                companies.map(company => (
                  <option key={company.id} value={String(company.id)}>
                    {company.name}
                  </option>
                ))}
            </SelectField>
            <SelectField
              label={tx("Tipo de relatório", "Report type")}
              value={typeFilter}
              onChange={setTypeFilter}
            >
              <option value="all">{tx("Todos os tipos", "All types")}</option>
              <TypeOptions tx={tx} />
            </SelectField>
          </div>
          <div
            className="lsr-report-list"
            aria-label={tx("Lista de relatórios", "Report list")}
          >
            {filtered.length ? (
              filtered.map(report => (
                <button
                  type="button"
                  key={report.id}
                  className={`lsr-report-row ${selected === report.id ? "is-selected" : ""}`}
                  aria-pressed={selected === report.id}
                  onClick={() => {
                    if (selected !== report.id)
                      navigate(() => { setEditorSection(0); setSelected(report.id); });
                  }}
                >
                  <span className={`lsr-type ${report.type}`}>
                    {report.type === "esq" ? "ESC" : "IAQ"}
                  </span>
                  <span className="lsr-report-name">
                    <strong>
                      {tx("Relatório", "Report")} #{report.reportNumber}
                    </strong>
                    <small>
                      {companies.find(c => c.id === report.companyId)?.name}
                    </small>
                  </span>
                  <span className="lsr-period">
                    {dateInput(report.periodStart)} —{" "}
                    {dateInput(report.periodEnd)}
                    <small>
                      {report.cadence === "monthly"
                        ? tx("Mensal", "Monthly")
                        : tx("Quinzenal · 14 dias", "Fortnightly · 14 days")}
                    </small>
                  </span>
                  <span className={`lsr-badge ${report.status}`}>
                    {report.status === "draft"
                      ? tx("Rascunho", "Draft")
                      : tx("Finalizado", "Finalized")}
                  </span>
                  <Eye size={16} aria-hidden="true" />
                </button>
              ))
            ) : (
              <div className="lsr-list-empty">
                <FileText size={22} />
                <div>
                  <strong>
                    {list?.reports.length
                      ? tx(
                          "Sem resultados para estes filtros",
                          "No results for these filters"
                        )
                      : tx("Ainda não há relatórios", "No reports yet")}
                  </strong>
                  <p>
                    {list?.reports.length
                      ? tx(
                          "Ajuste a pesquisa ou o tipo.",
                          "Adjust the search or type."
                        )
                      : tx(
                          "Crie um relatório em branco ou a partir de um relatório anterior da mesma empresa e tipo.",
                          "Create a blank report or copy a previous report of the same company and type."
                        )}
                  </p>
                </div>
              </div>
            )}
          </div>
          </div>
          {selected && (
            <SiteReportEditor
              key={`${workspaceProjectId}:${selected}:${editorSection}`}
              reportId={selected}
              initialSection={editorSection}
              onDirtyChange={changeDirty}
              onBusyChange={value => {
                busy.current = value;
              }}
              onClose={() => navigate(() => setSelected(null))}
              onListRefresh={() => listQuery.refetch()}
            />
          )}
        </>
      )}
      {createOpen && list && (
        <CreateReportDialog
          projectId={workspaceProjectId}
          list={list}
          initialCompany={companyId}
          tx={tx}
          onDirtyChange={changeDirty}
          onBusyChange={value => {
            busy.current = value;
          }}
          onClose={() => navigate(() => setCreateOpen(false))}
          onCreated={id => {
            changeDirty(false);
            setCreateOpen(false);
            setSelected(id);
            void listQuery.refetch();
          }}
        />
      )}
      {scheduleOpen && list && (
        <ScheduleDialog
          projectId={workspaceProjectId}
          list={list}
          initialCompany={scheduleTarget.companyId ? String(scheduleTarget.companyId) : companyId}
          initialType={scheduleTarget.type}
          tx={tx}
          onDirtyChange={changeDirty}
          onBusyChange={value => {
            busy.current = value;
          }}
          onClose={() => navigate(() => setScheduleOpen(false))}
          onSaved={() => {
            changeDirty(false);
            setScheduleOpen(false);
            void listQuery.refetch();
          }}
        />
      )}
    </section>
  );
}

function CreateReportDialog({
  projectId,
  list,
  initialCompany,
  tx,
  onClose,
  onCreated,
  onDirtyChange,
  onBusyChange,
}: {
  projectId: number;
  list: ReportList;
  initialCompany: string;
  tx: Tx;
  onClose: () => void;
  onCreated: (id: number) => void;
  onDirtyChange: (value: boolean) => void;
  onBusyChange: (value: boolean) => void;
}) {
  const [company, setCompany] = useState(
    initialCompany !== "all"
      ? initialCompany
      : String(list.companies[0]?.id || "")
  );
  const [type, setType] = useState<SiteReportType>("esq");
  const [cadence, setCadence] = useState<SiteReportCadence>("fortnightly");
  const [date, setDate] = useState("");
  const [copyId, setCopyId] = useState("blank");
  const mutation = trpc.leedSiteReports.create.useMutation();
  const period = siteReportPeriod(cadence, date);
  const previous = list.reports.filter(
    r =>
      r.companyId === Number(company) &&
      r.type === type &&
      (!period || r.periodEnd < period.periodStart)
  );
  const edited = Boolean(
    date || copyId !== "blank" || type !== "esq" || cadence !== "fortnightly"
  );
  useEffect(() => onDirtyChange(edited), [edited, onDirtyChange]);
  useEffect(() => {
    onBusyChange(mutation.isPending);
  }, [mutation.isPending, onBusyChange]);
  async function create() {
    if (!period || !company || mutation.isPending) return;
    if (copyId !== "blank" && !previous.some(r => r.id === Number(copyId)))
      return;
    try {
      const result = await mutation.mutateAsync({
        projectId,
        companyId: list.canManage ? Number(company) : undefined,
        type,
        cadence,
        ...period,
        copyFromId: copyId === "blank" ? undefined : Number(copyId),
      });
      toast.success(tx("Relatório criado em rascunho", "Draft report created"));
      onCreated(result.id);
    } catch (error) {
      toast.error(errorMessage(error, tx));
    }
  }
  return (
    <Dialog
      open
      onOpenChange={open => {
        if (!open && !mutation.isPending) onClose();
      }}
    >
      <DialogContent className="lsr-dialog">
        <DialogHeader>
          <DialogTitle>
            {tx("Novo relatório de obra", "New site report")}
          </DialogTitle>
          <DialogDescription>
            {tx(
              "Defina empresa, tipo e período. Nenhuma avaliação ou fotografia é confirmada automaticamente.",
              "Set company, type and period. No assessment or photo is automatically confirmed."
            )}
          </DialogDescription>
        </DialogHeader>
        <fieldset className="lsr-form-grid" disabled={mutation.isPending}>
          <SelectField
            label={tx("Tipo", "Type")}
            value={type}
            onChange={value => {
              setType(value as SiteReportType);
              setCopyId("blank");
            }}
          >
            <TypeOptions tx={tx} />
          </SelectField>
          <SelectField
            label={tx("Empresa EE", "Contractor company")}
            value={company}
            disabled={!list.canManage}
            onChange={value => {
              setCompany(value);
              setCopyId("blank");
            }}
          >
            {list.companies.map(c => (
              <option key={c.id} value={String(c.id)}>
                {c.name}
              </option>
            ))}
          </SelectField>
          <SelectField
            label={tx("Periodicidade", "Cadence")}
            value={cadence}
            onChange={value => {
              setCadence(value as SiteReportCadence);
              setCopyId("blank");
            }}
          >
            <CadenceOptions tx={tx} />
          </SelectField>
          <Field
            label={
              cadence === "monthly"
                ? tx(
                    "Mês do relatório (qualquer dia)",
                    "Report month (any day)"
                  )
                : tx("Data de início", "Start date")
            }
          >
            <Input
              type="date"
              min="2000-01-01"
              max="2100-12-31"
              value={date}
              onChange={e => {
                setDate(e.target.value);
                setCopyId("blank");
              }}
            />
          </Field>
          <Field label={tx("Início automático", "Automatic start")}>
            <Input
              type="date"
              readOnly
              value={dateInput(period?.periodStart)}
            />
          </Field>
          <Field
            label={tx("Fim automático (incluído)", "Automatic end (inclusive)")}
          >
            <Input type="date" readOnly value={dateInput(period?.periodEnd)} />
          </Field>
          <div className="lsr-wide">
            <SelectField
              label={tx("Conteúdo inicial", "Initial content")}
              value={copyId}
              onChange={setCopyId}
            >
              <option value="blank">
                {tx("Modelo em branco", "Blank template")}
              </option>
              {previous.map(r => (
                <option key={r.id} value={String(r.id)}>
                  {tx("Copiar anterior", "Copy previous")} #{r.reportNumber} ·{" "}
                  {dateInput(r.periodStart)} — {dateInput(r.periodEnd)}
                </option>
              ))}
            </SelectField>
          </div>
        </fieldset>
        <p className="lsr-note">
          {cadence === "monthly"
            ? tx(
                "Período: primeiro ao último dia do mês civil, em UTC.",
                "Period: first to last day of the calendar month, in UTC."
              )
            : tx(
                "Período: 14 dias consecutivos, incluindo início e fim, em UTC.",
                "Period: 14 consecutive days, including start and end, in UTC."
              )}{" "}
          {copyId !== "blank" &&
            tx(
              "A cópia preserva conteúdo para revisão, mas reinicia avaliações, signatários e ações fechadas. Não copia fotos.",
              "Copy preserves content for review, but resets assessments, sign-off and closed actions. Photos are not copied."
            )}
        </p>
        <div className="lsr-actions lsr-right">
          <Button
            variant="outline"
            onClick={onClose}
            disabled={mutation.isPending}
          >
            {tx("Cancelar", "Cancel")}
          </Button>
          <Button
            onClick={() => void create()}
            disabled={!period || !company || mutation.isPending}
          >
            {mutation.isPending ? (
              <LoaderCircle size={16} className="animate-spin" />
            ) : (
              <Plus size={16} />
            )}
            {tx("Criar rascunho", "Create draft")}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function ScheduleDialog({
  projectId,
  list,
  initialCompany,
  initialType,
  tx,
  onClose,
  onSaved,
  onDirtyChange,
  onBusyChange,
}: {
  projectId: number;
  list: ReportList;
  initialCompany: string;
  initialType: SiteReportType;
  tx: Tx;
  onClose: () => void;
  onSaved: () => void;
  onDirtyChange: (value: boolean) => void;
  onBusyChange: (value: boolean) => void;
}) {
  const [company, setCompany] = useState(
    initialCompany !== "all"
      ? initialCompany
      : String(list.companies[0]?.id || "")
  );
  const [type, setType] = useState<SiteReportType>(initialType);
  const settings = list.settings?.find(
    s => s.companyId === Number(company) && s.type === type
  );
  const [cadence, setCadence] = useState<SiteReportCadence>(
    settings?.cadence || "fortnightly"
  );
  const [due, setDue] = useState(dateInput(settings?.nextDueAt));
  const [responsible, setResponsible] = useState(
    settings?.responsibleId ? String(settings.responsibleId) : "none"
  );
  const baseline = useRef(JSON.stringify({ cadence, due, responsible }));
  const mutation = trpc.leedSiteReports.configureSchedule.useMutation();
  const edited =
    JSON.stringify({ cadence, due, responsible }) !== baseline.current;
  const readOnly = !list.canCreate;
  useEffect(() => onDirtyChange(edited), [edited, onDirtyChange]);
  useEffect(() => {
    onBusyChange(mutation.isPending);
  }, [mutation.isPending, onBusyChange]);
  const changeScope = (newCompany: string, newType: SiteReportType) => {
    if (
      edited &&
      !window.confirm(
        tx("Descartar alterações ao prazo?", "Discard deadline changes?")
      )
    )
      return;
    const setting = list.settings?.find(
      s => s.companyId === Number(newCompany) && s.type === newType
    );
    const next = {
      cadence: setting?.cadence || ("fortnightly" as SiteReportCadence),
      due: dateInput(setting?.nextDueAt),
      responsible: setting?.responsibleId
        ? String(setting.responsibleId)
        : "none",
    };
    baseline.current = JSON.stringify(next);
    setCompany(newCompany);
    setType(newType);
    setCadence(next.cadence);
    setDue(next.due);
    setResponsible(next.responsible);
  };
  const candidates =
    list.responsibles?.filter(
      r => r.role === "admin" || r.companyId === Number(company)
    ) || [];
  const save = async () => {
    if (
      readOnly ||
      !company ||
      mutation.isPending ||
      (due && captureTimestamp(due) == null)
    )
      return;
    try {
      await mutation.mutateAsync({
        projectId,
        companyId: list.canManage ? Number(company) : undefined,
        type,
        cadence,
        nextDueAt: due ? captureTimestamp(due)! + DAY - 1 : null,
        responsibleId: responsible === "none" ? null : Number(responsible),
      });
      toast.success(tx("Prazo manual guardado", "Manual deadline saved"));
      onSaved();
    } catch (error) {
      toast.error(errorMessage(error, tx));
    }
  };
  return (
    <Dialog
      open
      onOpenChange={open => {
        if (!open && !mutation.isPending) onClose();
      }}
    >
      <DialogContent className="lsr-dialog">
        <DialogHeader>
          <DialogTitle>{tx("Prazos e responsáveis", "Deadlines & owners")}</DialogTitle>
          <DialogDescription>
            {tx(
              "Prazo e responsável definidos manualmente por empresa e tipo. Sem criação automática de relatórios, lembretes ou envios.",
              "Manually set deadline and owner by company and type. No automatic report creation, reminders or submissions."
            )}
          </DialogDescription>
        </DialogHeader>
        <div className="lsr-form-grid">
          <SelectField
            label={tx("Empresa EE", "Contractor company")}
            value={company}
            onChange={value => changeScope(value, type)}
            disabled={mutation.isPending || (!list.canManage && list.canCreate)}
          >
            {list.companies.map(c => (
              <option key={c.id} value={String(c.id)}>
                {c.name}
              </option>
            ))}
          </SelectField>
          <SelectField
            label={tx("Tipo", "Type")}
            value={type}
            onChange={value => changeScope(company, value as SiteReportType)}
            disabled={mutation.isPending}
          >
            <TypeOptions tx={tx} />
          </SelectField>
        </div>
        <fieldset
          className="lsr-form-grid"
          disabled={readOnly || mutation.isPending}
        >
          <SelectField
            label={tx("Periodicidade", "Cadence")}
            value={cadence}
            onChange={value => setCadence(value as SiteReportCadence)}
          >
            <CadenceOptions tx={tx} />
          </SelectField>
          <Field
            label={tx("Próximo prazo manual", "Next manual deadline")}
            hint={tx(
              "Vazio = sem prazo. Fim do dia UTC.",
              "Empty = no deadline. End of UTC day."
            )}
          >
            <Input
              type="date"
              min="2000-01-01"
              max="2100-12-31"
              value={due}
              onChange={e => setDue(e.target.value)}
            />
          </Field>
          <div className="lsr-wide">
            <SelectField
              label={tx("Responsável", "Responsible person")}
              value={responsible}
              onChange={setResponsible}
            >
              <option value="none">
                {tx("Sem responsável", "No owner assigned")}
              </option>
              {candidates.map(r => (
                <option key={r.id} value={String(r.id)}>
                  {r.fullName ||
                    r.name ||
                    tx(`Utilizador #${r.id}`, `User #${r.id}`)}
                </option>
              ))}
              {readOnly && settings?.responsibleId && (
                <option value={String(settings.responsibleId)}>
                  {tx(
                    `Responsável #${settings.responsibleId}`,
                    `Owner #${settings.responsibleId}`
                  )}
                </option>
              )}
            </SelectField>
          </div>
        </fieldset>
        {!settings && (
          <p className="lsr-note">
            {tx(
              "Sem configuração guardada para esta empresa e tipo.",
              "No saved configuration for this company and type."
            )}
          </p>
        )}
        <div className="lsr-actions lsr-right">
          <Button
            variant="outline"
            onClick={onClose}
            disabled={mutation.isPending}
          >
            {tx("Fechar", "Close")}
          </Button>
          {!readOnly && (
            <Button
              onClick={() => void save()}
              disabled={!company || mutation.isPending}
            >
              {mutation.isPending ? (
                <LoaderCircle size={16} className="animate-spin" />
              ) : (
                <Save size={16} />
              )}
              {tx("Guardar prazo", "Save deadline")}
            </Button>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}

function SiteReportEditor({
  reportId,
  initialSection,
  onDirtyChange,
  onBusyChange,
  onClose,
  onListRefresh,
}: {
  reportId: number;
  initialSection: number;
  onDirtyChange: (value: boolean) => void;
  onBusyChange: (value: boolean) => void;
  onClose: () => void;
  onListRefresh: () => Promise<unknown>;
}) {
  const { language } = useLanguage();
  const tx: Tx = (pt, en) => (language === "en" ? en : pt);
  const query = trpc.leedSiteReports.get.useQuery(
    { reportId },
    { refetchOnWindowFocus: false }
  );
  if (query.isLoading)
    return (
      <div className="lsr-loading" role="status">
        <LoaderCircle size={20} className="animate-spin" />
        {tx("A carregar relatório…", "Loading report…")}
      </div>
    );
  if (query.error || !query.data)
    return (
      <div className="lsr-alert" role="alert">
        <AlertTriangle size={18} />
        <div>
          {query.error?.message ||
            tx("Relatório indisponível", "Report unavailable")}
          <Button
            variant="outline"
            size="sm"
            onClick={() => void query.refetch()}
          >
            {tx("Tentar novamente", "Try again")}
          </Button>
        </div>
      </div>
    );
  return (
    <ReportForm
      detail={query.data}
      tx={tx}
      language={language}
      initialSection={initialSection}
      onDirtyChange={onDirtyChange}
      onBusyChange={onBusyChange}
      onClose={onClose}
      refresh={async () => {
        const [fresh] = await Promise.all([query.refetch(), onListRefresh()]);
        if (!fresh.data)
          throw (
            fresh.error ||
            new Error(tx("Relatório indisponível", "Report unavailable"))
          );
        return fresh.data;
      }}
    />
  );
}

function ReportForm({
  detail,
  tx,
  language,
  initialSection,
  onDirtyChange,
  onBusyChange,
  onClose,
  refresh,
}: {
  detail: ReportDetail;
  tx: Tx;
  language: "pt" | "en";
  initialSection: number;
  onDirtyChange: (value: boolean) => void;
  onBusyChange: (value: boolean) => void;
  onClose: () => void;
  refresh: () => Promise<ReportDetail>;
}) {
  const { report } = detail;
  const template = detail.template || getSiteReportTemplate(report.type);
  const model = SITE_REPORT_MODEL_FIELDS[report.type];
  const [content, setContent] = useState<SiteReportContent>(() => {
    const initial = structuredClone(detail.content);
    if (detail.canEdit && !initial.identification["Submitted to"])
      initial.identification["Submitted to"] = "CBRE";
    return initial;
  });
  const [baseline, setBaseline] = useState(() =>
    JSON.stringify(detail.content)
  );
  const [photoEdits, setPhotoEdits] = useState<Record<number, PhotoDraft>>({});
  const [section, setSection] = useState(() => Number.isInteger(initialSection) && initialSection >= 0 && initialSection < 9 ? initialSection : 0);
  const [group, setGroup] = useState(template.groups[0]?.id || "a");
  const [previewOpen, setPreviewOpen] = useState(true);
  const [operation, setOperation] = useState<string | null>(null);
  const operationRef = useRef(false);
  const revision = useRef(report.revision);
  const [savedRevision, setSavedRevision] = useState(report.revision);
  const [finalizeOpen, setFinalizeOpen] = useState(false);
  const [photoAdd, setPhotoAdd] = useState<{
    itemNumber: number;
    source?: Candidate;
  } | null>(null);
  const [preloadFeedback, setPreloadFeedback] = useState<number | null>(null);
  const [removeId, setRemoveId] = useState<number | null>(null);
  const [lastSaved, setLastSaved] = useState<number | null>(null);
  const [hasConflict, setHasConflict] = useState(false);
  const [addingPhotoDirty, setAddingPhotoDirty] = useState(false);
  const photos = detail.photos;
  const changedPhotos = photos.filter(
    p => photoEdits[p.id] && !samePhoto(photoEdits[p.id], photoDraft(p))
  );
  const isDirty =
    JSON.stringify(content) !== baseline || changedPhotos.length > 0;
  const editable = detail.canEdit && report.status === "draft";
  const disabled = !editable || operation !== null || hasConflict;
  const candidatesQuery = trpc.leedSiteReports.candidates.useQuery(
    { reportId: report.id },
    { enabled: editable, refetchOnWindowFocus: false }
  );
  const candidates = candidatesQuery.data || [];
  const saveMutation = trpc.leedSiteReports.save.useMutation();
  const preloadMutation = trpc.leedSiteReports.preload.useMutation();
  const addMutation = trpc.leedSiteReports.addPhoto.useMutation();
  const uploadMutation = trpc.leedSiteReports.uploadPhoto.useMutation();
  const updatePhotoMutation = trpc.leedSiteReports.updatePhoto.useMutation();
  const removeMutation = trpc.leedSiteReports.removePhoto.useMutation();
  const finalizeMutation = trpc.leedSiteReports.finalize.useMutation();
  const exportMutation = trpc.leedSiteReports.exportWord.useMutation();
  useEffect(
    () => onDirtyChange(isDirty || addingPhotoDirty),
    [isDirty, addingPhotoDirty, onDirtyChange]
  );
  useEffect(() => onBusyChange(operation !== null), [operation, onBusyChange]);
  useEffect(() => {
    if (detail.report.revision > revision.current) {
      if (isDirty) setHasConflict(true);
      else {
        revision.current = detail.report.revision;
        setSavedRevision(detail.report.revision);
        setContent(structuredClone(detail.content));
        setBaseline(JSON.stringify(detail.content));
        setPhotoEdits({});
      }
    }
  }, [detail.report.revision, detail.content, isDirty]);
  const advanceRevision = (value: number) => {
    revision.current = value;
    setSavedRevision(value);
  };
  const run = async (name: string, action: () => Promise<void>) => {
    if (operationRef.current) return;
    operationRef.current = true;
    setOperation(name);
    onBusyChange(true);
    try {
      await action();
    } catch (error) {
      if (
        typeof error === "object" &&
        error &&
        "data" in error &&
        (error as { data?: { code?: string } }).data?.code === "CONFLICT"
      )
        setHasConflict(true);
      toast.error(errorMessage(error, tx));
    } finally {
      operationRef.current = false;
      setOperation(null);
      onBusyChange(false);
    }
  };
  const patch = (
    key: keyof SiteReportContent,
    value: SiteReportContent[typeof key]
  ) => {
    if (!disabled) setContent(old => ({ ...old, [key]: value }));
  };
  const effectivePhoto = (photo: (typeof photos)[number]) =>
    photoEdits[photo.id] || photoDraft(photo);
  const pendingCount = content.items.filter(
    item => item.status === "pending"
  ).length;
  const incorrectWithoutComment = content.items.filter(
    item => item.status === "I" && !item.comment.trim()
  ).length;
  const missingMetadata = photos.filter(photo => {
    const draft = effectivePhoto(photo);
    return (
      !draft.caption.trim() ||
      !draft.location.trim() ||
      !draft.date ||
      captureTimestamp(draft.date) == null
    );
  }).length;
  const labels = sectionLabels(report.type, tx);
  const activeGroup =
    template.groups.find(g => g.id === group) || template.groups[0];
  const persist = async () => {
    if (JSON.stringify(content) !== baseline) {
      const snapshot = structuredClone(content);
      const result = await saveMutation.mutateAsync({
        reportId: report.id,
        expectedRevision: revision.current,
        content: snapshot,
      });
      advanceRevision(result.revision);
      setBaseline(JSON.stringify(snapshot));
    }
    for (const photo of changedPhotos) {
      const value = photoEdits[photo.id];
      if (value.date && captureTimestamp(value.date) == null)
        throw new Error(
          tx("Data de captura inválida.", "Invalid capture date.")
        );
      const result = await updatePhotoMutation.mutateAsync({
        reportId: report.id,
        expectedRevision: revision.current,
        photoId: photo.id,
        caption: value.caption,
        location: value.location,
        takenAt: captureTimestamp(value.date),
      });
      advanceRevision(result.revision);
      // Update query rows through refresh before dropping the local metadata.
    }
    await refresh();
    setPhotoEdits({});
    setLastSaved(Date.now());
  };
  const save = () =>
    run("save", async () => {
      await persist();
      toast.success(
        tx(
          "Rascunho e metadados guardados no servidor",
          "Draft and metadata saved to the server"
        )
      );
    });
  const preload = () =>
    run("preload", async () => {
      await persist();
      const result = await preloadMutation.mutateAsync({
        reportId: report.id,
        expectedRevision: revision.current,
      });
      advanceRevision(result.revision);
      await refresh();
      await candidatesQuery.refetch();
      setPreloadFeedback(result.added);
      setSection(5);
      toast.success(
        tx(
          `${result.added} fotografias pré-carregadas para revisão`,
          `${result.added} photos preloaded for review`
        )
      );
    });
  const reload = () =>
    run("reload", async () => {
      if (
        isDirty &&
        !window.confirm(
          tx(
            "Descartar alterações locais e carregar a revisão do servidor?",
            "Discard local changes and load the server revision?"
          )
        )
      )
        return;
      const fresh = await refresh();
      setHasConflict(false);
      setPhotoEdits({});
      setContent(structuredClone(fresh.content));
      setBaseline(JSON.stringify(fresh.content));
      advanceRevision(fresh.report.revision);
    });
  const exportWord = () =>
    run("export", async () => {
      if (isDirty && editable) await persist();
      const result = await exportMutation.mutateAsync({
        reportId: report.id,
        language,
      });
      const bytes = Uint8Array.from(atob(result.data), c => c.charCodeAt(0));
      const url = URL.createObjectURL(
        new Blob([bytes], {
          type: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        })
      );
      const link = document.createElement("a");
      link.href = url;
      link.download = result.filename;
      document.body.appendChild(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    });
  const photoGallery = (selectedPhotos: typeof photos, compact = false) =>
    selectedPhotos.length ? (
      <div className={`lsr-photo-gallery ${compact ? "is-compact" : ""}`}>
        {selectedPhotos.map(photo => {
          const value = effectivePhoto(photo);
          const source = candidates.find(
            c => c.id === photo.sourceId && c.sourceKind === photo.sourceKind
          );
          const incomplete =
            !value.caption.trim() || !value.location.trim() || !value.date;
          return (
            <article
              className={`lsr-photo ${incomplete ? "needs-metadata" : ""}`}
              key={photo.id}
            >
              <a
                href={photo.url}
                target="_blank"
                rel="noopener noreferrer"
                aria-label={tx(
                  `Abrir fotografia ${photo.id}`,
                  `Open photograph ${photo.id}`
                )}
              >
                <img
                  src={photo.url}
                  alt={
                    value.caption ||
                    tx(
                      `Evidência do item ${photo.itemNumber}`,
                      `Evidence for item ${photo.itemNumber}`
                    )
                  }
                  loading="lazy"
                  onError={e => {
                    e.currentTarget.hidden = true;
                    e.currentTarget.parentElement?.classList.add(
                      "image-unavailable"
                    );
                  }}
                />
                <span className="lsr-photo-ref">
                  #{photo.id} · {tx("Item", "Item")} {photo.itemNumber}
                </span>
              </a>
              <div className="lsr-photo-body">
                <strong className="lsr-filename">{photo.filename}</strong>
                <PhotoProvenance
                  photo={photo}
                  sourceStatusValue={source?.sourceStatus}
                  tx={tx}
                />
                {incomplete && (
                  <span className="lsr-metadata-warning">
                    <AlertTriangle size={12} />
                    {tx(
                      "Confirmar legenda, localização e captura",
                      "Confirm caption, location and capture"
                    )}
                  </span>
                )}
                <fieldset disabled={disabled} className="lsr-photo-metadata">
                  <Field label={tx("Legenda", "Caption")}>
                    <Input
                      maxLength={2000}
                      value={value.caption}
                      onChange={e =>
                        setPhotoEdits(old => ({
                          ...old,
                          [photo.id]: { ...value, caption: e.target.value },
                        }))
                      }
                    />
                  </Field>
                  <Field label={tx("Localização em obra", "Location on site")}>
                    <Input
                      maxLength={1000}
                      value={value.location}
                      onChange={e =>
                        setPhotoEdits(old => ({
                          ...old,
                          [photo.id]: { ...value, location: e.target.value },
                        }))
                      }
                    />
                  </Field>
                  <Field
                    label={tx("Data real de captura", "Actual capture date")}
                  >
                    <Input
                      type="date"
                      min="2000-01-01"
                      max="2100-12-31"
                      value={value.date}
                      onChange={e =>
                        setPhotoEdits(old => ({
                          ...old,
                          [photo.id]: { ...value, date: e.target.value },
                        }))
                      }
                    />
                  </Field>
                </fieldset>
                {editable && (
                  <div className="lsr-actions">
                    <Button
                      variant="ghost"
                      size="sm"
                      disabled={
                        disabled ||
                        !photoEdits[photo.id] ||
                        samePhoto(value, photoDraft(photo))
                      }
                      onClick={() => void save()}
                    >
                      <Save size={13} />
                      {tx("Guardar metadados", "Save metadata")}
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      disabled={disabled}
                      onClick={() => setRemoveId(photo.id)}
                      aria-label={tx(
                        `Remover fotografia ${photo.id}`,
                        `Remove photograph ${photo.id}`
                      )}
                    >
                      <Trash2 size={13} />
                    </Button>
                  </div>
                )}
              </div>
            </article>
          );
        })}
      </div>
    ) : (
      <div className="lsr-evidence-empty">
        <ImagePlus size={20} />
        <span>
          {tx(
            "Sem fotografias selecionadas para este item / período. Nenhuma imagem é criada automaticamente.",
            "No photos selected for this item / period. No images are generated automatically."
          )}
        </span>
      </div>
    );
  return (
    <div className="lsr-editor">
      <div className="lsr-editor-toolbar">
        <div>
          <Button
            variant="ghost"
            size="sm"
            onClick={onClose}
            disabled={operation !== null}
          >
            <ArrowLeft size={15} />
            {tx("Fechar relatório", "Close report")}
          </Button>
          <h3>
            {report.type === "esq" ? "ESQ / ESC" : "IAQ"} ·{" "}
            {tx("Relatório", "Report")} #{report.reportNumber}
          </h3>
          <p>
            {detail.projectName} · {detail.companyName} ·{" "}
            {dateInput(report.periodStart)} — {dateInput(report.periodEnd)}
          </p>
        </div>
        <div className="lsr-actions">
          <Button
            size="sm"
            variant="outline"
            onClick={() => setPreviewOpen(old => !old)}
          >
            <Eye size={15} />
            {previewOpen
              ? tx("Ocultar prévia", "Hide preview")
              : tx("Ver prévia", "Show preview")}
          </Button>
          <Button
            size="sm"
            variant="outline"
            disabled={operation !== null || hasConflict}
            onClick={() => void exportWord()}
          >
            {operation === "export" ? (
              <LoaderCircle size={15} className="animate-spin" />
            ) : (
              <Download size={15} />
            )}
            {tx("Word", "Word")}
          </Button>
          {editable && (
            <>
              <Button
                size="sm"
                onClick={() => void save()}
                disabled={disabled || !isDirty}
              >
                {operation === "save" ? (
                  <LoaderCircle size={15} className="animate-spin" />
                ) : (
                  <Save size={15} />
                )}
                {tx("Guardar rascunho", "Save draft")}
              </Button>
              <Button
                size="sm"
                variant="outline"
                onClick={() => setFinalizeOpen(true)}
                disabled={disabled}
              >
                <Check size={15} />
                {tx("Finalizar…", "Finalize…")}
              </Button>
            </>
          )}
        </div>
      </div>
      <div className="lsr-save-status" role="status">
        <span className={`lsr-badge ${report.status}`}>
          {report.status === "draft"
            ? tx("Rascunho", "Draft")
            : tx("Finalizado · bloqueado", "Finalized · locked")}
        </span>
        <span>
          {tx("Revisão", "Revision")} {savedRevision}
        </span>
        <span className={isDirty ? "lsr-dirty" : ""}>
          {operation
            ? tx("Operação em curso…", "Operation in progress…")
            : isDirty
              ? tx("Alterações por guardar", "Unsaved changes")
              : lastSaved
                ? tx(
                    `Guardado às ${new Date(lastSaved).toLocaleTimeString("pt-PT")}`,
                    `Saved at ${new Date(lastSaved).toLocaleTimeString("en-GB")}`
                  )
                : tx(
                    "Dados do servidor · sem alterações locais",
                    "Server data · no local changes"
                  )}
        </span>
        <span>
          {tx(
            `${content.items.length - pendingCount}/${content.items.length} itens avaliados — não é uma taxa de certificação`,
            `${content.items.length - pendingCount}/${content.items.length} items assessed — not a certification rate`
          )}
        </span>
      </div>
      {!editable && (
        <p className="lsr-readonly">
          <LockKeyhole size={14} />
          {tx(
            "Modo de consulta. Só Admin e a EE da própria empresa podem editar rascunhos. Finalizar não é aprovação digital nem certificação LEED.",
            "Read-only. Only Admin and the report's own contractor can edit drafts. Finalizing is not digital approval or LEED certification."
          )}
        </p>
      )}
      {hasConflict && (
        <div className="lsr-alert" role="alert">
          <AlertTriangle size={18} />
          <div>
            <strong>
              {tx(
                "A revisão do servidor mudou",
                "The server revision has changed"
              )}
            </strong>
            <p>
              {tx(
                "As alterações locais foram preservadas. Copie o que precisar antes de recarregar; não é permitido sobrepor outra revisão.",
                "Local edits were preserved. Copy anything needed before reloading; another revision cannot be overwritten."
              )}
            </p>
            <Button
              variant="outline"
              size="sm"
              onClick={() => void reload()}
              disabled={operation !== null}
            >
              {tx("Recarregar do servidor", "Reload from server")}
            </Button>
          </div>
        </div>
      )}
      <div className={`lsr-workspace ${previewOpen ? "with-preview" : ""}`}>
        <div className="lsr-main">
          <nav
            className="lsr-section-nav"
            aria-label={tx("Secções do relatório", "Report sections")}
          >
            {labels.map((label, index) => (
              <button
                type="button"
                key={index}
                aria-current={section === index ? "step" : undefined}
                className={section === index ? "is-active" : ""}
                onClick={() => setSection(index)}
              >
                <span>{index + 1}</span>
                {label}
              </button>
            ))}
          </nav>
          <section className="lsr-section" aria-label={labels[section]}>
            <div className="lsr-section-heading">
              <div>
                <p className="lsr-eyebrow">
                  {tx(
                    `SECÇÃO ${section + 1} DE 9`,
                    `SECTION ${section + 1} OF 9`
                  )}
                </p>
                <h4>{labels[section]}</h4>
              </div>
              <span className="lsr-template-label">
                {tx("Modelo original · EN", "Original template · EN")}
              </span>
            </div>
            {(section === 2 || section === 5) &&
              detail.mapping?.unmatchedFcRefs?.length > 0 && (
                <div className="lsr-alert">
                  <AlertTriangle size={15} />
                  <p>
                    {tx(
                      `Referências FC sem correspondência no catálogo semanal deste projeto: ${detail.mapping.unmatchedFcRefs.join(", ")}. Não há pré-carga para essas referências; verificar manualmente ou adicionar fotografia própria.`,
                      `FC references not matched in this project's weekly catalogue: ${detail.mapping.unmatchedFcRefs.join(", ")}. These references cannot be preloaded; verify manually or add an own photograph.`
                    )}
                  </p>
                </div>
              )}
            {section === 0 && (
              <>
                <fieldset disabled={disabled} className="lsr-form-grid">
                  {[...model.coverFields, ...model.identificationFields].map(
                    key => (
                      <Field
                        key={key}
                        label={modelLabel(key, tx)}
                        hint={
                          key === "Report no."
                            ? tx(
                                "Referência editável no documento; o número de registo é sequencial.",
                                "Editable document reference; the record number is sequential."
                              )
                            : key === "Submitted to"
                              ? tx(
                                  "CBRE é o destinatário do modelo; pode alterar.",
                                  "CBRE is the template recipient; it can be changed."
                                )
                              : undefined
                        }
                      >
                        <Input
                          type={key === "Date of issue" ? "date" : "text"}
                          value={content.identification[key] || ""}
                          maxLength={10000}
                          placeholder={
                            key === "Submitted to"
                              ? "CBRE"
                              : key === "Project"
                                ? detail.projectName
                                : key === "GC — company name"
                                  ? detail.companyName
                                  : key === "LEED rating system / version"
                                    ? detail.leedSystem || ""
                                    : key === "Report no."
                                      ? String(report.reportNumber)
                                      : undefined
                          }
                          onChange={e =>
                            patch("identification", {
                              ...content.identification,
                              [key]: e.target.value,
                            })
                          }
                        />
                      </Field>
                    )
                  )}
                </fieldset>
                <p className="lsr-note">
                  {tx(
                    "CBRE é o destinatário predefinido do modelo e pode ser alterado. Outros valores sugeridos não são informação confirmada. A empresa de acesso e o período são definidos ao criar.",
                    "CBRE is the model's default recipient and can be changed. Other suggested values are not confirmed information. Access company and period are set at creation."
                  )}
                </p>
              </>
            )}
            {section === 1 && (
              <>
                <p className="lsr-note">
                  {tx(
                    "Preencha valores observados no início, novos no período e no fim. Não são extraídos automaticamente das fichas.",
                    "Enter observed start values, additions during the period and end values. They are not automatically extracted from weekly sheets."
                  )}
                </p>
                <div className="lsr-table-scroll">
                  <table className="lsr-table">
                    <thead>
                      <tr>
                        <th>
                          {tx(
                            "Indicador — texto do modelo (EN)",
                            "Indicator — template text (EN)"
                          )}
                        </th>
                        {[
                          tx("Início", "Start"),
                          tx("Novo no período", "Added in period"),
                          tx("Fim", "End"),
                          tx("Notas", "Notes"),
                        ].map(label => (
                          <th key={label}>{label}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {content.indicators.map((indicator, index) => (
                        <tr key={index}>
                          <th scope="row" lang="en">
                            {indicator.label}
                          </th>
                          {(["start", "added", "end", "notes"] as const).map(
                            key => (
                              <td key={key}>
                                <Input
                                  disabled={disabled}
                                  value={indicator[key]}
                                  aria-label={`${indicator.label} · ${key === "start" ? tx("Início", "Start") : key === "added" ? tx("Novo no período", "Added in period") : key === "end" ? tx("Fim", "End") : tx("Notas", "Notes")}`}
                                  onChange={e =>
                                    patch(
                                      "indicators",
                                      content.indicators.map((row, i) =>
                                        i === index
                                          ? { ...row, [key]: e.target.value }
                                          : row
                                      )
                                    )
                                  }
                                />
                              </td>
                            )
                          )}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </>
            )}
            {section === 2 && (
              <>
                <p className="lsr-note">
                  {tx(
                    "Texto do modelo (EN). C = correto · I = incorreto · NA = não aplicável. As referências FC relacionam medidas; fotos nunca determinam conformidade.",
                    "Template text (EN). C = correct · I = incorrect · NA = not applicable. FC references map measures; photos never determine compliance."
                  )}
                </p>
                <nav
                  className="lsr-group-chips"
                  aria-label={tx("Grupos da checklist", "Checklist groups")}
                >
                  {template.groups.map(g => (
                    <button
                      type="button"
                      key={g.id}
                      className={g.id === group ? "is-active" : ""}
                      aria-pressed={g.id === group}
                      title={language === "en" ? g.titleEn : g.title}
                      onClick={() => setGroup(g.id)}
                    >
                      <strong>{g.id.toUpperCase()}</strong>
                      <span>
                        {
                          g.items.filter(
                            item =>
                              content.items.find(
                                row => row.number === item.number
                              )?.status !== "pending"
                          ).length
                        }
                        /{g.items.length}
                      </span>
                    </button>
                  ))}
                </nav>
                <h5 className="lsr-group-title">
                  {language === "en" ? activeGroup.titleEn : activeGroup.title}
                </h5>
                {activeGroup.items.map(item => {
                  const row = content.items.find(
                    entry => entry.number === item.number
                  )!;
                  const selectedPhotos = photos.filter(
                    photo => photo.itemNumber === item.number
                  );
                  const matching = candidates.filter(
                    candidate =>
                      candidate.itemNumbers.includes(item.number) &&
                      !selectedPhotos.some(
                        photo =>
                          photo.sourceId === candidate.id &&
                          photo.sourceKind === candidate.sourceKind
                      )
                  );
                  return (
                    <article className="lsr-check-item" key={item.number}>
                      <div className="lsr-check-top">
                        <span className="lsr-item-number">{item.number}</span>
                        <div>
                          <p lang="en">{item.text}</p>
                          <span className="lsr-fc">
                            {item.fcRefs.length
                              ? `FC ${item.fcRefs.join(" · ")}`
                              : tx(
                                  "Sem equivalente FC · verificação neste relatório",
                                  "No FC equivalent · verified in this report"
                                )}
                          </span>
                        </div>
                        <SelectField
                          label={tx(
                            `Avaliação do item ${item.number}`,
                            `Item ${item.number} assessment`
                          )}
                          value={row.status}
                          onChange={value =>
                            patch(
                              "items",
                              content.items.map(entry =>
                                entry.number === item.number
                                  ? {
                                      ...entry,
                                      status: value as SiteReportItemStatus,
                                    }
                                  : entry
                              )
                            )
                          }
                          disabled={disabled}
                        >
                          {(["pending", "C", "I", "NA"] as const).map(
                            status => (
                              <option key={status} value={status}>
                                {itemStatus(status, tx)}
                              </option>
                            )
                          )}
                        </SelectField>
                      </div>
                      <Field
                        label={tx(
                          "Comentário / ação corretiva",
                          "Comment / corrective action"
                        )}
                      >
                        <Textarea
                          rows={2}
                          maxLength={10000}
                          disabled={disabled}
                          value={row.comment}
                          onChange={e =>
                            patch(
                              "items",
                              content.items.map(entry =>
                                entry.number === item.number
                                  ? { ...entry, comment: e.target.value }
                                  : entry
                              )
                            )
                          }
                        />
                      </Field>
                      {row.status === "I" && !row.comment.trim() && (
                        <p className="lsr-metadata-warning">
                          {tx(
                            "Registe uma ação corretiva antes de finalizar.",
                            "Record a corrective action before finalizing."
                          )}
                        </p>
                      )}
                      <details className="lsr-item-evidence">
                        <summary>
                          {tx(
                            `Fotografias do item (${selectedPhotos.length}) · candidatas (${matching.length})`,
                            `Item photos (${selectedPhotos.length}) · candidates (${matching.length})`
                          )}
                          <ChevronDown size={14} />
                        </summary>
                        <div>
                          {photoGallery(selectedPhotos, true)}
                          {editable && (
                            <>
                              <CandidateGallery
                                candidates={matching}
                                tx={tx}
                                disabled={disabled}
                                onSelect={source =>
                                  setPhotoAdd({
                                    itemNumber: item.number,
                                    source,
                                  })
                                }
                              />
                              <Button
                                variant="outline"
                                size="sm"
                                disabled={disabled}
                                onClick={() =>
                                  setPhotoAdd({ itemNumber: item.number })
                                }
                              >
                                <ImagePlus size={14} />
                                {tx(
                                  "Adicionar fotografia própria",
                                  "Add own photograph"
                                )}
                              </Button>
                            </>
                          )}
                        </div>
                      </details>
                    </article>
                  );
                })}
                <details className="lsr-source-notes">
                  <summary>
                    {tx(
                      "Notas de âmbito do modelo (EN)",
                      "Template scope notes (EN)"
                    )}
                  </summary>
                  {model.scopeNotes.map(note => (
                    <p lang="en" key={note}>
                      {note}
                    </p>
                  ))}
                </details>
              </>
            )}
            {section === 3 && (
              <EditableRows
                rows={content.nonConformities}
                columns={[...model.nonConformityColumns]}
                disabled={disabled}
                tx={tx}
                onChange={rows => patch("nonConformities", rows)}
              />
            )}
            {section === 4 && (
              <EditableRows
                rows={content.closedActions}
                columns={[...model.closedActionColumns]}
                disabled={disabled}
                tx={tx}
                onChange={rows => patch("closedActions", rows)}
              />
            )}
            {section === 5 && (
              <>
                <p className="lsr-note">
                  {tx(
                    "Origem: fichas ambientais semanais da mesma EE, submetidas, em revisão ou aprovadas, com semanas que intersectam este período (podem cruzar os seus limites). A semana / FC é proveniência, não a data de captura. Confirme cada medida, legenda, localização e data real.",
                    "Source: environmental weekly sheets of the same contractor, submitted, under review or approved, whose weeks overlap this period (they may cross its bounds). Week / FC is provenance, not capture date. Confirm each measure, caption, location and actual date."
                  )}
                </p>
                {editable && (
                  <div className="lsr-actions">
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={disabled}
                      onClick={() => void preload()}
                    >
                      {operation === "preload" ? (
                        <LoaderCircle size={15} className="animate-spin" />
                      ) : (
                        <Upload size={15} />
                      )}
                      {tx(
                        "Pré-carregar fotos do período",
                        "Preload period photos"
                      )}
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={disabled}
                      onClick={() => setPhotoAdd({ itemNumber: 1 })}
                    >
                      <ImagePlus size={15} />
                      {tx("Adicionar fotografia própria", "Add own photograph")}
                    </Button>
                  </div>
                )}
                {preloadFeedback !== null && (
                  <div className="lsr-preload-feedback" role="status">
                    <Check size={16} />
                    <span>
                      {tx(
                        `${preloadFeedback} fotografias adicionadas. Reveja-as por medida abaixo; nenhuma avaliação foi alterada.`,
                        `${preloadFeedback} photos added. Review them per measure below; no assessments were changed.`
                      )}
                    </span>
                  </div>
                )}
                {candidatesQuery.error && (
                  <div role="alert" className="lsr-alert">
                    <AlertTriangle size={15} />
                    <span>{candidatesQuery.error.message}</span>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => void candidatesQuery.refetch()}
                    >
                      {tx("Repetir pesquisa de fontes", "Retry source search")}
                    </Button>
                  </div>
                )}
                {editable && candidatesQuery.isLoading && (
                  <p role="status" className="lsr-note">
                    {tx(
                      "A procurar fotografias das fichas…",
                      "Searching weekly-sheet photographs…"
                    )}
                  </p>
                )}
                {!photos.length && photoGallery(photos)}
                {template.groups.map(g => {
                  const groupPhotos = photos.filter(photo =>
                    g.items.some(item => item.number === photo.itemNumber)
                  );
                  if (!groupPhotos.length) return null;
                  return (
                    <div key={g.id} className="lsr-photo-group">
                      <h5>
                        {language === "en" ? g.titleEn : g.title}{" "}
                        <span>{groupPhotos.length}</span>
                      </h5>
                      {photoGallery(groupPhotos)}
                    </div>
                  );
                })}
                {editable &&
                  !candidatesQuery.isLoading &&
                  !candidatesQuery.error &&
                  !candidates.length && (
                    <p className="lsr-note">
                      {tx(
                        "Não há imagens de origem elegíveis neste período. Não significa conformidade nem ausência de inspeções; pode adicionar fotografias próprias.",
                        "There are no eligible source images in this period. This does not mean compliance or absence of inspections; own photographs can be added."
                      )}
                    </p>
                  )}
                <p className="lsr-model-text" lang="en">
                  {model.photoNote}
                </p>
              </>
            )}
            {section === 6 && (
              <>
                <p className="lsr-note">
                  {report.type === "esq"
                    ? tx(
                        "Registe quantidades confirmadas pelo operador, destino, valorização e e-GAR. Apoia MR; não é cálculo automático nem parte do pré-requisito ESC.",
                        "Record operator-confirmed quantities, destination, diversion and e-GAR. Supports MR; not automatically calculated and not part of the ESC prerequisite."
                      )
                    : tx(
                        "Registe cada UTA operada e substituição de filtros, classificação MERV, aberturas e data. Sem valores técnicos presumidos.",
                        "Record each operated AHU and filter replacement, MERV rating, openings and date. No assumed technical values."
                      )}
                </p>
                <EditableRows
                  rows={content.logs}
                  columns={template.logColumns}
                  disabled={disabled}
                  tx={tx}
                  onChange={rows => patch("logs", rows)}
                  maxRows={500}
                />
                <p className="lsr-model-text" lang="en">
                  {model.logNote}
                </p>
              </>
            )}
            {section === 7 && (
              <>
                <div className="lsr-alert">
                  <AlertTriangle size={17} />
                  <p>
                    {tx(
                      "Checklist documental declarativa, não um carregamento de ficheiros. Assinalar apenas confirma que reuniu o anexo / plano; a plataforma não verifica a sua entrega, validade ou aprovação. Não são criados documentos fictícios.",
                      "Declarative document checklist, not a file upload. Ticking only states that you assembled the attachment / plan; the platform does not verify delivery, validity or approval. No fictitious documents are created."
                    )}
                  </p>
                </div>
                <fieldset disabled={disabled} className="lsr-attachments">
                  {content.attachments.map((attachment, index) => (
                    <label key={index}>
                      <Checkbox
                        checked={attachment.checked}
                        disabled={disabled}
                        onCheckedChange={value =>
                          patch(
                            "attachments",
                            content.attachments.map((row, i) =>
                              i === index
                                ? { ...row, checked: value === true }
                                : row
                            )
                          )
                        }
                      />
                      <span lang="en">{attachment.label}</span>
                      <small>
                        {attachment.checked
                          ? tx("Declarado reunido", "Declared assembled")
                          : tx("Por confirmar", "To be confirmed")}
                      </small>
                    </label>
                  ))}
                </fieldset>
              </>
            )}
            {section === 8 && (
              <>
                <div className="lsr-alert">
                  <LockKeyhole size={17} />
                  <p>
                    {tx(
                      "Identificação e data dos signatários: não é assinatura digital, aprovação por CBRE / LEED AP ou certificação. O documento Word mantém espaço para assinatura formal fora da plataforma.",
                      "Signatory identification and date: not a digital signature, CBRE / LEED AP approval or certification. Word retains space for formal signing outside the platform."
                    )}
                  </p>
                </div>
                <p className="lsr-model-text" lang="en">
                  {model.certification}
                </p>
                <fieldset disabled={disabled} className="lsr-signoff">
                  {model.signoffRoles.map(role => (
                    <div key={role}>
                      <h5 lang="en">{role}</h5>
                      <div className="lsr-form-grid">
                        {["Name and position", "Date"].map(key => (
                          <Field
                            key={key}
                            label={
                              key === "Date"
                                ? tx("Data declarada", "Declared date")
                                : tx("Nome e função", "Name and position")
                            }
                          >
                            <Input
                              type={key === "Date" ? "date" : "text"}
                              maxLength={10000}
                              value={
                                content.signoff[
                                  siteReportSignoffKey(role, key)
                                ] || ""
                              }
                              onChange={e =>
                                patch("signoff", {
                                  ...content.signoff,
                                  [siteReportSignoffKey(role, key)]:
                                    e.target.value,
                                })
                              }
                            />
                          </Field>
                        ))}
                      </div>
                    </div>
                  ))}
                </fieldset>
              </>
            )}
            <footer className="lsr-section-footer">
              <Button
                variant="ghost"
                size="sm"
                disabled={section === 0}
                onClick={() => setSection(old => old - 1)}
              >
                {tx("Anterior", "Previous")}
              </Button>
              <span>{section + 1} / 9</span>
              <Button
                variant="ghost"
                size="sm"
                disabled={section === 8}
                onClick={() => setSection(old => old + 1)}
              >
                {tx("Seguinte", "Next")}
              </Button>
            </footer>
          </section>
        </div>
        {previewOpen && (
          <aside
            className="lsr-preview"
            aria-label={tx("Pré-visualização do relatório", "Report preview")}
          >
            <div className="lsr-preview-label">
              <Eye size={15} />
              {tx("PRÉVIA · ESTADO ATUAL", "PREVIEW · CURRENT STATE")}
            </div>
            <div className="lsr-paper">
              <p className="lsr-paper-kicker">
                LEED · {report.type === "esq" ? "ESC" : "IAQ"}
              </p>
              <h4>{language === "en" ? template.titleEn : template.title}</h4>
              <p lang="en" className="lsr-paper-credit">
                {template.credit}
              </p>
              <div className="lsr-paper-period">
                <strong>
                  {dateInput(report.periodStart)} —{" "}
                  {dateInput(report.periodEnd)}
                </strong>
                <span>
                  {report.cadence === "monthly"
                    ? tx("Mês civil", "Calendar month")
                    : tx("14 dias consecutivos", "14 consecutive days")}
                </span>
              </div>
              <p className="lsr-paper-project">
                {content.identification.Project || detail.projectName}
                <br />
                {content.identification["GC — company name"] ||
                  detail.companyName}
              </p>
              <p className="lsr-paper-number">
                #{content.identification["Report no."] || report.reportNumber} ·{" "}
                {tx("Revisão", "Revision")} {savedRevision}
              </p>
              {labels.map((label, index) => (
                <button
                  type="button"
                  key={label}
                  onClick={() => setSection(index)}
                  className={`lsr-preview-section ${index === section ? "is-active" : ""}`}
                >
                  <span>{index + 1}</span>
                  <div>
                    <strong>{label}</strong>
                    <small>
                      {index === 2
                        ? tx(
                            `${pendingCount} por avaliar · ${content.items.filter(i => i.status === "I").length} incorretos`,
                            `${pendingCount} not assessed · ${content.items.filter(i => i.status === "I").length} incorrect`
                          )
                        : index === 5
                          ? tx(
                              `${photos.length} fotos · ${missingMetadata} com metadados em falta`,
                              `${photos.length} photos · ${missingMetadata} missing metadata`
                            )
                          : index === 7
                            ? tx(
                                `${content.attachments.filter(a => a.checked).length}/${content.attachments.length} anexos declarados`,
                                `${content.attachments.filter(a => a.checked).length}/${content.attachments.length} declared attachments`
                              )
                            : index === 3
                              ? tx(
                                  `${content.nonConformities.filter(r => Object.values(r).some(v => v.trim())).length} registos`,
                                  `${content.nonConformities.filter(r => Object.values(r).some(v => v.trim())).length} records`
                                )
                              : index === 4
                                ? tx(
                                    `${content.closedActions.filter(r => Object.values(r).some(v => v.trim())).length} registos`,
                                    `${content.closedActions.filter(r => Object.values(r).some(v => v.trim())).length} records`
                                  )
                                : ""}
                    </small>
                  </div>
                </button>
              ))}
              <div className="lsr-preview-photos">
                {photos.slice(0, 6).map(photo => (
                  <figure key={photo.id}>
                    <img
                      src={photo.url}
                      alt={
                        effectivePhoto(photo).caption ||
                        tx(
                          `Item ${photo.itemNumber}`,
                          `Item ${photo.itemNumber}`
                        )
                      }
                      loading="lazy"
                    />
                    <figcaption>
                      {tx("Item", "Item")} {photo.itemNumber} · #{photo.id}
                      <br />
                      {effectivePhoto(photo).caption ||
                        tx("Legenda por preencher", "Caption not entered")}
                    </figcaption>
                  </figure>
                ))}
              </div>
              {photos.length > 6 && (
                <p className="lsr-note">
                  {tx(
                    `+ ${photos.length - 6} fotos no documento`,
                    `+ ${photos.length - 6} photos in the document`
                  )}
                </p>
              )}
              {!photos.length && (
                <p className="lsr-note">
                  {tx("Sem imagens selecionadas", "No selected images")}
                </p>
              )}
              <p className="lsr-paper-disclaimer">
                {tx(
                  "Prévia de trabalho resumida; o Word inclui todas as secções e fotografias. Texto original dos modelos: EN. Não constitui aprovação.",
                  "Condensed working preview; Word includes all sections and photos. Original template text: EN. Not an approval."
                )}
              </p>
            </div>
          </aside>
        )}
      </div>
      {photoAdd && (
        <AddPhotoDialog
          selection={photoAdd}
          items={template.groups.flatMap(g => g.items)}
          tx={tx}
          disabled={operation !== null}
          onDraftChange={setAddingPhotoDirty}
          onClose={() => {
            if (operationRef.current) return;
            if (
              addingPhotoDirty &&
              !window.confirm(
                tx(
                  "Descartar dados da fotografia por guardar?",
                  "Discard unsaved photograph details?"
                )
              )
            )
              return;
            setAddingPhotoDirty(false);
            setPhotoAdd(null);
          }}
          onAdd={async (itemNumber, metadata, file) => {
            await run("photo", async () => {
              await persist();
              const base = {
                reportId: report.id,
                expectedRevision: revision.current,
                itemNumber,
                caption: metadata.caption,
                location: metadata.location,
                takenAt: captureTimestamp(metadata.date),
              };
              let result: { revision: number };
              if (photoAdd.source)
                result = await addMutation.mutateAsync({
                  ...base,
                  sourceId: photoAdd.source.id,
                  sourceKind: photoAdd.source.sourceKind,
                });
              else {
                if (
                  !file ||
                  (file.type !== "image/jpeg" && file.type !== "image/png")
                )
                  throw new Error(
                    tx(
                      "Escolha uma fotografia JPEG ou PNG.",
                      "Choose a JPEG or PNG photograph."
                    )
                  );
                const data = await new Promise<string>((resolve, reject) => {
                  const reader = new FileReader();
                  reader.onload = () =>
                    typeof reader.result === "string"
                      ? resolve(reader.result.split(",")[1] || "")
                      : reject(
                          new Error(
                            tx(
                              "Leitura de fotografia falhou.",
                              "Photo read failed."
                            )
                          )
                        );
                  reader.onerror = reject;
                  reader.readAsDataURL(file);
                });
                result = await uploadMutation.mutateAsync({
                  ...base,
                  data,
                  filename: file.name,
                  mimeType: file.type,
                });
              }
              advanceRevision(result.revision);
              await refresh();
              setPhotoAdd(null);
              toast.success(
                tx(
                  "Fotografia e metadados guardados",
                  "Photo and metadata saved"
                )
              );
            });
          }}
        />
      )}
      <Dialog
        open={removeId !== null}
        onOpenChange={open => {
          if (!open && !operationRef.current) setRemoveId(null);
        }}
      >
        <DialogContent className="lsr-dialog">
          <DialogHeader>
            <DialogTitle>
              {tx(
                "Remover fotografia do relatório",
                "Remove photo from report"
              )}
            </DialogTitle>
            <DialogDescription>
              {tx(
                "A fotografia sai apenas deste relatório. A evidência original da ficha semanal não é apagada.",
                "The photo is removed only from this report. The original weekly-sheet evidence is not deleted."
              )}
            </DialogDescription>
          </DialogHeader>
          <div className="lsr-actions lsr-right">
            <Button
              variant="outline"
              disabled={operation !== null}
              onClick={() => setRemoveId(null)}
            >
              {tx("Cancelar", "Cancel")}
            </Button>
            <Button
              variant="destructive"
              disabled={disabled || removeId === null}
              onClick={() =>
                void run("remove", async () => {
                  await persist();
                  const result = await removeMutation.mutateAsync({
                    reportId: report.id,
                    expectedRevision: revision.current,
                    photoId: removeId!,
                  });
                  advanceRevision(result.revision);
                  await refresh();
                  setRemoveId(null);
                })
              }
            >
              <Trash2 size={15} />
              {tx("Remover", "Remove")}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
      <Dialog
        open={finalizeOpen}
        onOpenChange={open => {
          if (!operationRef.current) setFinalizeOpen(open);
        }}
      >
        <DialogContent className="lsr-dialog">
          <DialogHeader>
            <DialogTitle>
              {tx(
                "Finalizar relatório explicitamente",
                "Explicitly finalize report"
              )}
            </DialogTitle>
            <DialogDescription>
              {tx(
                "Esta ação guarda alterações e bloqueia o relatório para edição. Não é aprovação PM / RAA / DO, assinatura digital ou concessão de crédito LEED.",
                "This action saves changes and locks the report against edits. It is not PM / RAA / Owner approval, a digital signature or a LEED credit award."
              )}
            </DialogDescription>
          </DialogHeader>
          <div className="lsr-finalize-summary">
            <span>
              <strong>{pendingCount}</strong>
              {tx("itens por avaliar", "items not assessed")}
            </span>
            <span>
              <strong>{incorrectWithoutComment}</strong>
              {tx("incorretos sem ação", "incorrect without action")}
            </span>
            <span>
              <strong>{missingMetadata}</strong>
              {tx(
                "fotos sem metadados completos",
                "photos with incomplete metadata"
              )}
            </span>
          </div>
          {(pendingCount > 0 ||
            incorrectWithoutComment > 0 ||
            missingMetadata > 0) && (
            <p className="lsr-alert" role="alert">
              {tx(
                "Complete as avaliações, ações corretivas e legenda / localização / data real das fotos. Pode guardar um rascunho incompleto, mas não finalizar.",
                "Complete assessments, corrective actions and photo caption / location / actual date. An incomplete draft can be saved, but not finalized."
              )}
            </p>
          )}
          <div className="lsr-actions lsr-right">
            <Button
              variant="outline"
              disabled={operation !== null}
              onClick={() => setFinalizeOpen(false)}
            >
              {tx("Voltar ao rascunho", "Back to draft")}
            </Button>
            <Button
              disabled={
                disabled ||
                pendingCount > 0 ||
                incorrectWithoutComment > 0 ||
                missingMetadata > 0
              }
              onClick={() =>
                void run("finalize", async () => {
                  await persist();
                  const result = await finalizeMutation.mutateAsync({
                    reportId: report.id,
                    expectedRevision: revision.current,
                  });
                  advanceRevision(result.revision);
                  await refresh();
                  setFinalizeOpen(false);
                  toast.success(
                    tx(
                      "Relatório finalizado e bloqueado",
                      "Report finalized and locked"
                    )
                  );
                })
              }
            >
              {operation === "finalize" ? (
                <LoaderCircle size={15} className="animate-spin" />
              ) : (
                <LockKeyhole size={15} />
              )}
              {tx("Confirmar finalização", "Confirm finalization")}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function PhotoProvenance({
  photo,
  sourceStatusValue,
  tx,
}: {
  photo: Pick<
    SiteReportPhoto,
    "sourceKind" | "weekYear" | "weekNumber" | "measureNumber" | "submissionId"
  >;
  sourceStatusValue?: string;
  tx: Tx;
}) {
  return (
    <div className="lsr-provenance">
      {photo.sourceKind === "own" ? (
        <span>
          {tx(
            "Fotografia própria · sem origem semanal",
            "Own photograph · no weekly source"
          )}
        </span>
      ) : (
        <>
          <span>
            {tx("Semana de origem", "Source week")} {photo.weekYear} /{" "}
            {photo.weekNumber} · FC {photo.measureNumber} ·{" "}
            {tx("Ficha", "Sheet")} #{photo.submissionId}
          </span>
          <span>
            {sourceStatusValue
              ? tx(
                  `Estado da fonte: ${sourceStatus(sourceStatusValue, tx)}`,
                  `Source status: ${sourceStatus(sourceStatusValue, tx)}`
                )
              : tx(
                  "Estado atual da fonte não disponível",
                  "Current source status unavailable"
                )}
          </span>
        </>
      )}
    </div>
  );
}
function CandidateGallery({
  candidates,
  tx,
  disabled,
  onSelect,
}: {
  candidates: Candidate[];
  tx: Tx;
  disabled: boolean;
  onSelect: (candidate: Candidate) => void;
}) {
  if (!candidates.length)
    return (
      <p className="lsr-note">
        {tx(
          "Sem outras fotografias candidatas para esta medida.",
          "No other candidate photos for this measure."
        )}
      </p>
    );
  return (
    <div className="lsr-candidates">
      <h6>
        {tx(
          "Fotos de origem · confirmar antes de incluir",
          "Source photos · confirm before including"
        )}
      </h6>
      <div>
        {candidates.map(candidate => (
          <button
            type="button"
            key={`${candidate.sourceKind}:${candidate.id}`}
            disabled={disabled}
            onClick={() => onSelect(candidate)}
          >
            <img src={candidate.url} alt={candidate.filename} loading="lazy" />
            <span>
              <strong>{candidate.filename}</strong>
              <small>
                {candidate.companyName} · {candidate.weekYear} /{" "}
                {candidate.weekNumber} · FC {candidate.measureNumber}
                <br />
                {sourceStatus(candidate.sourceStatus, tx)}
              </small>
              <b>
                <Plus size={12} />
                {tx(
                  "Selecionar e preencher metadados",
                  "Select and fill metadata"
                )}
              </b>
            </span>
          </button>
        ))}
      </div>
    </div>
  );
}
function AddPhotoDialog({
  selection,
  items,
  tx,
  disabled,
  onClose,
  onDraftChange,
  onAdd,
}: {
  selection: { itemNumber: number; source?: Candidate };
  items: Array<{ number: number; text: string }>;
  tx: Tx;
  disabled: boolean;
  onClose: () => void;
  onDraftChange: (dirty: boolean) => void;
  onAdd: (
    itemNumber: number,
    metadata: PhotoDraft,
    file?: File
  ) => Promise<void>;
}) {
  const [itemNumber, setItemNumber] = useState(selection.itemNumber);
  const [metadata, setMetadata] = useState<PhotoDraft>({ ...emptyPhoto });
  const [file, setFile] = useState<File>();
  useEffect(() => {
    onDraftChange(
      Boolean(file || metadata.caption || metadata.location || metadata.date)
    );
  }, [file, metadata, onDraftChange]);
  const [previewUrl, setPreviewUrl] = useState("");
  useEffect(() => {
    if (!file) {
      setPreviewUrl("");
      return;
    }
    const url = URL.createObjectURL(file);
    setPreviewUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);
  const valid =
    metadata.caption.trim() &&
    metadata.location.trim() &&
    metadata.date &&
    captureTimestamp(metadata.date) != null &&
    (selection.source || file);
  const upload = (e: ChangeEvent<HTMLInputElement>) => {
    const selected = e.target.files?.[0];
    e.target.value = "";
    if (!selected) return;
    if (
      !["image/jpeg", "image/png"].includes(selected.type) ||
      selected.size > 5 * 1024 * 1024 ||
      selected.size === 0
    ) {
      toast.error(
        tx("Escolha JPEG ou PNG até 5 MB.", "Choose JPEG or PNG up to 5 MB.")
      );
      return;
    }
    setFile(selected);
  };
  return (
    <Dialog
      open
      onOpenChange={open => {
        if (!open && !disabled) onClose();
      }}
    >
      <DialogContent className="lsr-dialog">
        <DialogHeader>
          <DialogTitle>
            {selection.source
              ? tx(
                  "Confirmar fotografia da ficha",
                  "Confirm weekly-sheet photograph"
                )
              : tx("Adicionar fotografia própria", "Add own photograph")}
          </DialogTitle>
          <DialogDescription>
            {tx(
              "Indique a medida, legenda, localização e data real. A semana da ficha não preenche a data da fotografia.",
              "Enter measure, caption, location and actual date. The sheet's week does not populate the photograph's date."
            )}
          </DialogDescription>
        </DialogHeader>
        {selection.source && (
          <>
            <img
              className="lsr-add-photo-preview"
              src={selection.source.url}
              alt={selection.source.filename}
            />
            <p className="lsr-note">
              {selection.source.companyName} ·{" "}
              {tx("Semana de origem", "Source week")}{" "}
              {selection.source.weekYear} / {selection.source.weekNumber} · FC{" "}
              {selection.source.measureNumber} ·{" "}
              {sourceStatus(selection.source.sourceStatus, tx)}
            </p>
          </>
        )}
        <fieldset className="lsr-form-grid" disabled={disabled}>
          <div className="lsr-wide">
            <SelectField
              label={tx("Medida / item do relatório", "Report measure / item")}
              value={String(itemNumber)}
              onChange={value => setItemNumber(Number(value))}
            >
              {items
                .filter(
                  item =>
                    !selection.source ||
                    selection.source.itemNumbers.includes(item.number)
                )
                .map(item => (
                  <option key={item.number} value={String(item.number)}>
                    {item.number} · {item.text.slice(0, 100)}
                  </option>
                ))}
            </SelectField>
          </div>
          {!selection.source && (
            <div className="lsr-wide">
              <Field
                label={tx(
                  "Fotografia JPEG / PNG (até 5 MB)",
                  "JPEG / PNG photograph (up to 5 MB)"
                )}
              >
                <Input
                  type="file"
                  accept="image/jpeg,image/png"
                  onChange={upload}
                />
              </Field>
              {previewUrl && (
                <img
                  className="lsr-add-photo-preview"
                  src={previewUrl}
                  alt={tx("Fotografia selecionada", "Selected photograph")}
                />
              )}
            </div>
          )}
          <div className="lsr-wide">
            <Field label={tx("Legenda", "Caption")}>
              <Input
                value={metadata.caption}
                maxLength={2000}
                onChange={e =>
                  setMetadata(old => ({ ...old, caption: e.target.value }))
                }
              />
            </Field>
          </div>
          <Field label={tx("Localização em obra", "Location on site")}>
            <Input
              value={metadata.location}
              maxLength={1000}
              onChange={e =>
                setMetadata(old => ({ ...old, location: e.target.value }))
              }
            />
          </Field>
          <Field label={tx("Data real de captura", "Actual capture date")}>
            <Input
              type="date"
              min="2000-01-01"
              max="2100-12-31"
              value={metadata.date}
              onChange={e =>
                setMetadata(old => ({ ...old, date: e.target.value }))
              }
            />
          </Field>
        </fieldset>
        <div className="lsr-actions lsr-right">
          <Button variant="outline" onClick={onClose} disabled={disabled}>
            {tx("Cancelar", "Cancel")}
          </Button>
          <Button
            disabled={disabled || !valid}
            onClick={() => void onAdd(itemNumber, metadata, file)}
          >
            {disabled ? (
              <LoaderCircle size={15} className="animate-spin" />
            ) : (
              <ImagePlus size={15} />
            )}
            {tx("Guardar fotografia no relatório", "Save photograph in report")}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
function EditableRows({
  rows,
  columns,
  disabled,
  tx,
  onChange,
  maxRows = 200,
}: {
  rows: Array<Record<string, string>>;
  columns: string[];
  disabled: boolean;
  tx: Tx;
  onChange: (rows: Array<Record<string, string>>) => void;
  maxRows?: number;
}) {
  return (
    <>
      <div className="lsr-table-scroll">
        <table className="lsr-table lsr-record-table">
          <thead>
            <tr>
              {columns.map(column => (
                <th key={column}>{modelLabel(column, tx)}</th>
              ))}
              <th>{tx("Ações", "Actions")}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row, index) => (
              <tr key={index}>
                {columns.map(column => (
                  <td key={column}>
                    <Input
                      disabled={disabled}
                      value={row[column] || ""}
                      maxLength={10000}
                      aria-label={`${modelLabel(column, tx)} · ${tx("linha", "row")} ${index + 1}`}
                      onChange={e =>
                        onChange(
                          rows.map((entry, i) =>
                            i === index
                              ? { ...entry, [column]: e.target.value }
                              : entry
                          )
                        )
                      }
                    />
                  </td>
                ))}
                <td>
                  <Button
                    variant="ghost"
                    size="sm"
                    disabled={disabled}
                    aria-label={tx(
                      `Remover linha ${index + 1}`,
                      `Remove row ${index + 1}`
                    )}
                    onClick={() => {
                      if (
                        !Object.values(row).some(value => value.trim()) ||
                        window.confirm(
                          tx(
                            "Remover esta linha preenchida?",
                            "Remove this completed row?"
                          )
                        )
                      )
                        onChange(rows.filter((_, i) => i !== index));
                    }}
                  >
                    <Trash2 size={14} />
                  </Button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {!rows.length && (
          <p className="lsr-note">
            {tx(
              "Sem registos. Adicione uma linha quando aplicável.",
              "No records. Add a row when applicable."
            )}
          </p>
        )}
      </div>
      <Button
        variant="outline"
        size="sm"
        disabled={disabled || rows.length >= maxRows}
        onClick={() =>
          onChange([
            ...rows,
            Object.fromEntries(columns.map(column => [column, ""])),
          ])
        }
      >
        <Plus size={14} />
        {tx("Adicionar linha", "Add row")}
      </Button>
    </>
  );
}

export default LeedSiteReports;
