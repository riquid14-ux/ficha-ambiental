import React from 'react';
import { trpc } from "@/lib/trpc";
import { useAuth } from "@/_core/hooks/useAuth";
import { requiresTwoFactorEnrollment } from "@/lib/two-factor-policy";
import { useProject } from "@/contexts/ProjectContext";
import { useLanguage } from "../contexts/LanguageContext";
import { useTheme } from "../contexts/ThemeContext";
import { LOGO_URL } from "@/lib/logo";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarHeader,
  SidebarInset,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarProvider,
  SidebarTrigger,
  useSidebar,
} from "@/components/ui/sidebar";

import { useIsMobile } from "@/hooks/useMobile";
import { ClipboardList, History, LayoutDashboard, LogOut, PanelLeft, Shield, FileSearch, UserCircle, FolderKanban, MessageSquare, AlertTriangle, KeyRound, UserPlus } from "lucide-react";
import { Grid3X3, FileText, CalendarDays, Settings2, FileBarChart } from "lucide-react";
import { BookOpen, Layers, GitBranch, Heart } from "lucide-react";
import { CSSProperties, useEffect, useRef, useState } from "react";
import { BarChart3 } from "lucide-react";
import { useLocation } from "wouter";
import { DashboardLayoutSkeleton } from "./DashboardLayoutSkeleton";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "sonner";
import { Button } from "./ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Recycle, Home, Bell, Gauge, Globe2, Moon, Sun } from "lucide-react";
import { isOperationProject } from "@/lib/project-modules";
import { getVisibleNavigationPaths } from "@/lib/role-navigation";
import { parseNavigationGroups } from "@/lib/navigation-groups";
import { NorthStartBrand } from "@/components/stand/NorthStartBrand";
import "@/components/stand/northstart-shell.css";
import { PageStudioFrame, OperationStudioNavigation } from "@/components/page-studio";
import { normalizeStudioRoute } from "@shared/page-studio";

// Projects that are operation-only (no construction phase)
const OPERATION_ONLY_PROJECT_CODES = ["SIN01"];

// Menu items for individual project view
const projectMenuItems = [
  { icon: Home, label: "Bem-vindo", path: "/welcome" },
  { icon: LayoutDashboard, label: "Dashboard", path: "/dashboard" },
  { icon: CalendarDays, label: "Calendário", path: "/calendario" },
  { icon: GitBranch, label: "Timeline", path: "/timeline" },
  { icon: ClipboardList, label: "Ficha Semanal", path: "/ficha" },
  { icon: FileText, label: "Relatório Mensal", path: "/relatorio-mensal" },
  { icon: Recycle, label: "Gestão de Resíduos", path: "/residuos" },
  { icon: BarChart3, label: "KPI's", path: "/kpi" },
  { icon: FileBarChart, label: "Previsões KPI", path: "/previsoes-kpi" },
  { icon: BookOpen, label: "Documentação", path: "/documentacao" },
  { icon: Shield, label: "LEED", path: "/leed" },
  { icon: ClipboardList, label: "Standards", path: "/standards" },
  { icon: BookOpen, label: "Formação", path: "/standards-training" },
];

// Menu items for operation-only projects (no construction workflow)
const operationProjectMenuItems = [
  { icon: Home, label: "Bem-vindo", path: "/welcome" },
  { icon: LayoutDashboard, label: "Dashboard", path: "/dashboard" },
  { icon: Gauge, label: "Operação", path: "/operacao" },
  { icon: BarChart3, label: "GHG", path: "/operacao/ghg" },
  { icon: CalendarDays, label: "Calendário", path: "/calendario" },
  { icon: Recycle, label: "MIRR", path: "/mirr" },
  { icon: Layers, label: "Fases", path: "/fases" },
  { icon: FileBarChart, label: "Certificações", path: "/certificacoes" },
  { icon: BookOpen, label: "Documentação", path: "/documentacao" },
  { icon: ClipboardList, label: "Standards", path: "/standards" },
  { icon: BookOpen, label: "Formação", path: "/standards-training" },
];

