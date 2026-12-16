import React, {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useRef,
  useState,
} from "react";
import { useLocation } from "wouter";
import { useAuth } from "@/_core/hooks/useAuth";
import { useProject } from "@/contexts/ProjectContext";
import LanguageContext, {
  translateOriginal,
  translations,
  useLanguage,
} from "@/contexts/LanguageContext";
import { uiLiteralTranslations } from "@/lib/ui-literal-translations";
import { trpc } from "@/lib/trpc";
import { normalizeStudioRoute, type PageDocument } from "@shared/page-studio";
import { pageTranslator, type StudioLanguage } from "./model";
import type { StudioPageText } from "./StudioPageTextsEditor";

type SetStudioPreview = (
  document: PageDocument | null,
  language?: StudioLanguage
) => void;
const StudioPreviewContext = createContext<SetStudioPreview>(() => {});
export const useStudioTranslationPreview = () =>
  useContext(StudioPreviewContext);

const StudioBaseLanguageContext = createContext<ReturnType<
  typeof useLanguage
> | null>(null);
/** The Studio controls use the real preference, never the local page preview. */
export function useStudioBaseLanguage() {
  const language = useLanguage();
  return useContext(StudioBaseLanguageContext) ?? language;
}

const StudioPageTextsContext = createContext<{
  getTexts: () => StudioPageText[];
}>({
  getTexts: () => [],
});
/** Read on opening the editor: collecting a t(key) call never schedules a render. */
export const useStudioPageTexts = () => useContext(StudioPageTextsContext);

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
  const keys = useRef(new Set<string>());
  const [preview, setPreview] = useState<{
    document: PageDocument;
    language?: StudioLanguage;
  } | null>(null);
  const canPreview = user?.role === "admin" && !user.mustChangePassword;
  const setTranslationPreview = useCallback<SetStudioPreview>(
    (document, language) => {
      if (!canPreview) return;
      setPreview(previous => {
        if (!document) return null;
        if (previous?.document === document && previous.language === language)
          return previous;
        return { document, language };
      });
    },
    [canPreview]
  );
  const pageTexts = useMemo(
    () => ({
      getTexts: (): StudioPageText[] =>
        Array.from(keys.current, key => ({
          key,
          pt: translateOriginal(key, "pt"),
          en: translateOriginal(key, "en"),
        })),
    }),
    []
  );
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
  const activePreview = canPreview ? preview : null;
  const language = activePreview?.language ?? parent.language;
  const document = activePreview
    ? activePreview.document
    : !user?.mustChangePassword && query.isFetchedAfterMount && !query.error
      ? query.data?.document
      : null;
  const t = useMemo(() => {
    const fallback =
      language === parent.language
        ? parent.t
        : (key: string) => translateOriginal(key, language);
    const translate = document
      ? pageTranslator(document, language, fallback)
      : fallback;
    return (key: string) => {
      // Only static, audited UI keys belong in the editor. t(userData) must not
      // turn names, evidence or any other business data into a text catalogue.
      if (
        Object.prototype.hasOwnProperty.call(translations, key) ||
        Object.prototype.hasOwnProperty.call(uiLiteralTranslations, key)
      ) {
        keys.current.add(key);
      }
      return translate(key);
    };
  }, [document, language, parent.language, parent.t]);
  return (
    <StudioBaseLanguageContext.Provider value={parent}>
      <StudioPageTextsContext.Provider value={pageTexts}>
        <StudioPreviewContext.Provider value={setTranslationPreview}>
          <LanguageContext.Provider value={{ ...parent, language, t }}>
            {children}
          </LanguageContext.Provider>
        </StudioPreviewContext.Provider>
      </StudioPageTextsContext.Provider>
    </StudioBaseLanguageContext.Provider>
  );
}
