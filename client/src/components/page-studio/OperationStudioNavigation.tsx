import React, { useEffect, useState } from "react";
import { Link, useLocation } from "wouter";
import {
  PanelsTopLeft,
  Plus,
  Save,
  Trash2,
  ArrowUp,
  ArrowDown,
  RefreshCw,
} from "lucide-react";
import { useAuth } from "@/_core/hooks/useAuth";
import { useProject } from "@/contexts/ProjectContext";
import { useLanguage } from "@/contexts/LanguageContext";
import { trpc } from "@/lib/trpc";
import { operationPagesSchema, type OperationPage } from "@shared/page-studio";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { StudioField } from "./StudioDocumentEditor";
import {
  canUseOperationStudio,
  isRevisionConflict,
  moveItem,
  studioError,
  studioText,
  type StudioLanguage,
} from "./model";

export function OperationStudioNavigation({
  projectId,
  isCollapsed = false,
}: {
  projectId: number;
  isCollapsed?: boolean;
}) {
  const { user, loading } = useAuth();
  const { activeProject, loading: projectLoading } = useProject();
  const { language } = useLanguage();
  const [location] = useLocation();
  const enabled =
    !loading &&
    !user?.mustChangePassword &&
    !projectLoading &&
    activeProject?.id === projectId &&
    canUseOperationStudio(user?.role, activeProject);
  const query = trpc.pageStudio.listOperationPages.useQuery(
    { projectId },
    { enabled, retry: false, refetchOnMount: "always", staleTime: 0 }
  );
  if (!enabled || !query.isFetchedAfterMount || query.error || !query.data)
    return null;
  const pages = query.data.pages.filter(
    page => page.enabled || user?.role === "admin"
  );
  if (!pages.length) return null;
  return (
    <nav
      aria-label={language === "pt" ? "Abas de Operação" : "Operation pages"}
      className="space-y-1"
    >
      {pages.map(page => {
        const href = `/operacao/p/${page.slug}`;
        const title = studioText(page.title, language) || page.slug;
        return (
          <Link
            key={page.slug}
            href={href}
            title={`${title}${page.enabled ? "" : language === "pt" ? " (inativa)" : " (disabled)"}`}
            aria-current={location === href ? "page" : undefined}
            className={`flex min-h-9 items-center gap-2 rounded-md px-3 py-2 text-sm transition-colors ${location === href ? "bg-primary/10 font-medium text-primary" : "text-muted-foreground hover:bg-accent"} ${!page.enabled ? "opacity-60" : ""}`}
          >
            <PanelsTopLeft className="size-4 shrink-0" />
            {!isCollapsed && (
              <>
                <span className="min-w-0 flex-1 truncate">{title}</span>
                {!page.enabled && (
                  <span className="text-[10px]">
                    {language === "pt" ? "Inativa" : "Disabled"}
                  </span>
                )}
              </>
            )}
          </Link>
        );
      })}
    </nav>
  );
}

