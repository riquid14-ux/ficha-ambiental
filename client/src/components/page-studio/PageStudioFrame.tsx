import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  Settings2,
  Save,
  RefreshCw,
  Eye,
  X,
  ArrowLeft,
  Database,
  ArrowUpRight,
  RotateCcw,
} from "lucide-react";
import { useAuth } from "@/_core/hooks/useAuth";
import { useProject } from "@/contexts/ProjectContext";
import LanguageContext, { useLanguage } from "@/contexts/LanguageContext";
import { trpc } from "@/lib/trpc";
import {
  normalizeStudioRoute,
  pageDocumentSchema,
  type PageDocument,
} from "@shared/page-studio";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { StudioDocumentEditor } from "./StudioDocumentEditor";
import {
  StudioPageTextsEditor,
  type StudioPageText,
} from "./StudioPageTextsEditor";
import { StudioDocumentHeading, StudioDocumentWidgets } from "./StudioContent";
import {
  OperationStudioPagesEditor,
  useOperationPagesDraft,
} from "./OperationStudioNavigation";
import {
  useStudioTranslationPreview,
  useStudioPageTexts,
  useStudioBaseLanguage,
} from "./StudioLanguageBoundary";
import {
  canUseOperationStudio,
  isRevisionConflict,
  pageTranslator,
  studioError,
  type StudioLanguage,
} from "./model";
import "./studio-workspace.css";

export type PageStudioFrameProps = {
  children: React.ReactNode;
  projectId: number | null;
  route: string;
};
type NativeTool = { element: HTMLElement; label: string };

export function PageStudioFrame(props: PageStudioFrameProps) {
  const { user, loading } = useAuth();
  const route = normalizeStudioRoute(props.route);
  if (!user || loading || !route) return <>{props.children}</>;
  return (
    <ScopedStudioFrame
      key={`${user.id}:${user.role}:${props.projectId ?? "global"}:${route}`}
      {...props}
      route={route}
    />
  );
}

