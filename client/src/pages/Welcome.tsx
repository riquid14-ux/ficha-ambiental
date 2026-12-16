import AppLayout from "@/components/AppLayout";
import { useAuth } from "@/_core/hooks/useAuth";
import { useProject } from "../contexts/ProjectContext";
import { useLanguage } from "../contexts/LanguageContext";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { trpc } from "@/lib/trpc";
import { getVisibleNavigationPaths } from "@/lib/role-navigation";
import { StandPageHeader } from "@/components/stand/StandPageHeader";
import { StandStatusBadge } from "@/components/stand/StandStatusBadge";
import { useBrandImage } from "@/hooks/useBrandImage";
import { NorthStartWelcomeFilm } from "@/components/stand/NorthStartWelcomeFilm";
import { NorthStartBrand } from "@/components/stand/NorthStartBrand";
import { isOperationProject } from "@shared/project-modules";
import "@/components/stand/northstart-shell.css";
import { useLocation } from "wouter";
import { useEffect, useState } from "react";
import {
  ClipboardList, BarChart3, CalendarDays, Recycle, FileBarChart,
  Shield, BookOpen, GitBranch, Layers, Heart, Play, Info, CheckCircle2,
  Quote, Leaf, ArrowRight, FileText, Send, Eye, XCircle, RotateCcw, ArrowDown,
  Activity, Building2, Database, Gauge, LockKeyhole, RadioTower, Server, Workflow
} from "lucide-react";

const ROLE_LABELS: Record<string, string> = {
  admin: "Administrador",
  dono_obra: "Dono de Obra",
  pm: "Gestor de Projeto",
  ee: "Entidade Executante (EE)",
  rap: "Responsável Ambiental do Projeto (RAP)",
  raa: "Responsável Ambiental da Atividade (RAA)",
  observador: "Observador",
  user: "Utilizador",
  lap: "LEED AP",
  client: "Cliente",
  op: "Operation Partner",
};

interface FeatureCard {
  icon: React.ElementType;
  title: string;
  description: string;
  path: string;
}

function getFeatures(role: string, visiblePaths: string[]): FeatureCard[] {
  const descriptionFicha = role === "ee"
    ? "Crie e submeta fichas de controlo semanais com as medidas ambientais atribuídas à sua empresa."
    : role === "rap"
    ? "Submeta fichas de controlo semanais relativas às medidas ambientais da sua responsabilidade."
    : role === "raa"
    ? "Reveja as fichas submetidas pelas entidades executantes. Aprove ou rejeite com comentários por medida."
    : "Crie, submeta e acompanhe fichas de controlo semanais. Consulte a matriz e o histórico completo.";
  const catalogue: FeatureCard[] = [
    { icon: Shield, title: "Dashboard", description: "Visão geral do cumprimento ambiental e dos alertas aplicáveis ao seu perfil.", path: "/dashboard" },
    { icon: ClipboardList, title: "Ficha Semanal", description: descriptionFicha, path: "/ficha" },
    { icon: Recycle, title: "Gestão de Resíduos", description: "Registe e consulte resíduos dentro do âmbito permitido à sua entidade.", path: "/residuos" },
    { icon: BarChart3, title: "KPI's", description: "Submeta e consulte indicadores de sustentabilidade no âmbito autorizado.", path: "/kpi" },
    { icon: CalendarDays, title: "Calendário", description: "Consulte os prazos de reporting ambiental e as datas importantes do projeto.", path: "/calendario" },
    { icon: GitBranch, title: "Timeline", description: "Acompanhe o progresso das fases do projeto dentro do seu âmbito de acesso.", path: "/timeline" },
    { icon: BarChart3, title: "Dashboard Parceiros", description: "Acompanhe os contributos KPI e resíduos da sua EE e das EEP autorizadas.", path: "/dashboard-parceiros" },
    { icon: ClipboardList, title: "Pedidos EEP", description: "Submeta pedidos de criação e acesso para Entidades Executantes Parceiras.", path: "/pedidos-eep" },
    { icon: Recycle, title: "MIRR", description: "Registe e acompanhe os resíduos do projeto, incluindo e-GAR e exportação MIRR.", path: "/mirr" },
    { icon: BarChart3, title: "Operação", description: "Analise consumos, eficiência, água do mar, faturas e cenários de desempenho do edifício NEST.", path: "/operacao" },
    { icon: Layers, title: "Fases de Exploração", description: "Submeta evidências anuais das medidas de exploração da DCAPE.", path: "/fases" },
    { icon: FileBarChart, title: "Certificações", description: "Acompanhe as certificações ambientais do projeto.", path: "/certificacoes" },
    { icon: BookOpen, title: "Documentação", description: "Consulte obrigações ambientais, certificações e recomendações publicadas pela Administração.", path: "/documentacao" },
    { icon: FileBarChart, title: "RDCD", description: "Gere relatórios de demonstração de cumprimento da DCAPE.", path: "/rdcd" },
    { icon: Heart, title: "GAMMA", description: "Consulte candidaturas, avaliações e projetos vencedores do programa GAMMA.", path: "/gamma" },
    { icon: ClipboardList, title: "Planos", description: "Consulte planos de monitorização, responsáveis, atualizações e prazos de reporting.", path: "/planos" },
  ];
  return catalogue.filter(feature => visiblePaths.includes(feature.path));
}