export function useOperationPagesDraft() {
  const [draft, setDraft] = useState<OperationPage[] | null>(null);
  const [revision, setRevision] = useState(0);
  const [error, setError] = useState("");
  const [conflict, setConflict] = useState(false);
  const [saved, setSaved] = useState(false);
  return {
    draft,
    setDraft,
    revision,
    setRevision,
    error,
    setError,
    conflict,
    setConflict,
    saved,
    setSaved,
  };
}
export function OperationStudioPagesEditor({
  projectId,
  language,
  state,
}: {
  projectId: number;
  language: StudioLanguage;
  state: ReturnType<typeof useOperationPagesDraft>;
}) {
  const pt = language === "pt";
  const { user } = useAuth();
  const { activeProject } = useProject();
  const enabled =
    user?.role === "admin" &&
    activeProject?.id === projectId &&
    canUseOperationStudio(user.role, activeProject);
  const query = trpc.pageStudio.listOperationPages.useQuery(
    { projectId },
    {
      enabled,
      retry: false,
      refetchOnWindowFocus: false,
      refetchOnMount: "always",
      staleTime: 0,
    }
  );
  const utils = trpc.useUtils();
  const {
    draft,
    setDraft,
    revision,
    setRevision,
    error,
    setError,
    conflict,
    setConflict,
    saved,
    setSaved,
  } = state;
  const mutation = trpc.pageStudio.saveOperationPages.useMutation();
  useEffect(() => {
    if (
      query.isFetchedAfterMount &&
      !query.error &&
      query.data &&
      draft === null
    ) {
      setDraft(query.data.pages);
      setRevision(query.data.revision);
    }
  }, [query.data, query.isFetchedAfterMount, query.error, draft]);
  const change = (pages: OperationPage[]) => {
    setDraft(pages);
    setSaved(false);
  };
  const update = (index: number, patch: Partial<OperationPage>) =>
    change(
      (draft ?? []).map((page, i) =>
        i === index ? { ...page, ...patch } : page
      )
    );
  const save = async () => {
    if (!enabled || !draft || conflict) return;
    const parsed = operationPagesSchema.safeParse(draft);
    if (!parsed.success) {
      setError(
        pt
          ? "Verifique endereços únicos (letras minúsculas, números e hífen), títulos e limite de 20 abas."
          : "Check unique slugs (lowercase letters, numbers and hyphens), titles and the 20-page limit."
      );
      return;
    }
    try {
      const result = await mutation.mutateAsync({
        projectId,
        expectedRevision: revision,
        pages: parsed.data,
      });
      setRevision(result.revision);
      setDraft(result.pages);
      utils.pageStudio.listOperationPages.setData({ projectId }, result);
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
      !enabled ||
      !window.confirm(
        pt
          ? "Recarregar substitui o rascunho das abas pela versão guardada. Continuar?"
          : "Reload replaces the page-list draft with the saved version. Continue?"
      )
    )
      return;
    const result = await query.refetch();
    if (result.data && !result.error) {
      setDraft(result.data.pages);
      setRevision(result.data.revision);
      setError("");
      setConflict(false);
      setSaved(false);
    } else setError(studioError(result.error));
  };
  if (!enabled) return null;
  return (
    <div className="space-y-4">
      <p className="text-sm leading-relaxed text-muted-foreground">
        {pt
          ? "Abas adicionais deste projeto operacional. Desativar preserva o conteúdo e oculta a aba para os restantes utilizadores. Guardar a lista não guarda o conteúdo da página."
          : "Additional pages for this operation project. Disabling preserves content and hides the page from other users. Saving the list does not save page content."}
      </p>
      {(error || query.error) && (
        <div
          role="alert"
          className="space-y-2 rounded-md border border-destructive/30 bg-destructive/5 p-3 text-sm"
        >
          <p>
            {conflict
              ? pt
                ? "A lista foi alterada por outro administrador. O rascunho foi preservado. Recarregue explicitamente antes de voltar a guardar."
                : "Another administrator changed the list. Your draft was preserved. Explicitly reload before saving again."
              : error || query.error?.message}
          </p>
          <Button size="sm" variant="outline" onClick={reload}>
            <RefreshCw />
            {pt ? "Recarregar lista" : "Reload list"}
          </Button>
        </div>
      )}
      {draft === null ? (
        <p className="text-sm text-muted-foreground">
          {pt ? "A carregar abas…" : "Loading pages…"}
        </p>
      ) : (
        <fieldset disabled={mutation.isPending} className="space-y-4">
          {draft.map((page, index) => (
            <div key={index} className="space-y-3 rounded-xl border p-4">
              <StudioField
                label={pt ? "Endereço (slug)" : "Address (slug)"}
                hint={`/operacao/p/${page.slug || "…"}`}
              >
                <Input
                  maxLength={60}
                  placeholder="energia-renovavel"
                  value={page.slug}
                  onChange={e => update(index, { slug: e.target.value })}
                />
              </StudioField>
              <StudioField label="Título PT">
                <Input
                  maxLength={4000}
                  value={page.title.pt}
                  onChange={e =>
                    update(index, {
                      title: { ...page.title, pt: e.target.value },
                    })
                  }
                />
              </StudioField>
              <StudioField label="Title EN">
                <Input
                  maxLength={4000}
                  value={page.title.en}
                  onChange={e =>
                    update(index, {
                      title: { ...page.title, en: e.target.value },
                    })
                  }
                />
              </StudioField>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label className="flex items-center gap-2 text-sm">
                  <Switch
                    checked={page.enabled}
                    onCheckedChange={value => update(index, { enabled: value })}
                  />
                  {pt ? "Ativa" : "Enabled"}
                </label>
                <div className="flex gap-1">
                  <Button
                    size="icon-sm"
                    variant="outline"
                    disabled={index === 0}
                    aria-label={pt ? "Mover aba para cima" : "Move page up"}
                    onClick={() => change(moveItem(draft, index, index - 1))}
                  >
                    <ArrowUp />
                  </Button>
                  <Button
                    size="icon-sm"
                    variant="outline"
                    disabled={index === draft.length - 1}
                    aria-label={pt ? "Mover aba para baixo" : "Move page down"}
                    onClick={() => change(moveItem(draft, index, index + 1))}
                  >
                    <ArrowDown />
                  </Button>
                  <Button
                    size="icon-sm"
                    variant="ghost"
                    className="text-destructive"
                    aria-label={
                      pt ? "Remover aba da lista" : "Remove page from list"
                    }
                    onClick={() => {
                      if (
                        window.confirm(
                          pt
                            ? "Remover esta aba da navegação? O conteúdo guardado não é eliminado. Prefira desativar para manter a referência."
                            : "Remove this page from navigation? Saved content is not deleted. Prefer disabling to retain its reference."
                        )
                      )
                        change(draft.filter((_, i) => i !== index));
                    }}
                  >
                    <Trash2 />
                  </Button>
                </div>
              </div>
              {query.data?.pages.some(
                savedPage => savedPage.slug === page.slug
              ) && (
                <Link
                  className="text-xs underline underline-offset-4"
                  href={`/operacao/p/${page.slug}`}
                >
                  {pt ? "Abrir página guardada" : "Open saved page"}
                </Link>
              )}
            </div>
          ))}
          <Button
            variant="outline"
            disabled={draft.length >= 20}
            onClick={() =>
              change([
                ...draft,
                { slug: "", title: { pt: "", en: "" }, enabled: false },
              ])
            }
          >
            <Plus />
            {pt ? "Adicionar aba" : "Add page"}
          </Button>
          <div className="flex flex-wrap items-center gap-3 border-t pt-4">
            <Button onClick={save} disabled={conflict || !query.data}>
              <Save />
              {mutation.isPending
                ? pt
                  ? "A guardar…"
                  : "Saving…"
                : pt
                  ? "Guardar abas"
                  : "Save pages"}
            </Button>
            <span role="status" className="text-xs text-muted-foreground">
              {saved
                ? pt
                  ? "Abas guardadas."
                  : "Pages saved."
                : `${pt ? "Revisão" : "Revision"} ${revision}`}
            </span>
          </div>
        </fieldset>
      )}
    </div>
  );
}
