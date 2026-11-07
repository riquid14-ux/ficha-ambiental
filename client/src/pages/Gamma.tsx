import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  CalendarDays,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  Globe2,
  Layers3,
  LayoutDashboard,
  Loader2,
  Plus,
  RefreshCw,
  Settings2,
  ShieldAlert,
} from "lucide-react";
import AppLayout from "@/components/AppLayout";
import { StandPageHeader } from "@/components/stand/StandPageHeader";
import { useBrandImage } from "@/hooks/useBrandImage";
import { useAuth } from "@/_core/hooks/useAuth";
import { useProject } from "@/contexts/ProjectContext";
import { useLanguage } from "@/contexts/LanguageContext";
import { trpc } from "@/lib/trpc";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { toast } from "sonner";
import {
  GAMMA_MODULES,
  type GammaRecord,
  type GammaSection,
  type GammaScalar,
} from "@shared/gamma-workbook";
import { gammaText, gammaLocale, type GammaLanguage } from "@/lib/gamma-text";
import { GammaOverview, GammaTimeline } from "@/components/gamma/GammaOverview";
import { GammaChapters } from "@/components/gamma/GammaChapters";
import { gammaCatalogueLabel } from "@shared/gamma-catalog";
import {
  GammaRegister,
  GammaRecordDrawer,
  type GammaEditor,
} from "@/components/gamma/GammaRegister";
import {
  downloadGammaFile,
  editorColumn,
  gammaGroups,
  isConfiguration,
  isFormula,
  moduleGroup,
  moduleSections,
  programmeParameter,
  sourceNoteKey,
  type GammaGroup,
} from "@/components/gamma/gamma-ui-model";
import "@/components/gamma/gamma.css";
const groupIcons = {
  overview: LayoutDashboard,
  programme: Settings2,
  selection: Layers3,
  monitoring: CalendarDays,
};

