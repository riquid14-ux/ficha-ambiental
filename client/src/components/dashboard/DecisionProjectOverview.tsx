import { useLanguage } from "@/contexts/LanguageContext";
import { useBrandImage } from "@/hooks/useBrandImage";
import { resolvePublicBrandImageUrl } from "@/lib/brand-images";
import type {
  DashboardIntelligenceWorkspace,
  DashboardProjectSnapshot,
} from "@shared/dashboard-intelligence";
import type { Open } from "./IntelligenceCommon";
import { PriorityList, Agenda } from "./IntelligenceOverview";
import {
  ModuleMap,
  PhaseSnapshot,
  RecentTrends,
  ReportingSummary,
  InspectionSummary,
  CertificationPanel,
  OperationTrends,
  PortfolioComparison,
} from "./DecisionOverviewVisuals";
import { decisionText, decisionMonth } from "./decision-overview-text";
import "./decision-overview.css";

export function DecisionProjectOverview({
  workspace,
  projects,
  open,
}: {
  workspace: DashboardIntelligenceWorkspace;
  projects: DashboardProjectSnapshot[];
  open: Open;
}) {
  const { language } = useLanguage();
  const portfolio = workspace.scope === "portfolio";
  const project = portfolio ? undefined : projects[0];
  const image = useBrandImage(
    portfolio
      ? "timeline_portfolio"
      : project?.code === "SIN01"
        ? "operacao"
        : "dashboard"
  );
  const tx = (key: Parameters<typeof decisionText>[1]) =>
    decisionText(language, key);
  return (
    <div className="do-overview">
      <section className="do-context" aria-label={tx("decisionTitle")}>
        <div className="do-context-copy">
          <p className="do-eyebrow">
            {portfolio
              ? tx("portfolioTitle")
              : project?.code === "SIN01"
                ? tx("operation")
                : tx("constructionScope")}
          </p>
          <h2>
            {portfolio
              ? tx("decisionTitle")
              : `${project?.code || "—"} · ${project?.name || tx("project")}`}
          </h2>
          <div className="do-context-facts">
            <p>
              {tx("annual")} <strong>{workspace.year}</strong>
            </p>
            <p>
              {tx("monthlyPeriod")}{" "}
              <strong>
                {decisionMonth(workspace.year, workspace.month, language)}
              </strong>
            </p>
          </div>
        </div>
        <div className="do-context-photo">
          <img
            src={resolvePublicBrandImageUrl(image.url)}
            alt="Start Campus"
            style={{ objectPosition: image.position }}
          />
        </div>
      </section>
      {portfolio ? (
        <>
          <PortfolioComparison
            projects={projects}
            year={workspace.year}
            month={workspace.month}
            open={open}
          />
          <details className="do-details do-portfolio-modules">
            <summary>{tx("moduleMap")}</summary>
            <div className="do-two-column">
              {projects.map(project => (
                <div key={project.id}>
                  <h3 className="do-project-section">
                    {project.code} · {project.name}
                  </h3>
                  <ModuleMap
                    project={project}
                    year={workspace.year}
                    month={workspace.month}
                    open={open}
                  />
                </div>
              ))}
            </div>
          </details>
        </>
      ) : project ? (
        <>
          {project.code === "SIN01" ? (
            <>
              <CertificationPanel
                project={project}
                year={workspace.year}
                open={open}
              />
              <OperationTrends project={project} open={open} />
            </>
          ) : (
            <RecentTrends project={project} year={workspace.year} open={open} />
          )}
          <div className="do-two-column do-top-grid">
            <ModuleMap
              project={project}
              year={workspace.year}
              month={workspace.month}
              open={open}
            />
            <PhaseSnapshot project={project} open={open} />
          </div>
          <div className="do-two-column">
            <ReportingSummary
              project={project}
              year={workspace.year}
              month={workspace.month}
              open={open}
            />
            <InspectionSummary
              project={project}
              year={workspace.year}
              month={workspace.month}
              open={open}
            />
          </div>
        </>
      ) : (
        <p className="do-inline-empty">{tx("noSources")}</p>
      )}
      <div className="do-two-column">
        <PriorityList
          projects={projects}
          year={workspace.year}
          month={workspace.month}
          asOf={workspace.asOf}
          open={open}
        />
        <Agenda workspace={workspace} projects={projects} open={open} />
      </div>
    </div>
  );
}
