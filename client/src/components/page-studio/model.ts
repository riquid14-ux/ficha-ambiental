import type { PageDocument, StudioText } from "@shared/page-studio";
import { isOperationProject } from "@shared/project-modules";
import { getVisibleNavigationPaths } from "@/lib/role-navigation";

export type StudioLanguage = "pt" | "en";
export function studioText(text: StudioText, language: StudioLanguage) {
  return text[language] || text.pt || text.en || "";
}
export function manualNumber(raw: string): number | null {
  if (!raw.trim()) return null;
  const value = Number(raw.trim().replace(",", "."));
  return Number.isFinite(value) ? value : null;
}
export function moveItem<T>(items: T[], from: number, to: number): T[] {
  if (from < 0 || to < 0 || from >= items.length || to >= items.length)
    return items;
  const next = [...items];
  const [item] = next.splice(from, 1);
  next.splice(to, 0, item);
  return next;
}
export function pageTranslator(
  document: PageDocument,
  language: StudioLanguage,
  fallback: (key: string) => string
) {
  const entries = new Map(
    document.translations.map(entry => [entry.key, entry])
  );
  return (key: string) => entries.get(key)?.[language] || fallback(key);
}
export function canUseOperationStudio(
  role: string | undefined,
  project:
    | { code: string; enabledModules: string; pmAccessModules?: string | null }
    | null
    | undefined
) {
  return (
    !!role &&
    !!project &&
    isOperationProject(project) &&
    getVisibleNavigationPaths({
      role,
      isAllProjects: false,
      isOperationOnly: true,
      enabledModules: project.enabledModules,
      pmAccessModules: project.pmAccessModules,
    }).includes("/operacao")
  );
}
export function studioError(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}
export function isRevisionConflict(error: unknown) {
  return (
    (error as { data?: { code?: string } })?.data?.code === "CONFLICT" ||
    /revision|revisão|conflit|conflict/i.test(studioError(error))
  );
}