// Menu items for "Todos os Projetos" view
const allProjectsMenuItems = [
  { icon: Home, label: "Bem-vindo", path: "/welcome" },
  { icon: LayoutDashboard, label: "Dashboard", path: "/dashboard" },
  { icon: FileText, label: "Planos", path: "/planos" },
  { icon: CalendarDays, label: "Calendário", path: "/calendario" },
  { icon: GitBranch, label: "Timeline", path: "/timeline" },
  { icon: FileBarChart, label: "RDCD", path: "/rdcd" },
  { icon: Heart, label: "GAMMA", path: "/gamma" },
  { icon: ClipboardList, label: "Standards", path: "/standards" },
  { icon: BookOpen, label: "Formação", path: "/standards-training" },
];

const adminMenuItems = [
  { icon: LayoutDashboard, label: "Painel de Controlo", path: "/painel-controle" },
  { icon: Shield, label: "Administração", path: "/admin" },
];
const reviewMenuItems: typeof projectMenuItems = [
];

const eeAdditionalMenuItems = [
  { icon: BarChart3, label: "Dashboard Parceiros", path: "/dashboard-parceiros" },
  { icon: ClipboardList, label: "Pedidos EEP", path: "/pedidos-eep" },
  { icon: UserPlus, label: "Pedidos de acesso", path: "/pedidos-acesso" },
];

const SIDEBAR_WIDTH_KEY = "sidebar-width";
const DEFAULT_WIDTH = 260;
const MIN_WIDTH = 200;
const MAX_WIDTH = 400;

export default function AppLayout({ children }: { children: React.ReactNode }) {
  const [, setLocation] = useLocation();
  const [sidebarWidth, setSidebarWidth] = useState(() => {
    const saved = localStorage.getItem(SIDEBAR_WIDTH_KEY);
    return saved ? parseInt(saved, 10) : DEFAULT_WIDTH;
  });
  const { loading, user } = useAuth();

  useEffect(() => {
    localStorage.setItem(SIDEBAR_WIDTH_KEY, sidebarWidth.toString());
  }, [sidebarWidth]);

  useEffect(() => {
    if (!loading && !user) setLocation("/login");
  }, [loading, user, setLocation]);

  useEffect(() => {
    if (!loading && user?.mustChangePassword) setLocation("/login");
  }, [loading, user?.mustChangePassword, setLocation]);

  if (loading) return <DashboardLayoutSkeleton />;

  if (!user || user.mustChangePassword) return null;

  return (
    <SidebarProvider style={{ "--sidebar-width": `${sidebarWidth}px` } as CSSProperties}>
      <AppLayoutContent setSidebarWidth={setSidebarWidth}>{children}</AppLayoutContent>
    </SidebarProvider>
  );
}