/** Corporate-only GAMMA. No local mock editions, submissions, winners or success states. */
export default function Gamma() {
  const { language } = useLanguage();
  const lang = language as GammaLanguage;
  const t = (key: Parameters<typeof gammaText>[1]) => gammaText(lang, key);
  const { user, loading: authLoading } = useAuth();
  const {
    isAllProjects,
    loading: projectLoading,
    setActiveProjectId,
  } = useProject();
  const brand = useBrandImage("gamma");
  const [editionId, setEditionId] = useState(1);
  const [group, setGroup] = useState<GammaGroup>("overview");
  const [moduleId, setModuleId] = useState("dashboard");
  const [sectionId, setSectionId] = useState("");
  const [editor, setEditor] = useState<GammaEditor | null>(null);
  const [editorError, setEditorError] = useState<string | null>(null);
  const [showNewEdition, setShowNewEdition] = useState(false);
  const [editionName, setEditionName] = useState("");
  const [editionError, setEditionError] = useState<string | null>(null);
  const allowed = user?.role === "admin" || user?.role === "dono_obra";
  const enabled = allowed && isAllProjects && !authLoading && !projectLoading;
  const input = useMemo(() => ({ editionId }), [editionId]);
  const workspaceQuery = trpc.gamma.workspace.useQuery(input, {
    enabled,
    refetchOnWindowFocus: false,
    retry: false,
  });
  const editionsQuery = trpc.gamma.listEditions.useQuery(undefined, {
    enabled,
    refetchOnWindowFocus: false,
    retry: false,
  });
  const saveMutation = trpc.gamma.saveRecord.useMutation();
  const createMutation = trpc.gamma.createEdition.useMutation();
  const workspace = workspaceQuery.data;
  const workbook = workspace?.workbook;
  const canEdit = allowed && Boolean(workspace?.edition.canEdit);
  const canConfigure =
    user?.role === "admin" && Boolean(workspace?.edition.canConfigure);
  const dirtyRef = useRef(false);
  dirtyRef.current = Boolean(
    editor?.dirty || (showNewEdition && editionName.trim())
  );
  const pendingRef = useRef(false);
  pendingRef.current = saveMutation.isPending || createMutation.isPending;
  const languageRef = useRef(lang);
  languageRef.current = lang;
  const confirmLeave = useCallback(
    () =>
      !pendingRef.current &&
      (!dirtyRef.current ||
        window.confirm(gammaText(languageRef.current, "discard"))),
    []
  );
  useEffect(() => {
    const unload = (event: BeforeUnloadEvent) => {
      if (dirtyRef.current || pendingRef.current) {
        event.preventDefault();
        event.returnValue = "";
      }
    };
    const click = (event: MouseEvent) => {
      const anchor = (event.target as Element | null)?.closest?.(
        "a[href]"
      ) as HTMLAnchorElement | null;
      if (
        !anchor ||
        anchor.dataset.skipLocalBlob ||
        anchor.dataset.skipUnsavedGuard ||
        anchor.hasAttribute("download") ||
        anchor.href.startsWith("blob:") ||
        anchor.target === "_blank"
      )
        return;
      const target = new URL(anchor.href, window.location.href);
      if (
        target.origin !== window.location.origin ||
        target.pathname === window.location.pathname
      )
        return;
      if (!confirmLeave()) {
        event.preventDefault();
        event.stopPropagation();
      }
    };
    const currentUrl = window.location.href;
    const currentState = window.history.state;
    const back = (event: PopStateEvent) => {
      if ((dirtyRef.current || pendingRef.current) && !confirmLeave()) {
        window.history.pushState(currentState, "", currentUrl);
        event.stopImmediatePropagation();
      }
    };
    window.addEventListener("popstate", back, true);
    window.addEventListener("beforeunload", unload);
    document.addEventListener("click", click, true);
    return () => {
      window.removeEventListener("popstate", back, true);
      window.removeEventListener("beforeunload", unload);
      document.removeEventListener("click", click, true);
    };
  }, [confirmLeave]);
  const navigate = (nextModule: string) => {
    if (confirmLeave()) {
      setEditor(null);
      setEditorError(null);
      setModuleId(nextModule);
      setGroup(moduleGroup(nextModule));
      setSectionId("");
    }
  };
  const selectGroup = (next: GammaGroup) => {
    if (next !== group)
      navigate(
        GAMMA_MODULES.find(module => moduleGroup(module.id) === next)?.id ??
          "dashboard"
      );
  };
  const changeEdition = (id: number) => {
    if (id !== editionId && confirmLeave()) {
      setEditor(null);
      setEditorError(null);
      setEditionId(id);
    }
  };
  const openRecord = (section: GammaSection, row: GammaRecord) => {
    if (workspace && confirmLeave()) {
      setEditorError(null);
      setEditor({
        section,
        row,
        values: { ...row.values },
        revision: workspace.edition.revision,
        isNew: false,
        dirty: false,
      });
    }
  };
  const newRecord = (section: GammaSection) => {
    if (
      !workspace ||
      !canEdit ||
      (isConfiguration(section) && !canConfigure) ||
      !confirmLeave()
    )
      return;
    setEditorError(null);
    const row: GammaRecord = {
      id: "new-record",
      values: {},
      recordKind: "planning",
    };
    setEditor({
      section,
      row,
      values: {},
      revision: workspace.edition.revision,
      isNew: true,
      dirty: false,
    });
  };
  const changeField = (key: string, value: GammaScalar) =>
    setEditor(current => {
      if (!current) return current;
      const values = { ...current.values, [key]: value };
      return {
        ...current,
        values,
        dirty: JSON.stringify(values) !== JSON.stringify(current.row.values),
      };
    });
  const closeEditor = () => {
    if (confirmLeave()) {
      setEditor(null);
      setEditorError(null);
    }
  };
  const saveRecord = async () => {
    if (
      !editor ||
      !workspace ||
      !enabled ||
      !canEdit ||
      saveMutation.isPending ||
      (isConfiguration(editor.section) && !canConfigure)
    )
      return;
    const patch = Object.fromEntries(
      editor.section.columns
        .map(column => editorColumn(editor.section, editor.row, column))
        .filter(
          column =>
            column.editable &&
            !isFormula(editor.row, column) &&
            Object.prototype.hasOwnProperty.call(editor.values, column.key) &&
            (editor.isNew ||
              editor.values[column.key] !== editor.row.values[column.key])
        )
        .map(column => [column.key, editor.values[column.key]])
    );
    if (!Object.keys(patch).length) return;
    setEditorError(null);
    try {
      await saveMutation.mutateAsync({
        editionId,
        sectionId: editor.section.id,
        ...(editor.isNew ? {} : { recordId: editor.row.id }),
        values: patch,
        expectedRevision: editor.revision,
      });
      setEditor(null);
      toast.success(t("saved"));
      await Promise.all([workspaceQuery.refetch(), editionsQuery.refetch()]);
    } catch (error) {
      const code = (error as { data?: { code?: string } })?.data?.code;
      setEditorError(code === "CONFLICT" ? t("conflict") : t("saveError"));
    }
  };
  const createEdition = async () => {
    if (!canConfigure || !editionName.trim() || createMutation.isPending)
      return;
    setEditionError(null);
    try {
      const edition = await createMutation.mutateAsync({
        name: editionName.trim(),
      });
      setShowNewEdition(false);
      setEditionName("");
      setEditionId(edition.id);
      setEditor(null);
      toast.success(t("saved"));
      await editionsQuery.refetch();
    } catch {
      setEditionError(t("saveError"));
    }
  };
  const compareCurrentVersion = async () => {
    const current = editor;
    if (!current) return;
    const result = await workspaceQuery.refetch();
    const latest = result.data;
    const row = latest?.workbook.sections
      .find(section => section.id === current.section.id)
      ?.rows.find(row => row.id === current.row.id);
    if (!latest || !row) return;
    const changed = Object.fromEntries(
      Object.entries(current.values).filter(
        ([key, value]) => value !== current.row.values[key]
      )
    );
    setEditor({
      ...current,
      row,
      values: { ...row.values, ...changed },
      comparison: row.values,
      revision: latest.edition.revision,
      dirty: Object.keys(changed).length > 0,
    });
    setEditorError(null);
  };
  const sections = workbook ? moduleSections(workbook, moduleId) : [];
  const visibleSections =
    sections.length > 1
      ? [sections.find(section => section.id === sectionId) ?? sections[0]]
      : sections;
  const editions = editionsQuery.data ?? (workspace ? [workspace.edition] : []);
  const exportState = () => {
    if (!workspace) return;
    const content = JSON.stringify(
      {
        exportedAtUTC: new Date().toISOString(),
        label: workspace.edition.persisted
          ? "GAMMA saved workspace / Excel WIP"
          : "GAMMA Excel WIP preparation template",
        ...workspace,
      },
      null,
      2
    );
    if (
      !downloadGammaFile(
        `gamma-edition-${editionId}-state.json`,
        content,
        "application/json;charset=utf-8"
      )
    )
      toast.error(t("downloadError"));
  };
  return (
    <AppLayout>
      <main className="gamma-workspace" data-gamma-scope="corporate">
        <StandPageHeader
          eyebrow="GAMMA 2.0 · Sines & Santiago do Cacém"
          title={t("title")}
          description={t("subtitle")}
          context={t("corporate")}
          image={brand.url}
          imagePosition={brand.position}
          imageMode={brand.mode}
          tone="governance"
          actions={
            enabled && workspace ? (
              <>
                <select
                  className="gamma-select"
                  aria-label={t("edition")}
                  value={String(editionId)}
                  onChange={event => changeEdition(Number(event.target.value))}
                >
                  {editions.map(edition => (
                    <option value={edition.id} key={edition.id}>
                      {edition.name}
                    </option>
                  ))}
                </select>
                {canConfigure && (
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      if (confirmLeave()) {
                        setEditor(null);
                        setShowNewEdition(true);
                      }
                    }}
                  >
                    <Plus size={14} />
                    {t("newEdition")}
                  </Button>
                )}
                <Button
                  variant="outline"
                  size="sm"
                  onClick={exportState}
                  title={t("exportNote")}
                  aria-label={t("exportJson")}
                >
                  <Download size={14} />
                  JSON
                </Button>
              </>
            ) : undefined
          }
        >
          {workspace && enabled && (
            <div className="gamma-meta">
              <span>
                {workspace.edition.persisted ? (
                  <CheckCircle2 size={13} />
                ) : (
                  <FileSpreadsheet size={13} />
                )}
                {workspace.edition.persisted ? t("saved") : t("preparation")}
              </span>
              <span>
                {t("revision")} {workspace.edition.revision}
              </span>
              {workspace.edition.updatedAt && (
                <span>
                  {new Date(workspace.edition.updatedAt).toLocaleString(
                    gammaLocale(lang)
                  )}
                </span>
              )}
              <span>
                <Globe2 size={13} />
                Excel WIP
              </span>
            </div>
          )}
        </StandPageHeader>
        {authLoading || projectLoading ? (
          <div className="gamma-page-state" aria-busy="true">
            <Loader2 className="animate-spin" size={24} />
            <p>{t("loading")}</p>
          </div>
        ) : !allowed ? (
          <div className="gamma-page-state" role="alert">
            <ShieldAlert size={28} />
            <p>{t("forbidden")}</p>
          </div>
        ) : !isAllProjects ? (
          <div className="gamma-page-state">
            <Globe2 size={30} />
            <h2>{t("corporateOnly")}</h2>
            <p>{t("corporateBody")}</p>
            <Button
              onClick={() => {
                if (confirmLeave()) setActiveProjectId(null);
              }}
            >
              {t("corporateAction")}
            </Button>
          </div>
        ) : workspaceQuery.isLoading ? (
          <div className="gamma-page-state" aria-busy="true">
            <Loader2 className="animate-spin" size={24} />
            <p>{t("loading")}</p>
          </div>
        ) : workspaceQuery.error || !workspace || !workbook ? (
          <div className="gamma-page-state" role="alert">
            <ShieldAlert size={28} />
            <p>{t("loadError")}</p>
            <Button onClick={() => workspaceQuery.refetch()}>
              <RefreshCw size={15} />
              {t("retry")}
            </Button>
          </div>
        ) : (
          <>
            <div className="gamma-source-banner">
              <FileSpreadsheet size={17} />
              <div>
                <p>
                  <strong>{workbook.source.filename}</strong> ·{" "}
                  {t("sourceWarning")}
                </p>
                {!workspace.edition.persisted && <p>{t("preparationBody")}</p>}
              </div>
            </div>
            {editionsQuery.error && (
              <div className="gamma-error-inline" role="alert">
                {t("loadError")}{" "}
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => editionsQuery.refetch()}
                >
                  {t("retry")}
                </Button>
              </div>
            )}
            <div className="gamma-nav-shell">
              <nav className="gamma-primary-nav" aria-label={t("title")}>
                {gammaGroups.map(value => {
                  const Icon = groupIcons[value];
                  return (
                    <button
                      key={value}
                      aria-current={group === value ? "page" : undefined}
                      onClick={() => selectGroup(value)}
                    >
                      <Icon size={16} />
                      {t(value)}
                    </button>
                  );
                })}
              </nav>
              <div className="gamma-secondary-nav">
                <label htmlFor="gamma-module">{t(group)}</label>
                <select
                  id="gamma-module"
                  className="gamma-select"
                  value={moduleId}
                  onChange={event => navigate(event.target.value)}
                >
                  {GAMMA_MODULES.filter(
                    module => moduleGroup(module.id) === group
                  ).map(module => (
                    <option key={module.id} value={module.id}>
                      {module.label[lang]} · {module.sheet}
                    </option>
                  ))}
                </select>
                <span className="gamma-count">
                  {canConfigure ? t("configuration") : t("operational")}
                </span>
              </div>
            </div>
            <GammaChapters
              workbook={workbook}
              language={lang}
              moduleId={moduleId}
              onNavigate={navigate}
            />
            {moduleId === "dashboard" && (
              <GammaOverview
                workbook={workbook}
                language={lang}
                onNavigate={navigate}
              />
            )}
            {moduleId === "timeline" && (
              <GammaTimeline
                workbook={workbook}
                language={lang}
                onOpen={openRecord}
              />
            )}
            {moduleId === "programme" && (
              <div className="gamma-programme-summary">
                {[
                  "totalFund",
                  "openingDate",
                  "committeeWeight",
                  "tranche1Rate",
                  "tranche2Rate",
                  "tranche3Rate",
                ].map(key => {
                  const parameter =
                    workbook.rules?.parameters[
                      key as keyof NonNullable<
                        typeof workbook.rules
                      >["parameters"]
                    ];
                  if (!parameter) return null;
                  const value = programmeParameter(workbook, key);
                  return (
                    <div key={key}>
                      <span>{parameter.label[lang]}</span>
                      <strong>
                        {typeof value === "number"
                          ? key === "totalFund"
                            ? value.toLocaleString(gammaLocale(lang), {
                                style: "currency",
                                currency: "EUR",
                                maximumFractionDigits: 0,
                              })
                            : value.toLocaleString(gammaLocale(lang), {
                                style: "percent",
                                maximumFractionDigits: 0,
                              })
                          : typeof value === "string"
                            ? value.slice(0, 10)
                            : "—"}
                      </strong>
                      <p>
                        {t("proposed")} ·{" "}
                        {parameter.sourceStatus
                          ? gammaCatalogueLabel(parameter.sourceStatus, lang)
                          : t("sourcePending")}
                      </p>
                    </div>
                  );
                })}
              </div>
            )}
            {moduleId === "support-plan" &&
              Boolean(workbook.rules?.supportTemplates?.length) && (
                <section className="gamma-panel gamma-support-catalogue">
                  <details>
                    <summary>
                      {t("supportCatalogue")} ·{" "}
                      {workbook.rules?.supportTemplates?.length}
                    </summary>
                    <p>{t("supportCatalogueNote")}</p>
                    <div className="gamma-support-grid">
                      {workbook.rules?.supportTemplates?.map(template => (
                        <article key={template.id}>
                          <small>
                            {gammaCatalogueLabel(template.phase, lang)}
                            {template.criterionId
                              ? ` · ${template.criterionId}`
                              : ""}
                          </small>
                          <h3>{template.label[lang]}</h3>
                          <p>{template.support[lang]}</p>
                        </article>
                      ))}
                    </div>
                  </details>
                </section>
              )}
            {sourceNoteKey(moduleId) && !sections.length && (
              <p className="gamma-special-note">
                {t(sourceNoteKey(moduleId)!)}
              </p>
            )}
            {sections.length > 1 && (
              <div className="gamma-secondary-nav">
                <label htmlFor="gamma-section">{t("chapter")}</label>
                <select
                  id="gamma-section"
                  className="gamma-select"
                  value={visibleSections[0]?.id ?? ""}
                  onChange={event => {
                    if (confirmLeave()) {
                      setEditor(null);
                      setSectionId(event.target.value);
                    }
                  }}
                >
                  {sections.map(section => (
                    <option value={section.id} key={section.id}>
                      {section.title[lang]} · {section.rows.length}{" "}
                      {t("records")}
                    </option>
                  ))}
                </select>
              </div>
            )}
            <div className="gamma-sheet-list">
              {visibleSections.map(section => (
                <GammaRegister
                  key={`${editionId}-${section.id}`}
                  section={section}
                  language={lang}
                  canEdit={canEdit}
                  canConfigure={canConfigure}
                  onOpen={openRecord}
                  onCreate={newRecord}
                  onExportError={() => toast.error(t("downloadError"))}
                />
              ))}
            </div>
            {!sections.length && moduleId !== "dashboard" && (
              <div className="gamma-panel gamma-empty">
                {t("unavailableChapter")}
              </div>
            )}
          </>
        )}
        <GammaRecordDrawer
          editor={enabled ? editor : null}
          language={lang}
          canEdit={canEdit}
          canConfigure={canConfigure}
          pending={saveMutation.isPending}
          error={editorError}
          onChange={changeField}
          onClose={closeEditor}
          onSave={saveRecord}
          onRefresh={() => void compareCurrentVersion()}
          applicationFields={workbook?.rules?.applicationFields}
          assessmentReferences={workbook?.sections.filter(section =>
            ["assessment-criteria", "assessment-eligibility"].includes(
              section.id
            )
          )}
        />
        <Dialog
          open={showNewEdition && enabled}
          onOpenChange={open => {
            if (open || confirmLeave()) {
              setShowNewEdition(open);
              if (!open) {
                setEditionName("");
                setEditionError(null);
              }
            }
          }}
        >
          <DialogContent>
            <DialogHeader>
              <DialogTitle>{t("newEdition")}</DialogTitle>
              <DialogDescription>{t("sourceWarning")}</DialogDescription>
            </DialogHeader>
            <form
              className="gamma-edition-dialog"
              onSubmit={event => {
                event.preventDefault();
                void createEdition();
              }}
            >
              <label htmlFor="gamma-edition-name">{t("editionName")}</label>
              <Input
                id="gamma-edition-name"
                value={editionName}
                maxLength={160}
                onChange={event => setEditionName(event.target.value)}
                autoFocus
              />
              {editionError && (
                <p role="alert" className="gamma-error-inline">
                  {editionError}
                </p>
              )}
              <Button
                type="submit"
                disabled={!editionName.trim() || createMutation.isPending}
              >
                {createMutation.isPending ? t("saving") : t("createEdition")}
              </Button>
            </form>
          </DialogContent>
        </Dialog>
      </main>
    </AppLayout>
  );
}
