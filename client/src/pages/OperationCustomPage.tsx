import React from "react";
import { Link, useRoute } from "wouter";
import { PanelsTopLeft, AlertTriangle } from "lucide-react";
import AppLayout from "@/components/AppLayout";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/_core/hooks/useAuth";
import { useProject } from "@/contexts/ProjectContext";
import { useLanguage } from "@/contexts/LanguageContext";
import { trpc } from "@/lib/trpc";
import { normalizeStudioRoute } from "@shared/page-studio";
import {
  canUseOperationStudio,
  studioText,
} from "@/components/page-studio/model";

// AppLayout owns the authorized PageStudioFrame. Do not add a second frame here.
export default function OperationCustomPage() {
  const [matches, params] = useRoute("/operacao/p/:slug");
  const { user, loading: authLoading } = useAuth();
  const { activeProject, loading: projectLoading } = useProject();
  const { language } = useLanguage();
  const pt = language === "pt";
  const slug = params?.slug ?? "";
  const validRoute =
    matches && normalizeStudioRoute(`/operacao/p/${slug}`) !== null;
  const allowed =
    !authLoading &&
    !projectLoading &&
    !!user &&
    !user.mustChangePassword &&
    validRoute &&
    canUseOperationStudio(user.role, activeProject);
  const query = trpc.pageStudio.listOperationPages.useQuery(
    { projectId: activeProject?.id ?? 0 },
    { enabled: allowed, retry: false, refetchOnMount: "always", staleTime: 0 }
  );
  const page =
    allowed && query.isFetchedAfterMount && !query.error
      ? query.data?.pages.find(
          item => item.slug === slug && (item.enabled || user?.role === "admin")
        )
      : undefined;
  let content: React.ReactNode;
  if (
    authLoading ||
    projectLoading ||
    (allowed && !query.isFetchedAfterMount && !query.error)
  ) {
    content = (
      <p role="status" className="text-sm text-muted-foreground">
        {pt ? "A carregar página…" : "Loading page…"}
      </p>
    );
  } else if (!allowed || !page || query.error) {
    content = (
      <div role="alert" className="rounded-xl border bg-muted/30 p-6">
        <AlertTriangle className="mb-3 size-5 text-muted-foreground" />
        <h1 className="text-lg font-semibold">
          {pt ? "Página indisponível" : "Page unavailable"}
        </h1>
        <p className="mt-2 text-sm text-muted-foreground">
          {query.error
            ? pt
              ? "Não foi possível validar esta página. Tente novamente mais tarde."
              : "This page could not be validated. Please try again later."
            : pt
              ? "Esta aba não existe, está inativa ou não está disponível no projeto selecionado."
              : "This page does not exist, is disabled, or is not available in the selected project."}
        </p>
        {allowed && (
          <Button className="mt-4" variant="outline" asChild>
            <Link href="/operacao">
              {pt ? "Voltar à Operação" : "Back to Operation"}
            </Link>
          </Button>
        )}
      </div>
    );
  } else {
    content = (
      <header className="mb-5">
        <p className="mb-2 flex items-center gap-2 text-xs font-medium uppercase tracking-wider text-muted-foreground">
          <PanelsTopLeft className="size-4" />
          {pt ? "Operação · Página adicional" : "Operation · Additional page"}
        </p>
        <h1 className="text-xl font-semibold">
          {studioText(page.title, language) || page.slug}
        </h1>
        {!page.enabled && user?.role === "admin" && (
          <p className="mt-3 rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900">
            {pt
              ? "Aba inativa — pré-visualização exclusiva da Administração."
              : "Disabled page — administration-only preview."}
          </p>
        )}
      </header>
    );
  }
  return (
    <AppLayout>
      <div className="mx-auto w-full max-w-7xl p-4 sm:p-6">{content}</div>
    </AppLayout>
  );
}
