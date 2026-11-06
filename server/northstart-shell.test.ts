// @vitest-environment jsdom
import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { NORTHSTART_IMAGES } from "../shared/northstart-brand";
import { LOGO_URL } from "../client/src/lib/logo";

const ui = vi.hoisted(() => ({
  user: null as any,
  loading: false,
  mobile: false,
  collapsed: false,
  theme: "light",
  language: "pt",
  loginOptions: null as any,
  login: vi.fn(),
  verify2FA: vi.fn(),
  register: vi.fn(),
  forgot: vi.fn(),
  changePassword: vi.fn(),
  setup2FA: vi.fn(),
  confirm2FA: vi.fn(),
  logout: vi.fn(),
  navigate: vi.fn(),
  toggleSidebar: vi.fn(),
  toggleTheme: vi.fn(),
  setLanguage: vi.fn(),
  setProject: vi.fn(),
}));
const newTranslations: Record<string, string> = {
  "Uma plataforma Start Campus": "A Start Campus platform",
  "Governação ambiental": "Environmental governance",
  "Centro de comando NorthStart": "NorthStart command centre",
  "Expandir navegação": "Expand navigation",
  "Recolher navegação": "Collapse navigation",
};
vi.mock("@/_core/hooks/useAuth", () => ({
  useAuth: () => ({ user: ui.user, loading: ui.loading, logout: ui.logout }),
}));
vi.mock("@/contexts/LanguageContext", () => ({
  useLanguage: () => ({
    language: ui.language,
    setLanguage: ui.setLanguage,
    t: (key: string) => ui.language === "en" ? newTranslations[key] || key : key,
  }),
}));
vi.mock("@/contexts/ThemeContext", () => ({
  useTheme: () => ({ theme: ui.theme, toggleTheme: ui.toggleTheme, switchable: true }),
}));
vi.mock("@/contexts/ProjectContext", () => ({
  useProject: () => ({
    projects: [{ id: 1, code: "SIN02", name: "Projeto teste" }],
    activeProject: { id: 1, code: "SIN02", name: "Projeto teste", enabledModules: null },
    isAllProjects: false,
    canSeeAllProjects: false,
    setActiveProjectId: ui.setProject,
  }),
}));
vi.mock("@/hooks/useMobile", () => ({ useIsMobile: () => ui.mobile }));
vi.mock("wouter", () => ({
  useLocation: () => ["/welcome", ui.navigate],
  useSearch: () => "",
}));
vi.mock("@/hooks/useBrandImage", () => ({
  useBrandImage: (page: string) => ({ url: `https://example.test/${page}.jpg`, position: "center" }),
}));
vi.mock("@/lib/trpc", () => ({
  trpc: {
    appSettings: { getAll: { useQuery: () => ({ data: {} }) } },
    partners: { myAccess: { useQuery: () => ({ data: undefined }) } },
    notifications: { pending: { useQuery: () => ({ data: { items: [], totalCount: 0 } }) } },
    auth: {
      login: { useMutation: (options: any) => {
        ui.loginOptions = options;
        return { mutate: ui.login, isPending: false };
      } },
      verify2FA: { useMutation: () => ({ mutate: ui.verify2FA, isPending: false }) },
      register: { useMutation: () => ({ mutate: ui.register, isPending: false }) },
      forgotPassword: { useMutation: () => ({ mutate: ui.forgot, isPending: false }) },
      changePassword: { useMutation: () => ({ mutate: ui.changePassword, isPending: false }) },
      setup2FA: { useMutation: () => ({ mutate: ui.setup2FA, isPending: false }) },
      confirm2FA: { useMutation: () => ({ mutate: ui.confirm2FA, isPending: false }) },
    },
  },
}));
vi.mock("@/components/ui/sidebar", () => {
  const box = ({ children, className, style }: any) => React.createElement("div", { className, style }, children);
  return {
    Sidebar: box,
    SidebarContent: box,
    SidebarFooter: box,
    SidebarHeader: box,
    SidebarInset: box,
    SidebarMenu: box,
    SidebarMenuItem: box,
    SidebarProvider: box,
    SidebarMenuButton: ({ children, onClick }: any) => React.createElement("button", { onClick }, children),
    SidebarTrigger: () => React.createElement("button", { onClick: ui.toggleSidebar }, "Sidebar trigger"),
    useSidebar: () => ({ state: ui.collapsed ? "collapsed" : "expanded", toggleSidebar: ui.toggleSidebar }),
  };
});

