// @vitest-environment jsdom
import React, { createElement } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  within,
  waitFor,
} from "@testing-library/react";
import type { GammaWorkbook, GammaSection } from "../shared/gamma-workbook";
import { GAMMA_MODULES } from "../shared/gamma-workbook";
import { gammaCopy, gammaText } from "../client/src/lib/gamma-text";
import {
  dashboardMetrics,
  csvExport,
  moduleGroup,
  timelineGeometry,
  timelineItems,
  upcomingMilestones,
} from "../client/src/components/gamma/gamma-ui-model";
const ui = vi.hoisted(() => ({
  role: "admin",
  language: "pt",
  all: true,
  loading: false,
  data: undefined as any,
  error: undefined as any,
  query: vi.fn(),
  save: vi.fn(),
  create: vi.fn(),
  refetch: vi.fn(),
  setProject: vi.fn(),
  toast: vi.fn(),
}));
vi.mock("@/_core/hooks/useAuth", () => ({
  useAuth: () => ({ user: { role: ui.role }, loading: false }),
}));
vi.mock("@/contexts/ProjectContext", () => ({
  useProject: () => ({
    isAllProjects: ui.all,
    loading: false,
    setActiveProjectId: ui.setProject,
  }),
}));
vi.mock("@/contexts/LanguageContext", () => ({
  useLanguage: () => ({ language: ui.language }),
}));
vi.mock("@/hooks/useBrandImage", () => ({
  useBrandImage: () => ({
    url: "/existing-brand-photo.jpg",
    position: "center",
    mode: "background",
  }),
}));
vi.mock("@/components/AppLayout", () => ({
  default: ({ children }: any) => createElement("div", null, children),
}));
vi.mock("@/components/stand/StandPageHeader", () => ({
  StandPageHeader: ({ title, children, actions }: any) =>
    createElement(
      "header",
      null,
      createElement("h1", null, title),
      children,
      actions
    ),
}));
vi.mock("sonner", () => ({ toast: { success: ui.toast, error: vi.fn() } }));
vi.mock("@/lib/trpc", () => ({
  trpc: {
    gamma: {
      workspace: {
        useQuery: (input: any, options: any) => {
          ui.query(input, options);
          return {
            data: ui.data,
            error: ui.error,
            isLoading: ui.loading,
            refetch: ui.refetch,
          };
        },
      },
      listEditions: {
        useQuery: () => ({
          data: ui.data ? [ui.data.edition] : [],
          error: null,
          refetch: ui.refetch,
        }),
      },
      saveRecord: {
        useMutation: () => ({ mutateAsync: ui.save, isPending: false }),
      },
      createEdition: {
        useMutation: () => ({ mutateAsync: ui.create, isPending: false }),
      },
    },
  },
}));
import Gamma from "../client/src/pages/Gamma";
const label = (text: string) => ({ pt: text, en: text });
const taskSection: GammaSection = {
  id: "timeline",
  sheet: "04_Timeline",
  title: label("Cronograma de tarefas"),
  columns: [
    { key: "task", label: label("Task"), type: "text", editable: true },
    { key: "start", label: label("Start"), type: "date", editable: true },
    { key: "end", label: label("End"), type: "date", editable: true },
    {
      key: "status",
      label: label("Status"),
      type: "status",
      editable: true,
      options: ["Not started", "Completed"],
    },
    { key: "notes", label: label("Notes"), type: "longtext", editable: true },
  ],
  rows: [
    {
      id: "task-1",
      values: {
        task: "Validate both municipalities",
        start: "2027-01-01",
        end: "2027-01-10",
        status: "Not started",
        notes: "Source evidence",
      },
      provenance: { sheet: "04_Timeline", row: 7 },
      recordKind: "planning",
    },
    {
      id: "task-2",
      values: {
        task: "Launch",
        start: "2027-01-11",
        end: "2027-02-10",
        status: "Completed",
        notes: null,
      },
      recordKind: "planning",
    },
  ],
};
function workbook(): GammaWorkbook {
  return {
    title: "GAMMA 2.0 WIP",
    source: {
      filename: "GAMMA_2.0_WorkInProgress.xlsx",
      sha256: "source-hash",
      sheets: GAMMA_MODULES.map(module => module.sheet),
    },
    sections: [
      structuredClone(taskSection),
      {
        id: "application",
        sheet: "12_Application",
        title: label("Candidaturas"),
        columns: [
          { key: "name", label: label("Name"), type: "text", editable: true },
        ],
        rows: [],
        templateRows: [
          { id: "template-1", recordKind: "template", values: { name: null } },
        ],
      },
      {
        id: "programme",
        sheet: "01_Programme",
        title: label("Parâmetros"),
        columns: [
          {
            key: "C",
            label: label("Ed. 2 proposal"),
            type: "date",
            editable: true,
          },
        ],
        rows: [
          {
            id: "programme-8",
            values: { C: 100000 },
            provenance: { sheet: "01_Programme", row: 8 },
          },
        ],
      },
    ],
  };
}
beforeEach(() => {
  vi.clearAllMocks();
  ui.role = "admin";
  ui.language = "pt";
  ui.all = true;
  ui.loading = false;
  ui.error = undefined;
  ui.data = {
    edition: {
      id: 1,
      name: "GAMMA 2.0 WIP",
      revision: 4,
      updatedAt: null,
      persisted: false,
      canEdit: true,
      canConfigure: true,
    },
    workbook: workbook(),
  };
  ui.save.mockResolvedValue({ edition: { revision: 5 } });
  ui.refetch.mockResolvedValue({ data: ui.data });
  vi.spyOn(window, "confirm").mockReturnValue(true);
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});
const viewTimeline = () => {
  fireEvent.change(screen.getByLabelText("Visão geral"), {
    target: { value: "timeline" },
  });
};
describe("GAMMA UI contracts", () => {
  it("only queries the corporate workspace and directs individual projects to All Projects", () => {
    ui.all = false;
    render(createElement(Gamma));
    expect(ui.query.mock.calls[0][1].enabled).toBe(false);
    fireEvent.click(
      screen.getByRole("button", { name: "Abrir GAMMA em Todos os Projetos" })
    );
    expect(ui.setProject).toHaveBeenCalledWith(null);
    expect(screen.queryByRole("navigation")).toBeNull();
  });
  it("denies PM read access rather than treating PM as administrator", () => {
    ui.role = "pm";
    render(createElement(Gamma));
    expect(ui.query.mock.calls[0][1].enabled).toBe(false);
    expect(screen.getByRole("alert").textContent).toContain("Acesso reservado");
  });
  it("shows source preparation rather than fake persisted or active status", () => {
    render(createElement(Gamma));
    expect(screen.getByText("Modelo de preparação do Excel")).toBeTruthy();
    expect(screen.queryByText("Guardado no servidor")).toBeNull();
    expect(screen.getByText(/primeira gravação aplica/)).toBeTruthy();
  });
  it("provides four primary groups and every workbook sheet through nested selectors", () => {
    render(createElement(Gamma));
    const nav = screen.getByRole("navigation");
    expect(within(nav).getAllByRole("button")).toHaveLength(4);
    for (const group of [
      "overview",
      "programme",
      "selection",
      "monitoring",
    ] as const) {
      fireEvent.click(
        within(nav).getByRole("button", { name: gammaText("pt", group) })
      );
      const options = Array.from(
        document.querySelectorAll("#gamma-module option")
      ).map(option => (option as HTMLOptionElement).value);
      expect(options).toEqual(
        GAMMA_MODULES.filter(module => moduleGroup(module.id) === group).map(
          module => module.id
        )
      );
    }
  });
  it("shows query errors with real retry, never a fake empty success", () => {
    ui.error = new Error("Database unavailable");
    ui.data = undefined;
    render(createElement(Gamma));
    expect(screen.getByRole("alert").textContent).toContain(
      "Não foi possível carregar"
    );
    fireEvent.click(screen.getByRole("button", { name: "Tentar novamente" }));
    expect(ui.refetch).toHaveBeenCalled();
    expect(screen.queryByRole("navigation")).toBeNull();
  });
  it("saves only modified cells against the opened edition revision", async () => {
    render(createElement(Gamma));
    viewTimeline();
    fireEvent.click(screen.getByRole("button", { name: "Editar task-1" }));
    fireEvent.change(screen.getByLabelText("Task"), {
      target: { value: "Confirmed local consultation" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Guardar alterações" }));
    await waitFor(() =>
      expect(ui.save).toHaveBeenCalledWith({
        editionId: 1,
        sectionId: "timeline",
        recordId: "task-1",
        values: { task: "Confirmed local consultation" },
        expectedRevision: 4,
      })
    );
    expect(ui.toast).toHaveBeenCalledWith("Guardado no servidor");
  });
  it("keeps the dirty drawer on revision conflicts without success toast", async () => {
    ui.save.mockRejectedValue({ data: { code: "CONFLICT" } });
    render(createElement(Gamma));
    viewTimeline();
    fireEvent.click(screen.getByRole("button", { name: "Editar task-1" }));
    fireEvent.change(screen.getByLabelText("Task"), {
      target: { value: "My retained draft" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Guardar alterações" }));
    await waitFor(() =>
      expect(screen.getByRole("alert").textContent).toContain(
        "Outra pessoa alterou"
      )
    );
    expect((screen.getByLabelText("Task") as HTMLInputElement).value).toBe(
      "My retained draft"
    );
    expect(ui.toast).not.toHaveBeenCalled();
  });
  it("confirms unsaved view changes and leaves the draft intact when declined", () => {
    render(createElement(Gamma));
    viewTimeline();
    fireEvent.click(screen.getByRole("button", { name: "Editar task-1" }));
    fireEvent.change(screen.getByLabelText("Task"), {
      target: { value: "Unsaved task" },
    });
    vi.mocked(window.confirm).mockReturnValue(false);
    fireEvent.click(screen.getByRole("button", { name: "Cancelar" }));
    expect(window.confirm).toHaveBeenCalled();
    expect((screen.getByLabelText("Task") as HTMLInputElement).value).toBe(
      "Unsaved task"
    );
  });
  it("lets Project Owners edit operational records but not programme configuration or editions", () => {
    ui.role = "dono_obra";
    ui.data.edition.canConfigure = false;
    render(createElement(Gamma));
    expect(screen.queryByRole("button", { name: "Nova edição" })).toBeNull();
    fireEvent.click(
      screen.getByRole("button", { name: "Programa", exact: true })
    );
    expect(screen.queryByRole("button", { name: "Novo registo" })).toBeNull();
    fireEvent.click(
      screen.getByRole("button", { name: "Visão geral", exact: true })
    );
    viewTimeline();
    expect(screen.getByRole("button", { name: "Novo registo" })).toBeTruthy();
  });
  it("excludes template applications and unknown finance actuals from dashboard totals", () => {
    const metrics = dashboardMetrics(workbook());
    expect(metrics.applications).toBe(0);
    expect(metrics.commitments).toBeNull();
    expect(metrics.payments).toBeNull();
    expect(metrics.completedTasks).toBe(1);
  });
  it("uses proportional date geometry and pure sorted upcoming milestones", () => {
    const w = workbook();
    const items = timelineItems(w);
    const geometry = timelineGeometry(items)!;
    expect(geometry.width(items[1].start!, items[1].end!)).toBeGreaterThan(
      geometry.width(items[0].start!, items[0].end!)
    );
    expect(upcomingMilestones(w, Date.parse("2027-01-01"))).toHaveLength(1);
    expect(upcomingMilestones(w, Date.parse("2027-03-01"))).toHaveLength(0);
  });
  it("exports real nullable values safely and supplies every UI label in English", () => {
    const section = structuredClone(taskSection);
    section.rows[0].values.task = "=HYPERLINK(unsafe)";
    const csv = csvExport(section, "en");
    expect(csv).toContain("'=HYPERLINK(unsafe)");
    expect(csv).toContain("04_Timeline");
    expect(csv).not.toContain("application/msword");
    for (const pair of Object.values(gammaCopy)) {
      expect(pair[0].length).toBeGreaterThan(0);
      expect(pair[1].length).toBeGreaterThan(0);
    }
    ui.language = "en";
    render(createElement(Gamma));
    expect(
      screen.getByRole("button", { name: "Overview", exact: true })
    ).toBeTruthy();
    expect(screen.getByText("Excel preparation template")).toBeTruthy();
  });
  it("shows all 21 coverage chapters and moves through adjacent chapters", () => {
    render(createElement(Gamma));
    const chapters = screen.getByRole("region", {
      name: "Capítulos do workbook",
    });
    expect(within(chapters).getAllByRole("button")).toHaveLength(23);
    expect(within(chapters).getAllByText("Sem registos criados")).toHaveLength(
      1
    );
    fireEvent.click(
      within(chapters).getByRole("button", { name: "Capítulo seguinte" })
    );
    expect(
      (document.getElementById("gamma-module") as HTMLSelectElement).value
    ).toBe("programme");
    fireEvent.click(
      within(chapters).getByRole("button", { name: "Capítulo anterior" })
    );
    expect(
      (document.getElementById("gamma-module") as HTMLSelectElement).value
    ).toBe("dashboard");
  });
  it("localizes statuses/filter labels, searches translated catalogues and preserves English free text", () => {
    render(createElement(Gamma));
    viewTimeline();
    const section = document.querySelector(
      '[data-section="timeline"]'
    ) as HTMLElement;
    expect(within(section).getAllByText("Por iniciar")).toHaveLength(2);
    expect(
      within(section).getByText("Validate both municipalities")
    ).toBeTruthy();
    fireEvent.change(
      within(section).getByLabelText("Pesquisar em todos os campos…"),
      { target: { value: "por iniciar" } }
    );
    expect(
      within(section).getByText("Validate both municipalities")
    ).toBeTruthy();
    expect(within(section).queryByText("Launch")).toBeNull();
    fireEvent.click(
      within(section).getByRole("button", { name: "Editar task-1" })
    );
    const status = screen.getByLabelText("Status") as HTMLSelectElement;
    expect(status.value).toBe("Not started");
    expect(status.options[1].textContent).toBe("Por iniciar");
    fireEvent.change(status, { target: { value: "Completed" } });
    fireEvent.click(screen.getByRole("button", { name: "Guardar alterações" }));
    expect(ui.save).toHaveBeenCalledWith(
      expect.objectContaining({ values: { status: "Completed" } })
    );
  });
  it("filters only records with empty inputs and jumps to the first missing field without marking it required", () => {
    render(createElement(Gamma));
    viewTimeline();
    fireEvent.change(screen.getByLabelText("Filtrar por preenchimento"), {
      target: { value: "missing" },
    });
    const section = document.querySelector(
      '[data-section="timeline"]'
    ) as HTMLElement;
    expect(
      within(section).queryByText("Validate both municipalities")
    ).toBeNull();
    fireEvent.click(
      within(section).getByRole("button", { name: "Editar task-2" })
    );
    fireEvent.click(
      screen.getByRole("button", { name: "Ir ao primeiro campo sem valor" })
    );
    expect(screen.getByLabelText("Notes")).toBeTruthy();
    expect(screen.queryByLabelText("Task")).toBeNull();
    expect(screen.getByLabelText("Notes").hasAttribute("required")).toBe(false);
  });
  it("does not expose a previous corporate record drawer after switching to an individual project", () => {
    const view = render(createElement(Gamma));
    viewTimeline();
    fireEvent.click(screen.getByRole("button", { name: "Editar task-1" }));
    ui.all = false;
    view.rerender(createElement(Gamma));
    expect(screen.queryByLabelText("Task")).toBeNull();
    expect(ui.query.mock.calls.at(-1)?.[1].enabled).toBe(false);
    expect(
      screen.getByRole("button", { name: "Abrir GAMMA em Todos os Projetos" })
    ).toBeTruthy();
  });
});
