// @vitest-environment jsdom
import React from "react";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { getVisibleNavigationPaths } from "../client/src/lib/role-navigation";
import { isOperationProject, isProjectRouteEnabled } from "../shared/project-modules";

type Project = { id: number; code: string; name: string; enabledModules: string; pmAccessModules?: string | null; active: number; description: null };
const state = vi.hoisted(() => ({
  user: { id: 1, role: "admin", mustChangePassword: 0 } as { id: number; role: string; mustChangePassword: number } | null,
  authLoading: false,
  location: "/dashboard",
  navigate: vi.fn(),
  context: {} as { projects: Project[]; activeProject: Project | null; isAllProjects: boolean; loading: boolean },
  partner: { data: { allowKpi: true, allowWaste: true } as { allowKpi: boolean; allowWaste: boolean } | null, isLoading: false, isError: false },
  partnerQuery: vi.fn(),
  actualContext: false,
  projectData: undefined as Project[] | undefined,
  projectLoading: false,
  freshProjects: [] as Project[],
  autoRespond: true,
  query: vi.fn(),
  cancel: vi.fn(async () => {}),
  reset: vi.fn(async () => {}),
  childRender: vi.fn(),
  childMount: vi.fn(),
  childUnmount: vi.fn(),
}));
const utils = { projects: { list: { cancel: state.cancel, reset: state.reset } } };
vi.mock("@/_core/hooks/useAuth", () => ({ useAuth: () => ({ user: state.user, loading: state.authLoading }) }));
vi.mock("@/contexts/LanguageContext", () => ({ useLanguage: () => ({ t: (key: string) => key }) }));
vi.mock("wouter", () => ({ useLocation: () => [state.location, state.navigate] }));
vi.mock("@/contexts/ProjectContext", async importOriginal => {
  const actual = await importOriginal<typeof import("../client/src/contexts/ProjectContext")>();
  return { ...actual, useProject: () => state.actualContext ? actual.useProject() : state.context };
});
vi.mock("@/lib/trpc", () => ({
  trpc: {
    useUtils: () => utils,
    partners: { myAccess: { useQuery: (...args: unknown[]) => { state.partnerQuery(...args); return state.partner; } } },
    projects: { list: { useQuery: (...args: [unknown, { enabled: boolean }]) => {
      state.query(...args);
      if (args[1].enabled && state.autoRespond && state.projectData === undefined) state.projectData = state.freshProjects;
      return { data: state.projectData, isLoading: state.projectLoading };
    } } },
  },
}));
import ProjectRouteGuard from "../client/src/components/ProjectRouteGuard";
import { ProjectProvider, useProject } from "../client/src/contexts/ProjectContext";

const roles = ["admin", "dono_obra", "pm", "ee", "ee_partner", "raa", "rap", "observador", "user", "lap", "client", "op"];
const makeProject = (code = "SIN02", modules: string | null = null, id = 1): Project => ({
  id, code, name: code, description: null, active: 1, enabledModules: modules as string, pmAccessModules: null,
});
const bootstrap = JSON.parse(readFileSync(resolve(process.cwd(), "handover/northstart-bootstrap/northstart-bootstrap-manifest.json"), "utf8"));
const projects: Project[] = [
  ...bootstrap.projects.map((project: { code: string; enabledModules: string[] }, index: number) => makeProject(project.code, JSON.stringify(project.enabledModules), index + 1)),
  makeProject("ACP", '["dashboard","calendar","residuos","kpi"]', 8),
  ...["LMAT1", "LMAT2", "NEST", "SUB400", "CUSTOM"].map((code, index) => makeProject(code, null, index + 9)),
  makeProject("CUSTOM_OPERATION", '["operacao","dashboard","calendar","timeline","residuos","kpi","documentacao","standards","ficha","leed","forecast"]', 14),
];
const routes = ["/welcome", "/dashboard", "/matriz", "/workflow", "/planos", "/calendario", "/fases", "/timeline", "/calendario-control", "/rdcd", "/mirr", "/residuos", "/kpi", "/relatorio-mensal", "/painel-controle", "/previsoes-kpi", "/operacao", "/pedidos-eep", "/pedidos-acesso", "/dashboard-parceiros", "/certificacoes", "/leed", "/standards", "/standards-training", "/gamma", "/documentacao", "/ficha", "/ficha/42", "/historico", "/admin", "/revisao", "/perfil"];

