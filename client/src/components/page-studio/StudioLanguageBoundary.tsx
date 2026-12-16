import React, { createContext, useContext, useMemo, useState } from "react";
import { useLocation } from "wouter";
import { useAuth } from "@/_core/hooks/useAuth";
import { useProject } from "@/contexts/ProjectContext";
import LanguageContext, { useLanguage } from "@/contexts/LanguageContext";
import { trpc } from "@/lib/trpc";
import { normalizeStudioRoute, type PageDocument } from "@shared/page-studio";
import { pageTranslator } from "./model";

const StudioPreviewContext = createContext<
  (document: PageDocument | null) => void
>(() => {});
export const useStudioTranslationPreview = () =>
  useContext(StudioPreviewContext);

/** This is inside ProjectRouteGuard but outside Switch: hooks in the page itself
 * must receive the translations, not only descendants of AppLayout. */
export function StudioLanguageBoundary({
  children,
}: {
  children: React.ReactNode;
}) {
  const { user } = useAuth();
  const { activeProject, isAllProjects } = useProject();
  const [location] = useLocation();
  const route = normalizeStudioRoute(location);
  if (!user || !route) return <>{children}</>;
  const projectId = isAllProjects ? null : (activeProject?.id ?? null);
  return (
    <ScopedStudioLanguage
      key={`${user.id}:${user.role}:${projectId}:${route}`}
      route={route}
      projectId={projectId}
    >
      {children}
    </ScopedStudioLanguage>
  );
}
function ScopedStudioLanguage({
  children,
  route,
  projectId,
}: {
  children: React.ReactNode;
  route: string;
  projectId: number | null;
}) {
  const { user } = useAuth();
  const parent = useLanguage();
  const [preview, setPreview] = useState<PageDocument | null>(null);
  const query = trpc.pageStudio.getPage.useQuery(
    { projectId, route },
    {
      enabled: !!user && !user.mustChangePassword,
      retry: false,
      staleTime: 0,
      refetchOnMount: "always",
      refetchOnWindowFocus: false,
    }
  );
  const document =
    user?.role === "admin" && preview
      ? preview
      : query.isFetchedAfterMount && !query.error
        ? query.data?.document
        : null;
  const t = useMemo(
    () =>
      document ? pageTranslator(document, parent.language, parent.t) : parent.t,
    [document, parent.language, parent.t]
  );
  return (
    <StudioPreviewContext.Provider value={setPreview}>
      <LanguageContext.Provider value={{ ...parent, t }}>
        {children}
      </LanguageContext.Provider>
    </StudioPreviewContext.Provider>
  );
}
