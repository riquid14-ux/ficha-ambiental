import AppLayout from "@/components/AppLayout";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";
import { useLocation } from "wouter";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { trpc } from "@/lib/trpc";
import { useBrandImage } from "@/hooks/useBrandImage";
import { useAuth } from "@/_core/hooks/useAuth";
import { useProject } from "@/contexts/ProjectContext";
import { useLanguage } from "@/contexts/LanguageContext";
import { StandPageHeader } from "@/components/stand/StandPageHeader";
import { ExecutiveDashboard } from "@/components/dashboard/ExecutiveDashboard";
import {
  scopeSubmissions,
  phaseTotals,
} from "@/components/dashboard/decision-model";
import { getVisibleNavigationPaths } from "@/lib/role-navigation";
import "./dashboard-decision.css";
import {
  ChartEmptyState,
  ReadableChartTooltip,
  readableAxisTick,
  readableGridStroke,
} from "@/components/stand/ReadableChart";
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  LineChart,
  Line,
  Legend,
  PieChart,
  Pie,
  Cell,
} from "recharts";
import { Fragment, useState, useMemo, useEffect } from "react";
import {
  CheckCircle,
  AlertTriangle,
  MinusCircle,
  Building2,
  FileBarChart,
  CalendarDays,
  ArrowUpRight,
  ClipboardCheck,
  Recycle,
  ShieldCheck,
  Gauge,
  Droplets,
  Waves,
  Database,
  ListChecks,
} from "lucide-react";

const STATUS_COLORS: Record<string, string> = {
  I: "var(--chart-1)",
  C: "var(--chart-2)",
  NC: "var(--data-incomplete)",
  NA: "var(--data-estimated)",
};

const STATUS_LABELS: Record<string, string> = {
  I: "Implementado",
  C: "Conforme",
  NC: "Não Conforme",
  NA: "Não Aplicável",
};

type StatusFilter = "all" | "I" | "C" | "NC" | "NA";

