import { isProjectRouteEnabled } from "@/lib/project-modules";

type NavigationInput = {
  role: string;
  isAllProjects: boolean;
  isOperationOnly: boolean;
  enabledModules?: string | null;
  pmAccessModules?: string | null;
  partnerAccess?: { allowWaste?: boolean; allowKpi?: boolean } | null;
};

const GLOBAL_ROUTES = ["/welcome", "/dashboard", "/planos", "/calendario", "/timeline", "/rdcd", "/gamma", "/standards"];
// Os Planos de Monitorização são universais: existe um único registo por plano,
// não uma cópia por obra. Por isso o acesso é feito apenas na visão global.
const OPERATION_ROUTES = ["/welcome", "/dashboard", "/operacao", "/calendario", "/mirr", "/fases", "/certificacoes", "/documentacao", "/standards"];
const STANDARD_PROJECT_MENU_ROUTES = ["/welcome", "/dashboard", "/calendario", "/timeline", "/ficha", "/residuos", "/kpi", "/previsoes-kpi", "/documentacao", "/leed", "/standards"];
const OPERATION_ROLE_ROUTES: Record<string, string[]> = {
  admin: OPERATION_ROUTES,
  dono_obra: OPERATION_ROUTES,
  pm: OPERATION_ROUTES,
  ee: ["/welcome", "/documentacao"],
  raa: ["/welcome", "/documentacao", "/standards"],
  lap: ["/welcome", "/documentacao", "/leed", "/dashboard"],
  client: ["/welcome", "/dashboard", "/residuos", "/kpi", "/leed", "/documentacao"],
  op: ["/welcome", "/dashboard", "/operacao", "/calendario", "/mirr", "/fases", "/certificacoes", "/documentacao"],
};
const PROJECT_ROLE_ROUTES: Record<string, string[]> = {
  admin: ["/welcome", "/dashboard", "/calendario", "/timeline", "/ficha", "/residuos", "/kpi", "/previsoes-kpi", "/documentacao", "/leed", "/standards"],
  dono_obra: ["/welcome", "/dashboard", "/calendario", "/timeline", "/ficha", "/residuos", "/kpi", "/previsoes-kpi", "/documentacao", "/leed", "/standards"],
  pm: ["/welcome", "/dashboard", "/calendario", "/timeline", "/ficha", "/residuos", "/kpi", "/previsoes-kpi", "/documentacao", "/leed", "/standards"],
  ee: ["/welcome", "/ficha", "/residuos", "/kpi", "/dashboard-parceiros", "/pedidos-eep", "/documentacao", "/leed"],
  raa: ["/welcome", "/ficha", "/residuos", "/kpi", "/documentacao", "/standards", "/leed"],
  lap: ["/welcome", "/dashboard", "/documentacao", "/leed"],
  client: ["/welcome", "/dashboard", "/residuos", "/kpi", "/documentacao", "/leed"],
  op: ["/welcome", "/dashboard", "/operacao", "/residuos", "/kpi", "/documentacao"],
  rap: ["/welcome", "/ficha", "/kpi"],
  observador: ["/welcome", "/dashboard", "/ficha"],
  user: ["/welcome", "/ficha"],
};

const PM_MODULE_ROUTES: Record<string, string> = {
  "/dashboard": "dashboard",
  "/planos": "planos",
  "/calendario": "calendar",
  "/timeline": "timeline",
  "/ficha": "ficha",
  "/residuos": "residuos",
  "/kpi": "kpi",
  "/previsoes-kpi": "kpi",
  "/operacao": "operacao",
  "/mirr": "residuos",
  "/fases": "timeline",
  "/documentacao": "documentacao",
  "/standards": "documentacao",
  "/leed": "documentacao",
};

const DEFAULT_PM_ACCESS_MODULES = Object.values(PM_MODULE_ROUTES);

function isRouteEnabledForProject(enabledModules: string | null | undefined, path: string, isOperationOnly: boolean) {
  if (path === "/previsoes-kpi" && !isOperationOnly) {
    const modules = enabledModules === null || enabledModules === undefined || enabledModules === ""
      ? null
      : (() => { try { return JSON.parse(enabledModules); } catch { return null; } })();
    if (Array.isArray(modules) && modules.includes("kpi") && !modules.includes("operacao")) return true;
  }
  return isProjectRouteEnabled(enabledModules, path);
}

function parsePmAccessModules(value?: string | null) {
  if (value === null || value === undefined || value === "") return DEFAULT_PM_ACCESS_MODULES;
  if (typeof value !== "string") return [];
  try {
    const parsed = JSON.parse(value);
    if (Array.isArray(parsed) && parsed.every(module => typeof module === "string" && DEFAULT_PM_ACCESS_MODULES.includes(module))) return parsed as string[];
  } catch { /* Saved malformed ACL: fail closed. */ }
  return [];
}

function getCoreVisibleNavigationPaths(input: NavigationInput) {
  const { role, isAllProjects, isOperationOnly, enabledModules, pmAccessModules, partnerAccess } = input;
  if (isAllProjects) return ["admin", "dono_obra"].includes(role) ? GLOBAL_ROUTES : [];
  if (role === "ee_partner") {
    return [
      ...(partnerAccess?.allowWaste ? ["/residuos"] : []),
      ...(partnerAccess?.allowKpi ? ["/kpi"] : []),
    ];
  }
  const permitted = role === "pm"
    ? (PROJECT_ROLE_ROUTES.pm || []).filter(path => path === "/welcome" || parsePmAccessModules(pmAccessModules).includes(PM_MODULE_ROUTES[path]))
    : (PROJECT_ROLE_ROUTES[role] || PROJECT_ROLE_ROUTES.user);
  if (isOperationOnly) {
    const permittedOperationRoutes = OPERATION_ROLE_ROUTES[role] || ["/welcome"];
    return OPERATION_ROUTES.filter(path => permittedOperationRoutes.includes(path) && isRouteEnabledForProject(enabledModules, path, true) && (role !== "pm" || path === "/welcome" || parsePmAccessModules(pmAccessModules).includes(PM_MODULE_ROUTES[path] || "dashboard")));
  }
  return STANDARD_PROJECT_MENU_ROUTES
    .filter(path => permitted.includes(path) && isRouteEnabledForProject(enabledModules, path, false))
    .concat(permitted.filter(path => ["/dashboard-parceiros", "/pedidos-eep"].includes(path)));
}

/** Published induction is available without access to confidential corporate ISO reviews. */
export function getVisibleNavigationPaths(input: NavigationInput) {
  const paths = getCoreVisibleNavigationPaths(input);
  // A fiscalização mensal é um produto diferente da ficha semanal do GC.
  // O PM mantém a atribuição e a permissão do módulo de fichas/KPI.
  if (!input.isAllProjects && !input.isOperationOnly) {
    const pmModules = parsePmAccessModules(input.pmAccessModules);
    if (["admin", "dono_obra", "pm", "raa"].includes(input.role)
      && isProjectRouteEnabled(input.enabledModules, "/ficha")
      && (input.role !== "pm" || pmModules.includes("ficha"))) {
      paths.push("/relatorio-mensal");
    }
  }
  const reportingPaths = input.role === "admin" ? [...paths, "/painel-controle"] : paths;
  const trainingRoles = ["admin", "dono_obra", "pm", "ee", "ee_partner", "raa", "rap", "observador", "user", "lap", "client", "op"];
  return trainingRoles.includes(input.role) ? [...reportingPaths, "/standards-training", "/pedidos-acesso"] : [...reportingPaths, "/pedidos-acesso"];
}