function Child() {
  state.childRender();
  React.useEffect(() => { state.childMount(); return () => { state.childUnmount(); }; }, []);
  return React.createElement("div", { "data-testid": "protected-page" }, "Página protegida");
}
const element = () => React.createElement(ProjectRouteGuard, null, React.createElement(Child));
const mount = () => render(element());
const selectProject = (project: Project | null, all = false) => {
  state.context = { projects: project ? [project] : [], activeProject: all ? null : project, isAllProjects: all, loading: false };
};
function assertMount(allowed: boolean, label: string) {
  expect(state.childRender.mock.calls.length > 0, `${label}: render`).toBe(allowed);
  expect(state.childMount.mock.calls.length > 0, `${label}: efeito de montagem`).toBe(allowed);
  expect(screen.queryByTestId("protected-page") !== null, label).toBe(allowed);
}
function checkRoute(path: string, allowed: boolean, label = path) {
  state.location = path;
  state.childRender.mockClear(); state.childMount.mockClear(); state.navigate.mockClear();
  const result = mount();
  assertMount(allowed, label);
  if (allowed) expect(state.navigate, label).not.toHaveBeenCalled();
  result.unmount();
}

beforeEach(() => {
  vi.stubGlobal("React", React);
  localStorage.clear();
  state.user = { id: 1, role: "admin", mustChangePassword: 0 };
  state.authLoading = false;
  state.location = "/dashboard";
  selectProject(makeProject());
  state.partner = { data: { allowKpi: true, allowWaste: true }, isLoading: false, isError: false };
  state.actualContext = false;
  state.projectData = undefined; state.projectLoading = false; state.autoRespond = true;
  state.freshProjects = [makeProject()];
  vi.clearAllMocks();
  state.cancel.mockImplementation(async () => {});
  state.reset.mockImplementation(async () => { state.projectData = undefined; });
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

describe("guard real — matriz completa de projetos, cargos e páginas", () => {
  it.each(projects)("$code: todas as rotas em todos os 12 cargos, sem montar páginas proibidas", project => {
    selectProject(project);
    const operation = isOperationProject(project);
    for (const role of roles) {
      state.user!.role = role;
      const paths = getVisibleNavigationPaths({ role, isAllProjects: false, isOperationOnly: operation, enabledModules: project.enabledModules, pmAccessModules: project.pmAccessModules, partnerAccess: state.partner.data });
      for (const path of routes) {
        const canonical = ({ "/matriz": "/ficha", "/historico": "/ficha", "/revisao": "/ficha", "/ficha/42": "/ficha", "/workflow": "/timeline", "/calendario-control": "/calendario", "/fases": operation ? "/fases" : "/timeline", "/mirr": operation ? "/mirr" : "/residuos", "/residuos": operation ? "/mirr" : "/residuos" } as Record<string, string>)[path] ?? path;
        let allowed = paths.includes(canonical) && isProjectRouteEnabled(project.enabledModules, path, operation);
        if (["/admin", "/painel-controle"].includes(path)) allowed = role === "admin";
        if (path === "/perfil") allowed = true;
        if (["/planos", "/rdcd", "/gamma"].includes(path)) allowed = false;
        if (path === "/revisao") allowed &&= ["admin", "dono_obra", "raa"].includes(role);
        if (path === "/certificacoes") allowed &&= project.code === "SIN01" && ["admin", "dono_obra", "pm", "raa"].includes(role) && paths.includes("/documentacao") && isProjectRouteEnabled(project.enabledModules, "/operacao", operation);
        checkRoute(path, allowed, `${project.code}/${role}${path}`);
      }
    }
  });

  it.each(roles)("%s: portfólio não expande ACL e planos/RDCD/GAMMA só Admin/DO", role => {
    state.user!.role = role;
    selectProject(makeProject(), true);
    const visible = getVisibleNavigationPaths({ role, isAllProjects: true, isOperationOnly: false });
    for (const path of routes) {
      const canonical = ({ "/workflow": "/timeline", "/calendario-control": "/calendario", "/fases": "/timeline" } as Record<string, string>)[path] ?? path;
      let allowed = ["admin", "dono_obra"].includes(role) && visible.includes(canonical);
      if (["/perfil", "/standards-training", "/pedidos-acesso"].includes(path)) allowed = true;
      if (["/admin", "/painel-controle"].includes(path)) allowed = role === "admin";
      checkRoute(path, allowed, `portfólio/${role}${path}`);
    }
  });

  it.each(roles)("%s: módulos explícitos desativados não são montados", role => {
    state.user!.role = role;
    for (const raw of ["[]", "{broken", "{}", "[123]", '["invented"]']) {
      selectProject(makeProject("CUSTOM", raw));
      for (const path of ["/dashboard", "/ficha/42", "/historico", "/matriz", "/revisao", "/workflow", "/calendario-control", "/relatorio-mensal", "/leed", "/standards", "/previsoes-kpi", "/dashboard-parceiros", "/pedidos-eep"]) {
        checkRoute(path, false, `${role}/${raw}${path}`);
      }
    }
  });

  it("mantém requisitos próprios de aliases, sem transformar revisão em permissão genérica de ficha", () => {
    for (const role of ["admin", "dono_obra", "raa"]) { state.user!.role = role; checkRoute("/revisao", true); }
    for (const role of ["pm", "ee", "rap", "observador", "user"]) {
      state.user!.role = role;
      for (const path of ["/ficha/123", "/historico", "/matriz"]) checkRoute(path, true);
      checkRoute("/revisao", false);
    }
    state.user!.role = "admin";
    selectProject(makeProject("SIN02", '["ficha"]'));
    checkRoute("/matriz", true); checkRoute("/workflow", false);
    selectProject(makeProject("SIN02", '["timeline"]'));
    checkRoute("/matriz", false); checkRoute("/workflow", true);
  });
});

describe("restauro, revogação e ausência de projetos", () => {
  it("não monta hooks da página nem navega durante restauro e preserva o deep link autorizado", () => {
    state.location = "/ficha/321";
    state.authLoading = true;
    const view = mount();
    assertMount(false, "autenticação a carregar");
    expect(state.navigate).not.toHaveBeenCalled();
    state.authLoading = false; state.context.loading = true;
    view.rerender(element());
    assertMount(false, "projetos a carregar");
    expect(state.navigate).not.toHaveBeenCalled();
    state.context.loading = false;
    view.rerender(element());
    assertMount(true, "deep link restaurado");
    expect(state.navigate).not.toHaveBeenCalled();
  });

  it.each(["projeto", "módulos", "cargo", "ACL PM", "logout", "carregamento"])("revogação por %s desmonta antes de executar novamente a página", kind => {
    state.location = "/ficha/42";
    state.user!.role = "pm";
    const view = mount();
    expect(state.childMount).toHaveBeenCalledTimes(1);
    state.childRender.mockClear(); state.childMount.mockClear();
    if (kind === "projeto") selectProject(null);
    if (kind === "módulos") selectProject(makeProject("SIN02", '["dashboard"]'));
    if (kind === "cargo") state.user!.role = "lap";
    if (kind === "ACL PM") state.context.activeProject!.pmAccessModules = '["dashboard"]';
    if (kind === "logout") state.user = null;
    if (kind === "carregamento") state.context.loading = true;
    view.rerender(element());
    assertMount(false, kind);
    expect(state.childUnmount).toHaveBeenCalledTimes(1);
  });

  it.each(roles)("%s: zero projetos mostra estado estável e conserva serviços universais", role => {
    state.user!.role = role;
    selectProject(null);
    for (const path of ["/dashboard", "/welcome", "/planos", "/ficha/42"]) {
      state.location = path;
      state.childRender.mockClear(); state.childMount.mockClear(); state.navigate.mockClear();
      const view = mount();
      assertMount(false, path);
      expect(screen.getByText("Nenhum projeto criado ainda.")).toBeTruthy();
      expect(state.navigate).not.toHaveBeenCalled();
      view.rerender(element());
      expect(state.navigate).not.toHaveBeenCalled();
      view.unmount();
    }
    for (const path of ["/perfil", "/standards-training", "/pedidos-acesso"]) checkRoute(path, true);
    checkRoute("/admin", role === "admin");
    checkRoute("/painel-controle", role === "admin");
  });

  it("Admin acede à configuração mesmo com consulta de projetos pendente", () => {
    selectProject(null); state.context.loading = true;
    checkRoute("/admin", true); checkRoute("/painel-controle", true);
    checkRoute("/perfil", true);
  });

  it("não repete login nas rotas públicas nem durante autenticação pendente", () => {
    state.user = null; state.authLoading = true;
    checkRoute("/", true); checkRoute("/login", true);
    state.authLoading = false;
    checkRoute("/login?invite=abc", true);
    state.location = "/ficha/42";
    state.childRender.mockClear(); state.childMount.mockClear();
    mount();
    assertMount(false, "anónimo");
    expect(state.navigate).toHaveBeenCalledTimes(1);
    expect(state.navigate).toHaveBeenCalledWith("/login", { replace: true });
  });

  it("troca obrigatória de palavra-passe não monta página protegida e deixa login aberto", () => {
    state.user!.mustChangePassword = 1;
    checkRoute("/admin", false);
    expect(state.navigate).toHaveBeenCalledWith("/login", { replace: true });
    checkRoute("/login", true);
  });

  it("destino de recusa é universal e não cria ciclo com welcome de parceiro", () => {
    state.user!.role = "ee_partner";
    state.location = "/welcome";
    const view = mount();
    assertMount(false, "welcome parceiro");
    expect(state.navigate).toHaveBeenCalledWith("/perfil", { replace: true });
    state.navigate.mockClear(); state.location = "/perfil";
    view.rerender(element());
    assertMount(true, "perfil parceiro");
    expect(state.navigate).not.toHaveBeenCalled();
  });

  it("cargo desconhecido só recebe perfil, nunca fallback user ou serviços de cargos conhecidos", () => {
    state.user!.role = "inventado";
    for (const path of ["/ficha", "/standards-training", "/pedidos-acesso", "/admin", "/welcome"]) checkRoute(path, false);
    checkRoute("/perfil", true);
  });

  it.each(["/ficha-maliciosa", "/ficha/42/edit", "/ficha/", "/historico/123", "/admin-extra", "/admin/settings", "/standards-training-secret", "/perfil/admin", "/calendario-controlado", "/nao-existe", "/leed/evidence"])("recusa prefixo/subrota não implementada %s sem montar página", path => {
    checkRoute(path, false);
  });

  it("ignora objeto de projeto que já não pertence à lista autorizada", () => {
    state.context.projects = [makeProject("ACP", '["dashboard"]', 2)];
    checkRoute("/ficha", false);
  });
});

describe("ACL PM e permissões de EEP", () => {
  it.each(roles)("%s: GHG e abas customizadas herdam exclusivamente Operação", role => {
    state.user!.role = role;
    selectProject(makeProject("SIN01", '["operacao","dashboard"]'));
    for (const path of ["/operacao/ghg", "/operacao/p/agua"]) checkRoute(path, ["admin", "dono_obra", "pm", "op"].includes(role));
    selectProject(makeProject("SIN02", '["dashboard"]'));
    for (const path of ["/operacao/ghg", "/operacao/p/agua"]) checkRoute(path, false);
  });

  it("PM sem ACL Operação e slugs maliciosos não montam GHG ou páginas configuráveis", () => {
    state.user!.role = "pm";
    selectProject(makeProject("SIN01", '["operacao","dashboard"]'));
    state.context.activeProject!.pmAccessModules = '["dashboard"]';
    for (const path of ["/operacao/ghg", "/operacao/p/agua", "/operacao/p/../admin", "/operacao/p/a/b", "/operacao/ghg-secret"]) checkRoute(path, false);
  });

  it.each(["{broken", '["invented"]', '"documentacao"', "{}", "[123]"])("PM com ACL inválida %s falha fechado também nos aliases", raw => {
    state.user!.role = "pm";
    state.context.activeProject!.pmAccessModules = raw;
    for (const path of ["/ficha", "/ficha/123", "/historico", "/matriz", "/workflow", "/calendario-control", "/leed", "/standards", "/previsoes-kpi"]) checkRoute(path, false);
    checkRoute("/standards-training", true);
  });

  it("PM conserva permissões documentais subordinadas e forecast só com KPI e módulo forecast", () => {
    state.user!.role = "pm";
    state.context.activeProject!.pmAccessModules = '["documentacao"]';
    checkRoute("/leed", true); checkRoute("/standards", true); checkRoute("/previsoes-kpi", false);
    state.context.activeProject!.pmAccessModules = '["kpi"]';
    checkRoute("/leed", false); checkRoute("/standards", false); checkRoute("/previsoes-kpi", true);
    selectProject(makeProject("ACP", '["kpi"]'));
    checkRoute("/previsoes-kpi", false);
  });

  it("certificações não contornam SIN01, módulo operação nem ACL documental PM", () => {
    state.user!.role = "pm";
    selectProject(projects[0]);
    state.context.activeProject = { ...projects[0], pmAccessModules: '["dashboard"]' };
    checkRoute("/certificacoes", false);
    state.context.activeProject.pmAccessModules = '["dashboard","documentacao","operacao"]';
    checkRoute("/certificacoes", true);
    selectProject(makeProject("CUSTOM_OPERATION", '["operacao","documentacao"]'));
    checkRoute("/certificacoes", false);
    selectProject(makeProject("SIN01", '["documentacao"]'));
    checkRoute("/certificacoes", false);
  });

  it.each([[true, true], [true, false], [false, true], [false, false]])("EEP KPI=%s / resíduos=%s não ganha outros módulos", (allowKpi, allowWaste) => {
    state.user!.role = "ee_partner";
    state.partner.data = { allowKpi, allowWaste };
    for (const path of ["/kpi", "/residuos", "/mirr", "/ficha", "/historico", "/leed", "/standards", "/dashboard", "/operacao", "/pedidos-eep", "/dashboard-parceiros", "/revisao", "/standards-training", "/pedidos-acesso"]) {
      checkRoute(path, path === "/kpi" ? allowKpi : ["/residuos", "/mirr"].includes(path) ? allowWaste : ["/standards-training", "/pedidos-acesso"].includes(path));
    }
  });

  it("EEP aguarda ACL remota e não monta dados ao revogar ou falhar a consulta", () => {
    state.user!.role = "ee_partner"; state.location = "/kpi";
    state.partner.isLoading = true;
    const view = mount();
    assertMount(false, "ACL pendente"); expect(state.navigate).not.toHaveBeenCalled();
    state.partner.isLoading = false;
    view.rerender(element()); assertMount(true, "ACL disponível");
    state.childRender.mockClear(); state.childMount.mockClear();
    state.partner.data = { allowKpi: false, allowWaste: true };
    view.rerender(element()); assertMount(false, "ACL revogada");
    state.partner.data.allowKpi = true; state.partner.isError = true;
    view.rerender(element()); assertMount(false, "ACL falhou");
  });

  it("não dispara consulta de parceiro noutras identidades nem nas rotas públicas", () => {
    checkRoute("/dashboard", true);
    expect(state.partnerQuery).toHaveBeenLastCalledWith(undefined, { enabled: false });
    state.user!.role = "ee_partner";
    checkRoute("/login", true);
    expect(state.partnerQuery).toHaveBeenLastCalledWith(undefined, { enabled: false });
  });
});

const snapshots: ReturnType<typeof useProject>[] = [];
function Probe() {
  const project = useProject();
  snapshots.push(project);
  return React.createElement("output", { "data-testid": "scope" }, JSON.stringify({ ids: project.projects.map(p => p.id), active: project.activeProject?.id ?? null, all: project.isAllProjects, loading: project.loading }));
}
const providerElement = () => React.createElement(ProjectProvider, null, React.createElement(Probe));
const lastSnapshot = () => snapshots[snapshots.length - 1];

describe("ProjectProvider real — persistência e cache entre sessões", () => {
  beforeEach(() => { state.actualContext = true; snapshots.length = 0; });

  it("restaura deep link sem apagar seleção válida durante auth inicial", async () => {
    state.user = null; state.authLoading = true;
    state.freshProjects = [makeProject("SIN02", null, 1), makeProject("SIN03", null, 2)];
    localStorage.setItem("active-project-id", "2");
    const view = render(providerElement());
    expect(lastSnapshot().projects).toEqual([]);
    expect(localStorage.getItem("active-project-id")).toBe("2");
    state.user = { id: 1, role: "pm", mustChangePassword: 0 }; state.authLoading = false;
    view.rerender(providerElement());
    await waitFor(() => expect(lastSnapshot().activeProject?.id).toBe(2));
    expect(localStorage.getItem("active-project-id")).toBe("2");
  });

  it.each(["admin", "pm"])("%s: lista vazia apaga ID e novo projeto nunca herda seleção obsoleta", async role => {
    state.user!.role = role;
    localStorage.setItem("active-project-id", "999"); state.freshProjects = [];
    const view = render(providerElement());
    await waitFor(() => expect(lastSnapshot().loading).toBe(false));
    expect(lastSnapshot().projects).toEqual([]);
    expect(lastSnapshot().activeProject).toBeNull(); expect(lastSnapshot().isAllProjects).toBe(false);
    expect(localStorage.getItem("active-project-id")).toBeNull();
    state.projectData = [makeProject("SIN02", null, 999), makeProject("SIN03", null, 2)];
    view.rerender(providerElement());
    await waitFor(() => expect(lastSnapshot().isAllProjects).toBe(role === "admin"));
    expect(lastSnapshot().activeProject?.id ?? null).toBe(role === "admin" ? null : 999);
  });

  it("limpa seleção quando lista existente fica vazia", async () => {
    state.user!.role = "pm";
    localStorage.setItem("active-project-id", "1");
    const view = render(providerElement());
    await waitFor(() => expect(lastSnapshot().activeProject?.id).toBe(1));
    state.projectData = [];
    view.rerender(providerElement());
    expect(lastSnapshot().projects).toEqual([]); expect(lastSnapshot().activeProject).toBeNull();
    expect(localStorage.getItem("active-project-id")).toBeNull();
  });

  it("troca direta de utilizador oculta cache antigo já no primeiro render e limpa seleção", async () => {
    state.user!.role = "pm";
    const view = render(providerElement());
    await waitFor(() => expect(lastSnapshot().activeProject?.id).toBe(1));
    state.freshProjects = [makeProject("SIN03", null, 2)];
    snapshots.length = 0; state.user = { id: 2, role: "pm", mustChangePassword: 0 };
    view.rerender(providerElement());
    expect(snapshots[0].projects).toEqual([]); expect(snapshots[0].activeProject).toBeNull();
    expect(snapshots[0].loading).toBe(true); expect(localStorage.getItem("active-project-id")).toBeNull();
    await waitFor(() => expect(lastSnapshot().activeProject?.id).toBe(2));
    expect(snapshots.every(scope => !scope.projects.some(project => project.id === 1))).toBe(true);
    expect(state.cancel).toHaveBeenCalledTimes(2); expect(state.reset).toHaveBeenCalledTimes(2);
  });

  it("logout esconde todos os dados e reset cancela resposta pendente da conta antiga", async () => {
    state.user!.role = "pm";
    const view = render(providerElement());
    await waitFor(() => expect(lastSnapshot().activeProject?.id).toBe(1));
    state.user = null; snapshots.length = 0;
    view.rerender(providerElement());
    expect(snapshots[0].projects).toEqual([]); expect(snapshots[0].activeProject).toBeNull();
    expect(snapshots[0].isAllProjects).toBe(false); expect(lastSnapshot().canSeeAllProjects).toBe(false);
    expect(localStorage.getItem("active-project-id")).toBeNull();
    await waitFor(() => expect(state.reset).toHaveBeenCalledTimes(2));
    expect(state.query).toHaveBeenLastCalledWith(undefined, { enabled: false });
    // A stale disabled-query response is never exposed to logged-out consumers.
    state.projectData = [makeProject("OLD_ACCOUNT", null, 99)];
    view.rerender(providerElement());
    expect(lastSnapshot().projects).toEqual([]); expect(lastSnapshot().activeProject).toBeNull();
  });

  it("admin sem projetos pode configurar sem esperar o reset da cache", async () => {
    state.freshProjects = []; state.location = "/admin";
    render(React.createElement(ProjectProvider, null, element()));
    assertMount(true, "configuração sem projetos");
    await waitFor(() => expect(state.reset).toHaveBeenCalledTimes(1));
    expect(state.navigate).not.toHaveBeenCalled();
  });

  it("guard e provider reais nunca montam deeplink proibido enquanto cache velha é removida", async () => {
    state.user!.role = "pm"; state.location = "/ficha/42";
    state.projectData = [makeProject("OLD_ACCOUNT", null, 99)];
    state.freshProjects = [makeProject("ACP", '["dashboard"]', 2)];
    render(React.createElement(ProjectProvider, null, element()));
    assertMount(false, "cache anterior");
    await waitFor(() => expect(state.navigate).toHaveBeenCalledWith("/perfil", { replace: true }));
    assertMount(false, "projeto atual sem ficha");
  });

  it("guard e provider reais montam deep link apenas depois de restaurar projeto permitido", async () => {
    state.user!.role = "pm"; state.location = "/ficha/42";
    render(React.createElement(ProjectProvider, null, element()));
    assertMount(false, "projeto ainda não restaurado");
    await waitFor(() => expect(state.childMount).toHaveBeenCalledTimes(1));
    expect(state.navigate).not.toHaveBeenCalled();
  });
});
