export const PROJECT_MODULE_IDS = ["dashboard", "calendar", "timeline", "ficha", "residuos", "kpi", "forecast", "operacao", "leed", "standards", "documentacao", "map"] as const;
export type ProjectModule = typeof PROJECT_MODULE_IDS[number];
export const CONSTRUCTION_PROJECT_MODULES: ProjectModule[] = PROJECT_MODULE_IDS.filter(module => module !== "operacao");
export const OPERATION_PROJECT_MODULES: ProjectModule[] = ["dashboard", "calendar", "timeline", "residuos", "kpi", "operacao", "standards", "documentacao", "map"];
export const DEFAULT_PROJECT_MODULES = CONSTRUCTION_PROJECT_MODULES;
export const PROJECT_MODULE_LABELS: Record<ProjectModule, string> = {
  dashboard: "Dashboard", calendar: "Calendário", timeline: "Timeline / DCAPE", ficha: "Fichas semanais", residuos: "Resíduos", kpi: "KPI", forecast: "Forecast", operacao: "Operação / BMS", leed: "LEED", standards: "Standards", documentacao: "Documentação", map: "Mapa",
};
export function isOperationProject(project: { code?: string; enabledModules?: string | null }) {
  if (project.code?.trim().toUpperCase() === "SIN01") return true;
  try { const modules: unknown = JSON.parse(project.enabledModules || "[]"); return Array.isArray(modules) && modules.includes("operacao"); } catch { return false; }
}
/** Missing legacy config uses context defaults. Explicit lists never enable omitted modules. */
export function parseProjectModules(raw?: string | null, operation = false): ProjectModule[] {
  if (raw === null || raw === undefined || raw === "") return [...(operation ? OPERATION_PROJECT_MODULES : DEFAULT_PROJECT_MODULES)];
  if (typeof raw !== "string") return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed) || !parsed.every(item => typeof item === "string")) return [];
    return Array.from(new Set(parsed.filter((item): item is ProjectModule => PROJECT_MODULE_IDS.includes(item as ProjectModule))));
  } catch { return []; }
}
export function getEnabledProjectModules(project: { code?: string; enabledModules?: string | null }) {
  const operation = isOperationProject(project);
  const modules = parseProjectModules(project.enabledModules, operation);
  return operation ? modules.filter(module => !["ficha", "forecast", "leed"].includes(module)) : modules;
}
export const PROJECT_ROUTE_MODULES: Record<string, ProjectModule> = {
  "/dashboard": "dashboard", "/calendario": "calendar", "/calendario-control": "calendar", "/timeline": "timeline", "/fases": "timeline", "/matriz": "ficha", "/workflow": "timeline", "/ficha": "ficha", "/historico": "ficha", "/revisao": "ficha", "/relatorio-mensal": "ficha", "/residuos": "residuos", "/mirr": "residuos", "/kpi": "kpi", "/previsoes-kpi": "forecast", "/operacao": "operacao", "/certificacoes": "documentacao", "/leed": "leed", "/standards": "standards", "/documentacao": "documentacao",
};
export function projectRouteModule(path: string) {
  return Object.entries(PROJECT_ROUTE_MODULES).find(([route]) => path === route || path.startsWith(`${route}/`))?.[1];
}
export function isProjectRouteEnabled(raw: string | null | undefined, path: string, operation = false) {
  const module = projectRouteModule(path);
  return !module || getEnabledProjectModules({ enabledModules: raw, code: operation ? "SIN01" : undefined }).includes(module);
}
/** PM LEED/Standards remain subordinate to the existing documentary permission. */
export function pmModuleForProjectModule(module: ProjectModule) {
  if (module === "leed" || module === "standards") return "documentacao";
  if (module === "forecast") return "kpi";
  return module;
}

const MANAGEMENT_ROLES = ["admin", "dono_obra", "pm"];
const MODULE_READ_ROLES: Record<ProjectModule, readonly string[]> = {
  dashboard: [...MANAGEMENT_ROLES, "observador", "lap", "client", "op"],
  calendar: [...MANAGEMENT_ROLES, "op"],
  timeline: [...MANAGEMENT_ROLES, "op"],
  ficha: [...MANAGEMENT_ROLES, "ee", "raa", "rap", "observador", "user"],
  residuos: [...MANAGEMENT_ROLES, "ee", "ee_partner", "raa", "client", "op"],
  kpi: [...MANAGEMENT_ROLES, "ee", "ee_partner", "raa", "rap", "client", "op"],
  forecast: MANAGEMENT_ROLES,
  operacao: [...MANAGEMENT_ROLES, "op"],
  leed: [...MANAGEMENT_ROLES, "ee", "raa", "lap", "client"],
  standards: [...MANAGEMENT_ROLES, "raa"],
  documentacao: [...MANAGEMENT_ROLES, "ee", "raa", "lap", "client", "op"],
  map: [...MANAGEMENT_ROLES, "observador", "lap", "client", "op"],
};
export function canReadProjectModule(role: string, module: ProjectModule) { return MODULE_READ_ROLES[module].includes(role); }