export default function Welcome() {
  const { user } = useAuth();
  const { activeProject, isAllProjects } = useProject();
  const { t } = useLanguage();
  const welcomeHeaderImage = useBrandImage("welcome");
  const operationsImage = useBrandImage("operacao");
  const timelineImage = useBrandImage("timeline");
  const [, setLocation] = useLocation();
  const [selectedRackPath, setSelectedRackPath] = useState<string>("");
  const userRole = (user as any)?.role || "user";
  const projectCode = activeProject?.code || "";
  const isNest = projectCode === "SIN01";
  const isOperation = !!activeProject && isOperationProject(activeProject);
  const { data: partnerAccess } = trpc.partners.myAccess.useQuery(undefined, { enabled: userRole === "ee_partner" });

  const visiblePaths = getVisibleNavigationPaths({
    role: userRole,
    isAllProjects,
    isOperationOnly: isOperation,
    enabledModules: activeProject?.enabledModules,
    pmAccessModules: activeProject?.pmAccessModules,
    partnerAccess,
  });
  const features = getFeatures(userRole, visiblePaths);
  const roleLabel = t(ROLE_LABELS[userRole] || userRole);
  const projectName = isAllProjects ? t("Todos os Projetos") : (activeProject?.name || projectCode);
  const userName = (user as any)?.name || (user as any)?.email?.split("@")[0] || "";
  // Choose within the real role/project ACL rather than advertising Dashboard
  // to EE/RAA/RAP, whose navigation does not grant that route.
  const fallbackPath = visiblePaths.find(path => path !== "/welcome") || "/welcome";
  const primaryPath = isOperation && visiblePaths.includes("/operacao")
    ? "/operacao"
    : visiblePaths.includes("/dashboard") ? "/dashboard" : fallbackPath;
  const primaryLabel = primaryPath === "/operacao"
    ? t("Abrir operação NEST")
    : primaryPath === "/dashboard" ? t("Abrir centro de controlo") : t("Abrir módulo");
  const canSeeProjectLifecycle = visiblePaths.includes("/timeline");
  const canOpenWeeklyControl = visiblePaths.includes("/ficha");
  const quickCommands = features.slice(0, 8);
  const rackPathSignature = quickCommands.map((feature) => feature.path).join("|");
  const selectedRackFeature = quickCommands.find((feature) => feature.path === selectedRackPath) || quickCommands[0];

  useEffect(() => {
    if (!quickCommands.some((feature) => feature.path === selectedRackPath) && quickCommands[0]?.path) {
      setSelectedRackPath(quickCommands[0].path);
    }
  }, [selectedRackPath, rackPathSignature]);

  return (
    <AppLayout>
      <div className="stand-command-shell northstart-welcome space-y-6 pb-8">
        <section className="stand-os-hero" aria-label={t("Centro de comando North Start")}>
          <img className="stand-os-hero-image" src={welcomeHeaderImage.url} alt="" style={{ objectPosition: welcomeHeaderImage.position }} />
          <div className="stand-os-hero-wash" />
          <div className="stand-os-scanline" aria-hidden="true" />
          <div className="stand-os-hero-top">
            <div className="stand-os-brandline northstart-hero-brandline"><NorthStartBrand onDark className="northstart-welcome-mark" /><span className="northstart-hero-divider" aria-hidden="true" /><span>{t("Centro de comando ambiental")}</span></div>
            <div className="stand-os-topmeta"><span>{projectName}</span><span className="stand-os-live"><span className="status-dot success" />{t("Sessão protegida")}</span></div>
          </div>
          <div className="stand-os-hero-core">
            <div className="stand-os-hero-copy">
              <p className="stand-kicker text-primary">{t(isNest ? "NEST · SIN01 · OPERAÇÃO" : "START CAMPUS · GOVERNAÇÃO AMBIENTAL")}</p>
              {userName && <p className="stand-os-greeting">{t("Bem-vindo de volta")}, <strong>{userName}</strong>.</p>}
              <h1>{t("Governança ambiental, com rigor em cada decisão.")}</h1>
              <p>{t("Cada registo liga a operação, a conformidade e decisões ambientais mais conscientes.")}</p>
              <div className="mt-6 flex flex-wrap gap-3">
                <button type="button" onClick={() => setLocation(primaryPath)} className="stand-os-primary-action"><Activity className="size-4" />{primaryLabel}<ArrowRight className="size-4" /></button>
                {canSeeProjectLifecycle && <button type="button" onClick={() => setLocation("/timeline")} className="stand-os-secondary-action"><Workflow className="size-4" />{t("Ver ciclo do projeto")}</button>}
              </div>
            </div>
            <aside className="stand-os-status-module" aria-label={t("Estado do ambiente de trabalho")}>
              <div className="stand-os-module-head"><RadioTower className="size-4 text-primary" /><span>{t("Ambiente de trabalho")}</span><span className="ml-auto stand-os-code">01</span></div>
              <div className="stand-os-module-value">{isNest ? "NEST / SIN01" : projectName}</div>
              <div className="stand-os-module-rule" />
              <div className="stand-os-module-list">
                <div><span>{t("Perfil")}</span><strong>{roleLabel}</strong></div>
                <div><span>{t("Âmbito ativo")}</span><strong>{isAllProjects ? t("Portefólio") : projectCode}</strong></div>
                <div><span>{t("Controlo de acesso")}</span><strong>{t("RBAC ativo")}</strong></div>
              </div>
              <div className="stand-os-ports" aria-hidden="true">{Array.from({ length: 12 }, (_, index) => <i key={index} className={index === 1 || index === 7 ? "is-live" : ""} />)}</div>
            </aside>
          </div>
          <div className="stand-os-hero-bottom">
            <div><Building2 className="size-4" /><span>{t("Fotografia institucional Start Campus")}</span></div>
            <div><LockKeyhole className="size-4" /><span>{t("Acesso auditado por papel, empresa e projeto")}</span></div>
            <div><Database className="size-4" /><span>{t("Dados e evidências com origem rastreável")}</span></div>
          </div>
        </section>

        <section className="stand-os-command-grid" aria-label={t("Acessos rápidos") }>
          <button type="button" className="stand-os-visual-command stand-os-visual-command--operations" onClick={() => setLocation(isOperation && visiblePaths.includes("/operacao") ? "/operacao" : canOpenWeeklyControl ? "/ficha" : primaryPath)}>
            <img src={(isOperation && visiblePaths.includes("/operacao") ? operationsImage : welcomeHeaderImage).url} alt="" style={{ objectPosition: (isOperation && visiblePaths.includes("/operacao") ? operationsImage : welcomeHeaderImage).position }} />
            <span className="stand-os-command-scrim" />
            <span className="stand-os-command-content"><span className="stand-os-code">{isOperation && visiblePaths.includes("/operacao") ? "SYS.01" : "CTL.01"}</span><strong>{isOperation && visiblePaths.includes("/operacao") ? t("Edifício, sistemas e eficiência") : canOpenWeeklyControl ? t("Fichas semanais e evidências") : t("Conformidade no seu âmbito")}</strong><small>{isOperation && visiblePaths.includes("/operacao") ? t("Da infraestrutura aos sinais de operação") : canOpenWeeklyControl ? t("Preencha apenas as medidas atribuídas à sua entidade") : t("Aceda aos módulos autorizados")}</small></span><span className="stand-os-arrow"><ArrowRight className="size-4" /></span>
          </button>
          {canSeeProjectLifecycle && <button type="button" className="stand-os-visual-command stand-os-visual-command--delivery" onClick={() => setLocation("/timeline")}>
            <img src={timelineImage.url} alt="" style={{ objectPosition: timelineImage.position }} />
            <span className="stand-os-command-scrim" />
            <span className="stand-os-command-content"><span className="stand-os-code">PRJ.02</span><strong>{t("Fases, equipas e evidências")}</strong><small>{t("Cumprimento DCAPE ponto a ponto")}</small></span><span className="stand-os-arrow"><ArrowRight className="size-4" /></span>
          </button>}
          <div className="stand-os-trust-panel"><NorthStartBrand variant="by" className="northstart-trust-mark" /><p>{t("Uma plataforma de conformidade que se comporta como um sistema de missão crítica.")}</p><div><Shield className="size-4 text-primary" /><span>{t("Permissões, histórico e fontes visíveis")}</span></div></div>
        </section>

        {/* Original post-login video slot, below the hero and quick commands. */}
        <div className="stand-welcome-media-row grid grid-cols-1 lg:grid-cols-5 gap-6">
          <NorthStartWelcomeFilm poster={welcomeHeaderImage.url} className="stand-welcome-video lg:col-span-3" />
          <Card className="stand-access-rack lg:col-span-2">
            <CardHeader className="stand-rack-header">
              <div>
                <p className="stand-kicker text-primary">{t("ACESSO POR PERFIL")}</p>
                <CardTitle className="mt-1 flex items-center gap-2 text-base"><Server className="size-4 text-primary" />{t("A sua rack de trabalho")}</CardTitle>
              </div>
              <span className="stand-rack-access-badge"><LockKeyhole className="size-3" />{quickCommands.length} {t("gavetas autorizadas")}</span>
            </CardHeader>
            <CardContent className="pt-1">
              <div className="stand-rack-workspace">
                <div className="stand-rack-slots" aria-label={t("Módulos autorizados")}>{quickCommands.map((feature, index) => {
                  const isSelected = feature.path === selectedRackFeature?.path;
                  return <button type="button" key={feature.path} aria-pressed={isSelected} onClick={() => setSelectedRackPath(feature.path)} className={`stand-rack-drawer ${isSelected ? "is-open" : ""}`}>
                    <span className="stand-rack-slot-index">{String(index + 1).padStart(2, "0")}</span>
                    <feature.icon className="size-4" />
                    <span className="truncate">{t(feature.title)}</span>
                    <i aria-hidden="true" />
                  </button>;
                })}</div>
                <aside className="stand-rack-inspector" aria-live="polite">
                  {selectedRackFeature && <>
                    <div className="stand-rack-inspector-icon"><selectedRackFeature.icon className="size-5" /></div>
                    <span className="stand-os-code">{t("GAVETA ATIVA")}</span>
                    <h3>{t(selectedRackFeature.title)}</h3>
                    <p>{t(selectedRackFeature.description)}</p>
                    <button type="button" onClick={() => setLocation(selectedRackFeature.path)} className="stand-rack-open-action">{t("Abrir módulo")}<ArrowRight className="size-4" /></button>
                  </>}
                </aside>
              </div>
              <p className="stand-rack-footnote"><LockKeyhole className="size-3.5" />{t("Só são apresentadas gavetas autorizadas pelo seu perfil, empresa e projeto.")}</p>
            </CardContent>
          </Card>
        </div>

        {/* Quick tips */}
        {/* Workflow Diagram - How the process works */}
        {!isAllProjects && !isOperation && visiblePaths.includes("/ficha") && (
          <Card className="stand-flow-console">
            <CardHeader className="stand-flow-header">
              <div>
                <p className="stand-kicker text-primary">{t("SEQUÊNCIA CONTROLADA")}</p>
                <CardTitle className="mt-1 flex items-center gap-2 text-base"><BookOpen className="w-4 h-4 text-primary" />{t("Fluxo de Submissão")}</CardTitle>
              </div>
              <p className="max-w-xl text-xs text-muted-foreground">{t("Cada ficha é submetida, revista e decidida no mesmo percurso rastreável — sem aprovações cruzadas.")}</p>
            </CardHeader>
            <CardContent>
              <div className="stand-flow-track">
                <WelcomeFlowStep icon={<FileText className="w-4 h-4" />} title={t("1. Criação da Ficha")} desc={t("EE/RAP preenche a ficha semanal")} color="submissao" actor="EE / RAP" />
                <ArrowRight className="stand-flow-arrow size-5" />
                <WelcomeFlowStep icon={<Send className="w-4 h-4" />} title={t("2. Submissão")} desc={t("Ficha submetida para revisão")} color="revisao" actor="EE / RAP" />
                <ArrowRight className="stand-flow-arrow size-5" />
                <WelcomeFlowStep icon={<Eye className="w-4 h-4" />} title={t("3. Revisão pela RAA")} desc={t("RAA analisa e verifica conformidade")} color="decisao" actor="RAA" />
                <ArrowRight className="stand-flow-arrow size-5" />
                <div className="stand-flow-decision">
                  <p className="text-center text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-3">{t("Decisão da RAA")}</p>
                  <div className="grid grid-cols-2 gap-3">
                    <div className="text-center p-2 rounded-lg border border-primary/30 bg-primary/10">
                      <CheckCircle2 className="w-5 h-5 text-primary mx-auto mb-1" />
                      <p className="text-xs font-semibold text-foreground">{t("Aprovada")}</p>
                      <p className="text-[10px] text-muted-foreground mt-0.5">{t("Arquivada no histórico")}</p>
                    </div>
                    <div className="text-center p-2 rounded-lg bg-red-50 border border-red-200">
                      <XCircle className="w-5 h-5 text-red-600 mx-auto mb-1" />
                      <p className="text-xs font-semibold text-red-800">{t("Rejeitada")}</p>
                      <p className="text-[10px] text-red-700 mt-0.5">{t("Volta para rascunhos")}</p>
                    </div>
                  </div>
                </div>
              </div>
              <div className="mt-5 pt-3 border-t flex flex-wrap gap-3 justify-center text-xs text-muted-foreground">
                <span className="flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-chart-2" /> {t("Ação EE/RAP")}</span>
                <span className="flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-chart-3" /> {t("Ação RAA")}</span>
                <span className="flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-primary" /> {t("Aprovado")}</span>
                <span className="flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-red-500" /> {t("Rejeitado")}</span>
              </div>
              {/* Entity roles legend */}
              <div className="mt-4 pt-3 border-t">
                <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-3">{t("Entidades no Processo")}</p>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
                  <div className="flex items-start gap-2 p-2.5 rounded-lg bg-accent border border-primary/20">
                    <span className="text-xs font-bold text-foreground bg-card px-1.5 py-0.5 rounded mt-0.5">EE</span>
                    <div>
                      <p className="text-xs font-medium text-foreground">{t("Entidade Executante")}</p>
                      <p className="text-[10px] text-muted-foreground">{t("Cria e submete fichas semanais")}</p>
                    </div>
                  </div>
                  <div className="flex items-start gap-2 p-2.5 rounded-lg bg-accent border border-primary/20">
                    <span className="text-xs font-bold text-foreground bg-card px-1.5 py-0.5 rounded mt-0.5">RAP</span>
                    <div>
                      <p className="text-xs font-medium text-foreground">{t("Resp. Ambiental Projeto")}</p>
                      <p className="text-[10px] text-muted-foreground">{t("Submete fichas da sua responsabilidade")}</p>
                    </div>
                  </div>
                  <div className="flex items-start gap-2 p-2.5 rounded-lg bg-muted border border-border">
                    <span className="text-xs font-bold text-foreground bg-card px-1.5 py-0.5 rounded mt-0.5">RAA</span>
                    <div>
                      <p className="text-xs font-medium text-foreground">{t("Resp. Ambiental Atividade")}</p>
                      <p className="text-[10px] text-muted-foreground">{t("Revê, aprova ou rejeita fichas")}</p>
                    </div>
                  </div>
                  <div className="flex items-start gap-2 p-2.5 rounded-lg bg-primary/10 border border-primary/25">
                    <span className="text-xs font-bold text-primary-foreground bg-primary px-1.5 py-0.5 rounded mt-0.5">DO</span>
                    <div>
                      <p className="text-xs font-medium text-foreground">{t("Dono de Obra")}</p>
                      <p className="text-[10px] text-muted-foreground">{t("Visão completa e gestão de acessos")}</p>
                    </div>
                  </div>
                </div>
              </div>
            </CardContent>
          </Card>
        )}

        {/* Quick tips */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="flex gap-3 items-start p-4 rounded-xl bg-accent border border-primary/20 shadow-sm">
            <div className="w-9 h-9 rounded-lg bg-surface-contrast text-white flex items-center justify-center flex-shrink-0 text-sm font-bold shadow-sm">1</div>
            <div>
              <p className="text-sm font-medium text-foreground mb-0.5">{ t("Menu lateral") }</p>
              <p className="text-xs text-muted-foreground">{t("Navegue entre as secções da plataforma usando o menu à esquerda.")}</p>
            </div>
          </div>
          <div className="flex gap-3 items-start p-4 rounded-xl bg-primary/10 border border-primary/25 shadow-sm">
            <div className="w-9 h-9 rounded-lg bg-primary text-primary-foreground flex items-center justify-center flex-shrink-0 text-sm font-bold shadow-sm">2</div>
            <div>
              <p className="text-sm font-medium text-foreground mb-0.5">
                {t(userRole === "ee" || userRole === "rap" ? "Fichas semanais" : userRole === "raa" ? "Revisão" : "Dashboard")}
              </p>
              <p className="text-xs text-muted-foreground">
                {userRole === "ee" || userRole === "rap"
                  ? t("Submeta atempadamente para evitar alertas.")
                  : userRole === "raa"
                  ? t("Reveja e forneça feedback detalhado.")
                  : t("Consulte o estado de cumprimento.")
                }
              </p>
            </div>
          </div>
          <div className="flex gap-3 items-start p-4 rounded-xl bg-muted border border-border shadow-sm">
            <div className="w-9 h-9 rounded-lg bg-surface-contrast text-white flex items-center justify-center flex-shrink-0 text-sm font-bold shadow-sm">3</div>
            <div>
              <p className="text-sm font-medium text-foreground mb-0.5">{ t("Suporte") }</p>
              <p className="text-xs text-muted-foreground">{t("Contacte apoioamb@startcampus.pt ou use Deixar Feedback.")}</p>
            </div>
          </div>
        </div>
      </div>
    </AppLayout>
  );
}

function WelcomeFlowStep({ icon, title, desc, color, actor }: { icon: React.ReactNode; title: string; desc: string; color: string; actor: string }) {
  const colors: Record<string, string> = {
    submissao: "bg-accent border-primary/20 text-foreground",
    revisao: "bg-muted border-border text-foreground",
    decisao: "bg-primary/10 border-primary/25 text-foreground",
  };
  const badges: Record<string, string> = {
    submissao: "bg-card text-foreground",
    revisao: "bg-card text-foreground",
    decisao: "bg-primary text-primary-foreground",
  };
  return (
    <div className={`stand-flow-step ${colors[color]} flex items-center gap-3`}>
      <div className="flex-shrink-0">{icon}</div>
      <div className="flex-1 min-w-0">
        <p className="text-sm font-semibold">{title}</p>
        <p className="text-xs opacity-80">{desc}</p>
      </div>
      <span className={`text-[10px] px-2 py-0.5 rounded-full font-medium ${badges[color]}`}>{actor}</span>
    </div>
  );
}
