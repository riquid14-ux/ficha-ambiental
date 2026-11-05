import { lazy, Suspense, useEffect, useMemo, useState } from "react";
import { useLocation } from "wouter";
import { BarChart3, ChevronDown, ChevronUp, RefreshCw } from "lucide-react";
import AppLayout from "@/components/AppLayout";
import { StandPageHeader } from "@/components/stand/StandPageHeader";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/_core/hooks/useAuth";
import { useProject } from "@/contexts/ProjectContext";
import { useLanguage } from "@/contexts/LanguageContext";
import { useBrandImage } from "@/hooks/useBrandImage";
import { getVisibleNavigationPaths } from "@/lib/role-navigation";
import { trpc } from "@/lib/trpc";
import { DashboardIntelligence } from "@/components/dashboard/DashboardIntelligence";
import "./dashboard-intelligence.css";

const DetailedAnalysis = lazy(() => import("./DashboardLegacy"));

export default function Dashboard() {
  const { user } = useAuth();
  const { t, language } = useLanguage();
  const {
    projects,
    activeProject,
    isAllProjects,
    setActiveProjectId,
    loading: projectsLoading,
  } = useProject();
  const [, navigate] = useLocation();
  const image = useBrandImage("dashboard");
  const [year, setYear] = useState(() => new Date().getFullYear());
  const [month, setMonth] = useState(() => new Date().getMonth() + 1);
  const [cursor, setCursor] = useState<number | undefined>();
  const [details, setDetails] = useState(false);
  const projectId = isAllProjects ? null : activeProject?.id;
  const role = user?.role || "user";
  const paths = getVisibleNavigationPaths({
    role,
    isAllProjects,
    isOperationOnly: activeProject?.code === "SIN01",
    enabledModules: activeProject?.enabledModules,
    pmAccessModules: activeProject?.pmAccessModules,
  });
  const allowed = paths.includes("/dashboard");
  const input = useMemo(
    () => ({
      projectId: projectId ?? null,
      year,
      month,
      projectCursor: cursor,
    }),
    [projectId, year, month, cursor]
  );
  const workspace = trpc.dashboardIntelligence.workspace.useQuery(input, {
    enabled:
      !!user &&
      !projectsLoading &&
      allowed &&
      (isAllProjects || !!activeProject),
    staleTime: 30_000,
    retry: 1,
  });
  useEffect(() => {
    setCursor(undefined);
    setDetails(false);
  }, [projectId, year, month]);
  const openProject = (id: number, path: string) => {
    const project = projects.find(item => item.id === id);
    if (!project) return;
    const destinationPaths = getVisibleNavigationPaths({
      role,
      isAllProjects: false,
      isOperationOnly: project.code === "SIN01",
      enabledModules: project.enabledModules,
      pmAccessModules: project.pmAccessModules,
    });
    const root = path.split("?")[0];
    if (!destinationPaths.includes(root)) return;
    setActiveProjectId(id);
    navigate(path);
  };
  const locale = language === "en" ? "en-GB" : "pt-PT";
  const months = Array.from({ length: 12 }, (_, index) =>
    new Date(2024, index, 1).toLocaleDateString(locale, { month: "long" })
  );

  return (
    <AppLayout>
      <div className="stand-command-shell dashboard-intelligence-page">
        <StandPageHeader
          eyebrow={isAllProjects ? t("PORTEFÓLIO") : activeProject?.code}
          title={t("Dashboard")}
          context={isAllProjects ? t("Todos os Projetos") : activeProject?.name}
          description={
            isAllProjects
              ? t(
                  "Comparar projetos, localizar pendências e antecipar entregas"
                )
              : t(
                  "Reporting, desempenho, fases e certificações no mesmo contexto"
                )
          }
          image={image.url}
          imagePosition={image.position}
          imageMode={image.mode}
          actions={
            <Button
              variant="outline"
              onClick={() => void workspace.refetch()}
              disabled={workspace.isFetching || !allowed}
            >
              <RefreshCw
                size={16}
                className={workspace.isFetching ? "animate-spin" : ""}
              />{" "}
              {t("Atualizar")}
            </Button>
          }
        />
        <div className="di-period-bar">
          <div>
            <BarChart3 size={20} />
            <strong>{t("Janela de decisão")}</strong>
            <span>
              {t("Reporting mensal · histórico e consumos no ano selecionado")}
            </span>
          </div>
          <div className="di-period-controls">
            <label>
              {t("Ano")}
              <select
                value={year}
                onChange={event => setYear(Number(event.target.value))}
              >
                {Array.from(
                  { length: 8 },
                  (_, index) => new Date().getFullYear() - 2 + index
                ).map(value => (
                  <option key={value} value={value}>
                    {value}
                  </option>
                ))}
              </select>
            </label>
            <label>
              {t("Mês")}
              <select
                value={month}
                onChange={event => setMonth(Number(event.target.value))}
              >
                {months.map((value, index) => (
                  <option key={index} value={index + 1}>
                    {value}
                  </option>
                ))}
              </select>
            </label>
          </div>
        </div>
        {!allowed && !projectsLoading ? (
          <div className="di-empty" role="status">
            {t("Sem acesso a este dashboard no âmbito selecionado.")}
          </div>
        ) : (
          <DashboardIntelligence
            data={workspace.data}
            loading={projectsLoading || workspace.isLoading}
            error={workspace.isError}
            onRefresh={() => void workspace.refetch()}
            role={role}
            openProject={openProject}
            onNextPage={() =>
              setCursor(workspace.data?.nextProjectCursor ?? undefined)
            }
            onFirstPage={() => setCursor(undefined)}
          />
        )}
        {allowed && (
          <section className="di-legacy-panel">
            <button
              type="button"
              className="di-legacy-toggle"
              aria-expanded={details}
              onClick={() => setDetails(value => !value)}
            >
              <span>
                <strong>{t("Análise detalhada e exportação")}</strong>
                <small>
                  {t(
                    "Filtros avançados das fichas semanais e relatórios Word anteriores"
                  )}
                </small>
              </span>
              {details ? <ChevronUp size={20} /> : <ChevronDown size={20} />}
            </button>
            {details && (
              <Suspense
                fallback={
                  <p className="di-empty">
                    {t("A carregar análise detalhada...")}
                  </p>
                }
              >
                <DetailedAnalysis embedded initialYear={year} />
              </Suspense>
            )}
          </section>
        )}
      </div>
    </AppLayout>
  );
}