import Login from "../client/src/pages/Login";
import Home from "../client/src/pages/Home";
import Welcome from "../client/src/pages/Welcome";
import AppLayout from "../client/src/components/AppLayout";

beforeEach(() => {
  Object.assign(globalThis, { React });
  vi.clearAllMocks();
  ui.user = null;
  ui.loading = false;
  ui.mobile = false;
  ui.collapsed = false;
  ui.theme = "light";
  ui.language = "pt";
  ui.loginOptions = null;
  ui.logout.mockResolvedValue(undefined);
  localStorage.clear();
  sessionStorage.clear();
});
afterEach(cleanup);

const authenticatedUser = () => ({
  id: 1, role: "ee", name: "Pessoa teste", email: "pessoa@example.test", twoFactorEnabled: true,
});

describe("NorthStart — identidade do login e shell", () => {
  it("destaca o logótipo aprovado no formulário, não repete o nome sobre a foto e mantém o proprietário", () => {
    const { container } = render(React.createElement(Login));
    const heading = screen.getByRole("heading", { level: 1 });
    expect(heading.querySelector(`img[src='${NORTHSTART_IMAGES.logoLight}']`)).toBeTruthy();
    expect(container.querySelector(".stand-login-visual")?.textContent).not.toMatch(/NorthStart|STAND/);
    expect(screen.getByText("Uma plataforma Start Campus")).toBeTruthy();
    expect(container.querySelector("footer img")?.getAttribute("src")).toBe(LOGO_URL);
    expect(container.querySelector(".stand-login-visual img")).toBeTruthy();
    expect(container.textContent).not.toMatch(/DCAPE|Digital Twin|gavetas autorizadas/);
  });

  it("mantém a submissão de credenciais sem alterar a chamada de autenticação", () => {
    render(React.createElement(Login));
    fireEvent.change(screen.getByLabelText("Email profissional"), { target: { value: "pessoa@example.test" } });
    fireEvent.change(screen.getByLabelText("Palavra-passe"), { target: { value: "password-test" } });
    fireEvent.click(screen.getByRole("button", { name: "Entrar", exact: true }));
    expect(ui.login).toHaveBeenCalledWith({ email: "pessoa@example.test", password: "password-test" });
  });

  it("preserva as vistas de registo e recuperação", () => {
    render(React.createElement(Login));
    fireEvent.click(screen.getByRole("button", { name: /Criar conta/ }));
    expect(screen.getByPlaceholderText("Nome completo")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Solicitar Acesso" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Já tenho conta — Entrar" }));
    fireEvent.click(screen.getByRole("button", { name: "Esqueceu a palavra-passe?" }));
    expect(screen.getByRole("button", { name: "Solicitar Recuperação" })).toBeTruthy();
  });

  it("mantém a marca também durante o carregamento de autenticação", () => {
    ui.loading = true;
    const { container } = render(React.createElement(Login));
    expect(container.querySelector(".northstart-login-mark img")).toBeTruthy();
    expect(screen.queryByLabelText("Email profissional")).toBeNull();
  });

  it("identifica a Home como NorthStart e conserva o CTA para login", () => {
    const { container } = render(React.createElement(Home));
    expect(container.querySelector("header .northstart-home-mark img")?.getAttribute("src")).toBe(NORTHSTART_IMAGES.logoLight);
    expect(container.textContent).not.toContain("STAND");
    fireEvent.click(screen.getByRole("button", { name: /Iniciar sessão/ }));
    expect(ui.navigate).toHaveBeenCalledWith("/login");
    expect(container.querySelector("footer img")?.getAttribute("src")).toBe(LOGO_URL);
  });

  it("usa a arte dark na sidebar mesmo quando o tema geral é claro e mantém a EE restrita", () => {
    ui.user = authenticatedUser();
    const { container } = render(React.createElement(AppLayout, null, "Conteúdo autorizado"));
    expect(container.querySelector(".northstart-sidebar-mark img")?.getAttribute("src")).toBe(NORTHSTART_IMAGES.logoDark);
    expect(screen.getByText("Start Campus")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Ficha Semanal" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Administração" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Planos" })).toBeNull();
  });

  it("apresenta o ícone de 32px e mantém o controlo de expandir na sidebar recolhida", () => {
    ui.user = authenticatedUser();
    ui.collapsed = true;
    const { container } = render(React.createElement(AppLayout, null, "Conteúdo autorizado"));
    expect(container.querySelector(".northstart-sidebar-icon img")?.getAttribute("src")).toBe(NORTHSTART_IMAGES.small48);
    expect(container.querySelector(".northstart-sidebar-mark")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Expandir navegação" }));
    expect(ui.toggleSidebar).toHaveBeenCalledOnce();
  });

  it("mantém a marca completa e o seletor de projeto no mobile mesmo após recolher no desktop", () => {
    ui.user = authenticatedUser();
    ui.mobile = true;
    ui.collapsed = true;
    const { container } = render(React.createElement(AppLayout, null, "Conteúdo autorizado"));
    expect(container.querySelector(".northstart-mobile-mark img")).toBeTruthy();
    expect(container.querySelector(".northstart-sidebar-mark img")).toBeTruthy();
    expect(screen.getByRole("combobox")).toBeTruthy();
  });

  it("traduz os textos novos sem traduzir ou redesenhar o nome da marca", () => {
    ui.language = "en";
    const { container } = render(React.createElement(Home));
    expect(screen.getAllByText("A Start Campus platform").length).toBeGreaterThan(0);
    expect(screen.getByText("Environmental governance")).toBeTruthy();
    expect(container.querySelector(".northstart-home-mark img")?.getAttribute("alt")).toBe("NorthStart");
  });

  it("preserva a fotografia, autoplay silencioso, fallback e gavetas autorizadas em Welcome", () => {
    ui.user = authenticatedUser();
    const { container } = render(React.createElement(Welcome));
    expect(screen.getByRole("region", { name: "Centro de comando NorthStart" })).toBeTruthy();
    expect(container.querySelector(".northstart-welcome-mark img")?.getAttribute("src")).toBe(NORTHSTART_IMAGES.logoDark);
    expect(container.querySelector(".stand-os-hero-image")?.getAttribute("src")).toBe("https://example.test/welcome.jpg");
    expect(container.querySelector("iframe")?.getAttribute("src")).toContain("autoplay=1&mute=1");
    expect(container.textContent).not.toContain("STAND_OS");
    expect(container.querySelectorAll(".stand-rack-drawer").length).toBeGreaterThan(0);
    expect(screen.queryByRole("button", { name: /Ver ciclo do projeto/ })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Voltar à imagem" }));
    expect(container.querySelector("iframe")).toBeNull();
    expect(screen.getByRole("img", { name: "Vista institucional do campus Start Campus" })).toBeTruthy();
  });

  it("define mínimos de marca mobile, Figtree e não acrescenta filtros aos logótipos", () => {
    const styles = readFileSync(resolve(process.cwd(), "client/src/components/stand/northstart-shell.css"), "utf8");
    expect(styles).toContain('font-family: "Figtree", sans-serif');
    expect(styles).toContain(".northstart-brand.northstart-mobile-mark {\n  width: 120px;\n  min-width: 120px;");
    expect(styles).toContain(".northstart-brand.northstart-sidebar-icon {\n  width: 32px;\n  height: 32px;");
    expect(styles).not.toMatch(/filter\s*:/);
    for (const file of ["pages/Login.tsx", "pages/Home.tsx", "pages/Welcome.tsx", "components/AppLayout.tsx"]) {
      const source = readFileSync(resolve(process.cwd(), `client/src/${file}`), "utf8");
      expect(source).not.toMatch(/brightness-0|\binvert\b|>STAND(?:_OS)?</);
    }
  });
});