function AppLayoutContent({ children, setSidebarWidth }: { children: React.ReactNode; setSidebarWidth: (w: number) => void }) {
  const { user, logout } = useAuth();
  const [showFeedback, setShowFeedback] = useState(false);
  const [feedbackText, setFeedbackText] = useState("");
  const [feedbackPhotos, setFeedbackPhotos] = useState<File[]>([]);
  const { language, setLanguage, t } = useLanguage();
  const { theme, toggleTheme, switchable } = useTheme();
  // Password verification for OAuth-authenticated users
  const [passwordVerified, setPasswordVerified] = useState(() => sessionStorage.getItem("pw_verified") === "1");
  const [pwInput, setPwInput] = useState("");
  const [pwError, setPwError] = useState("");
  const verifyPasswordMutation = trpc.auth.login.useMutation({
    onSuccess: (data: any) => {
      if (data.success) {
        sessionStorage.setItem("pw_verified", "1");
        setPasswordVerified(true);
      }
    },
    onError: () => setPwError("Palavra-passe incorreta"),
  });
  // Password check disabled - users login via Login page directly
  const [show2FASetup, setShow2FASetup] = useState(false);
  const [totpCode, setTotpCode] = useState("");
  const [qrData, setQrData] = useState<{ qrCode: string; secret: string } | null>(null);

  const setup2FAMutation = trpc.auth.setup2FA.useMutation({
    onSuccess: (data) => { setQrData({ qrCode: data.qrCode, secret: data.secret }); },
  });
  const confirm2FAMutation = trpc.auth.confirm2FA.useMutation({
    onSuccess: () => { setShow2FASetup(false); setQrData(null); setTotpCode(""); window.location.reload(); },
  });

  // A extensão individual de 2FA prevalece sobre o prazo padrão; 2FA já activo nunca é desactivado.
  const needs2FA = requiresTwoFactorEnrollment(user as any);

  const { projects, activeProject, setActiveProjectId, isAllProjects, canSeeAllProjects } = useProject();
  const [location, setLocation] = useLocation();
  const { state, toggleSidebar } = useSidebar();
  const isCollapsed = state === "collapsed";
  const [isResizing, setIsResizing] = useState(false);
  const sidebarRef = useRef<HTMLDivElement>(null);
  const isMobile = useIsMobile();

  const userRole = user?.role || "user";
  const { data: partnerAccess } = trpc.partners.myAccess.useQuery(undefined, { enabled: userRole === "ee_partner" });
  const { data: navigationGroupsSetting } = trpc.appSettings.get.useQuery({ key: "navigation_groups" });
  const canAdmin = userRole === "admin";
  const isOperationOnly = !isAllProjects && !!activeProject && isOperationProject(activeProject);
  
  // Role-based sidebar filtering (permissions matrix from doc)
  // EE/RAA: Workflow, Ficha Semanal, Gestão de Resíduos, KPI's
  // RAP: Workflow, Ficha Semanal, KPI's (no Gestão de Resíduos)
  // PM: Workflow, Dashboard, Calendário, Fases, Timeline, Ficha Semanal, Gestão de Resíduos, KPI's
  // DO/Admin: everything
  // Observador: Dashboard, Ficha Semanal (read-only)
  const getFilteredMenuItems = () => {
    const visiblePaths = getVisibleNavigationPaths({
      role: userRole,
      isAllProjects,
      isOperationOnly,
      enabledModules: activeProject?.enabledModules,
      pmAccessModules: activeProject?.pmAccessModules,
      partnerAccess,
    });
    if (isAllProjects) {
      return allProjectsMenuItems.filter(item => visiblePaths.includes(item.path));
    }
    const menuItems = isOperationOnly ? operationProjectMenuItems : projectMenuItems;
    return menuItems.filter(item => visiblePaths.includes(item.path === "/operacao/ghg" ? "/operacao" : item.path));
  };
  const baseMenuItems = getFilteredMenuItems();
  const visiblePaths = getVisibleNavigationPaths({
    role: userRole,
    isAllProjects,
    isOperationOnly,
    enabledModules: activeProject?.enabledModules,
    pmAccessModules: activeProject?.pmAccessModules,
    partnerAccess,
  });
  const allItems = [
    ...baseMenuItems,
    ...eeAdditionalMenuItems.filter(item => visiblePaths.includes(item.path)),
    ...(canAdmin ? adminMenuItems : []),
  ];
  const activeMenuItem = allItems.filter(item => location === item.path || location.startsWith(`${item.path}/`)).sort((a, b) => b.path.length - a.path.length)[0];
  const groupItems: Record<string, string[]> = {
    view: ["Bem-vindo", "Dashboard", "Dashboard Parceiros", "Painel de Controlo"],
    compliance: ["Planos", "Calendário", "Timeline", "Ficha Semanal", "Relatório Mensal", "RDCD", "Fases", "Certificações", "LEED", "Standards"],
    performance: ["Operação", "GHG", "Gestão de Resíduos", "MIRR", "KPI's", "Previsões KPI"],
    resources: ["Documentação", "Formação", "GAMMA", "Pedidos EEP", "Pedidos de acesso", "Administração"],
  };
  const navigationGroups = parseNavigationGroups(navigationGroupsSetting).map(group => ({
    label: group.label,
    description: group.description,
    id: group.id,
    items: allItems.filter(item => groupItems[group.id]?.includes(item.label)),
  })).filter(group => group.items.length > 0);

  // NAV-01 FIX: Route guard — when project mode changes, if current route is not
  // in the new menu, redirect to Dashboard to avoid orphan pages
  useEffect(() => {
    if (location === "/" || location === "/login" || location === "/perfil" || location === "/admin") return;
    // A abertura direta de uma rota pode ocorrer antes de o contexto restaurar o
    // projeto ativo. Nesse intervalo, não existe informação suficiente para
    // decidir se a página é autorizada e um redirecionamento destruiria o URL.
    if (!isAllProjects && !activeProject) return;
    // Don't redirect if menu items haven't loaded yet or are empty
    if (allItems.length === 0) return;
    if (location === "/welcome" && userRole === "ee_partner") {
      setLocation(allItems[0].path);
      return;
    }
    if (location === "/welcome") return;
    const validPaths = allItems.map(item => item.path);
    const isCurrentRouteValid = validPaths.some(p => location === p || location.startsWith(`${p}/`));
    if (!isCurrentRouteValid) {
      setLocation(userRole === "ee_partner" ? allItems[0].path : "/welcome");
    }
  }, [isAllProjects, activeProject?.id, isOperationOnly, location, userRole, partnerAccess?.allowKpi, partnerAccess?.allowWaste, activeProject]);

  useEffect(() => {
    if (isCollapsed) setIsResizing(false);
  }, [isCollapsed]);

  useEffect(() => {
    const handleMouseMove = (e: MouseEvent) => {
      if (!isResizing) return;
      const sidebarLeft = sidebarRef.current?.getBoundingClientRect().left ?? 0;
      const newWidth = e.clientX - sidebarLeft;
      if (newWidth >= MIN_WIDTH && newWidth <= MAX_WIDTH) setSidebarWidth(newWidth);
    };
    const handleMouseUp = () => setIsResizing(false);

    if (isResizing) {
      document.addEventListener("mousemove", handleMouseMove);
      document.addEventListener("mouseup", handleMouseUp);
      document.body.style.cursor = "col-resize";
      document.body.style.userSelect = "none";
    }
    return () => {
      document.removeEventListener("mousemove", handleMouseMove);
      document.removeEventListener("mouseup", handleMouseUp);
      document.body.style.cursor = "";
      document.body.style.userSelect = "";
    };
  }, [isResizing, setSidebarWidth]);

  return (
    <>
      <div className="relative" ref={sidebarRef}>
        <Sidebar collapsible="icon" className="stand-sidebar northstart-sidebar border-r border-sidebar-border/70" disableTransition={isResizing}>
          <SidebarHeader className="northstart-sidebar-header h-20 justify-center border-b border-sidebar-border/70">
            <div className={`flex items-center gap-2 w-full ${isCollapsed && !isMobile ? "justify-center" : ""}`}>
              {(!isCollapsed || isMobile) && (
                <div className="northstart-sidebar-brandblock flex-1 min-w-0">
                  <NorthStartBrand onDark className="northstart-sidebar-mark" />
                  <div className="flex items-center justify-between gap-2"><span className="northstart-sidebar-owner">Start Campus</span>{<NotificationBell />}</div>
                </div>
              )}
              <button
                onClick={toggleSidebar}
                className="h-8 w-8 flex items-center justify-center hover:bg-accent rounded-lg transition-colors shrink-0"
                aria-label={isCollapsed && !isMobile ? t("Expandir navegação") : t("Recolher navegação")}
              >
                {isCollapsed && !isMobile ? <NorthStartBrand variant="icon" onDark className="northstart-sidebar-icon" /> : <PanelLeft className="h-4 w-4 text-muted-foreground" />}
              </button>
            </div>
          </SidebarHeader>

          <SidebarContent className="gap-0">
            {/* Project Selector */}
            {(!isCollapsed || isMobile) && projects.length > 0 && (
              <div className="stand-sidebar-project px-3 py-3 border-b border-sidebar-border/70">
                <label className="stand-kicker text-muted-foreground mb-1.5 block">
                  {t("Projeto")}
                </label>
                <Select
                  value={isAllProjects ? "all" : String(activeProject?.id || "")}
                  onValueChange={(val) => setActiveProjectId(val === "all" ? null : parseInt(val, 10))}
                >
                  <SelectTrigger className="h-9 border-sidebar-border/80 bg-sidebar-accent/35 text-xs">
                    <SelectValue placeholder={t("Selecionar projeto")} />
                  </SelectTrigger>
                  <SelectContent>
                    {canSeeAllProjects && (
                      <SelectItem value="all">
                        <div className="flex items-center gap-2">
                          <FolderKanban className="h-3 w-3" />
                          <span>{t("Todos os Projetos")}</span>
                        </div>
                      </SelectItem>
                    )}
                    {projects.map(p => (
                      <SelectItem key={p.id} value={String(p.id)}>
                        <span className="font-medium">{p.code}</span>
                        <span className="text-muted-foreground ml-1">— {p.name}</span>
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            )}
            <SidebarMenu className="px-2 py-3">
              {navigationGroups.map((group, groupIndex) => <div key={group.id} className={groupIndex ? "mt-4" : ""}>
                {(!isCollapsed || isMobile) && <div className="mb-1.5 px-2"><p className="stand-kicker text-muted-foreground">{t(group.label)}</p>{group.description && <p className="mt-0.5 text-[10px] text-muted-foreground/70">{t(group.description)}</p>}</div>}
                {group.items.map((item) => {
                  const isActive = location === item.path || location.startsWith(`${item.path}/`);
                  return <SidebarMenuItem key={item.path}>
                    <SidebarMenuButton isActive={isActive} onClick={() => setLocation(item.path)} tooltip={t(item.label)} className="h-10 transition-all font-medium">
                      <item.icon className={`h-4 w-4 ${isActive ? "text-primary" : "text-muted-foreground"}`} />
                      <span>{t(item.label)}</span>
                    </SidebarMenuButton>
                  </SidebarMenuItem>;
                })}
              </div>)}
              {isOperationOnly && activeProject && visiblePaths.includes("/operacao") && <OperationStudioNavigation key={`${user?.id}:${activeProject.id}`} projectId={activeProject.id} isCollapsed={isCollapsed && !isMobile} />}
            </SidebarMenu>
          </SidebarContent>

          <SidebarFooter className="p-3 pb-14">
            {(!isCollapsed || isMobile) && (
              <div className="stand-sidebar-session mb-2 flex items-center gap-2 rounded-xl px-2.5 py-2">
                <span className="status-dot success shrink-0" aria-hidden="true" />
                <div className="min-w-0"><p className="stand-mono text-[9px] font-medium text-foreground/80">{t("SESSÃO PROTEGIDA")}</p><p className="mt-0.5 truncate text-[10px] text-muted-foreground">{t("Acesso auditado e sujeito a permissões")}</p></div>
              </div>
            )}
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button className="flex items-center gap-3 rounded-xl border border-transparent px-2 py-2 hover:border-sidebar-border hover:bg-sidebar-accent/55 transition-colors w-full text-left group-data-[collapsible=icon]:justify-center">
                  <Avatar className="h-9 w-9 border shrink-0">
                    <AvatarFallback className="text-xs font-medium">
                      {user?.name?.charAt(0).toUpperCase() || "U"}
                    </AvatarFallback>
                  </Avatar>
                  <div className="flex-1 min-w-0 group-data-[collapsible=icon]:hidden">
                    <p className="text-sm font-medium truncate leading-none">{user?.name || "-"}</p>
                    <p className="text-xs text-muted-foreground truncate mt-1">{user?.email || "-"}</p>
                  </div>
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-56">
                {userRole !== "ee_partner" && <>
                  <DropdownMenuItem onClick={() => setLocation("/perfil")} className="cursor-pointer">
                    <UserCircle className="mr-2 h-4 w-4" />
                    <span>{t("Perfil")}</span>
                  </DropdownMenuItem>
                  <DropdownMenuItem onClick={() => setShowFeedback(true)} className="cursor-pointer">
                    <MessageSquare className="mr-2 h-4 w-4" />
                    <span>{t("Deixar Feedback")}</span>
                  </DropdownMenuItem>
                </>}
                {switchable && (
                  <DropdownMenuItem onClick={() => toggleTheme?.()} className="cursor-pointer">
                    {theme === "dark" ? <Sun className="mr-2 h-4 w-4" /> : <Moon className="mr-2 h-4 w-4" />}
                    <span>{theme === "dark" ? t("Modo claro") : t("Modo escuro")}</span>
                  </DropdownMenuItem>
                )}
                <DropdownMenuItem
                  onClick={() => setLanguage(language === "pt" ? "en" : "pt")}
                  className="cursor-pointer"
                >
                  <Globe2 className="mr-2 h-4 w-4" />
                  <span>{language === "pt" ? "English" : "Português"}</span>
                </DropdownMenuItem>
                <DropdownMenuItem
                  onSelect={(event) => {
                    event.preventDefault();
                    void logout().finally(() => {
                      window.location.href = "/login";
                    });
                  }}
                  className="cursor-pointer text-destructive focus:text-destructive"
                >
                  <LogOut className="mr-2 h-4 w-4" />
                  <span>{t("Terminar Sessão")}</span>
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </SidebarFooter>
        </Sidebar>
        <div
          className={`absolute top-0 right-0 w-1 h-full cursor-col-resize hover:bg-primary/20 transition-colors ${isCollapsed ? "hidden" : ""}`}
          onMouseDown={() => { if (!isCollapsed) setIsResizing(true); }}
          style={{ zIndex: 50 }}
        />
      </div>

      <SidebarInset className="stand-workspace northstart-workspace">
        {isMobile && (
          <div className="northstart-mobile-header flex border-b min-h-16 items-center justify-between gap-3 bg-background/95 px-3 py-2 backdrop-blur sticky top-0 z-40">
            <div className="flex items-center gap-2 min-w-0">
              <SidebarTrigger className="h-9 w-9 rounded-lg bg-background" />
              <div className="min-w-0"><span className="block truncate tracking-tight text-foreground text-sm font-medium">{activeMenuItem ? t(activeMenuItem.label) : t("Menu")}</span>{activeProject && !isAllProjects && <span className="block truncate text-[10px] text-muted-foreground">{activeProject.code} · {activeProject.name}</span>}</div>
            </div>
            <NorthStartBrand className="northstart-mobile-mark" />
          </div>
        )}
        <main className="flex-1 p-4 md:p-6 pb-16 overflow-auto"><div className="mx-auto w-full max-w-[1680px]">{normalizeStudioRoute(location) ? <PageStudioFrame key={`${user?.id}:${isAllProjects ? "all" : activeProject?.id}:${location}`} projectId={isAllProjects ? null : activeProject?.id ?? null} route={normalizeStudioRoute(location)!}>{children}</PageStudioFrame> : children}</div></main>
        <footer className="northstart-owner-footer northstart-workspace-footer">
          <span>{t("Uma plataforma Start Campus")}</span>
          <span className="northstart-owner-logo"><img src={LOGO_URL} alt="Start Campus" /></span>
        </footer>
      </SidebarInset>
      {/* 2FA Enforcement Overlay */}
      {needs2FA && (
        <div className="fixed inset-0 bg-black/70 backdrop-blur-sm flex items-center justify-center z-[100]">
          <Card className="w-full max-w-md mx-4">
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-lg">
                <Shield className="h-5 w-5 text-muted-foreground" />
                {t("Autenticação de Dois Fatores Obrigatória")}
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <p className="text-sm text-muted-foreground">
                {t("Para garantir a segurança dos dados ambientais, é obrigatório configurar a autenticação de dois fatores (2FA). Não poderá utilizar a plataforma até completar esta configuração.")}
              </p>
              {!qrData ? (
                <Button className="w-full" onClick={() => setup2FAMutation.mutate()} disabled={setup2FAMutation.isPending}>
                  <Shield className="h-4 w-4 mr-2" /> {t("Configurar 2FA Agora")}
                </Button>
              ) : (
                <div className="space-y-4">
                  <p className="text-sm font-medium">{t("1. Digitalize com o Google/Microsoft Authenticator:")}</p>
                  <div className="flex justify-center">
                    <img src={qrData.qrCode} alt="QR Code 2FA" className="w-40 h-40 border rounded" />
                  </div>
                  <p className="text-xs text-muted-foreground text-center break-all">{t("Chave:")} {qrData.secret}</p>
                  <p className="text-sm font-medium">{t("2. Introduza o código de 6 dígitos:")}</p>
                  <div className="flex gap-2">
                    <Input value={totpCode} onChange={(e) => setTotpCode(e.target.value.replace(/\D/g, "").slice(0, 6))} placeholder="000000" className="font-mono text-lg tracking-widest" maxLength={6} />
                    <Button onClick={() => confirm2FAMutation.mutate({ code: totpCode })} disabled={totpCode.length !== 6 || confirm2FAMutation.isPending}>
                      {t("Confirmar")}
                    </Button>
                  </div>
                </div>
              )}
              <div className="pt-2 border-t">
                <p className="text-xs text-muted-foreground mb-2">{t("Não consegue aceder ao autenticador? Contacte")} <strong>apoioamb@startcampus.pt</strong></p>
                <button type="button" className="text-sm text-red-500 hover:underline w-full text-center" onClick={() => { void logout().finally(() => { window.location.href = "/login"; }); }}>
                  {t("Terminar Sessão")}
                </button>
              </div>
            </CardContent>
          </Card>
        </div>
      )}
      {/* English Translation Warning */}
      {showFeedback && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50" onClick={() => setShowFeedback(false)}>
          <div className="bg-background rounded-lg p-6 w-full max-w-md mx-4" onClick={e => e.stopPropagation()}>
            <h3 className="font-semibold text-lg mb-2">{t("Deixar Feedback")}</h3>
            <p className="text-sm text-muted-foreground mb-4">{t("Partilhe sugestões de melhoria ou reporte problemas.")}</p>
            <textarea className="w-full border rounded-md p-3 text-sm min-h-[100px] mb-3" placeholder={t("Descreva a sua sugestão ou problema...")} value={feedbackText} onChange={e => setFeedbackText(e.target.value)} />
            <div className="mb-3">
              <label className="text-xs font-medium text-muted-foreground block mb-1">{t("Anexar fotografias (opcional)")}</label>
              <input type="file" accept="image/*" multiple className="text-xs" onChange={e => { if (e.target.files) setFeedbackPhotos(Array.from(e.target.files).slice(0, 5)); }} />
              {feedbackPhotos.length > 0 && (
                <div className="flex gap-2 mt-2 flex-wrap">
                  {feedbackPhotos.map((f, i) => (
                    <div key={i} className="relative w-16 h-16 border rounded overflow-hidden">
                      <img src={URL.createObjectURL(f)} alt="" className="w-full h-full object-cover" />
                      <button className="absolute top-0 right-0 bg-red-500 text-white text-xs w-4 h-4 flex items-center justify-center rounded-bl" onClick={() => setFeedbackPhotos(prev => prev.filter((_, idx) => idx !== i))}>×</button>
                    </div>
                  ))}
                </div>
              )}
            </div>
            <div className="flex gap-2 justify-end">
              <button className="px-3 py-1.5 text-sm rounded border hover:bg-muted" onClick={() => setShowFeedback(false)}>{t("Cancelar")}</button>
              <button className="px-3 py-1.5 text-sm rounded bg-primary text-primary-foreground hover:bg-primary/90" onClick={() => { if (feedbackText.trim()) { fetch("/api/trpc/feedback.create", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ json: { content: feedbackText } }) }).then(() => { setShowFeedback(false); setFeedbackText(""); alert(t("Obrigado pelo feedback!")); }).catch(() => alert(t("Erro ao enviar."))); } }}>{t("Enviar")}</button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

function NotificationBell() {
  const { t } = useLanguage();
  const [, setLocation] = useLocation();
  const notifQuery = trpc.notifications.pending.useQuery(undefined, {
    refetchInterval: 60000, // refresh every 60s
    staleTime: 30000,
  });
  const utils = trpc.useUtils();
  const markRead = trpc.accessRequests.markRead.useMutation({ onSuccess: () => utils.notifications.pending.invalidate() });
  const items = notifQuery.data?.items || [];
  const total = notifQuery.data?.totalCount || 0;

  const typeIcons: Record<string, typeof ClipboardList> = {
    review: ClipboardList, rejected: AlertTriangle, draft: FileText, access: KeyRound, users: UserCircle,
  };
  const typeColors: Record<string, string> = {
    review: "text-primary", rejected: "text-red-600", draft: "text-muted-foreground",
    access: "text-primary", users: "text-primary",
  };

  return (
    <Popover>
      <PopoverTrigger asChild>
        <button className="relative h-7 w-7 flex items-center justify-center rounded-md hover:bg-accent transition-colors shrink-0 ml-auto" aria-label="Notificações">
          <Bell className="h-4 w-4 text-muted-foreground" />
          {total > 0 && (
            <span className="absolute -top-1 -right-1 h-4 min-w-[16px] px-1 flex items-center justify-center rounded-full bg-red-500 text-[10px] font-bold text-white leading-none">
              {total > 99 ? "99+" : total}
            </span>
          )}
        </button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-72 p-0">
        <div className="p-3 border-b">
          <h4 className="text-sm font-semibold flex items-center gap-2">
            <Bell className="h-4 w-4 text-primary" /> {t("Notificações")}
            {total > 0 && <span className="text-xs text-muted-foreground">({total})</span>}
          </h4>
        </div>
        <div className="max-h-64 overflow-y-auto">
          {items.length === 0 ? (
            <div className="p-4 text-center text-sm text-muted-foreground">
              {t("Sem notificações pendentes")}
            </div>
          ) : (
            items.map((item, i) => {
              const ItemIcon = typeIcons[item.type] || Bell;
              return <button
                key={i}
                onClick={() => { if (item.requestId) markRead.mutate({ id: item.requestId }); setLocation(item.path); }}
                className="w-full text-left px-3 py-3 hover:bg-accent/50 transition-colors border-b last:border-b-0 flex items-center gap-3"
              >
                <span className={`inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-muted ${typeColors[item.type] || "text-muted-foreground"}`}><ItemIcon className="h-4 w-4" /></span>
                <div className="flex-1 min-w-0">
                  <p className={`text-sm font-medium ${typeColors[item.type] || ""}`}>
                    {t(item.label)}
                  </p>
                </div>
                <span className="text-xs font-bold bg-muted rounded-full h-6 w-6 flex items-center justify-center shrink-0">
                  {item.count}
                </span>
              </button>;
            })
          )}
        </div>
      </PopoverContent>
    </Popover>
  );
}
