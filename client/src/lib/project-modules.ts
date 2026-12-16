export const DEFAULT_PROJECT_MODULES = ["dashboard", "calendar", "timeline", "ficha", "residuos", "kpi", "forecast", "operacao"] as const;

const routeModule: Record<string, string> = {
  "/dashboard": "dashboard",
  "/calendario": "calendar",
  "/timeline": "timeline",
  "/ficha": "ficha",
  "/residuos": "residuos",
  "/kpi": "kpi",
  "/previsoes-kpi": "forecast",
  "/operacao": "operacao",
};

export function parseProjectModules(raw?: string | null): string[] {
  if (raw === null || raw === undefined || raw === "") return [...DEFAULT_PROJECT_MODULES];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) && parsed.every(item => typeof item === "string")
      ? parsed.filter(item => DEFAULT_PROJECT_MODULES.includes(item as typeof DEFAULT_PROJECT_MODULES[number]))
      : [];
  } catch {
    return [];
  }
}

export function isProjectRouteEnabled(rawModules: string | null | undefined, path: string) {
  const module = routeModule[path];
  return !module || parseProjectModules(rawModules).includes(module);
}
