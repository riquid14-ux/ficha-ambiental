import { type ReactNode, useEffect } from "react";
import { useLocation } from "wouter";
import { useAuth } from "@/_core/hooks/useAuth";
import { useProject } from "@/contexts/ProjectContext";
import { useLanguage } from "@/contexts/LanguageContext";
import { trpc } from "@/lib/trpc";
import { isOperationProject, isProjectRouteEnabled } from "@/lib/project-modules";
import { getVisibleNavigationPaths } from "@/lib/role-navigation";

const KNOWN_ROLES = new Set(["admin", "dono_obra", "pm", "ee", "ee_partner", "raa", "rap", "observador", "user", "lap", "client", "op"]);
const PROJECT_ROUTES = new Set([
  "/welcome", "/dashboard", "/matriz", "/workflow", "/planos", "/calendario", "/fases", "/timeline", "/calendario-control", "/rdcd", "/mirr", "/residuos", "/kpi", "/relatorio-mensal", "/previsoes-kpi", "/operacao", "/pedidos-eep", "/dashboard-parceiros", "/certificacoes", "/leed", "/standards", "/gamma", "/documentacao", "/ficha", "/historico", "/revisao",
]);
const ALIASES: Record<string, string> = {
  "/historico": "/ficha", "/revisao": "/ficha", "/matriz": "/ficha",
  "/workflow": "/timeline", "/calendario-control": "/calendario",
};

/** This boundary must surround the router, not a layout inside a page: even a
 * forbidden page's first render can run data-fetching hooks. Never mount it. */
export default function ProjectRouteGuard({ children }: { children: ReactNode }) {
  const { user, loading: authLoading } = useAuth();
  const { t } = useLanguage();
  const { projects, activeProject, isAllProjects, loading: projectLoading } = useProject();
  const [location, navigate] = useLocation();
  const path = location.split(/[?#]/, 1)[0];
  const role = user?.role ?? "";
  const publicRoute = path === "/" || path === "/login";
  const { data: partnerAccess, isLoading: partnerLoading, isError: partnerError } = trpc.partners.myAccess.useQuery(undefined, {
    enabled: !publicRoute && !!user && !authLoading && role === "ee_partner",
  });

  let state: "allowed" | "loading" | "login" | "forbidden" | "no-projects" = "forbidden";
  if (publicRoute) state = "allowed";
  else if (authLoading) state = "loading";
  else if (!user || user.mustChangePassword) state = "login";
  else if (path === "/perfil") state = "allowed";
  else if (path === "/admin" || path === "/painel-controle") state = role === "admin" ? "allowed" : "forbidden";
  else if (path === "/standards-training" || path === "/pedidos-acesso") state = KNOWN_ROLES.has(role) ? "allowed" : "forbidden";
  else if (KNOWN_ROLES.has(role) && (PROJECT_ROUTES.has(path) || /^\/ficha\/[^/]+$/.test(path) || path === "/operacao/ghg" || /^\/operacao\/p\/[a-z0-9]+(?:-[a-z0-9]+)*$/.test(path))) {
    if (projectLoading) state = "loading";
    else if (projects.length === 0) state = "no-projects";
    else if (!isAllProjects && !activeProject) state = "no-projects";
    else if (isAllProjects && !["admin", "dono_obra"].includes(role)) state = "forbidden";
    else if (role === "ee_partner" && partnerLoading) state = "loading";
    else {
      const operation = !isAllProjects && !!activeProject && isOperationProject(activeProject);
      const permissionPath = path.startsWith("/ficha/") ? "/ficha"
        : path.startsWith("/operacao/") ? "/operacao"
        : path === "/mirr" || path === "/residuos" ? (operation ? "/mirr" : "/residuos")
        : path === "/fases" && !operation ? "/timeline"
        : ALIASES[path] ?? path;
      const visiblePaths = getVisibleNavigationPaths({
        role, isAllProjects, isOperationOnly: operation,
        enabledModules: activeProject?.enabledModules,
        pmAccessModules: activeProject?.pmAccessModules,
        partnerAccess: partnerError ? null : partnerAccess,
      });
      const reviewAllowed = path !== "/revisao" || ["admin", "dono_obra", "raa"].includes(role);
      const globalAllowed = !["/planos", "/rdcd", "/gamma"].includes(path) || (isAllProjects && ["admin", "dono_obra"].includes(role));
      const certificationAllowed = path !== "/certificacoes" || (!isAllProjects && activeProject?.code === "SIN01"
        && ["admin", "dono_obra", "pm", "raa"].includes(role) && visiblePaths.includes("/documentacao")
        && isProjectRouteEnabled(activeProject.enabledModules, "/operacao", operation));
      // Also validate membership against the current list, not an obsolete object.
      const currentProject = isAllProjects || projects.some(project => project.id === activeProject?.id);
      if (currentProject && reviewAllowed && globalAllowed && certificationAllowed && visiblePaths.includes(permissionPath)
        && (isAllProjects || isProjectRouteEnabled(activeProject?.enabledModules, path, operation))) state = "allowed";
    }
  }

  useEffect(() => {
    // Do not start login or navigate while authentication/project restoration is pending.
    if (state === "login") navigate("/login", { replace: true });
    else if (state === "forbidden" && path !== "/perfil") navigate("/perfil", { replace: true });
  }, [state, path, navigate]);

  if (state === "allowed") return <>{children}</>;
  if (state === "loading") return <main role="status" aria-live="polite" className="p-8">{t("A carregar...")}</main>;
  if (state === "no-projects") return (
    <main role="status" className="p-8 space-y-3">
      <h1 className="text-xl font-semibold">{t("Nenhum projeto criado ainda.")}</h1>
      <nav className="flex gap-4" aria-label={t("Pedidos de acesso")}>
        <a href="/perfil">{t("Perfil")}</a>
        <a href="/pedidos-acesso">{t("Pedidos de acesso")}</a>
        {role === "admin" && <a href="/admin">{t("Administração")}</a>}
      </nav>
    </main>
  );
  return <main role="status" className="p-8">{t(state === "login" ? "A carregar..." : "Acesso não autorizado")}</main>;
}
