import React, { useEffect, useState } from "react";
import { Link, useLocation } from "wouter";
import {
  PanelsTopLeft,
  Plus,
  Save,
  Trash2,
  ArrowUp,
  ArrowDown,
  ArrowUpRight,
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

type PageMetadata = { savedSlug?: string; manualSlug?: boolean };

export function useOperationPagesDraft() {
  const [draft, setDraft] = useState<OperationPage[] | null>(null);
  const [revision, setRevision] = useState(0);
  const [error, setError] = useState("");
  const [conflict, setConflict] = useState(false);
  const [saved, setSaved] = useState(false);
  const [dirty, setDirty] = useState(false);
  // Kept with the parent's draft, not in the tab that may unmount. Metadata is
  // deliberately separate from OperationPage: only the strict schema goes to API.
  const [pageMetadata] = useState(
    () => new WeakMap<OperationPage, PageMetadata>()
  );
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
    dirty,
    setDirty,
    pageMetadata,
  };
}

function slugFromTitle(title: string) {
  return title
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60)
    .replace(/-+$/g, "");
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
  const { user, loading } = useAuth();
  const { activeProject, loading: projectLoading } = useProject();
  const enabled =
    !loading &&
    !user?.mustChangePassword &&
    !projectLoading &&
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
    dirty,
    setDirty,
    pageMetadata,
  } = state;
  const mutation = trpc.pageStudio.saveOperationPages.useMutation();
  useEffect(() => {
    if (
      enabled &&
      query.isFetchedAfterMount &&
      !query.error &&
      query.data &&
      draft === null
    ) {
      query.data.pages.forEach(page =>
        pageMetadata.set(page, { savedSlug: page.slug })
      );
      setDraft(query.data.pages);
      setRevision(query.data.revision);
      setDirty(false);
    }
  }, [enabled, query.data, query.isFetchedAfterMount, query.error, draft]);
  const change = (pages: OperationPage[]) => {
    setDraft(pages);
    setDirty(true);
    setSaved(false);
  };
  const update = (
    index: number,
    patch: Partial<OperationPage>,
    manualSlug = false
  ) =>
    change(
      (draft ?? []).map((page, i) => {
        if (i !== index) return page;
        const metadata = pageMetadata.get(page) ?? {};
        const next = { ...page, ...patch };
        // A saved address is a content identity, never a renameable label.
        if (metadata.savedSlug !== undefined) next.slug = metadata.savedSlug;
        else if (patch.title && !metadata.manualSlug)
          next.slug = slugFromTitle(patch.title.pt);
        pageMetadata.set(next, {
          ...metadata,
          manualSlug: metadata.manualSlug || manualSlug,
        });
        return next;
      })
    );
  const save = async () => {
    if (
      !enabled ||
      !draft ||
      !dirty ||
      conflict ||
      mutation.isPending ||
      query.error ||
      !query.isFetchedAfterMount ||
      !query.data
    )
      return;
    const parsed = operationPagesSchema.safeParse(draft);
    if (!parsed.success) {
      setError(
        pt
          ? "Verifique os endereços únicos em Opções avançadas (letras minúsculas, números e hífen), os títulos e o limite de 20 abas."
          : "Check unique addresses in Advanced options (lowercase letters, numbers and hyphens), titles and the 20-page limit."
      );
      return;
    }
    try {
      const result = await mutation.mutateAsync({
        projectId,
        expectedRevision: revision,
        pages: parsed.data,
      });
      result.pages.forEach(page =>
        pageMetadata.set(page, { savedSlug: page.slug })
      );
      setRevision(result.revision);
      setDraft(result.pages);
      utils.pageStudio.listOperationPages.setData({ projectId }, result);
      setError("");
      setConflict(false);
      setDirty(false);
      setSaved(true);
      // Refresh all mounted consumers (sidebar and current-page access) without
      // treating a failed background read as a failed, already committed save.
      void utils.pageStudio.listOperationPages
        .invalidate({ projectId })
        .catch(() => undefined);
    } catch (err) {
      setError(studioError(err));
      setConflict(isRevisionConflict(err));
    }
  };
  const reload = async () => {
    if (
      !enabled ||
      mutation.isPending ||
      !window.confirm(
        pt
          ? "Recarregar substitui o rascunho das abas pela versão guardada. Continuar?"
          : "Reload replaces the page-list draft with the saved version. Continue?"
      )
    )
      return;
    const result = await query.refetch();
    if (result.data && !result.error) {
      result.data.pages.forEach(page =>
        pageMetadata.set(page, { savedSlug: page.slug })
      );
      setDraft(result.data.pages);
      setRevision(result.data.revision);
      setError("");
      setConflict(false);
      setDirty(false);
      setSaved(false);
    } else setError(studioError(result.error));
  };
  if (!enabled) return null;
  const activeCount = draft?.filter(page => page.enabled).length ?? 0;
  return (
    <div className="space-y-4">
      <div className="space-y-2">
        <h3 className="font-semibold">
          {pt ? "Abas de Operação" : "Operation pages"}
        </h3>
        <p className="text-sm leading-relaxed text-muted-foreground">
          {pt
            ? "Organize a navegação deste projeto. Aqui guarda os títulos, a ordem e a visibilidade das abas — não o conteúdo das páginas. Desativar uma aba preserva o conteúdo e oculta-a aos restantes utilizadores."
            : "Organize this project's navigation. Save page titles, order and visibility here — not page content. Disabling a page preserves its content and hides it from other users."}
        </p>
        <p className="rounded-md bg-muted/60 p-3 text-sm">
          {pt
            ? "Guardar abas → abrir página → adicionar conteúdo → ativar quando pronta"
            : "Save pages → open page → add content → enable when ready"}
        </p>
      </div>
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
          <Button
            size="sm"
            variant="outline"
            onClick={reload}
            disabled={mutation.isPending}
          >
            <RefreshCw />
            {pt ? "Recarregar lista" : "Reload list"}
          </Button>
        </div>
      )}
      {draft === null ? (
        <p className="text-sm text-muted-foreground">
          {query.error
            ? pt
              ? "Não foi possível carregar as abas. Use Recarregar lista para tentar novamente."
              : "Pages could not be loaded. Use Reload list to try again."
            : pt
              ? "A carregar abas…"
              : "Loading pages…"}
        </p>
      ) : (
        <fieldset disabled={mutation.isPending} className="space-y-4">
          <p className="text-sm font-medium">
            {pt
              ? `${draft.length} de 20 abas · ${activeCount} ativas · ${draft.length - activeCount} inativas`
              : `${draft.length} of 20 pages · ${activeCount} enabled · ${draft.length - activeCount} disabled`}
          </p>
          {!draft.length && (
            <div className="space-y-2 rounded-xl border border-dashed p-5 text-sm">
              <p className="font-medium">
                {pt
                  ? "Ainda não há abas adicionais."
                  : "No additional pages yet."}
              </p>
              <p className="text-muted-foreground">
                {pt
                  ? "Adicione a primeira aba e preencha os títulos PT / EN. A nova aba começa inativa: guarde a navegação e abra a página guardada para preparar o conteúdo antes de a ativar."
                  : "Add the first page and fill in its PT / EN titles. New pages start disabled: save navigation and open the saved page to prepare content before enabling it."}
              </p>
            </div>
          )}
          {draft.map((page, index) => {
            const savedSlug = pageMetadata.get(page)?.savedSlug;
            const persisted = savedSlug !== undefined;
            return (
              <section
                key={index}
                aria-label={`${pt ? "Aba" : "Page"} ${index + 1}`}
                className="space-y-3 rounded-xl border p-4"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <h4 className="min-w-0 break-words font-medium">
                    {pt ? "Aba" : "Page"} {index + 1} ·{" "}
                    {studioText(page.title, language) ||
                      (pt ? "Sem título" : "Untitled")}
                  </h4>
                  <span className="text-xs text-muted-foreground">
                    {persisted
                      ? pt
                        ? "Guardada"
                        : "Saved"
                      : pt
                        ? "Nova · por guardar"
                        : "New · unsaved"}
                    {" · "}
                    {page.enabled
                      ? pt
                        ? "Ativa"
                        : "Enabled"
                      : pt
                        ? "Inativa"
                        : "Disabled"}
                  </span>
                </div>
                <StudioField label="Título PT">
                  <Input
                    aria-label="Título PT"
                    maxLength={4000}
                    placeholder={
                      pt ? "Ex.: Energia renovável" : "E.g. Energia renovável"
                    }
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
                    aria-label="Title EN"
                    maxLength={4000}
                    placeholder="E.g. Renewable energy"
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
                      onCheckedChange={value =>
                        update(index, { enabled: value })
                      }
                    />
                    {pt ? "Ativa para os utilizadores" : "Enabled for users"}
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
                      aria-label={
                        pt ? "Mover aba para baixo" : "Move page down"
                      }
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
                <details className="rounded-md border p-3 text-sm">
                  <summary className="cursor-pointer font-medium">
                    {pt
                      ? "Opções avançadas · endereço"
                      : "Advanced options · address"}
                  </summary>
                  <div className="mt-3 space-y-2">
                    <StudioField
                      label={pt ? "Endereço (slug)" : "Address (slug)"}
                    >
                      <Input
                        aria-label={pt ? "Endereço (slug)" : "Address (slug)"}
                        maxLength={60}
                        placeholder="energia-renovavel"
                        value={page.slug}
                        readOnly={persisted}
                        onChange={e => {
                          if (!persisted)
                            update(index, { slug: e.target.value }, true);
                        }}
                      />
                    </StudioField>
                    <p className="break-all font-mono text-xs">
                      /operacao/p/{page.slug || "…"}
                    </p>
                    <p className="text-xs leading-relaxed text-muted-foreground">
                      {persisted
                        ? pt
                          ? "Endereço permanente: não pode ser alterado para manter esta aba ligada ao conteúdo guardado. Pode alterar os títulos sem alterar o endereço."
                          : "Permanent address: it cannot be changed so this page stays linked to its saved content. You can change titles without changing the address."
                        : pt
                          ? "Gerado a partir do título PT, sem acentos e com hífen entre palavras. Pode ajustá-lo antes de guardar; após uma edição manual deixa de acompanhar o título. Depois de guardado, o endereço é permanente."
                          : "Generated from the PT title, without accents and with hyphens between words. You can adjust it before saving; after a manual edit it stops following the title. Once saved, the address is permanent."}
                    </p>
                  </div>
                </details>
                {persisted ? (
                  <div className="space-y-2">
                    <Button asChild size="sm" variant="outline">
                      <Link href={`/operacao/p/${savedSlug}`}>
                        <ArrowUpRight />
                        {pt ? "Abrir página guardada" : "Open saved page"}
                      </Link>
                    </Button>
                    <p className="text-xs leading-relaxed text-muted-foreground">
                      {pt
                        ? "Abre a versão guardada para editar o conteúdo. Não é uma pré-visualização deste rascunho."
                        : "Opens the saved version to edit its content. This is not a preview of this draft."}
                    </p>
                  </div>
                ) : (
                  <p className="text-xs text-muted-foreground">
                    {pt
                      ? "Guarde a navegação para poder abrir esta página e adicionar conteúdo."
                      : "Save navigation to open this page and add content."}
                  </p>
                )}
              </section>
            );
          })}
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
            <Button
              onClick={save}
              disabled={
                conflict ||
                !dirty ||
                !query.data ||
                !!query.error ||
                !query.isFetchedAfterMount ||
                mutation.isPending
              }
            >
              <Save />
              {mutation.isPending
                ? pt
                  ? "A guardar navegação…"
                  : "Saving navigation…"
                : pt
                  ? "Guardar navegação"
                  : "Save navigation"}
            </Button>
            <span role="status" className="text-xs text-muted-foreground">
              {mutation.isPending
                ? pt
                  ? "A guardar navegação…"
                  : "Saving navigation…"
                : conflict
                  ? pt
                    ? "Conflito de revisão · rascunho preservado"
                    : "Revision conflict · draft preserved"
                  : dirty
                    ? pt
                      ? "Alterações da navegação por guardar"
                      : "Unsaved navigation changes"
                    : saved
                      ? pt
                        ? "Navegação guardada."
                        : "Navigation saved."
                      : pt
                        ? "Navegação sem alterações locais"
                        : "No local navigation changes"}
              {` · ${pt ? "Revisão" : "Revision"} ${revision}`}
            </span>
          </div>
        </fieldset>
      )}
    </div>
  );
}