export default function DashboardLegacy({ embedded = false, initialYear }: { embedded?: boolean; initialYear?: number }) {
  const Frame = embedded ? Fragment : AppLayout;
  const { user } = useAuth();
  const { t, language } = useLanguage();
  const [, setLocation] = useLocation();
  const { activeProject, isAllProjects, projects, setActiveProjectId } =
    useProject();
  const utils = trpc.useUtils();
  const dateLocale = language === "en" ? "en-GB" : "pt-PT";
  const allProjectsProgressQuery =
    trpc.phaseMeasures.getAllProjectsProgress.useQuery(undefined, {
      enabled: isAllProjects,
    });

  const handleTransitionReport = async () => {
    if (!isAllProjects || projects.length === 0) {
      toast.error(
        t("Selecione Todos os Projetos para exportar o relatório de transição.")
      );
      return;
    }
    const timelineProjects = projects.filter(project => {
      try {
        return JSON.parse(project.enabledModules || "[]").includes("timeline");
      } catch {
        return false;
      }
    });
    if (timelineProjects.length === 0) {
      toast.error(
        t("Não existem projetos com acompanhamento de fases para exportar.")
      );
      return;
    }
    setIsTransitionExporting(true);
    try {
      const {
        Document,
        Packer,
        Paragraph,
        TextRun,
        Table,
        TableRow,
        TableCell,
        WidthType,
        AlignmentType,
        HeadingLevel,
        BorderStyle,
        PageBreak,
      } = await import("docx");
      const reports = await Promise.all(
        timelineProjects.map(project =>
          utils.phaseMeasures.transitionReport.fetch({ projectId: project.id })
        )
      );
      const generatedAt = new Date();
      const noBorder = {
        top: { style: BorderStyle.NONE, size: 0 },
        bottom: { style: BorderStyle.NONE, size: 0 },
        left: { style: BorderStyle.NONE, size: 0 },
        right: { style: BorderStyle.NONE, size: 0 },
      } as const;
      const statusLabel = (status: string) =>
        t(
          {
            nao_iniciado: "Não iniciado",
            em_curso: "Em curso",
            em_validacao: "Em validação",
            concluido: "Concluído",
            bloqueado: "Bloqueado",
          }[status] || status
        );
      const phaseLabel = (phase: any) =>
        language === "en" ? phase.nameEn : phase.name;
      const latestUpdateText = (item: any) => {
        if (!item.latestUpdate?.updateText) return t("Sem update registado");
        const author = item.latestUpdate.createdByName
          ? `${t("Reportado por")}: ${item.latestUpdate.createdByName}`
          : "";
        const date = item.latestUpdate.createdAt
          ? `${t("Data")}: ${new Date(item.latestUpdate.createdAt).toLocaleDateString(dateLocale)}`
          : "";
        return [item.latestUpdate.updateText, author, date]
          .filter(Boolean)
          .join("\n");
      };
      const detailRows = (report: any) =>
        report.current.pending.map(
          (item: any) =>
            new TableRow({
              children: [
                item.number,
                item.description,
                statusLabel(item.status),
                item.ownerName || t("Por definir"),
                item.supportName || t("Por definir"),
                latestUpdateText(item),
              ].map(
                (text, index) =>
                  new TableCell({
                    width: {
                      size: [8, 28, 12, 16, 16, 20][index],
                      type: WidthType.PERCENTAGE,
                    },
                    children: [
                      new Paragraph({
                        children: [
                          new TextRun({ text: String(text), size: 17 }),
                        ],
                      }),
                    ],
                    borders: noBorder,
                    margins: { top: 90, bottom: 90, left: 90, right: 90 },
                  })
              ),
            })
        );
      const headerRow = new TableRow({
        tableHeader: true,
        children: [
          t("N.º"),
          t("Obrigação pendente"),
          t("Estado"),
          t("Responsável"),
          t("Suporte"),
          t("Último status update"),
        ].map(
          text =>
            new TableCell({
              shading: { fill: "0A3638" },
              children: [
                new Paragraph({
                  children: [
                    new TextRun({
                      text,
                      bold: true,
                      color: "FFFFFF",
                      size: 17,
                    }),
                  ],
                }),
              ],
              borders: noBorder,
              margins: { top: 100, bottom: 100, left: 90, right: 90 },
            })
        ),
      });

      const children: any[] = [
        new Paragraph({
          alignment: AlignmentType.CENTER,
          children: [
            new TextRun({
              text: t("RELATÓRIO DE TRANSIÇÃO ENTRE FASES"),
              bold: true,
              size: 32,
              color: "0A3638",
            }),
          ],
          spacing: { after: 180 },
        }),
        new Paragraph({
          alignment: AlignmentType.CENTER,
          children: [
            new TextRun({
              text: t(
                "Pendências DCAPE, responsáveis e último estado por projeto"
              ),
              size: 20,
              color: "4B5563",
            }),
          ],
          spacing: { after: 500 },
        }),
        new Paragraph({
          children: [
            new TextRun({
              text: `${t("Emitido em")}: ${generatedAt.toLocaleString(dateLocale)}`,
              size: 18,
              color: "6B7280",
            }),
          ],
          alignment: AlignmentType.CENTER,
          spacing: { after: 600 },
        }),
      ];

      for (let index = 0; index < reports.length; index += 1) {
        const report = reports[index];
        if (index > 0)
          children.push(new Paragraph({ children: [new PageBreak()] }));
        const current = report.current;
        children.push(
          new Paragraph({
            heading: HeadingLevel.HEADING_1,
            children: [
              new TextRun({
                text: `${report.project.code} — ${report.project.name}`,
                bold: true,
                color: "0A3638",
              }),
            ],
          })
        );
        if (!current) {
          children.push(
            new Paragraph({
              text: t(
                "Não existem obrigações pendentes nas fases aplicáveis deste projeto."
              ),
              spacing: { after: 260 },
            })
          );
          continue;
        }
        children.push(
          new Paragraph({
            children: [
              new TextRun({ text: `${t("Fase em fecho")}: `, bold: true }),
              new TextRun({ text: phaseLabel(current) }),
              new TextRun({
                text: ` · ${current.pending.length} ${t("pendências")}`,
              }),
            ],
            spacing: { after: 80 },
          }),
          new Paragraph({
            children: [
              new TextRun({ text: `${t("Próxima fase")}: `, bold: true }),
              new TextRun({
                text: report.next
                  ? phaseLabel(report.next)
                  : t("Sem fase seguinte aplicável"),
              }),
            ],
            spacing: { after: 240 },
          }),
          new Table({
            width: { size: 100, type: WidthType.PERCENTAGE },
            rows: [headerRow, ...detailRows(report)],
          }),
          new Paragraph({
            children: [
              new TextRun({
                text: t(
                  "Fonte: acompanhamento de fases e medidas da plataforma; o relatório não altera registos nem substitui validação humana."
                ),
                size: 16,
                color: "6B7280",
                italics: true,
              }),
            ],
            spacing: { before: 220 },
          })
        );
      }

      const wordDocument = new Document({
        sections: [{ properties: {}, children }],
      });
      const blob = await Packer.toBlob(wordDocument);
      const url = URL.createObjectURL(blob);
      const anchor = window.document.createElement("a");
      anchor.href = url;
      anchor.download = `Relatorio_Transicao_Fases_${generatedAt.toISOString().slice(0, 10)}.docx`;
      anchor.click();
      URL.revokeObjectURL(url);
      toast.success(t("Relatório de transição exportado"));
    } catch (error) {
      console.error(error);
      toast.error(t("Não foi possível gerar o relatório de transição"));
    } finally {
      setIsTransitionExporting(false);
    }
  };

  const handlePortfolioStatusReport = async () => {
    if (!isAllProjects || projects.length === 0) {
      toast.error(
        t("Selecione Todos os Projetos para exportar o estado do portefólio.")
      );
      return;
    }
    if (!submissionsQuery.isSuccess || !allCalendarEventsQuery.isSuccess) {
      toast.error(t("Aguarde a consulta das fontes antes de exportar."));
      return;
    }
    setIsPortfolioStatusExporting(true);
    try {
      const {
        Document,
        Packer,
        Paragraph,
        TextRun,
        Table,
        TableRow,
        TableCell,
        WidthType,
        AlignmentType,
        HeadingLevel,
        BorderStyle,
        PageBreak,
      } = await import("docx");
      const generatedAt = new Date();
      const reportProjects = projects.filter(project => {
        try {
          return JSON.parse(project.enabledModules || "[]").includes(
            "timeline"
          );
        } catch {
          return false;
        }
      });
      const transitionReports = await Promise.all(
        reportProjects.map(project =>
          utils.phaseMeasures.transitionReport.fetch({ projectId: project.id })
        )
      );
      const transitionByProject = new Map(
        transitionReports.map(report => [Number(report.project.id), report])
      );
      const submissions = scopedYearSubmissions;
      const events = scopedEvents;
      const noBorder = {
        top: { style: BorderStyle.NONE, size: 0 },
        bottom: { style: BorderStyle.NONE, size: 0 },
        left: { style: BorderStyle.NONE, size: 0 },
        right: { style: BorderStyle.NONE, size: 0 },
      } as const;
      const statusLabel = (status: string) =>
        t(
          {
            nao_iniciado: "Não iniciado",
            em_curso: "Em curso",
            em_validacao: "Em validação",
            concluido: "Concluído",
            bloqueado: "Bloqueado",
          }[status] || status
        );
      const cell = (text: string, width: number, header = false) =>
        new TableCell({
          width: { size: width, type: WidthType.PERCENTAGE },
          borders: noBorder,
          margins: { top: 90, bottom: 90, left: 90, right: 90 },
          shading: header ? { fill: "0A3638" } : undefined,
          children: [
            new Paragraph({
              children: [
                new TextRun({
                  text,
                  bold: header,
                  color: header ? "FFFFFF" : "1F2937",
                  size: header ? 17 : 16,
                }),
              ],
            }),
          ],
        });
      const projectSnapshot = (project: any) => {
        const projectSubmissions = submissions.filter(
          submission => Number(submission.projectId) === Number(project.id)
        );
        const approved = projectSubmissions.filter(
          submission => submission.status === "approved"
        ).length;
        const review = projectSubmissions.filter(
          submission =>
            submission.status === "submitted" ||
            submission.status === "under_review"
        ).length;
        const rejected = projectSubmissions.filter(
          submission => submission.status === "rejected"
        ).length;
        const report: any = transitionByProject.get(Number(project.id));
        const phases = (report?.current?.phases ||
          report?.phases ||
          []) as any[];
        const completed = phaseTotals(phases).completed;
        const total = phases.reduce(
          (sum, phase) => sum + Number(phase.total || 0),
          0
        );
        const pending = phaseTotals(phases).pending;
        const nextEvent = events
          .filter(
            event =>
              Number(event.projectId) === Number(project.id) &&
              event.status === "pending" &&
              Number(event.nextDate) >= Date.now()
          )
          .sort((a, b) => Number(a.nextDate) - Number(b.nextDate))[0];
        return {
          projectSubmissions,
          approved,
          review,
          rejected,
          report,
          phases,
          completed,
          total,
          pending,
          nextEvent,
        };
      };
      const snapshots = projects.map(project => ({
        project,
        ...projectSnapshot(project),
      }));
      const headline = `${snapshots.reduce((sum, snapshot) => sum + snapshot.approved, 0)} ${t("fichas aprovadas")} · ${snapshots.reduce((sum, snapshot) => sum + snapshot.pending, 0)} ${t("pendências de fase")}`;
      const summaryHeader = new TableRow({
        tableHeader: true,
        children: [
          t("Projeto"),
          t("Fichas no ano"),
          t("Fase / progresso"),
          t("Pendências"),
          t("Próximo reporting"),
        ].map((text, index) => cell(text, [20, 18, 22, 14, 26][index], true)),
      });
      const summaryRows = snapshots.map(
        snapshot =>
          new TableRow({
            children: [
              cell(`${snapshot.project.code} — ${snapshot.project.name}`, 20),
              cell(
                `${snapshot.approved} ${t("aprovadas")} · ${snapshot.review} ${t("em revisão")} · ${snapshot.rejected} ${t("rejeitadas")}`,
                18
              ),
              cell(
                snapshot.total
                  ? `${snapshot.completed}/${snapshot.total} · ${Math.round((snapshot.completed / snapshot.total) * 100)}%`
                  : t("Sem fases aplicáveis"),
                22
              ),
              cell(String(snapshot.pending), 14),
              cell(
                snapshot.nextEvent
                  ? `${t(snapshot.nextEvent.name)} · ${new Date(Number(snapshot.nextEvent.nextDate)).toLocaleDateString(dateLocale)}`
                  : t("Sem reporting futuro configurado"),
                26
              ),
            ],
          })
      );
      const children: any[] = [
        new Paragraph({
          alignment: AlignmentType.CENTER,
          children: [
            new TextRun({
              text: t("ESTADO DO PORTEFÓLIO AMBIENTAL"),
              bold: true,
              size: 34,
              color: "0A3638",
            }),
          ],
          spacing: { after: 180 },
        }),
        new Paragraph({
          alignment: AlignmentType.CENTER,
          children: [
            new TextRun({
              text: t(
                "Fichas, fases, pendências e próximos reportings por projeto"
              ),
              size: 20,
              color: "4B5563",
            }),
          ],
          spacing: { after: 220 },
        }),
        new Paragraph({
          alignment: AlignmentType.CENTER,
          children: [
            new TextRun({
              text: headline,
              bold: true,
              size: 19,
              color: "047857",
            }),
          ],
          spacing: { after: 420 },
        }),
        new Paragraph({
          heading: HeadingLevel.HEADING_1,
          children: [
            new TextRun({
              text: t("1. Visão consolidada"),
              bold: true,
              color: "0A3638",
            }),
          ],
        }),
        new Paragraph({
          children: [
            new TextRun({
              text: `${t("Período de fichas")}: ${selectedYear}. ${t("Emitido em")}: ${generatedAt.toLocaleString(dateLocale)}. ${t("O relatório é uma fotografia de acompanhamento e não substitui a validação técnica, regulatória ou contratual.")}`,
              size: 18,
            }),
          ],
          spacing: { after: 250 },
        }),
        new Table({
          width: { size: 100, type: WidthType.PERCENTAGE },
          rows: [summaryHeader, ...summaryRows],
        }),
      ];
      for (const [index, snapshot] of Array.from(snapshots.entries())) {
        children.push(new Paragraph({ children: [new PageBreak()] }));
        children.push(
          new Paragraph({
            heading: HeadingLevel.HEADING_1,
            children: [
              new TextRun({
                text: `${index + 2}. ${snapshot.project.code} — ${snapshot.project.name}`,
                bold: true,
                color: "0A3638",
              }),
            ],
          })
        );
        children.push(
          new Paragraph({
            children: [
              new TextRun({
                text: `${t("Fichas aprovadas")}: ${snapshot.approved} · ${t("Em revisão")}: ${snapshot.review} · ${t("Rejeitadas")}: ${snapshot.rejected}.`,
                size: 18,
              }),
            ],
            spacing: { after: 180 },
          })
        );
        if (snapshot.phases.length) {
          children.push(
            new Paragraph({
              children: [
                new TextRun({
                  text: t("Progresso de acompanhamento DCAPE"),
                  bold: true,
                }),
              ],
              spacing: { after: 80 },
            })
          );
          const phaseRows = [
            new TableRow({
              tableHeader: true,
              children: [t("Fase"), t("Estado"), t("Progresso")].map(
                (text, itemIndex) => cell(text, [48, 22, 30][itemIndex], true)
              ),
            }),
            ...snapshot.phases.map(
              (phase: any) =>
                new TableRow({
                  children: [
                    cell(
                      language === "en"
                        ? phase.nameEn || phase.name
                        : phase.name || phase.key,
                      48
                    ),
                    cell(
                      Number(phase.total || 0)
                        ? `${Number(phase.concluded || 0)} ${t("concluídas")}`
                        : t("Sem inventário"),
                      22
                    ),
                    cell(
                      Number(phase.total || 0)
                        ? `${Number(phase.concluded || 0)}/${Number(phase.total || 0)} · ${Math.round((Number(phase.concluded || 0) / Number(phase.total)) * 100)}%`
                        : "—",
                      30
                    ),
                  ],
                })
            ),
          ];
          children.push(
            new Table({
              width: { size: 100, type: WidthType.PERCENTAGE },
              rows: phaseRows,
            })
          );
        } else {
          children.push(
            new Paragraph({
              children: [
                new TextRun({
                  text: t(
                    "Sem fases aplicáveis ou dados de progresso disponíveis para este projeto."
                  ),
                  italics: true,
                  color: "6B7280",
                }),
              ],
              spacing: { after: 140 },
            })
          );
        }
        const pending = snapshot.report?.current?.pending || [];
        children.push(
          new Paragraph({
            children: [
              new TextRun({ text: t("Pendências prioritárias"), bold: true }),
            ],
            spacing: { before: 230, after: 80 },
          })
        );
        if (pending.length) {
          const pendingRows = [
            new TableRow({
              tableHeader: true,
              children: [
                t("N.º"),
                t("Obrigação"),
                t("Estado"),
                t("Responsável"),
                t("Último update"),
              ].map((text, itemIndex) =>
                cell(text, [8, 35, 16, 20, 21][itemIndex], true)
              ),
            }),
            ...pending.slice(0, 12).map(
              (item: any) =>
                new TableRow({
                  children: [
                    cell(String(item.number), 8),
                    cell(String(item.description), 35),
                    cell(statusLabel(item.status), 16),
                    cell(item.ownerName || t("Por definir"), 20),
                    cell(
                      item.latestUpdate?.updateText ||
                        t("Sem update registado"),
                      21
                    ),
                  ],
                })
            ),
          ];
          children.push(
            new Table({
              width: { size: 100, type: WidthType.PERCENTAGE },
              rows: pendingRows,
            })
          );
        } else {
          children.push(
            new Paragraph({
              children: [
                new TextRun({
                  text: t(
                    "Sem pendências de fase registadas na fonte de acompanhamento."
                  ),
                  italics: true,
                  color: "6B7280",
                }),
              ],
            })
          );
        }
        children.push(
          new Paragraph({
            children: [
              new TextRun({
                text: `${t("Próximo reporting")}: ${snapshot.nextEvent ? `${t(snapshot.nextEvent.name)} · ${new Date(Number(snapshot.nextEvent.nextDate)).toLocaleDateString(dateLocale)}` : t("Sem reporting futuro configurado")}`,
                size: 17,
              }),
            ],
            spacing: { before: 180 },
          })
        );
      }
      children.push(
        new Paragraph({ children: [new PageBreak()] }),
        new Paragraph({
          heading: HeadingLevel.HEADING_1,
          children: [
            new TextRun({
              text: t("Notas de emissão"),
              bold: true,
              color: "0A3638",
            }),
          ],
        }),
        new Paragraph({
          children: [
            new TextRun({
              text: t(
                "Fonte: fichas semanais, acompanhamento de fases e calendário da plataforma. Ausências de dados são apresentadas como lacunas; não foram inferidas conclusões técnicas."
              ),
              size: 17,
              color: "6B7280",
              italics: true,
            }),
          ],
        })
      );
      const wordDocument = new Document({
        sections: [{ properties: {}, children }],
      });
      const blob = await Packer.toBlob(wordDocument);
      const url = URL.createObjectURL(blob);
      const anchor = window.document.createElement("a");
      anchor.href = url;
      anchor.download = `Estado_Portefolio_Ambiental_${generatedAt.toISOString().slice(0, 10)}.docx`;
      anchor.click();
      URL.revokeObjectURL(url);
      toast.success(t("Relatório de estado do portefólio exportado"));
    } catch (error) {
      console.error(error);
      toast.error(
        t("Não foi possível gerar o relatório de estado do portefólio")
      );
    } finally {
      setIsPortfolioStatusExporting(false);
    }
  };

  const isOperationOnly = Boolean(
    !isAllProjects && activeProject?.code === "SIN01"
  );
  const dashboardImage = useBrandImage("dashboard");
  const [selectedCompany, setSelectedCompany] = useState("all");
  const [selectedSection, setSelectedSection] = useState("all");
  const [selectedWeek, setSelectedWeek] = useState("all");
  const [selectedStatus, setSelectedStatus] = useState<StatusFilter>("all");
  const [selectedYear, setSelectedYear] = useState(initialYear ?? new Date().getFullYear());
  const [isTransitionExporting, setIsTransitionExporting] = useState(false);
  const [isPortfolioStatusExporting, setIsPortfolioStatusExporting] =
    useState(false);
  const role = user?.role || "user";
  const visiblePaths = getVisibleNavigationPaths({
    role,
    isAllProjects,
    isOperationOnly,
    enabledModules: activeProject?.enabledModules,
    pmAccessModules: activeProject?.pmAccessModules,
  });
  const canSeeAll = ["admin", "dono_obra", "raa", "observador"].includes(role);
  const canWeekly =
    !isOperationOnly && (isAllProjects || visiblePaths.includes("/ficha"));
  const canTimeline =
    !isAllProjects &&
    visiblePaths.includes(isOperationOnly ? "/fases" : "/timeline");
  const canCalendar = !isAllProjects && visiblePaths.includes("/calendario");
  const canWaste =
    !isAllProjects &&
    (visiblePaths.includes("/residuos") || visiblePaths.includes("/mirr"));
  const catalogueProjectId = activeProject?.id ?? 0;
  useEffect(() => {
    setSelectedSection("all");
    setSelectedCompany("all");
    setSelectedWeek("all");
  }, [catalogueProjectId, isAllProjects]);
  const companiesQuery = trpc.companies.list.useQuery(undefined, {
    enabled: !!user && canWeekly && canSeeAll,
  });
  const sectionsQuery = trpc.sections.list.useQuery(
    { projectId: catalogueProjectId, catalogueScope: "weekly" },
    { enabled: catalogueProjectId > 0 && canWeekly }
  );
  const allSubmissionsQuery = trpc.submissions.listAll.useQuery(
    { year: selectedYear },
    { enabled: !!user && canSeeAll && canWeekly }
  );
  const mySubmissionsQuery = trpc.submissions.mySubmissions.useQuery(
    undefined,
    {
      enabled:
        !!user &&
        !canSeeAll &&
        canWeekly &&
        !["ee_partner", "pm"].includes(role),
    }
  );
  const submissionsQuery = canSeeAll ? allSubmissionsQuery : mySubmissionsQuery;
  const scopeProjectIds = useMemo(
    () =>
      isAllProjects
        ? projects.map(project => project.id)
        : activeProject
          ? [activeProject.id]
          : [],
    [isAllProjects, activeProject?.id, projects]
  );
  const scopedYearSubmissions = useMemo(
    () =>
      scopeSubmissions(submissionsQuery.data || [], {
        projectIds: scopeProjectIds,
        year: selectedYear,
      }),
    [submissionsQuery.data, scopeProjectIds, selectedYear]
  );
  const weeks = useMemo(() => {
    const unique = new Map<string, { weekNumber: number; weekYear: number }>();
    for (const item of scopedYearSubmissions)
      unique.set(`${item.weekYear}-${item.weekNumber}`, {
        weekNumber: item.weekNumber,
        weekYear: item.weekYear,
      });
    return Array.from(unique.values()).sort(
      (a, b) => b.weekNumber - a.weekNumber
    );
  }, [scopedYearSubmissions]);
  const analyticsQuery = trpc.analytics.overview.useQuery(
    {
      companyId:
        selectedCompany !== "all" ? Number(selectedCompany) : undefined,
      sectionId:
        selectedSection !== "all" ? Number(selectedSection) : undefined,
      weekYear: selectedYear,
      weekNumber:
        selectedWeek !== "all" ? Number(selectedWeek.split("-")[1]) : undefined,
      projectId: !isAllProjects ? activeProject?.id : undefined,
    },
    {
      enabled: !!user && canWeekly && (isAllProjects || catalogueProjectId > 0),
    }
  );
  const analytics = analyticsQuery.data;
  const transitionQuery = trpc.phaseMeasures.transitionReport.useQuery(
    { projectId: catalogueProjectId },
    {
      enabled: catalogueProjectId > 0 && canTimeline,
      staleTime: 30000,
      retry: 1,
    }
  );
  const calendarEventsQuery = trpc.calendarEvents.list.useQuery(
    { projectId: catalogueProjectId },
    { enabled: catalogueProjectId > 0 && canCalendar, retry: 1 }
  );
  const allCalendarEventsQuery = trpc.calendarEvents.listAll.useQuery(
    undefined,
    {
      enabled: isAllProjects && ["admin", "dono_obra"].includes(role),
      retry: 1,
    }
  );
  const eventsQuery = isAllProjects
    ? allCalendarEventsQuery
    : calendarEventsQuery;
  const scopedEvents = useMemo(
    () =>
      (eventsQuery.data || []).filter(
        event =>
          event.active !== 0 &&
          (event.projectId === null ||
            scopeProjectIds.includes(event.projectId))
      ),
    [eventsQuery.data, scopeProjectIds]
  );
  const wasteQuery = trpc.wasteEgars.list.useQuery(
    { projectId: catalogueProjectId, year: selectedYear },
    { enabled: catalogueProjectId > 0 && canWaste, retry: 1 }
  );
  const operationOverviewQuery = trpc.operation.overview.useQuery(
    { projectId: catalogueProjectId, includeDetailed: false },
    {
      enabled:
        catalogueProjectId > 0 &&
        isOperationOnly &&
        visiblePaths.includes("/operacao"),
      retry: 1,
    }
  );
  const operationCatalogue = {
    exploration: transitionQuery.data?.phases.find(
      phase => phase.key === "exploracao"
    )?.total,
    decommissioning: transitionQuery.data?.phases.find(
      phase => phase.key === "desativacao"
    )?.total,
  };
  const nextOperationReport = scopedEvents
    .filter(
      event =>
        event.status === "pending" &&
        event.nextDate &&
        event.nextDate >= Date.now()
    )
    .sort((a, b) => Number(a.nextDate) - Number(b.nextDate))[0];
  const nestOperationSnapshot = useMemo(() => {
    const latest = operationOverviewQuery.data?.latest || {};
    const metric = (code: string) => {
      const row = latest[code];
      if (!row || row.value === null || row.value === undefined) return null;
      const value = Number(row.value);
      return Number.isFinite(value)
        ? {
            value,
            unit: String(row.unit || ""),
            measuredAt: Number(row.measuredAt),
            quality: String(row.dataQuality || ""),
            source: String(row.source || ""),
            isDemo: Boolean(row.isDemo),
          }
        : null;
    };
    return {
      pue: metric("pue"),
      wue: metric("wue_calculated_daily") || metric("wue_reportado"),
      cue: operationOverviewQuery.data?.environmental?.cueKgKwh ?? null,
      coverage: operationOverviewQuery.data?.quality?.coveragePercent ?? null,
      isDemo: Boolean(operationOverviewQuery.data?.hasDemoData),
    };
  }, [operationOverviewQuery.data]);
  const formatOperationNumber = (
    value: number | null,
    maximumFractionDigits = 2
  ) =>
    value === null || !Number.isFinite(value)
      ? "—"
      : new Intl.NumberFormat(dateLocale, { maximumFractionDigits }).format(
          value
        );
  const openProject = (project: { id: number }, path: string) => {
    setActiveProjectId(project.id);
    setLocation(path);
  };

  // Filter charts by selected status
  const filteredByWeek = useMemo(() => {
    if (!analytics?.byWeek) return [];
    if (selectedStatus === "all") return analytics.byWeek;
    return analytics.byWeek.map((w: any) => ({
      ...w,
      I: selectedStatus === "I" ? w.I : 0,
      C: selectedStatus === "C" ? w.C : 0,
      NC: selectedStatus === "NC" ? w.NC : 0,
      NA: selectedStatus === "NA" ? w.NA : 0,
    }));
  }, [analytics, selectedStatus]);

  const filteredByCompany = useMemo(() => {
    if (!(analytics as any)?.byCompany) return [];
    if (selectedStatus === "all") return (analytics as any).byCompany;
    return (analytics as any).byCompany.map((c: any) => ({
      ...c,
      I: selectedStatus === "I" ? c.I : 0,
      C: selectedStatus === "C" ? c.C : 0,
      NC: selectedStatus === "NC" ? c.NC : 0,
      NA: selectedStatus === "NA" ? c.NA : 0,
    }));
  }, [analytics, selectedStatus]);

  const filteredBySection = useMemo(() => {
    if (!analytics?.bySection) return [];
    if (selectedStatus === "all") return analytics.bySection;
    return analytics.bySection.map((s: any) => ({
      ...s,
      I: selectedStatus === "I" ? s.I : 0,
      C: selectedStatus === "C" ? s.C : 0,
      NC: selectedStatus === "NC" ? s.NC : 0,
      NA: selectedStatus === "NA" ? s.NA : 0,
    }));
  }, [analytics, selectedStatus]);

  // Cumulative project evolution
  const projectEvolution = useMemo(() => {
    if (!analytics?.byWeek || analytics.byWeek.length === 0) return [];
    let cumI = 0,
      cumC = 0,
      cumNC = 0,
      cumNA = 0;
    return analytics.byWeek.map((w: any) => {
      cumI += w.I;
      cumC += w.C;
      cumNC += w.NC;
      cumNA += w.NA;
      const total = cumI + cumC + cumNC + cumNA;
      return {
        week: w.week,
        conformidade: total > 0 ? Math.round(((cumI + cumC) / total) * 100) : 0,
        naoConformidade: total > 0 ? Math.round((cumNC / total) * 100) : 0,
      };
    });
  }, [analytics]);

  const pieData = useMemo(() => {
    if (!analytics?.byStatus) return [];
    const entries =
      selectedStatus === "all"
        ? Object.entries(analytics.byStatus)
        : Object.entries(analytics.byStatus).filter(
            ([key]) => key === selectedStatus
          );
    return entries
      .filter(([, v]) => (v as number) > 0)
      .map(([key, value]) => ({
        name: t(STATUS_LABELS[key]),
        value,
        color: STATUS_COLORS[key],
      }));
  }, [analytics, selectedStatus]);

  return (
    <Frame>
      <div className="stand-command-shell dashboard-decision-page space-y-7">
        <StandPageHeader
          eyebrow={isAllProjects ? t("Visão") : activeProject?.code}
          title={t("Dashboard")}
          description={t(
            "Decisões, reporting e desempenho no âmbito autorizado"
          )}
          context={isAllProjects ? t("Todos os Projetos") : activeProject?.name}
          image={dashboardImage.url}
          imagePosition={dashboardImage.position}
          imageMode={dashboardImage.mode}
          actions={
            user?.role === "admin" || user?.role === "dono_obra" ? (
              <div className="flex flex-wrap gap-2">
                {!isAllProjects &&
                  visiblePaths.includes("/relatorio-mensal") && (
                    <Button
                      variant="outline"
                      size="sm"
                      className="border-white/25 bg-card/10 text-white hover:bg-card/20 hover:text-white"
                      onClick={() => setLocation("/relatorio-mensal")}
                    >
                      <FileBarChart className="w-4 h-4 mr-1" />{" "}
                      {t("Fiscalização mensal")}
                    </Button>
                  )}
                {isAllProjects && (
                  <>
                    <Button
                      variant="outline"
                      size="sm"
                      className="border-white/25 bg-card/10 text-white hover:bg-card/20 hover:text-white"
                      onClick={handlePortfolioStatusReport}
                      disabled={isPortfolioStatusExporting}
                    >
                      <FileBarChart className="w-4 h-4 mr-1" />{" "}
                      {isPortfolioStatusExporting
                        ? t("A exportar...")
                        : t("Estado por Projeto")}
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      className="border-white/25 bg-card/10 text-white hover:bg-card/20 hover:text-white"
                      onClick={handleTransitionReport}
                      disabled={isTransitionExporting}
                    >
                      <ListChecks className="w-4 h-4 mr-1" />{" "}
                      {isTransitionExporting
                        ? t("A exportar...")
                        : t("Transição de Fases")}
                    </Button>
                  </>
                )}
              </div>
            ) : undefined
          }
        >
          <p className="text-xs font-medium text-white/80">
            {t(
              "Dados registados, lacunas explícitas e ligação direta aos módulos de origem."
            )}
          </p>
        </StandPageHeader>

        <div className="decision-section-heading">
          <div>
            <p className="decision-eyebrow">{t("CONTEXTO DE LEITURA")}</p>
            <p>
              {t("Ano do reporting; fases e agenda mostram o estado atual.")}
            </p>
          </div>
          <Select
            value={String(selectedYear)}
            onValueChange={value => {
              setSelectedYear(Number(value));
              setSelectedWeek("all");
            }}
          >
            <SelectTrigger
              className="w-[140px]"
              aria-label={t("Ano do reporting")}
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {Array.from(
                { length: 5 },
                (_, index) => new Date().getFullYear() - index
              ).map(year => (
                <SelectItem key={year} value={String(year)}>
                  {year}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        {!embedded && (
        <ExecutiveDashboard
          projects={projects}
          activeProject={activeProject}
          isAllProjects={isAllProjects}
          isOperationOnly={isOperationOnly}
          role={role}
          paths={visiblePaths}
          year={selectedYear}
          submissions={scopedYearSubmissions}
          submissionsReady={submissionsQuery.isSuccess && role !== "pm"}
          submissionsLimited={role === "pm"}
          events={scopedEvents}
          eventsReady={eventsQuery.isSuccess}
          eventsError={eventsQuery.isError}
          transition={transitionQuery.data}
          transitionReady={transitionQuery.isSuccess}
          transitionError={transitionQuery.isError}
          portfolioProgress={allProjectsProgressQuery.data}
          waste={wasteQuery.data}
          wasteReady={wasteQuery.isSuccess}
          operationReadings={operationOverviewQuery.data?.readings}
          operationReady={operationOverviewQuery.isSuccess}
          openProject={openProject}
        />
        )}
        {isOperationOnly && visiblePaths.includes("/operacao") && (
          <section aria-label={t("Leituras operacionais SIN01")}>
            <div className="ops-surface p-6 sm:p-7">
              <div className="relative">
                <div className="flex flex-col justify-between gap-6 lg:flex-row lg:items-start">
                  <div className="max-w-2xl">
                    <div className="mb-4 flex items-center gap-2">
                      <span className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-primary text-primary-foreground">
                        <Building2 className="h-5 w-5" />
                      </span>
                      <span className="text-xs font-semibold uppercase tracking-[0.18em] text-primary">
                        NEST · SIN01
                      </span>
                    </div>
                    <h2 className="text-2xl font-semibold tracking-tight sm:text-3xl">
                      {t("Centro de comando de exploração")}
                    </h2>
                    <p className="mt-2 max-w-xl text-sm leading-6 text-white/75">
                      {t(
                        "Obrigações DCAPE, reportings e leituras do edifício em exploração; sem cumprimento inferido."
                      )}
                    </p>
                  </div>
                  {canCalendar && (
                    <button
                      onClick={() => setLocation("/calendario")}
                      className="inline-flex items-center justify-center gap-2 rounded-xl border border-white/25 bg-card/8 px-4 py-2.5 text-sm font-medium text-white transition hover:bg-card/16"
                    >
                      <CalendarDays className="h-4 w-4" />
                      {t("Ver calendário operacional")}
                      <ArrowUpRight className="h-4 w-4" />
                    </button>
                  )}
                </div>

                <div className="mt-7 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                  {canTimeline && (
                    <div className="ops-control-card rounded-2xl border border-white/12 bg-card/7 p-4 backdrop-blur-sm">
                      <div className="flex items-start justify-between">
                        <span className="text-xs font-medium text-white/75">
                          {t("Medidas de exploração")}
                        </span>
                        <ClipboardCheck className="h-4 w-4 text-primary" />
                      </div>
                      <p className="mt-3 text-4xl font-semibold tracking-tight">
                        {operationCatalogue.exploration ?? "—"}
                      </p>
                      <p className="mt-1 text-xs text-white/65">
                        {t("Catálogo DCAPE ativo")}
                      </p>
                    </div>
                  )}
                  {canTimeline && (
                    <div className="ops-control-card rounded-2xl border border-white/12 bg-card/7 p-4 backdrop-blur-sm">
                      <div className="flex items-start justify-between">
                        <span className="text-xs font-medium text-white/75">
                          {t("Desativação")}
                        </span>
                        <ShieldCheck className="h-4 w-4 text-primary" />
                      </div>
                      <p className="mt-3 text-4xl font-semibold tracking-tight">
                        {operationCatalogue.decommissioning ?? "—"}
                      </p>
                      <p className="mt-1 text-xs text-white/65">
                        {t("Medidas pós-exploração")}
                      </p>
                    </div>
                  )}
                  {canCalendar && (
                    <button
                      onClick={() => setLocation("/calendario")}
                      className="ops-control-card rounded-2xl border border-white/12 bg-card/7 p-4 text-left backdrop-blur-sm transition hover:bg-card/14"
                    >
                      <div className="flex items-start justify-between">
                        <span className="text-xs font-medium text-white/75">
                          {t("Próximo reporting")}
                        </span>
                        <CalendarDays className="h-4 w-4 text-primary" />
                      </div>
                      <p className="mt-3 truncate text-xl font-semibold tracking-tight">
                        {nextOperationReport
                          ? new Date(
                              Number(nextOperationReport.nextDate)
                            ).toLocaleDateString(
                              language === "en" ? "en-GB" : "pt-PT",
                              { day: "2-digit", month: "short" }
                            )
                          : "—"}
                      </p>
                      <p className="mt-2 truncate text-xs text-white/65">
                        {nextOperationReport?.name
                          ? t(nextOperationReport.name)
                          : t("Sem entrega agendada")}
                      </p>
                    </button>
                  )}
                  {canWaste && (
                    <button
                      onClick={() => setLocation("/mirr")}
                      className="ops-control-card rounded-2xl border border-white/12 bg-card/7 p-4 text-left backdrop-blur-sm transition hover:bg-card/14"
                    >
                      <div className="flex items-start justify-between">
                        <span className="text-xs font-medium text-white/75">
                          e-GARs {selectedYear}
                        </span>
                        <Recycle className="h-4 w-4 text-primary" />
                      </div>
                      <p className="mt-3 text-4xl font-semibold tracking-tight">
                        {wasteQuery.isSuccess ? wasteQuery.data.length : "—"}
                      </p>
                      <p className="mt-1 text-xs text-white/65">
                        {t("Registos ambientais no MIRR")}
                      </p>
                    </button>
                  )}
                </div>
                <div className="mt-5 border-t border-white/12 pt-5">
                  <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <p className="text-xs font-semibold uppercase tracking-[0.14em] text-primary">
                        {t("Desempenho do edifício")}
                      </p>
                      <p className="mt-1 text-xs text-white/65">
                        {t(
                          "Fonte: últimas leituras operacionais disponíveis, independentemente do ano do reporting. Verifique origem, qualidade e parâmetros no módulo de Operação."
                        )}
                      </p>
                    </div>
                    {nestOperationSnapshot.isDemo && (
                      <Badge className="border border-yellow-200/30 bg-yellow-300/15 text-yellow-100">
                        {t("Dados demonstrativos")}
                      </Badge>
                    )}
                  </div>
                  <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                    <button
                      type="button"
                      onClick={() => setLocation("/operacao")}
                      className="ops-control-card rounded-2xl border border-white/12 bg-card/7 p-4 text-left backdrop-blur-sm transition hover:bg-card/14"
                    >
                      <div className="flex items-start justify-between">
                        <span className="text-xs font-medium text-white/75">
                          PUE
                        </span>
                        <Gauge className="h-4 w-4 text-primary" />
                      </div>
                      <p className="mt-3 text-3xl font-semibold tracking-tight">
                        {formatOperationNumber(
                          nestOperationSnapshot.pue?.value ?? null
                        )}
                      </p>
                      <p className="mt-1 text-xs text-white/65">
                        {nestOperationSnapshot.pue
                          ? `${new Date(nestOperationSnapshot.pue.measuredAt).toLocaleDateString(dateLocale)} · ${t(nestOperationSnapshot.pue.unit || "rácio")} · ${nestOperationSnapshot.pue.quality}`
                          : t("Registe leituras na Operação")}
                      </p>
                    </button>
                    <button
                      type="button"
                      onClick={() => setLocation("/operacao")}
                      className="ops-control-card rounded-2xl border border-white/12 bg-card/7 p-4 text-left backdrop-blur-sm transition hover:bg-card/14"
                    >
                      <div className="flex items-start justify-between">
                        <span className="text-xs font-medium text-white/75">
                          WUE
                        </span>
                        <Droplets className="h-4 w-4 text-primary" />
                      </div>
                      <p className="mt-3 text-3xl font-semibold tracking-tight">
                        {formatOperationNumber(
                          nestOperationSnapshot.wue?.value ?? null
                        )}
                      </p>
                      <p className="mt-1 text-xs text-white/65">
                        {nestOperationSnapshot.wue
                          ? `${new Date(nestOperationSnapshot.wue.measuredAt).toLocaleDateString(dateLocale)} · ${nestOperationSnapshot.wue.unit || "L/kWh TI"} · ${nestOperationSnapshot.wue.quality}`
                          : t("Registe água e energia TI")}
                      </p>
                    </button>
                    <button
                      type="button"
                      onClick={() => setLocation("/operacao")}
                      className="ops-control-card rounded-2xl border border-white/12 bg-card/7 p-4 text-left backdrop-blur-sm transition hover:bg-card/14"
                    >
                      <div className="flex items-start justify-between">
                        <span className="text-xs font-medium text-white/75">
                          CUE
                        </span>
                        <Waves className="h-4 w-4 text-primary" />
                      </div>
                      <p className="mt-3 text-3xl font-semibold tracking-tight">
                        {formatOperationNumber(
                          nestOperationSnapshot.cue === null
                            ? null
                            : Number(nestOperationSnapshot.cue),
                          3
                        )}
                      </p>
                      <p className="mt-1 text-xs text-white/65">
                        {nestOperationSnapshot.cue === null
                          ? t("Defina fator de carbono em Operação")
                          : "kg CO₂e/kWh TI"}
                      </p>
                    </button>
                    <button
                      type="button"
                      onClick={() => setLocation("/operacao")}
                      className="ops-control-card rounded-2xl border border-white/12 bg-card/7 p-4 text-left backdrop-blur-sm transition hover:bg-card/14"
                    >
                      <div className="flex items-start justify-between">
                        <span className="text-xs font-medium text-white/75">
                          {t("Cobertura de dados")}
                        </span>
                        <Database className="h-4 w-4 text-primary" />
                      </div>
                      <p className="mt-3 text-3xl font-semibold tracking-tight">
                        {formatOperationNumber(
                          nestOperationSnapshot.coverage === null
                            ? null
                            : Number(nestOperationSnapshot.coverage),
                          0
                        )}
                        {nestOperationSnapshot.coverage === null ? "" : "%"}
                      </p>
                      <p className="mt-1 text-xs text-white/65">
                        {nestOperationSnapshot.coverage === null
                          ? t("Sem período com leituras válidas")
                          : t(
                              "Cobertura das leituras disponíveis; não mede cumprimento"
                            )}
                      </p>
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </section>
        )}
        {canWeekly && (
          <section
            className="dashboard-weekly-analysis"
            aria-label={t("Análise das respostas semanais")}
          >
            <div className="decision-section-heading">
              <div>
                <h2>{t("Análise das respostas semanais")}</h2>
                <p>
                  {t(
                    "Só fichas aprovadas. Estes filtros aplicam-se aos gráficos seguintes, não ao calendário nem às fases."
                  )}
                </p>
              </div>
            </div>
            <div className="flex flex-wrap gap-3 justify-start dashboard-period-filters">
              <div className="flex flex-wrap gap-3">
                <Select
                  value={String(selectedYear)}
                  onValueChange={v => {
                    setSelectedYear(Number(v));
                    setSelectedWeek("all");
                  }}
                >
                  <SelectTrigger className="w-[120px]">
                    <SelectValue placeholder="Ano" />
                  </SelectTrigger>
                  <SelectContent>
                    {Array.from(
                      { length: 5 },
                      (_, i) => new Date().getFullYear() - i
                    ).map(y => (
                      <SelectItem key={y} value={String(y)}>
                        {y}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                {canSeeAll && (
                  <Select
                    value={selectedCompany}
                    onValueChange={setSelectedCompany}
                  >
                    <SelectTrigger className="w-full sm:w-[180px]">
                      <SelectValue placeholder={t("Empresa")} />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">
                        {t("Todas as empresas")}
                      </SelectItem>
                      {companiesQuery.data?.map(c => (
                        <SelectItem key={c.id} value={String(c.id)}>
                          {c.companyType === "rap" ? "RAP - " : ""}
                          {c.shortName}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
                <Select value={selectedWeek} onValueChange={setSelectedWeek}>
                  <SelectTrigger className="w-full sm:w-[160px]">
                    <SelectValue placeholder={t("Semana")} />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">{t("Todas as semanas")}</SelectItem>
                    {weeks.map(w => (
                      <SelectItem
                        key={`${w.weekYear}-${w.weekNumber}`}
                        value={`${w.weekYear}-${w.weekNumber}`}
                      >
                        S{w.weekNumber}/{w.weekYear}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <Select
                  value={selectedStatus}
                  onValueChange={v => setSelectedStatus(v as StatusFilter)}
                >
                  <SelectTrigger className="w-full sm:w-[160px]">
                    <SelectValue placeholder={t("Estado")} />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">{t("Todos os estados")}</SelectItem>
                    <SelectItem value="I">{t("Implementado")}</SelectItem>
                    <SelectItem value="C">{t("Conforme")}</SelectItem>
                    <SelectItem value="NC">{t("Não Conforme")}</SelectItem>
                    <SelectItem value="NA">{t("Não Aplicável")}</SelectItem>
                  </SelectContent>
                </Select>
                <Select
                  value={selectedSection}
                  onValueChange={setSelectedSection}
                >
                  <SelectTrigger className="w-full sm:w-[200px]">
                    <SelectValue placeholder={t("Secção")} />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">{t("Todas as secções")}</SelectItem>
                    {sectionsQuery.data?.map(s => (
                      <SelectItem key={s.id} value={String(s.id)}>
                        {s.name.length > 40
                          ? s.name.slice(0, 40) + "..."
                          : s.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            {analyticsQuery.isError && (
              <p role="alert" className="decision-source-note">
                {t(
                  "Não foi possível consultar a analítica. Os zeros abaixo não confirmam ausência de ocorrências."
                )}
              </p>
            )}
            {/* Summary Cards - clickable to filter */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
              <button
                type="button"
                className={
                  `cursor-pointer transition-all ${selectedStatus === "I" ? "ring-2 ring-green-500" : "hover:shadow-md"}` +
                  " rounded-xl border bg-card text-card-foreground text-left"
                }
                onClick={() =>
                  setSelectedStatus(selectedStatus === "I" ? "all" : "I")
                }
              >
                <CardContent className="p-4 flex items-center gap-3">
                  <div className="p-2 rounded-lg bg-primary">
                    <CheckCircle className="w-5 h-5 text-primary-foreground" />
                  </div>
                  <div>
                    <p className="text-2xl font-bold text-foreground">
                      {analyticsQuery.isSuccess
                        ? ((analytics?.byStatus as any)?.I ?? 0)
                        : "—"}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {t("Implementado")}
                    </p>
                  </div>
                </CardContent>
              </button>
              <button
                type="button"
                className={
                  `cursor-pointer transition-all ${selectedStatus === "C" ? "ring-2 ring-blue-500" : "hover:shadow-md"}` +
                  " rounded-xl border bg-card text-card-foreground text-left"
                }
                onClick={() =>
                  setSelectedStatus(selectedStatus === "C" ? "all" : "C")
                }
              >
                <CardContent className="p-4 flex items-center gap-3">
                  <div className="rounded-lg bg-primary p-2">
                    <CheckCircle className="w-5 h-5 text-primary-foreground" />
                  </div>
                  <div>
                    <p className="text-2xl font-bold text-foreground">
                      {analyticsQuery.isSuccess
                        ? ((analytics?.byStatus as any)?.C ?? 0)
                        : "—"}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {t("Conforme")}
                    </p>
                  </div>
                </CardContent>
              </button>
              <button
                type="button"
                className={
                  `cursor-pointer transition-all ${selectedStatus === "NC" ? "ring-2 ring-red-500" : "hover:shadow-md"}` +
                  " rounded-xl border bg-card text-card-foreground text-left"
                }
                onClick={() =>
                  setSelectedStatus(selectedStatus === "NC" ? "all" : "NC")
                }
              >
                <CardContent className="p-4 flex items-center gap-3">
                  <div className="p-2 rounded-lg bg-red-100">
                    <AlertTriangle className="w-5 h-5 text-red-600" />
                  </div>
                  <div>
                    <p className="text-2xl font-bold text-foreground">
                      {analyticsQuery.isSuccess
                        ? ((analytics?.byStatus as any)?.NC ?? 0)
                        : "—"}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {t("Não Conforme")}
                    </p>
                  </div>
                </CardContent>
              </button>
              <button
                type="button"
                className={
                  `cursor-pointer transition-all ${selectedStatus === "NA" ? "ring-2 ring-muted-foreground" : "hover:shadow-md"}` +
                  " rounded-xl border bg-card text-card-foreground text-left"
                }
                onClick={() =>
                  setSelectedStatus(selectedStatus === "NA" ? "all" : "NA")
                }
              >
                <CardContent className="p-4 flex items-center gap-3">
                  <div className="p-2 rounded-lg bg-muted">
                    <MinusCircle className="w-5 h-5 text-muted-foreground" />
                  </div>
                  <div>
                    <p className="text-2xl font-bold text-foreground">
                      {analyticsQuery.isSuccess
                        ? ((analytics?.byStatus as any)?.NA ?? 0)
                        : "—"}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {t("Não Aplicável")}
                    </p>
                  </div>
                </CardContent>
              </button>
            </div>

            {/* Active filter indicator */}
            {selectedStatus !== "all" && (
              <div className="flex items-center gap-2 text-sm text-muted-foreground bg-muted/50 px-3 py-2 rounded-lg">
                <span>{t("Filtro ativo")}:</span>
                <span
                  className="font-medium"
                  style={{ color: STATUS_COLORS[selectedStatus] }}
                >
                  {t(STATUS_LABELS[selectedStatus])}
                </span>
                <button
                  className="ml-2 underline text-xs"
                  onClick={() => setSelectedStatus("all")}
                >
                  {t("Limpar")}
                </button>
              </div>
            )}

            <div className="grid gap-6 xl:grid-cols-12">
              <Card className="stand-chart overflow-hidden border-border/80 bg-card shadow-sm xl:col-span-7">
                <CardHeader className="border-b border-border/60 bg-muted/20">
                  <CardTitle className="text-base">
                    {t("Evolução Semanal")}
                  </CardTitle>
                  <p className="mt-1 text-xs leading-5 text-muted-foreground">
                    {t(
                      "Leitura consolidada por semana; selecione um estado acima para isolar uma série."
                    )}
                  </p>
                </CardHeader>
                <CardContent className="p-5">
                  {filteredByWeek.length > 0 ? (
                    <ResponsiveContainer width="100%" height={390}>
                      <BarChart
                        data={filteredByWeek}
                        margin={{ top: 16, right: 18, left: 8, bottom: 8 }}
                      >
                        <CartesianGrid
                          strokeDasharray="3 3"
                          stroke={readableGridStroke}
                          vertical={false}
                        />
                        <XAxis
                          dataKey="week"
                          tick={readableAxisTick}
                          tickMargin={10}
                        />
                        <YAxis
                          tick={readableAxisTick}
                          width={50}
                          allowDecimals={false}
                        />
                        <Tooltip
                          content={<ReadableChartTooltip locale={dateLocale} />}
                        />
                        <Legend
                          verticalAlign="top"
                          height={42}
                          wrapperStyle={{ fontSize: 14, paddingBottom: 8 }}
                        />
                        {(selectedStatus === "all" ||
                          selectedStatus === "I") && (
                          <Bar
                            dataKey="I"
                            name={t("Implementado")}
                            fill={STATUS_COLORS.I}
                            stackId="a"
                          />
                        )}
                        {(selectedStatus === "all" ||
                          selectedStatus === "C") && (
                          <Bar
                            dataKey="C"
                            name={t("Conforme")}
                            fill={STATUS_COLORS.C}
                            stackId="a"
                          />
                        )}
                        {(selectedStatus === "all" ||
                          selectedStatus === "NC") && (
                          <Bar
                            dataKey="NC"
                            name={t("Não Conforme")}
                            fill={STATUS_COLORS.NC}
                            stackId="a"
                          />
                        )}
                        {(selectedStatus === "all" ||
                          selectedStatus === "NA") && (
                          <Bar
                            dataKey="NA"
                            name={t("Não Aplicável")}
                            fill={STATUS_COLORS.NA}
                            stackId="a"
                            radius={[7, 7, 0, 0]}
                          />
                        )}
                      </BarChart>
                    </ResponsiveContainer>
                  ) : (
                    <ChartEmptyState>
                      {t("Sem dados disponíveis")}
                    </ChartEmptyState>
                  )}
                </CardContent>
              </Card>
              <Card className="stand-chart overflow-hidden border-border/80 bg-card shadow-sm xl:col-span-5">
                <CardHeader className="border-b border-border/60 bg-muted/20">
                  <CardTitle className="text-base">
                    {t("Estados das respostas (acumulado)")}
                  </CardTitle>
                  <p className="mt-1 text-xs leading-5 text-muted-foreground">
                    {t(
                      "I+C, NC e N/A nas respostas de fichas aprovadas. Não representa cumprimento global."
                    )}
                  </p>
                </CardHeader>
                <CardContent className="p-5">
                  {projectEvolution.length > 0 ? (
                    <ResponsiveContainer width="100%" height={390}>
                      <LineChart
                        data={projectEvolution}
                        margin={{ top: 16, right: 18, left: 4, bottom: 8 }}
                      >
                        <CartesianGrid
                          strokeDasharray="3 3"
                          stroke={readableGridStroke}
                          vertical={false}
                        />
                        <XAxis
                          dataKey="week"
                          tick={readableAxisTick}
                          tickMargin={10}
                        />
                        <YAxis
                          tick={readableAxisTick}
                          unit="%"
                          width={52}
                          domain={[0, 100]}
                        />
                        <Tooltip
                          content={<ReadableChartTooltip locale={dateLocale} />}
                        />
                        <Legend
                          verticalAlign="top"
                          height={42}
                          wrapperStyle={{ fontSize: 14, paddingBottom: 8 }}
                        />
                        <Line
                          type="monotone"
                          dataKey="conformidade"
                          name={t("Respostas I+C")}
                          stroke="var(--chart-1)"
                          strokeWidth={3}
                          dot={{ r: 3 }}
                          activeDot={{ r: 6 }}
                        />
                        <Line
                          type="monotone"
                          dataKey="naoConformidade"
                          name={t("Não Conformidade")}
                          stroke="var(--data-incomplete)"
                          strokeWidth={3}
                          dot={{ r: 3 }}
                          activeDot={{ r: 6 }}
                        />
                      </LineChart>
                    </ResponsiveContainer>
                  ) : (
                    <ChartEmptyState>
                      {t("Sem dados disponíveis")}
                    </ChartEmptyState>
                  )}
                </CardContent>
              </Card>
              <Card className="stand-chart overflow-hidden border-border/80 bg-card shadow-sm xl:col-span-8">
                <CardHeader className="border-b border-border/60 bg-muted/20">
                  <CardTitle className="flex items-center gap-2 text-base">
                    <Building2 className="w-4 h-4" />
                    {t("Distribuição por Entidade Executante")}
                  </CardTitle>
                  <p className="mt-1 text-xs leading-5 text-muted-foreground">
                    {t(
                      "Compare entidades pela mesma escala e mantenha a legenda sempre visível."
                    )}
                  </p>
                </CardHeader>
                <CardContent className="p-5">
                  {filteredByCompany.length > 0 ? (
                    <ResponsiveContainer width="100%" height={410}>
                      <BarChart
                        data={filteredByCompany}
                        margin={{ top: 16, right: 18, left: 8, bottom: 36 }}
                      >
                        <CartesianGrid
                          strokeDasharray="3 3"
                          stroke={readableGridStroke}
                          vertical={false}
                        />
                        <XAxis
                          dataKey="companyName"
                          tick={readableAxisTick}
                          angle={filteredByCompany.length > 4 ? -24 : 0}
                          textAnchor={
                            filteredByCompany.length > 4 ? "end" : "middle"
                          }
                          height={filteredByCompany.length > 4 ? 70 : 42}
                          interval={0}
                        />
                        <YAxis
                          tick={readableAxisTick}
                          width={50}
                          allowDecimals={false}
                        />
                        <Tooltip
                          content={<ReadableChartTooltip locale={dateLocale} />}
                        />
                        <Legend
                          verticalAlign="top"
                          height={42}
                          wrapperStyle={{ fontSize: 14, paddingBottom: 8 }}
                        />
                        {(selectedStatus === "all" ||
                          selectedStatus === "I") && (
                          <Bar
                            dataKey="I"
                            name={t("Implementado")}
                            fill={STATUS_COLORS.I}
                            stackId="a"
                          />
                        )}
                        {(selectedStatus === "all" ||
                          selectedStatus === "C") && (
                          <Bar
                            dataKey="C"
                            name={t("Conforme")}
                            fill={STATUS_COLORS.C}
                            stackId="a"
                          />
                        )}
                        {(selectedStatus === "all" ||
                          selectedStatus === "NC") && (
                          <Bar
                            dataKey="NC"
                            name={t("Não Conforme")}
                            fill={STATUS_COLORS.NC}
                            stackId="a"
                          />
                        )}
                        {(selectedStatus === "all" ||
                          selectedStatus === "NA") && (
                          <Bar
                            dataKey="NA"
                            name={t("Não Aplicável")}
                            fill={STATUS_COLORS.NA}
                            stackId="a"
                            radius={[7, 7, 0, 0]}
                          />
                        )}
                      </BarChart>
                    </ResponsiveContainer>
                  ) : (
                    <ChartEmptyState>
                      {t("Sem dados disponíveis")}
                    </ChartEmptyState>
                  )}
                </CardContent>
              </Card>
              <Card className="stand-chart overflow-hidden border-border/80 bg-card shadow-sm xl:col-span-4">
                <CardHeader className="border-b border-border/60 bg-muted/20">
                  <CardTitle className="text-base">
                    {t("Distribuição por Estado")}
                  </CardTitle>
                  <p className="mt-1 text-xs leading-5 text-muted-foreground">
                    {t("Peso relativo de cada estado no âmbito ativo.")}
                  </p>
                </CardHeader>
                <CardContent className="p-5">
                  {pieData.length > 0 ? (
                    <ResponsiveContainer width="100%" height={410}>
                      <PieChart>
                        <Pie
                          data={pieData}
                          dataKey="value"
                          nameKey="name"
                          cx="50%"
                          cy="46%"
                          outerRadius={100}
                          innerRadius={58}
                          labelLine={false}
                        >
                          {pieData.map((entry, index) => (
                            <Cell key={index} fill={entry.color} />
                          ))}
                        </Pie>
                        <Tooltip
                          content={<ReadableChartTooltip locale={dateLocale} />}
                        />
                        <Legend
                          verticalAlign="bottom"
                          height={48}
                          wrapperStyle={{ fontSize: 14 }}
                        />
                      </PieChart>
                    </ResponsiveContainer>
                  ) : (
                    <ChartEmptyState>
                      {t("Sem dados disponíveis")}
                    </ChartEmptyState>
                  )}
                </CardContent>
              </Card>
            </div>

            {filteredBySection.some(
              (s: any) => s.I + s.C + s.NC + s.NA > 0
            ) && (
              <Card className="stand-chart overflow-hidden border-border/80 bg-card shadow-sm">
                <CardHeader className="border-b border-border/60 bg-muted/20">
                  <CardTitle className="text-base">
                    {t("Respostas aprovadas por secção")}
                  </CardTitle>
                  <p className="mt-1 text-xs leading-5 text-muted-foreground">
                    {t(
                      "Comparação horizontal para manter nomes de secção e diferenças legíveis."
                    )}
                  </p>
                </CardHeader>
                <CardContent className="p-5">
                  <ResponsiveContainer
                    width="100%"
                    height={Math.max(
                      430,
                      filteredBySection.filter(
                        (s: any) => s.I + s.C + s.NC + s.NA > 0
                      ).length * 56
                    )}
                  >
                    <BarChart
                      data={filteredBySection.filter(
                        (s: any) => s.I + s.C + s.NC + s.NA > 0
                      )}
                      layout="vertical"
                      margin={{ top: 16, right: 22, left: 0, bottom: 8 }}
                    >
                      <CartesianGrid
                        strokeDasharray="3 3"
                        stroke={readableGridStroke}
                        horizontal={false}
                      />
                      <XAxis type="number" tick={readableAxisTick} />
                      <YAxis
                        type="category"
                        dataKey="sectionName"
                        width={140}
                        tick={readableAxisTick}
                        tickFormatter={(v: string) =>
                          v.length > 20 ? v.slice(0, 20) + "..." : v
                        }
                      />
                      <Tooltip
                        content={<ReadableChartTooltip locale={dateLocale} />}
                      />
                      <Legend
                        verticalAlign="top"
                        height={42}
                        wrapperStyle={{ fontSize: 14, paddingBottom: 8 }}
                      />
                      {(selectedStatus === "all" || selectedStatus === "I") && (
                        <Bar
                          dataKey="I"
                          name={t("Implementado")}
                          fill={STATUS_COLORS.I}
                          stackId="a"
                        />
                      )}
                      {(selectedStatus === "all" || selectedStatus === "C") && (
                        <Bar
                          dataKey="C"
                          name={t("Conforme")}
                          fill={STATUS_COLORS.C}
                          stackId="a"
                        />
                      )}
                      {(selectedStatus === "all" ||
                        selectedStatus === "NC") && (
                        <Bar
                          dataKey="NC"
                          name={t("Não Conforme")}
                          fill={STATUS_COLORS.NC}
                          stackId="a"
                        />
                      )}
                      {(selectedStatus === "all" ||
                        selectedStatus === "NA") && (
                        <Bar
                          dataKey="NA"
                          name={t("Não Aplicável")}
                          fill={STATUS_COLORS.NA}
                          stackId="a"
                          radius={[7, 7, 0, 0]}
                        />
                      )}
                    </BarChart>
                  </ResponsiveContainer>
                </CardContent>
              </Card>
            )}
          </section>
        )}
      </div>
    </Frame>
  );
}