function ScopedStudioFrame({
  children,
  projectId,
  route,
}: PageStudioFrameProps) {
  const { user, loading: authLoading } = useAuth();
  const { activeProject, loading: projectLoading } = useProject();
  const parentLanguage = useLanguage();
  const baseLanguage = useStudioBaseLanguage();
  const language = baseLanguage.language;
  const pt = language === "pt";
  const isAdmin = user?.role === "admin";
  const isCustom = route.startsWith("/operacao/p/");
  const operationAvailable =
    !projectLoading &&
    activeProject?.id === projectId &&
    canUseOperationStudio(user?.role, activeProject);
  const sessionReady = !!user && !authLoading && !user.mustChangePassword;
  const customPages = trpc.pageStudio.listOperationPages.useQuery(
    { projectId: projectId ?? 0 },
    {
      enabled: sessionReady && isCustom && operationAvailable,
      retry: false,
      staleTime: 0,
      refetchOnMount: "always",
    }
  );
  const customPage =
    isCustom && customPages.isFetchedAfterMount && !customPages.error
      ? customPages.data?.pages.find(
          page => `/operacao/p/${page.slug}` === route
        )
      : undefined;
  const allowed =
    sessionReady &&
    (!isCustom ||
      (operationAvailable && !!customPage && (customPage.enabled || isAdmin)));
  const query = trpc.pageStudio.getPage.useQuery(
    { projectId, route },
    {
      enabled: allowed,
      retry: false,
      refetchOnWindowFocus: false,
      staleTime: 0,
      refetchOnMount: "always",
    }
  );
  const envelope =
    allowed && query.isFetchedAfterMount && !query.error
      ? query.data
      : undefined;
  const operationDraft = useOperationPagesDraft();
  const [draft, setDraft] = useState<PageDocument | null>(null);
  const [revision, setRevision] = useState(0);
  const [dirty, setDirty] = useState(false);
  const [open, setOpen] = useState(false);
  const [pagePreview, setPagePreview] = useState(false);
  const [previewLanguage, setPreviewLanguage] =
    useState<StudioLanguage>(language);
  const [tab, setTab] = useState("texts");
  const [mobileView, setMobileView] = useState<"editor" | "page">("editor");
  const [texts, setTexts] = useState<StudioPageText[]>([]);
  const [tools, setTools] = useState<NativeTool[]>([]);
  const [error, setError] = useState("");
  const [conflict, setConflict] = useState(false);
  const [saved, setSaved] = useState(false);
  const coreRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const utils = trpc.useUtils();
  const mutation = trpc.pageStudio.savePage.useMutation();
  const setTranslationPreview = useStudioTranslationPreview();
  const { getTexts } = useStudioPageTexts();
  const previewing = isAdmin && (open || pagePreview);
  useEffect(() => {
    setTranslationPreview(
      previewing ? draft : null,
      previewing ? previewLanguage : undefined
    );
    return () => setTranslationPreview(null);
  }, [previewing, draft, previewLanguage, setTranslationPreview]);
  useEffect(() => {
    if (envelope && draft === null) {
      setDraft(envelope.document);
      setRevision(envelope.revision);
    }
  }, [envelope, draft]);
  useEffect(() => {
    if (!open) return;
    const oldOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    closeRef.current?.focus();
    const escape = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !event.isComposing) {
        setOpen(false);
        setPagePreview(false);
        triggerRef.current?.focus();
      }
    };
    window.addEventListener("keydown", escape);
    return () => {
      document.body.style.overflow = oldOverflow;
      window.removeEventListener("keydown", escape);
    };
  }, [open]);
  useEffect(() => {
    if (!dirty && !operationDraft.dirty) return;
    const warn = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty, operationDraft.dirty]);
  const change = (next: PageDocument) => {
    setDraft(next);
    setDirty(true);
    setSaved(false);
    setError("");
  };
  const shownDocument = previewing && draft ? draft : envelope?.document;
  const displayLanguage = previewing
    ? previewLanguage
    : parentLanguage.language;
  const overrideT = useMemo(
    () =>
      shownDocument
        ? pageTranslator(shownDocument, displayLanguage, parentLanguage.t)
        : parentLanguage.t,
    [shownDocument, displayLanguage, parentLanguage.t]
  );
  const openEditor = () => {
    const root = coreRef.current;
    const normalizeText = (value: string) => value.replace(/\s+/g, " ").trim();
    const visibleTexts = new Set<string>();
    if (root) {
      const walker = document.createTreeWalker(root, 4);
      while (walker.nextNode()) {
        const text = normalizeText(walker.currentNode.textContent ?? "");
        if (text) visibleTexts.add(text);
      }
      root
        .querySelectorAll("[aria-label], [placeholder], [title]")
        .forEach(element => {
          for (const name of ["aria-label", "placeholder", "title"]) {
            const text = normalizeText(element.getAttribute(name) ?? "");
            if (text) visibleTexts.add(text);
          }
        });
    }
    setTexts(
      getTexts().filter(text =>
        [parentLanguage.t(text.key), text.pt, text.en].some(value =>
          visibleTexts.has(normalizeText(value))
        )
      )
    );
    setTools(
      Array.from(
        root?.querySelectorAll<HTMLElement>("[data-studio-action]") ?? []
      )
        .filter(el => !el.hasAttribute("disabled") && !el.closest("[hidden]"))
        .map(element => ({
          element,
          label:
            element.getAttribute(`data-studio-label-${language}`) ||
            element.textContent?.trim() ||
            "",
        }))
    );
    setPreviewLanguage(language);
    setPagePreview(false);
    setMobileView("editor");
    setOpen(true);
  };
  const closeEditor = () => {
    setOpen(false);
    setPagePreview(false);
    requestAnimationFrame(() => triggerRef.current?.focus());
  };
  const save = async () => {
    if (
      !isAdmin ||
      !allowed ||
      !draft ||
      !envelope ||
      conflict ||
      mutation.isPending
    )
      return;
    const parsed = pageDocumentSchema.safeParse(draft);
    if (!parsed.success) {
      setError(
        pt
          ? "Reveja os campos assinalados e os limites: 12 blocos, 100 linhas por bloco, 100 textos e 55 KB. Linhas sem valor devem ser preenchidas ou removidas."
          : "Review the fields and limits: 12 blocks, 100 rows per block, 100 texts and 55 KB. Fill or remove rows with missing values."
      );
      return;
    }
    try {
      const result = await mutation.mutateAsync({
        projectId,
        route,
        expectedRevision: revision,
        document: parsed.data,
      });
      utils.pageStudio.getPage.setData({ projectId, route }, result);
      setDraft(result.document);
      setRevision(result.revision);
      setDirty(false);
      setError("");
      setConflict(false);
      setSaved(true);
    } catch (err) {
      setError(studioError(err));
      setConflict(isRevisionConflict(err));
    }
  };
  const reload = async () => {
    if (
      !allowed ||
      !isAdmin ||
      (dirty &&
        !window.confirm(
          pt
            ? "Substituir o rascunho pela versão guardada?"
            : "Replace this draft with the saved version?"
        ))
    )
      return;
    const result = await query.refetch();
    if (result.data && !result.error) {
      setDraft(result.data.document);
      setRevision(result.data.revision);
      setDirty(false);
      setError("");
      setConflict(false);
      setSaved(false);
    } else setError(studioError(result.error));
  };
  const discard = () => {
    if (
      !envelope ||
      !window.confirm(
        pt
          ? "Descartar as alterações editoriais não guardadas? A navegação das abas não será alterada."
          : "Discard unsaved editorial changes? Page navigation will not change."
      )
    )
      return;
    setDraft(envelope.document);
    setDirty(false);
    setError("");
    setSaved(false);
    // A stale revision still requires an explicit fresh read before another save.
  };
  const scope =
    projectId === null
      ? pt
        ? "Todos os projetos"
        : "All projects"
      : activeProject?.code || `${pt ? "Projeto" : "Project"} ${projectId}`;
  const status = saved
    ? pt
      ? "Alterações guardadas e publicadas nesta página."
      : "Changes saved and published on this page."
    : dirty
      ? pt
        ? "Rascunho não publicado"
        : "Unpublished draft"
      : pt
        ? "Sem alterações por guardar"
        : "No unsaved changes";
  return (
    <LanguageContext.Provider
      value={{ ...parentLanguage, language: displayLanguage, t: overrideT }}
    >
      {isAdmin && !open && (
        <div className="mb-4 flex flex-wrap items-center justify-end gap-2">
          {pagePreview && (
            <>
              <span className="mr-auto rounded-md bg-amber-50 px-3 py-2 text-xs text-amber-950">
                {pt
                  ? "Pré-visualização privada — não publicada"
                  : "Private preview — unpublished"}
              </span>
              <Button
                size="sm"
                variant="outline"
                onClick={() => setPagePreview(false)}
              >
                <X />
                {pt ? "Terminar preview" : "End preview"}
              </Button>
            </>
          )}
          {(dirty || operationDraft.dirty) && !pagePreview && (
            <span className="mr-auto text-sm text-muted-foreground">
              {pt
                ? "Rascunho nesta sessão · reabra para continuar"
                : "Session draft · reopen to continue"}
            </span>
          )}
          <Button
            ref={triggerRef}
            size="sm"
            variant="outline"
            onClick={openEditor}
            aria-label={pt ? "Abrir Studio da página" : "Open page Studio"}
          >
            <Settings2 />
            {pt ? "Editar página" : "Edit page"}
          </Button>
        </div>
      )}
      <div
        className="studio-workspace"
        data-editing={open}
        data-mobile-view={mobileView}
      >
        {isAdmin && open && (
          <aside
            className="studio-editor"
            aria-label={pt ? "Editor da página" : "Page editor"}
          >
            <header className="studio-editor-header">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                    NorthStart · {scope}
                  </p>
                  <h2 className="mt-1 flex items-center gap-2 text-xl font-semibold">
                    <Settings2 className="size-5" />
                    {pt ? "Editar esta página" : "Edit this page"}
                  </h2>
                </div>
                <Button
                  ref={closeRef}
                  size="icon"
                  variant="ghost"
                  onClick={closeEditor}
                  aria-label={
                    pt
                      ? "Fechar editor e voltar à página"
                      : "Close editor and return to page"
                  }
                >
                  <X />
                </Button>
              </div>
              <p className="mt-2 text-sm text-muted-foreground">
                {pt
                  ? "A página real está ao lado. As alterações só ficam disponíveis aos outros depois de guardar."
                  : "The real page is alongside. Changes are shared only after saving."}
              </p>
              <p className="mt-2 break-all font-mono text-xs text-muted-foreground">
                {route} · {pt ? "Revisão" : "Revision"} {revision}
              </p>
            </header>
            <div className="studio-mobile-switch">
              <Button
                size="sm"
                variant="outline"
                onClick={() => setMobileView("page")}
              >
                <Eye />
                {pt ? "Ver página com o rascunho" : "View page with draft"}
              </Button>
            </div>
            <div className="studio-editor-body">
              {(error || query.error || customPages.error) && (
                <div
                  role="alert"
                  className="mb-4 space-y-3 rounded-lg border border-destructive p-4 text-sm"
                >
                  <p>
                    {conflict
                      ? pt
                        ? "Outro administrador alterou esta página. O seu rascunho foi preservado; recarregue explicitamente antes de voltar a guardar."
                        : "Another administrator changed this page. Your draft was preserved; explicitly reload before saving again."
                      : error ||
                        query.error?.message ||
                        customPages.error?.message}
                  </p>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={reload}
                    disabled={!allowed || mutation.isPending}
                  >
                    <RefreshCw />
                    {pt ? "Recarregar versão guardada" : "Reload saved version"}
                  </Button>
                </div>
              )}
              {!draft ? (
                <p
                  role="status"
                  className="rounded-lg border border-dashed p-5 text-sm"
                >
                  {query.error || customPages.error
                    ? pt
                      ? "Não foi possível carregar a configuração desta página."
                      : "Page settings could not be loaded."
                    : pt
                      ? "A carregar a configuração existente…"
                      : "Loading existing settings…"}
                </p>
              ) : (
                <Tabs value={tab} onValueChange={setTab}>
                  <TabsList className="mb-5 grid h-auto w-full grid-cols-2 gap-1">
                    <TabsTrigger value="texts">
                      {pt ? "Textos existentes" : "Existing texts"}
                    </TabsTrigger>
                    <TabsTrigger value="content">
                      {pt ? "Adicionar conteúdo" : "Add content"}
                    </TabsTrigger>
                    <TabsTrigger value="data">
                      {pt ? "Dados e gráficos" : "Data and charts"}
                    </TabsTrigger>
                    {operationAvailable && projectId !== null && (
                      <TabsTrigger value="operation">
                        {pt ? "Abas Operação" : "Operation pages"}
                      </TabsTrigger>
                    )}
                  </TabsList>
                  <TabsContent value="texts">
                    <fieldset disabled={mutation.isPending}>
                      <StudioPageTextsEditor
                        document={draft}
                        onChange={change}
                        language={language}
                        texts={texts}
                      />
                    </fieldset>
                  </TabsContent>
                  <TabsContent value="content">
                    <p className="mb-5 rounded-lg border p-3 text-sm text-muted-foreground">
                      {pt
                        ? "Estes blocos complementam a página: o cabeçalho adicional fica acima e os blocos abaixo do conteúdo existente. Não duplicam nem substituem os dados do módulo."
                        : "These blocks extend the page: an additional heading above and blocks below its existing content. They do not duplicate or replace module data."}
                    </p>
                    <fieldset disabled={mutation.isPending}>
                      <StudioDocumentEditor
                        document={draft}
                        onChange={change}
                        language={language}
                      />
                    </fieldset>
                  </TabsContent>
                  <TabsContent value="data">
                    <section className="space-y-4">
                      <h3 className="flex items-center gap-2 text-base font-semibold">
                        <Database className="size-4" />
                        {pt
                          ? "Usar as fontes que já existem"
                          : "Use the existing data sources"}
                      </h3>
                      <p className="text-sm leading-relaxed text-muted-foreground">
                        {pt
                          ? "Os gráficos e números que vê na página continuam ligados aos dados do módulo. Para os atualizar, use as ferramentas originais abaixo. Não tem de copiar valores para um bloco manual."
                          : "The charts and numbers on the page stay connected to module data. Use the original tools below to update them. There is no need to copy values into a manual block."}
                      </p>
                      {tools.map((tool, i) => (
                        <Button
                          className="h-auto w-full justify-between whitespace-normal py-3 text-left"
                          variant="outline"
                          key={i}
                          onClick={() => {
                            closeEditor();
                            requestAnimationFrame(() => {
                              tool.element.scrollIntoView?.({
                                block: "center",
                              });
                              tool.element.click();
                            });
                          }}
                        >
                          {tool.label}
                          <ArrowUpRight className="size-4 shrink-0" />
                        </Button>
                      ))}
                      {!tools.length && (
                        <div className="rounded-lg border border-dashed p-4 text-sm">
                          {pt
                            ? "Esta página não expõe um editor de dados direto. Feche o editor para usar os filtros e as ações habituais do módulo. Os resultados calculados não são alterados por texto editorial."
                            : "This page has no direct data editor. Close this editor to use its usual filters and module actions. Editorial text does not change calculated results."}
                        </div>
                      )}
                      <p className="text-xs leading-relaxed text-muted-foreground">
                        {pt
                          ? "Abrir uma ferramenta termina o preview. O rascunho editorial mantém-se enquanto ficar nesta página; guarde-o antes de navegar para outra. Este editor não cria integrações externas nem fórmulas de cálculo."
                          : "Opening a tool ends preview. Your editorial draft remains while you stay on this page; save before navigating elsewhere. This editor does not create external integrations or calculation formulas."}
                      </p>
                    </section>
                  </TabsContent>
                  {operationAvailable && projectId !== null && (
                    <TabsContent value="operation">
                      <OperationStudioPagesEditor
                        key={`${user?.id}:${projectId}`}
                        projectId={projectId}
                        language={language}
                        state={operationDraft}
                      />
                    </TabsContent>
                  )}
                </Tabs>
              )}
            </div>
            <footer className="studio-editor-footer">
              <p role="status" className="text-sm">
                {tab === "operation"
                  ? operationDraft.dirty
                    ? pt
                      ? "Navegação com alterações por guardar"
                      : "Navigation has unsaved changes"
                    : pt
                      ? "A navegação é guardada nesta área."
                      : "Save navigation within this section."
                  : status}
              </p>
              {tab !== "operation" && (
                <div className="flex flex-wrap gap-2">
                  <Button
                    className="flex-1"
                    onClick={save}
                    disabled={
                      !draft ||
                      !envelope ||
                      !allowed ||
                      conflict ||
                      !dirty ||
                      mutation.isPending
                    }
                  >
                    <Save />
                    {mutation.isPending
                      ? pt
                        ? "A guardar…"
                        : "Saving…"
                      : pt
                        ? "Guardar alterações"
                        : "Save changes"}
                  </Button>
                  <Button
                    variant="outline"
                    onClick={discard}
                    disabled={!dirty || mutation.isPending}
                    aria-label={
                      pt
                        ? "Descartar alterações editoriais"
                        : "Discard editorial changes"
                    }
                  >
                    <RotateCcw />
                  </Button>
                </div>
              )}
              <Button variant="ghost" onClick={closeEditor} className="w-full">
                <ArrowLeft />
                {pt ? "Voltar à página" : "Return to page"}
              </Button>
            </footer>
          </aside>
        )}
        <section
          className="studio-live-page"
          aria-label={
            open
              ? pt
                ? "Página real com pré-visualização privada"
                : "Real page with private preview"
              : undefined
          }
        >
          {open && (
            <div className="studio-live-toolbar">
              <div>
                <p className="text-sm font-semibold">
                  {pt
                    ? "Página real · pré-visualização privada"
                    : "Real page · private preview"}
                </p>
                <p className="text-xs text-muted-foreground">
                  {pt
                    ? "Dados atuais, sem duplicação. Ações da página suspensas durante a edição."
                    : "Current data, no duplication. Page actions are paused while editing."}
                </p>
              </div>
              <div className="flex flex-wrap gap-1">
                {(["pt", "en"] as const).map(lang => (
                  <Button
                    key={lang}
                    size="sm"
                    variant={previewLanguage === lang ? "default" : "outline"}
                    onClick={() => setPreviewLanguage(lang)}
                    aria-label={`${pt ? "Pré-visualizar em" : "Preview in"} ${lang.toUpperCase()}`}
                    aria-pressed={previewLanguage === lang}
                  >
                    {lang.toUpperCase()}
                  </Button>
                ))}
                <Button
                  size="sm"
                  variant="outline"
                  className="studio-mobile-return"
                  onClick={() => setMobileView("editor")}
                >
                  <ArrowLeft />
                  {pt ? "Editar" : "Edit"}
                </Button>
              </div>
            </div>
          )}
          <div className="studio-live-content" inert={open ? true : undefined}>
            {shownDocument && (
              <StudioDocumentHeading
                document={shownDocument}
                language={displayLanguage}
              />
            )}
            <div ref={coreRef} data-studio-core>
              {children}
            </div>
            {shownDocument && (
              <StudioDocumentWidgets
                document={shownDocument}
                language={displayLanguage}
              />
            )}
          </div>
        </section>
      </div>
    </LanguageContext.Provider>
  );
}
export default PageStudioFrame;
