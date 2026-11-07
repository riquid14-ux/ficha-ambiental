import React from "react";
import { useEffect, useMemo, useRef, useState } from "react";
import { useBrandImage } from "@/hooks/useBrandImage";
import { StandPageHeader } from "@/components/stand/StandPageHeader";
import { useLanguage } from "@/contexts/LanguageContext";
import { useProject } from "@/contexts/ProjectContext";
import AppLayout from "@/components/AppLayout";
import { Button } from "@/components/ui/button";
import { Save, Loader2, AlertTriangle } from "lucide-react";
import { trpc } from "@/lib/trpc";
import {
  sin01StateSchema,
  type Sin01State,
  type Sin01Workspace,
} from "@shared/sin01-certifications";
import { sin01T } from "@/lib/sin01-certifications-text";
import {
  Sin01Panel,
  Sin01Notice,
  Sin01Select,
  Sin01Calendar,
} from "@/components/certifications/Sin01Common";
import { Sin01EedPanel } from "@/components/certifications/Sin01EedPanel";
import { Sin01LeedPanel } from "@/components/certifications/Sin01LeedPanel";
import { Sin01CelePanel } from "@/components/certifications/Sin01CelePanel";
import {
  Sin01EvidencePanel,
  sin01ReadFileBase64,
} from "@/components/certifications/Sin01EvidencePanel";
import "@/components/certifications/sin01-certifications.css";
import { Sin01OverviewCards } from "@/components/certifications/Sin01OverviewCards";
import { Sin01ReadinessPanel } from "@/components/certifications/Sin01ReadinessPanel";
import type { Sin01Regime } from "@shared/sin01-certification-readiness";
export { Sin01OverviewCards } from "@/components/certifications/Sin01OverviewCards";
type Tab = "overview" | "eed" | "leed" | "cele";
export function sin01ShouldGuardLink(
  anchor: HTMLAnchorElement,
  currentHref: string
): boolean {
  if (
    anchor.hasAttribute("download") ||
    anchor.dataset.sin01Download === "true" ||
    anchor.target === "_blank" ||
    /^(blob:|mailto:|tel:|javascript:)/i.test(anchor.href)
  )
    return false;
  const next = new URL(anchor.href, currentHref);
  const current = new URL(currentHref);
  return (
    next.origin !== current.origin ||
    next.pathname !== current.pathname ||
    next.search !== current.search
  );
}
export default function Certifications() {
  const { language } = useLanguage();
  const t = sin01T(language);
  const {
    activeProject,
    setActiveProjectId,
    loading: projectsLoading,
  } = useProject();
  const image = useBrandImage("certificacoes");
  const utils = trpc.useUtils();
  const [year, setYear] = useState(() => new Date().getFullYear());
  const [tab, setTab] = useState<Tab>("overview");
  const [workspace, setWorkspace] = useState<Sin01Workspace | null>(null);
  const [draft, setDraft] = useState<Sin01State | null>(null);
  const [dirty, setDirty] = useState(false);
  const [transientDirty, setTransientDirty] = useState(false);
  const [evidenceDirty, setEvidenceDirty] = useState(false);
  const [errorKey, setErrorKey] = useState<"saveError" | "conflict" | null>(
    null
  );
  const [busy, setBusy] = useState(false);
  const authorized =
    activeProject?.code === "SIN01" && activeProject.active === 1;
  const projectId = authorized ? activeProject.id : 0;
  const scopeKey = `${projectId}:${year}`;
  const scopeRef = useRef(scopeKey);
  scopeRef.current = scopeKey;
  const draftRef = useRef(draft);
  draftRef.current = draft;
  const workspaceRef = useRef(workspace);
  workspaceRef.current = workspace;
  const dirtyRef = useRef(dirty || transientDirty || evidenceDirty);
  dirtyRef.current = dirty || transientDirty || evidenceDirty;
  const busyRef = useRef(busy);
  busyRef.current = busy;
  const previousProject = useRef<number | null>(activeProject?.id ?? null);
  const loadedKey = useRef<string | null>(null);
  const input = useMemo(() => ({ projectId, year }), [projectId, year]);
  const query = trpc.sin01Certifications.workspace.useQuery(input, {
    enabled: authorized,
    refetchOnWindowFocus: false,
  });
  const saveMutation = trpc.sin01Certifications.save.useMutation();
  const uploadMutation = trpc.sin01Certifications.uploadEvidence.useMutation();
  function adopt(next: Sin01Workspace) {
    workspaceRef.current = next;
    draftRef.current = structuredClone(next.state);
    loadedKey.current = `${next.projectId}:${next.year}`;
    setWorkspace(next);
    setDraft(draftRef.current);
    setDirty(false);
    setErrorKey(null);
    dirtyRef.current = transientDirty || evidenceDirty;
    utils.sin01Certifications.workspace.setData(
      { projectId: next.projectId, year: next.year },
      next
    );
  }
  useEffect(() => {
    const id = activeProject?.id ?? null;
    if (id === previousProject.current) return;
    const old = previousProject.current;
    if (
      (dirtyRef.current || busyRef.current) &&
      !window.confirm(t("discard"))
    ) {
      setActiveProjectId(old);
      return;
    }
    previousProject.current = id;
    loadedKey.current = null;
    setWorkspace(null);
    setDraft(null);
    setDirty(false);
    setTransientDirty(false);
    setEvidenceDirty(false);
    setErrorKey(null);
    dirtyRef.current = false;
  }, [activeProject?.id, setActiveProjectId, language]);
  useEffect(() => {
    const next = query.data;
    if (
      !next ||
      next.projectId !== projectId ||
      next.year !== year ||
      next.projectCode !== "SIN01"
    )
      return;
    if (loadedKey.current === scopeKey && (dirtyRef.current || busyRef.current))
      return;
    if (
      loadedKey.current === scopeKey &&
      workspaceRef.current?.revision === next.revision
    )
      return;
    adopt(next);
  }, [query.data, projectId, year, scopeKey]);
  useEffect(() => {
    const unload = (event: BeforeUnloadEvent) => {
      if (dirtyRef.current || busyRef.current) {
        event.preventDefault();
        event.returnValue = "";
      }
    };
    const click = (event: MouseEvent) => {
      if (
        event.defaultPrevented ||
        event.button !== 0 ||
        event.metaKey ||
        event.ctrlKey ||
        event.shiftKey ||
        event.altKey ||
        !(dirtyRef.current || busyRef.current)
      )
        return;
      const anchor = (event.target as Element)?.closest?.("a");
      if (
        anchor &&
        sin01ShouldGuardLink(anchor, window.location.href) &&
        !window.confirm(t("discard"))
      ) {
        event.preventDefault();
        event.stopImmediatePropagation();
      }
    };
    const previousHref = window.location.href;
    let restoring = false;
    const pop = () => {
      if (restoring) {
        restoring = false;
        return;
      }
      if (
        (dirtyRef.current || busyRef.current) &&
        !window.confirm(t("discard"))
      ) {
        history.pushState(null, "", previousHref);
        restoring = true;
        window.dispatchEvent(new PopStateEvent("popstate"));
      }
    };
    window.addEventListener("beforeunload", unload);
    document.addEventListener("click", click, true);
    window.addEventListener("popstate", pop);
    return () => {
      window.removeEventListener("beforeunload", unload);
      document.removeEventListener("click", click, true);
      window.removeEventListener("popstate", pop);
    };
  }, [language]);
  const scoped =
    !!workspace &&
    workspace.projectId === projectId &&
    workspace.year === year &&
    authorized;
  const canEdit = scoped && workspace.canEdit;
  const change = (next: Sin01State) => {
    if (!canEdit || busyRef.current) return;
    draftRef.current = next;
    setDraft(next);
    setDirty(true);
    dirtyRef.current = true;
  };
  async function persist(): Promise<Sin01Workspace> {
    const current = workspaceRef.current;
    const state = draftRef.current;
    const requestScope = scopeRef.current;
    if (
      !current ||
      !state ||
      !current.canEdit ||
      requestScope !== `${current.projectId}:${current.year}`
    )
      throw new Error("Unavailable workspace");
    if (!sin01StateSchema.safeParse(state).success) {
      setErrorKey("saveError");
      throw new Error("Invalid state");
    }
    try {
      const next = await saveMutation.mutateAsync({
        projectId: current.projectId,
        year: current.year,
        expectedRevision: current.revision,
        state,
      });
      if (scopeRef.current === requestScope) adopt(next);
      void utils.sin01Certifications.workspace
        .invalidate({ projectId: current.projectId, year: current.year })
        .catch(() => undefined);
      return next;
    } catch (error) {
      if (scopeRef.current === requestScope)
        setErrorKey(
          (error as { data?: { code?: string } }).data?.code === "CONFLICT"
            ? "conflict"
            : "saveError"
        );
      throw error;
    }
  }
  async function save() {
    if (busyRef.current) return;
    busyRef.current = true;
    setBusy(true);
    try {
      await persist();
    } catch {
      /* Persistent inline error retains draft. */
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  }
  async function upload(file: File, title: string) {
    if (busyRef.current) throw new Error("Busy");
    const requestScope = scopeRef.current;
    busyRef.current = true;
    setBusy(true);
    try {
      let current = workspaceRef.current;
      if (dirty) current = await persist();
      if (!current || !current.canEdit || scopeRef.current !== requestScope)
        throw new Error("Scope changed");
      const fileBase64 = await sin01ReadFileBase64(file);
      if (scopeRef.current !== requestScope) throw new Error("Scope changed");
      const next = await uploadMutation.mutateAsync({
        projectId: current.projectId,
        year: current.year,
        expectedRevision: current.revision,
        title,
        filename: file.name,
        mimeType: file.type as
          | "application/pdf"
          | "image/png"
          | "image/jpeg"
          | "image/webp",
        fileBase64,
      });
      if (scopeRef.current === requestScope) adopt(next);
      void utils.sin01Certifications.workspace
        .invalidate({ projectId: current.projectId, year: current.year })
        .catch(() => undefined);
    } catch (error) {
      if (
        (error as { data?: { code?: string } }).data?.code === "CONFLICT" &&
        scopeRef.current === requestScope
      )
        setErrorKey("conflict");
      throw error;
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  }
  const changeYear = (value: string) => {
    if (busyRef.current || Number(value) === year) return;
    if (dirtyRef.current && !window.confirm(t("discard"))) return;
    loadedKey.current = null;
    setWorkspace(null);
    setDraft(null);
    setDirty(false);
    setTransientDirty(false);
    setEvidenceDirty(false);
    dirtyRef.current = false;
    setErrorKey(null);
    setYear(Number(value));
  };
  const openDetail = (regime: Sin01Regime, targetId?: string) => {
    setTab(regime);
    requestAnimationFrame(() => {
      const target = document.getElementById(
        targetId ?? `sin01-panel-${regime}`
      );
      if (target instanceof HTMLDetailsElement) target.open = true;
      target?.scrollIntoView?.({ block: "start" });
      const focus =
        target instanceof HTMLDetailsElement
          ? target.querySelector("summary")
          : target;
      (focus as HTMLElement | null)?.focus({ preventScroll: true });
    });
  };
  const selectAction = (regime: Sin01Regime, id: string) =>
    openDetail(regime, `sin01-check-${id}`);
  return (
    <AppLayout>
      <div className="sin01-certifications sin01-stack">
        <StandPageHeader
          eyebrow={t("eyebrow")}
          title={t("title")}
          description={t("subtitle")}
          context="SIN01"
          tone="operations"
          image={image.url}
          imagePosition={image.position}
          imageMode={image.mode}
          actions={
            <Sin01Select
              label={t("year")}
              value={String(year)}
              onChange={changeYear}
              disabled={busy}
              options={Array.from({ length: 11 }, (_, i) => {
                const value = new Date().getFullYear() - 5 + i;
                return { value: String(value), label: String(value) };
              })}
            />
          }
        />
        {projectsLoading ? (
          <Sin01Notice>{t("loading")}</Sin01Notice>
        ) : !authorized ? (
          <Sin01Notice>{t("scope")}</Sin01Notice>
        ) : query.isError && !scoped ? (
          <div role="alert">
            <Sin01Notice danger>
              {t("loadError")}
              <Button variant="outline" onClick={() => query.refetch()}>
                {t("retry")}
              </Button>
            </Sin01Notice>
          </div>
        ) : !scoped || !draft ? (
          <Sin01Notice>
            <Loader2 className="animate-spin" size={18} />
            {t("loading")}
          </Sin01Notice>
        ) : (
          <>
            <div className="sin01-save-strip">
              <div role="status" aria-live="polite">
                <span
                  className={`sin01-save-dot ${dirty || transientDirty || evidenceDirty ? "is-dirty" : ""}`}
                />
                {!canEdit
                  ? t("readonly")
                  : busy
                    ? t("saving")
                    : dirty || transientDirty || evidenceDirty
                      ? t("unsaved")
                      : workspace.updatedAt
                        ? t("saved")
                        : t("noData")}
                <small>
                  {t("revision")} {workspace.revision}
                  {workspace.updatedAt &&
                    ` · ${t("updated")}: ${new Date(workspace.updatedAt).toLocaleString(language === "en" ? "en-GB" : "pt-PT")}${workspace.updatedBy ? ` · ${workspace.updatedBy}` : ""}`}
                </small>
              </div>
              <Button disabled={!canEdit || busy || !dirty} onClick={save}>
                {busy ? (
                  <Loader2 size={16} className="animate-spin" />
                ) : (
                  <Save size={16} />
                )}
                {t(busy ? "saving" : "save")}
              </Button>
            </div>
            {errorKey && (
              <div role="alert">
                <Sin01Notice danger>
                  <AlertTriangle size={18} />
                  {t(errorKey)}
                  <div className="sin01-actions">
                    <Button variant="outline" disabled={busy} onClick={save}>
                      {t("retry")}
                    </Button>
                    <Button
                      variant="ghost"
                      disabled={busy}
                      onClick={async () => {
                        if (!window.confirm(t("discard"))) return;
                        const requestScope = scopeRef.current;
                        const result = await query.refetch();
                        if (scopeRef.current === requestScope && result.data) {
                          setTransientDirty(false);
                          setEvidenceDirty(false);
                          adopt(result.data);
                        }
                      }}
                    >
                      {t("reload")}
                    </Button>
                  </div>
                </Sin01Notice>
              </div>
            )}
            <Sin01OverviewCards
              state={draft}
              language={language}
              year={year}
              onSelect={value =>
                value === "overview" ? setTab(value) : openDetail(value)
              }
              onInspect={(regime, section) =>
                openDetail(regime, `sin01-${section}-${regime}`)
              }
              onAction={selectAction}
            />
            <nav className="sin01-tabs" role="tablist" aria-label={t("title")}>
              {(["overview", "eed", "leed", "cele"] as const).map(value => (
                <button
                  key={value}
                  role="tab"
                  id={`sin01-tab-${value}`}
                  aria-selected={tab === value}
                  aria-controls={`sin01-panel-${value}`}
                  tabIndex={tab === value ? 0 : -1}
                  onClick={() => setTab(value)}
                  onKeyDown={event => {
                    const values = ["overview", "eed", "leed", "cele"] as const;
                    const index = values.indexOf(value);
                    const next =
                      event.key === "ArrowRight"
                        ? values[(index + 1) % values.length]
                        : event.key === "ArrowLeft"
                          ? values[(index + values.length - 1) % values.length]
                          : event.key === "Home"
                            ? values[0]
                            : event.key === "End"
                              ? values[values.length - 1]
                              : null;
                    if (!next) return;
                    event.preventDefault();
                    setTab(next);
                    document.getElementById(`sin01-tab-${next}`)?.focus();
                  }}
                >
                  {value === "overview" ? t("overview") : value.toUpperCase()}
                </button>
              ))}
            </nav>
            <div
              role="tabpanel"
              id="sin01-panel-overview"
              aria-labelledby="sin01-tab-overview"
              hidden={tab !== "overview"}
            >
              <div className="sin01-stack">
                <Sin01Calendar year={year} language={language} />
                <Sin01Panel
                  title={t("integrations")}
                  description={t("integrationsHelp")}
                />
              </div>
            </div>
            <div
              role="tabpanel"
              id="sin01-panel-eed"
              aria-labelledby="sin01-tab-eed"
              hidden={tab !== "eed"}
              tabIndex={-1}
            >
              <Sin01ReadinessPanel
                state={draft}
                regime="eed"
                year={year}
                language={language}
                onSelectAction={id => selectAction("eed", id)}
              />
              <Sin01EedPanel
                key={`eed-${scopeKey}`}
                state={draft}
                year={year}
                language={language}
                disabled={!canEdit || busy}
                onChange={change}
              />
            </div>
            <div
              role="tabpanel"
              id="sin01-panel-leed"
              aria-labelledby="sin01-tab-leed"
              hidden={tab !== "leed"}
              tabIndex={-1}
            >
              <Sin01ReadinessPanel
                state={draft}
                regime="leed"
                year={year}
                language={language}
                onSelectAction={id => selectAction("leed", id)}
              />
              <Sin01LeedPanel
                key={`leed-${scopeKey}`}
                state={draft}
                language={language}
                disabled={!canEdit || busy}
                onChange={change}
              />
            </div>
            <div
              role="tabpanel"
              id="sin01-panel-cele"
              aria-labelledby="sin01-tab-cele"
              hidden={tab !== "cele"}
              tabIndex={-1}
            >
              <Sin01ReadinessPanel
                state={draft}
                regime="cele"
                year={year}
                language={language}
                onSelectAction={id => selectAction("cele", id)}
              />
              <Sin01CelePanel
                key={`cele-${scopeKey}`}
                state={draft}
                year={year}
                language={language}
                disabled={!canEdit || busy}
                onChange={change}
                onTransientDirty={setTransientDirty}
              />
            </div>
            <Sin01EvidencePanel
              key={`evidence-${scopeKey}`}
              evidence={draft.evidence}
              language={language}
              disabled={!canEdit || busy}
              uploading={busy}
              onUpload={upload}
              onTransientDirty={setEvidenceDirty}
            />
          </>
        )}
      </div>
    </AppLayout>
  );
}
