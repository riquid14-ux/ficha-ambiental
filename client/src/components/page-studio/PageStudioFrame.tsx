import React, { useEffect, useMemo, useState } from "react";
import { Settings2, Save, RefreshCw, Eye, X, ShieldCheck } from "lucide-react";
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
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  StudioDocumentEditor,
  StudioTranslationsEditor,
} from "./StudioDocumentEditor";
import {
  StudioContent,
  StudioDocumentHeading,
  StudioDocumentWidgets,
} from "./StudioContent";
import {
  OperationStudioPagesEditor,
  useOperationPagesDraft,
} from "./OperationStudioNavigation";
import { useStudioTranslationPreview } from "./StudioLanguageBoundary";
import {
  canUseOperationStudio,
  isRevisionConflict,
  pageTranslator,
  studioError,
  type StudioLanguage,
} from "./model";

export type PageStudioFrameProps = {
  children: React.ReactNode;
  projectId: number | null;
  route: string;
};
export function PageStudioFrame(props: PageStudioFrameProps) {
  const { user, loading } = useAuth();
  const route = normalizeStudioRoute(props.route);
  // Remount all local state immediately on identity, project or page changes.
  // Unknown routes are deliberately not sent to the API.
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
  const { language } = parentLanguage;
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
  // Do not expose cached content from a previous authenticated session before a fresh read.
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
  const [error, setError] = useState("");
  const [conflict, setConflict] = useState(false);
  const [saved, setSaved] = useState(false);
  const utils = trpc.useUtils();
  const mutation = trpc.pageStudio.savePage.useMutation();
  const setTranslationPreview = useStudioTranslationPreview();
  useEffect(() => {
    setTranslationPreview(isAdmin && pagePreview ? draft : null);
    return () => setTranslationPreview(null);
  }, [isAdmin, pagePreview, draft, setTranslationPreview]);
  useEffect(() => {
    if (envelope && draft === null) {
      setDraft(envelope.document);
      setRevision(envelope.revision);
    }
  }, [envelope, draft]);
  const change = (document: PageDocument) => {
    setDraft(document);
    setDirty(true);
    setSaved(false);
  };
  const shownDocument =
    isAdmin && pagePreview && draft ? draft : envelope?.document;
  const overrideT = useMemo(
    () =>
      shownDocument
        ? pageTranslator(shownDocument, language, parentLanguage.t)
        : parentLanguage.t,
    [shownDocument, language, parentLanguage.t]
  );
  const save = async () => {
    if (!isAdmin || !allowed || !draft || !envelope || conflict) return;
    const parsed = pageDocumentSchema.safeParse(draft);
    if (!parsed.success) {
      const issue = parsed.error.issues[0];
      setError(
        pt
          ? `Reveja o conteúdo (${issue?.path.join(" → ") || "documento"}). Preencha os valores das linhas, use chaves únicas e respeite os limites: 12 blocos, 100 linhas/bloco, 100 traduções e 55 KB.`
          : `Review the content (${issue?.path.join(" → ") || "document"}). Fill row values, use unique keys and respect limits: 12 blocks, 100 rows/block, 100 translations and 55 KB.`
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
    if (!allowed || !isAdmin) return;
    if (
      dirty &&
      !window.confirm(
        pt
          ? "Recarregar substitui este rascunho pela versão guardada. Continuar?"
          : "Reload replaces this draft with the saved version. Continue?"
      )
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
  return (
    <LanguageContext.Provider value={{ ...parentLanguage, t: overrideT }}>
      {isAdmin && (
        <div className="mb-4 flex flex-wrap items-center justify-end gap-2">
          {pagePreview && (
            <>
              <span className="mr-auto rounded-md bg-amber-50 px-3 py-2 text-xs text-amber-900">
                {pt
                  ? "Pré-visualização privada — rascunho não publicado"
                  : "Private preview — unpublished draft"}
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
          <Button
            size="sm"
            variant="outline"
            className="border-primary/20 text-primary"
            onClick={() => setOpen(true)}
            aria-label={pt ? "Abrir Studio da página" : "Open page Studio"}
          >
            <Settings2 />
            {pt ? "Editar página" : "Edit page"}
          </Button>
        </div>
      )}
      {shownDocument && (
        <StudioDocumentHeading document={shownDocument} language={language} />
      )}
      {/* The original page is always rendered, unmodified, and never duplicated in the preview. */}
      {children}
      {shownDocument && (
        <StudioDocumentWidgets document={shownDocument} language={language} />
      )}
      {isAdmin && (
        <Dialog open={open} onOpenChange={setOpen}>
          <DialogContent className="flex h-[94dvh] w-[96vw] max-w-[96vw] flex-col gap-0 overflow-hidden p-0 sm:max-w-[1440px]">
            <DialogHeader className="shrink-0 border-b bg-primary/5 px-5 py-4 pr-12">
              <DialogTitle className="flex items-center gap-2 text-xl">
                <Settings2 className="size-5 text-primary" />
                Page Studio
              </DialogTitle>
              <DialogDescription>
                {pt
                  ? "Conteúdo e traduções sem deploy. As funções e os cálculos da página mantêm-se intactos."
                  : "Content and translations without a deployment. Page functionality and calculations remain intact."}
              </DialogDescription>
              <p className="break-all font-mono text-[11px] text-muted-foreground">
                {projectId === null
                  ? pt
                    ? "Âmbito global"
                    : "Global scope"
                  : `${pt ? "Projeto" : "Project"} ${projectId}`}{" "}
                · {route} · {pt ? "Revisão" : "Revision"} {revision}
              </p>
            </DialogHeader>
            <div className="grid min-h-0 flex-1 overflow-y-auto lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:overflow-hidden">
              <section
                className="min-w-0 p-5 lg:overflow-y-auto"
                aria-label={pt ? "Editor" : "Editor"}
              >
                {(error || query.error || customPages.error) && (
                  <div
                    role="alert"
                    className="mb-4 space-y-2 rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm"
                  >
                    <p>
                      {conflict
                        ? pt
                          ? "Esta página foi alterada por outro administrador. O rascunho foi preservado. Não será sobrescrito automaticamente; recarregue explicitamente para continuar."
                          : "Another administrator changed this page. Your draft was preserved. Nothing will be overwritten automatically; explicitly reload to continue."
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
                      {pt
                        ? "Recarregar versão guardada"
                        : "Reload saved version"}
                    </Button>
                  </div>
                )}
                {!draft ? (
                  <div className="rounded-lg border border-dashed p-5 text-sm text-muted-foreground">
                    {query.error || customPages.error
                      ? pt
                        ? "Não foi possível carregar o conteúdo."
                        : "Content could not be loaded."
                      : isCustom && !allowed && customPages.isFetchedAfterMount
                        ? pt
                          ? "Aba inexistente, inativa ou sem acesso neste projeto."
                          : "Page missing, disabled or unavailable for this project."
                        : pt
                          ? "A carregar conteúdo…"
                          : "Loading content…"}
                  </div>
                ) : (
                  <Tabs defaultValue="content">
                    <TabsList className="mb-5 flex h-auto w-full flex-wrap justify-start">
                      <TabsTrigger value="content">
                        {pt ? "Conteúdo" : "Content"}
                      </TabsTrigger>
                      <TabsTrigger value="translations">PT / EN</TabsTrigger>
                      {operationAvailable && projectId !== null && (
                        <TabsTrigger value="operation">
                          {pt ? "Abas Operação" : "Operation pages"}
                        </TabsTrigger>
                      )}
                    </TabsList>
                    <TabsContent value="content">
                      <fieldset disabled={mutation.isPending}>
                        <StudioDocumentEditor
                          document={draft}
                          onChange={change}
                          language={language}
                        />
                      </fieldset>
                    </TabsContent>
                    <TabsContent value="translations">
                      <fieldset disabled={mutation.isPending}>
                        <StudioTranslationsEditor
                          document={draft}
                          onChange={change}
                          language={language}
                        />
                      </fieldset>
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
                <div className="mt-6 space-y-2 rounded-xl bg-muted/60 p-4 text-xs leading-relaxed text-muted-foreground">
                  <p className="flex items-center gap-2 font-medium text-foreground">
                    <ShieldCheck className="size-4" />
                    {pt
                      ? "Conteúdo editorial, não código"
                      : "Editorial content, not code"}
                  </p>
                  <p>
                    {pt
                      ? "Os administradores podem editar textos, indicadores e gráficos manuais sem deploy. As referências são apenas atribuição: JavaScript, HTML, SQL e URLs nunca são executados nem consultados."
                      : "Administrators can edit text, metrics and manual charts without deployment. References are attribution only: JavaScript, HTML, SQL and URLs are never executed or fetched."}
                  </p>
                  <p>
                    {pt
                      ? "Conteúdo partilhado com os utilizadores autorizados desta página."
                      : "Content is shared with authorized users of this page."}
                  </p>
                  <p>
                    {pt
                      ? "Conectores externos exigem configuração e aprovação do IT. Cálculos, segurança e fluxos core não são alteráveis neste editor."
                      : "External connectors require IT configuration and approval. Core calculations, security and workflows cannot be changed in this editor."}
                  </p>
                </div>
              </section>
              <section
                className="min-w-0 border-t bg-[#F7F8F4] p-5 lg:overflow-y-auto lg:border-t-0 lg:border-l"
                aria-label={
                  pt ? "Pré-visualização do rascunho" : "Draft preview"
                }
              >
                <div className="mb-5 flex flex-wrap items-center justify-between gap-2">
                  <h3 className="flex items-center gap-2 text-sm font-semibold">
                    <Eye className="size-4" />
                    {pt
                      ? "Pré-visualização · sem gravar"
                      : "Preview · not saved"}
                  </h3>
                  <div className="flex gap-1">
                    {(["pt", "en"] as const).map(lang => (
                      <Button
                        size="sm"
                        key={lang}
                        variant={
                          previewLanguage === lang ? "default" : "outline"
                        }
                        onClick={() => setPreviewLanguage(lang)}
                        aria-pressed={previewLanguage === lang}
                      >
                        {lang.toUpperCase()}
                      </Button>
                    ))}
                  </div>
                </div>
                {draft && (
                  <StudioContent document={draft} language={previewLanguage} />
                )}
                {draft?.translations.length ? (
                  <div className="mt-5 space-y-2 rounded-lg border bg-background p-4">
                    <p className="text-xs font-semibold">
                      {pt ? "Substituições t(key)" : "t(key) overrides"}
                    </p>
                    {draft.translations.map((entry, i) => (
                      <div
                        key={i}
                        className="border-b py-2 text-sm last:border-0"
                      >
                        <p className="break-all font-mono text-[11px] text-muted-foreground">
                          {entry.key || "…"}
                        </p>
                        <p className="whitespace-pre-wrap break-words">
                          {entry[previewLanguage] ||
                            (pt
                              ? "Tradução original mantida"
                              : "Original translation retained")}
                        </p>
                      </div>
                    ))}
                  </div>
                ) : null}
                {draft &&
                  !draft.widgets.length &&
                  !draft.title.pt &&
                  !draft.title.en && (
                    <p className="rounded-xl border border-dashed p-6 text-sm text-muted-foreground">
                      {pt
                        ? "Adicione um bloco para ver o resultado aqui. O conteúdo funcional da página não é substituído."
                        : "Add a block to preview it here. The functional page content is not replaced."}
                    </p>
                  )}
                <p className="mt-5 text-xs leading-relaxed text-muted-foreground">
                  {pt
                    ? "Este painel mostra apenas os conteúdos editoriais. Use “Ver na página” para testar as traduções sobre o conteúdo existente, sem duplicar consultas ou guardar."
                    : "This panel shows editorial content only. Use “View on page” to test translations on existing content without duplicating queries or saving."}
                </p>
              </section>
            </div>
            <footer className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-t bg-background px-5 py-4">
              <span role="status" className="text-xs text-muted-foreground">
                {saved
                  ? pt
                    ? "Conteúdo guardado."
                    : "Content saved."
                  : dirty
                    ? pt
                      ? "Alterações por guardar"
                      : "Unsaved changes"
                    : pt
                      ? "Sem alterações locais"
                      : "No local changes"}
              </span>
              <div className="flex flex-wrap gap-2">
                <Button
                  variant="outline"
                  disabled={!draft}
                  onClick={() => {
                    setPagePreview(true);
                    setOpen(false);
                  }}
                >
                  <Eye />
                  {pt ? "Ver na página" : "View on page"}
                </Button>
                <Button
                  onClick={save}
                  disabled={
                    !draft ||
                    !envelope ||
                    !allowed ||
                    conflict ||
                    mutation.isPending
                  }
                >
                  <Save />
                  {mutation.isPending
                    ? pt
                      ? "A guardar…"
                      : "Saving…"
                    : pt
                      ? "Guardar conteúdo"
                      : "Save content"}
                </Button>
              </div>
            </footer>
          </DialogContent>
        </Dialog>
      )}
    </LanguageContext.Provider>
  );
}
export default PageStudioFrame;
