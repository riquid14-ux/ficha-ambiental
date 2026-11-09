// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import React, { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
const ui = vi.hoisted(() => ({
  language: "pt",
  role: "admin",
  isAllProjects: true,
  data: undefined as any,
  matrixData: undefined as any,
  workspaceQuery: vi.fn(),
  matrixQuery: vi.fn(),
  registerQuery: vi.fn(),
  configureMatrix: vi.fn(),
  saveMatrixCell: vi.fn(),
  saveAssessment: vi.fn(),
  saveEvidence: vi.fn(),
  analyse: vi.fn(),
  extractPdf: vi.fn(),
}));
vi.mock("@/_core/hooks/useAuth", () => ({
  useAuth: () => ({ user: { role: ui.role } }),
}));
vi.mock("@/contexts/LanguageContext", () => ({
  useLanguage: () => ({ language: ui.language }),
}));
vi.mock("@/contexts/ProjectContext", () => ({
  useProject: () => ({
    loading: false,
    isAllProjects: ui.isAllProjects,
    activeProject: ui.isAllProjects
      ? null
      : { id: 1, code: "A", name: "Project A", enabledModules: null },
    projects: [
      { id: 1, code: "A", name: "Project A" },
      { id: 2, code: "B", name: "Project B" },
    ],
  }),
}));
vi.mock("@/components/AppLayout", () => ({
  default: ({ children }: any) => children,
}));
vi.mock("@/components/stand/StandPageHeader", () => ({
  StandPageHeader: ({ title, description, context, actions }: any) =>
    createElement("header", null, title, description, context, actions),
}));
vi.mock("@/hooks/useBrandImage", () => ({ useBrandImage: () => ({}) }));
vi.mock("@/lib/trpc", () => ({
  trpc: {
    standards: {
      workspace: {
        useQuery: (...args: unknown[]) => {
          ui.workspaceQuery(...args);
          return {
            data: ui.data,
            isLoading: false,
            refetch: async () => ({ data: ui.data }),
          };
        },
      },
      saveAssessment: {
        useMutation: () => ({
          isPending: false,
          mutateAsync: ui.saveAssessment,
        }),
      },
      saveJointAssessments: {
        useMutation: () => ({ isPending: false, mutateAsync: vi.fn() }),
      },
      saveEvidence: {
        useMutation: () => ({ isPending: false, mutateAsync: ui.saveEvidence }),
      },
      analyse: {
        useMutation: () => ({ isPending: false, mutateAsync: ui.analyse }),
      },
      extractPdf: {
        useMutation: () => ({ isPending: false, mutateAsync: ui.extractPdf }),
      },
    },
    projectStandards: {
      workspace: {
        useQuery: (...args: unknown[]) => {
          ui.matrixQuery(...args);
          return {
            data: ui.matrixData,
            isLoading: false,
            refetch: async () => ({ data: ui.matrixData }),
          };
        },
      },
      configure: {
        useMutation: () => ({ isPending: false, mutateAsync: ui.configureMatrix }),
      },
      saveCell: {
        useMutation: () => ({ isPending: false, mutateAsync: ui.saveMatrixCell }),
      },
    },
    standardsRegister: {
      workspace: {
        useQuery: (...args: unknown[]) => {
          ui.registerQuery(...args);
          return {
            data: { records: [], dossiers: [], canWrite: true },
            isLoading: false,
            refetch: vi.fn(),
          };
        },
      },
      save: { useMutation: () => ({ isPending: false, mutate: vi.fn() }) },
    },
  },
}));
import Standards from "../client/src/pages/Standards";
import { StandardsPrintReport } from "../client/src/components/standards/StandardsSnapshot";
import type {
  StandardAssessment,
  StandardDefinition,
  StandardEvidence,
  StandardWorkspace,
} from "../shared/standards-types";
import {
  STANDARD_FAMILIES,
  STANDARD_STATUSES,
} from "../shared/standards-types";
import {
  standardFamilyText,
  standardKindText,
  standardPhaseText,
  standardStatusText,
  standardsText,
  standardsUIText,
} from "../client/src/lib/standards-ui-text";
import { standardsSnapshotCsv } from "../client/src/components/standards/StandardsSnapshot";
import {
  dateInput,
  dateTimestamp,
  evidenceIsCurrent,
  isSafeHttps,
} from "../client/src/components/standards/StandardsPrimitives";
import type { MatrixWorkspace } from "../shared/project-standards-matrix";

const standard: StandardDefinition = {
  id: "iso-example",
  code: "ISO Example",
  edition: "2026",
  kind: "guidance",
  title: { pt: "Título", en: "Title" },
  domain: { pt: "Domínio", en: "Domain" },
  summary: { pt: "Resumo", en: "Summary" },
  scopeNote: { pt: "Guia original", en: "Original guide" },
  sources: [],
  requirements: [
    {
      id: "scope",
      clause: "4",
      familyKey: "context",
      title: { pt: "Definir âmbito", en: "Define scope" },
      overview: { pt: "Rever o âmbito", en: "Review scope" },
      guideline: { pt: "Criar registo", en: "Create record" },
      evidence: [{ pt: "Mapa", en: "Map" }],
      priority: "high",
      phase: "strategy",
    },
  ],
};
const now = Date.UTC(2026, 10, 3);
const evidence: StandardEvidence = {
  id: 10,
  projectId: null,
  title: "Scope map",
  familyKey: "context",
  sourceUrl: "https://example.org/map",
  sourceSystem: "SharePoint",
  version: "1",
  owner: "Reviewer",
  validUntil: null,
  createdBy: 1,
};
const assessment: StandardAssessment = {
  projectId: null,
  standardId: standard.id,
  requirementId: "scope",
  status: "verified",
  checkedEvidenceJson: "[0]",
  evidenceIdsJson: "[10]",
  notes: "Reviewed source scope and confirmed evidence.",
  gap: null,
  responsible: '=HYPERLINK("https://example.org")',
  dueAt: null,
  justification: null,
  reviewedBy: 1,
  reviewedAt: now - 1000,
};
const workspace: StandardWorkspace = {
  catalog: [standard],
  projects: [
    { id: 1, code: "A", name: "Project A" },
    { id: 2, code: "B", name: "Project B" },
  ],
  scope: "corporate",
  canRead: true,
  assessments: [assessment],
  evidence: [evidence],
  canWrite: true,
};

const matrixWorkspace = (): MatrixWorkspace => ({
  config: {
    rows: [{ id: "fixture-element", label: "Elemento sintético", area: "agua" }],
    columns: [],
    includeLeed: false,
  },
  cells: {},
  revision: 0,
  canConfigure: false,
  canWrite: false,
  leed: null,
  isoOptions: [],
  updatedAt: null,
});

beforeEach(() => {
  vi.stubGlobal("React", React);
  ui.language = "pt";
  ui.role = "admin";
  ui.isAllProjects = true;
  ui.data = workspace;
  ui.matrixData = matrixWorkspace();
  vi.clearAllMocks();
  ui.analyse.mockResolvedValue({
    summary: "Support found",
    findings: [],
    limitation: "No certification",
  });
});
afterEach(cleanup);

async function openDisclosure(name: string) {
  const summary = screen.getByText(name, { selector: "summary" });
  fireEvent.click(summary);
  // jsdom may not dispatch the native details toggle that mounts the register.
  const details = summary.parentElement as HTMLDetailsElement;
  details.open = true;
  fireEvent(details, new Event("toggle"));
  return details;
}

describe("Standards feature vocabulary", () => {
  it("provides both languages for every UI and enum label", () => {
    for (const vocabulary of [
      standardsUIText,
      standardStatusText,
      standardKindText,
      standardPhaseText,
      standardFamilyText,
    ])
      for (const entry of Object.values(vocabulary)) {
        expect(entry.pt.trim()).not.toBe("");
        expect(entry.en.trim()).not.toBe("");
      }
    expect(Object.keys(standardFamilyText)).toEqual([...STANDARD_FAMILIES]);
    expect(Object.keys(standardStatusText)).toEqual([...STANDARD_STATUSES]);
    expect(standardsText("en")("title")).toBe("Standards");
  });
  it("interpolates counts and communicates the certification boundary", () => {
    expect(standardsText("en")("potentialReuse", { count: 7 })).toBe(
      "Potential reuse across 7 checkpoints"
    );
    expect(standardsText("en")("boundary")).toContain("not certification");
    expect(standardsText("pt")("boundary")).toContain("Não é uma certificação");
  });
});

describe("Standards snapshot", () => {
  it("escapes formulas and quotes in corporate human-authored fields", () => {
    const csv = standardsSnapshotCsv(workspace, null, "en", now);
    expect(csv).toContain('"\'=HYPERLINK(""https://example.org"")"');
    expect(csv.startsWith("\uFEFF")).toBe(true);
    expect(csv.endsWith("\r\n")).toBe(true);
  });
  it("exports one corporate row per checkpoint, regardless of building count", () => {
    const mixed = {
      ...workspace,
      assessments: [
        assessment,
        { ...assessment, projectId: 2, notes: "Project confidential" },
      ],
      evidence: [
        evidence,
        { ...evidence, id: 11, projectId: 2, title: "Project document" },
      ],
    };
    const csv = standardsSnapshotCsv(mixed, null, "en", now);
    const rows = csv.trimEnd().split("\r\n");
    expect(rows).toHaveLength(2);
    expect(rows[1]).toContain('"Corporate · All Projects"');
    expect(rows[1]).toContain('"Verified","Yes"');
    expect(rows[1]).toContain('"1","1","1","0","100","0","0","0"');
    expect(csv).not.toContain("Project A");
    expect(csv).not.toContain("Project B");
    expect(csv).not.toContain("Project confidential");
    expect(standardsSnapshotCsv(mixed, undefined, "en", now)).toBe(csv);
  });
  it("has no individual ISO export or confidential export for denied readers", () => {
    for (const csv of [
      standardsSnapshotCsv(workspace, 1, "pt", now),
      standardsSnapshotCsv({ ...workspace, canRead: false }, null, "pt", now),
    ]) {
      expect(csv.trimEnd().split("\r\n")).toHaveLength(1);
      expect(csv).not.toContain("Definir âmbito");
      expect(csv).not.toContain("Scope map");
    }
  });
  it("prints a corporate report once, without project sections", () => {
    const html = renderToStaticMarkup(
      createElement(StandardsPrintReport, {
        workspace,
        projectId: null,
        language: "pt",
      })
    );
    expect(html).toContain("Corporativo · Todos os Projetos");
    expect(html.match(/Definir âmbito/g)).toHaveLength(1);
    expect(html).not.toContain("Project A");
    expect(
      renderToStaticMarkup(
        createElement(StandardsPrintReport, {
          workspace: { ...workspace, canRead: false },
          language: "pt",
        })
      )
    ).toBe("");
  });
});

describe("Corporate ISO workspace UI", () => {
  it.each(["admin", "dono_obra"])(
    "shows editable corporate cards for %s and counts checkpoints once",
    async role => {
      ui.role = role;
      ui.data = {
        ...workspace,
        assessments: [
          assessment,
          { ...assessment, projectId: 2, status: "not_started" },
        ],
        evidence: [evidence, { ...evidence, id: 11, projectId: 2 }],
      };
      const user = userEvent.setup();
      const { container } = render(createElement(Standards));
      expect(ui.workspaceQuery).toHaveBeenCalledWith(
        {},
        expect.objectContaining({ enabled: true })
      );
      expect(screen.getByText("Start Campus · Corporativo")).toBeTruthy();
      const continueButton = screen.getByRole("button", {
        name: "Continuar: ISO Example",
      });
      const card = continueButton.closest("article")!;
      expect(container.querySelectorAll(".std-corporate-option")).toHaveLength(
        1
      );
      expect(within(card).queryByText("1 / 1 verificados")).toBeNull();
      expect(card.closest("section")?.getAttribute("aria-label")).toBe(
        "Standards possíveis"
      );
      expect(container.querySelector(".standards-stat-grid")).toBeNull();
      expect(screen.queryByText("Project A")).toBeNull();
      expect(screen.queryByText("Project B")).toBeNull();
      expect(screen.queryByText("Prontidão por projeto e norma")).toBeNull();
      expect(ui.registerQuery).not.toHaveBeenCalled();
      expect(ui.matrixQuery).not.toHaveBeenCalled();
      await user.click(continueButton);
      expect(
        within(
          container.querySelector(".std-simple-detail-header") as HTMLElement
        ).getByText("1 / 1", { selector: "strong" })
      ).toBeTruthy();
      await user.click(
        screen.getByRole("button", { name: /Abrir requisito: Definir âmbito/ })
      );
      const dialog = screen.getByRole("dialog");
      expect(dialog.textContent).toContain("Corporativo · Todos os Projetos");
      expect(
        within(dialog)
          .getByLabelText(/Estado ·/)
          .hasAttribute("disabled")
      ).toBe(false);
      expect(
        within(dialog).getByRole("button", { name: "Guardar verificação" })
      ).toBeTruthy();
    }
  );
  it.each(["admin", "dono_obra", "pm", "raa"])(
    "keeps only the project matrix for %s without corporate ISO or register requests",
    role => {
      ui.role = role;
      ui.isAllProjects = false;
      // Match the real router: only Admin can configure/write project cells.
      ui.matrixData = {
        ...matrixWorkspace(),
        canConfigure: role === "admin",
        canWrite: role === "admin",
      };
      const html = renderToStaticMarkup(createElement(Standards));
      expect(ui.workspaceQuery).not.toHaveBeenCalled();
      expect(ui.registerQuery).not.toHaveBeenCalled();
      expect(ui.matrixQuery).toHaveBeenCalledWith(
        { projectId: 1 },
        expect.objectContaining({ staleTime: 30000, retry: 1 })
      );
      expect(html).toContain("Matriz de Standards por área");
      expect(html).toContain("A · Project A");
      expect(html).toContain("Elemento sintético");
      expect(html).toContain("Sem limiar comparável");
      if (role === "admin") expect(html).toContain("Definições da matriz");
      else expect(html).not.toContain("Definições da matriz");
      expect(html).not.toContain("ISO Example");
      expect(html).not.toContain("Scope map");
      expect(html).not.toContain("Project B");
      expect(html).not.toContain("Checkpoints verificados");
      expect(html).not.toContain("Documentos comuns");
      expect(html).not.toContain("Exportar snapshot CSV");
      expect(html).not.toContain("Abrir Normas ISO");
      expect(ui.configureMatrix).not.toHaveBeenCalled();
      expect(ui.saveMatrixCell).not.toHaveBeenCalled();
      expect(ui.saveAssessment).not.toHaveBeenCalled();
      expect(ui.saveEvidence).not.toHaveBeenCalled();
      expect(ui.analyse).not.toHaveBeenCalled();
    }
  );
  it.each(["pm", "raa"])(
    "shows an access notice rather than false readiness or records for %s",
    async role => {
      ui.role = role;
      ui.data = { ...workspace, canRead: false, canWrite: false };
      const { container } = render(createElement(Standards));
      expect(ui.workspaceQuery).toHaveBeenCalledWith(
        {},
        expect.objectContaining({ enabled: false })
      );
      expect(
        screen.getByText(standardsText("pt")("corporateAccessTitle"))
      ).toBeTruthy();
      expect(screen.queryByRole("tab")).toBeNull();
      expect(screen.queryByText("Opções", { selector: "summary" })).toBeNull();
      expect(container.textContent).not.toContain("ISO Example");
      expect(container.textContent).not.toContain("Scope map");
      expect(container.textContent).not.toContain("0%");
      expect(container.textContent).not.toContain("Checkpoints verificados");
      expect(
        screen.queryByRole("button", { name: "Exportar snapshot CSV" })
      ).toBeNull();
      expect(ui.registerQuery).not.toHaveBeenCalled();
      const register = await openDisclosure("Outros referenciais e registos");
      expect(
        within(register).getByRole("button", { name: /Planeamento/ })
      ).toBeTruthy();
      expect(ui.registerQuery).toHaveBeenCalledWith({}, expect.any(Object));
      expect(container.textContent).not.toContain("ISO Example");
      expect(container.textContent).not.toContain("Scope map");
      expect(
        screen.queryByRole("button", { name: "Exportar snapshot CSV" })
      ).toBeNull();
    }
  );
  it("opens a corporate checkpoint and saves its assessment with projectId null", async () => {
    ui.data = {
      ...workspace,
      assessments: [{ ...assessment, status: "in_progress" }],
    };
    const user = userEvent.setup();
    render(createElement(Standards));
    await user.click(
      screen.getByRole("button", { name: "Continuar: ISO Example" })
    );
    await user.click(
      screen.getByRole("button", { name: "Abrir requisito: Definir âmbito" })
    );
    expect(screen.getByRole("dialog").textContent).toContain(
      "Corporativo · Todos os Projetos"
    );
    await user.click(screen.getByRole("button", { name: "Guardar avaliação" }));
    await waitFor(() =>
      expect(ui.saveAssessment).toHaveBeenCalledWith(
        expect.objectContaining({
          projectId: null,
          standardId: "iso-example",
          requirementId: "scope",
        })
      )
    );
  });
  it("registers a shared document once using corporate projectId null", async () => {
    const user = userEvent.setup();
    render(createElement(Standards));
    await user.click(screen.getByRole("tab", { name: /Documentos comuns/ }));
    expect(screen.getByText("Scope map")).toBeTruthy();
    await user.click(
      screen.getByRole("button", { name: "Registar referência" })
    );
    await user.type(
      screen.getByLabelText("Título do documento"),
      "Corporate policy"
    );
    await user.type(
      screen.getByLabelText("Ligação ao original (HTTPS)"),
      "https://example.org/policy"
    );
    await user.type(screen.getByLabelText("Sistema de origem"), "SharePoint");
    await user.click(
      screen.getByRole("button", { name: "Guardar referência" })
    );
    await waitFor(() =>
      expect(ui.saveEvidence).toHaveBeenCalledWith(
        expect.objectContaining({ projectId: null, title: "Corporate policy" })
      )
    );
  });
  it("opens corporate AI analysis and sends projectId null", async () => {
    const user = userEvent.setup();
    render(createElement(Standards));
    await user.click(
      screen.getByRole("button", { name: "Continuar: ISO Example" })
    );
    await user.click(
      screen.getByRole("button", { name: "Abrir requisito: Definir âmbito" })
    );
    await user.click(screen.getByRole("tab", { name: "Analisar conteúdo" }));
    await user.click(
      screen.getByRole("checkbox", { name: /Tenho autorização/ })
    );
    fireEvent.change(screen.getByLabelText("Texto do documento"), {
      target: {
        value:
          "A complete corporate policy and scope reviewed for this checkpoint.",
      },
    });
    await user.click(
      screen.getByRole("button", { name: "Analisar suporte e lacunas" })
    );
    await waitFor(() =>
      expect(ui.analyse).toHaveBeenCalledWith(
        expect.objectContaining({
          projectId: null,
          standardId: "iso-example",
          requirementId: "scope",
        })
      )
    );
  });
});

describe("Standards reference and date controls", () => {
  it("accepts only HTTPS sources without embedded credentials", () => {
    expect(isSafeHttps("https://example.org/document")).toBe(true);
    expect(isSafeHttps("javascript:alert(1)")).toBe(false);
    expect(isSafeHttps("https://user:password@example.org")).toBe(false);
    expect(isSafeHttps("http://example.org")).toBe(false);
  });
  it("invalidates expired evidence without changing the saved status", () => {
    expect(evidenceIsCurrent(evidence, now)).toBe(true);
    expect(evidenceIsCurrent({ ...evidence, validUntil: now }, now)).toBe(
      false
    );
    expect(evidenceIsCurrent({ ...evidence, validUntil: now + 1 }, now)).toBe(
      true
    );
  });
  it("round-trips a local due-date control as an epoch timestamp", () => {
    expect(dateInput(dateTimestamp("2026-11-03"))).toBe("2026-11-03");
    expect(dateTimestamp("")).toBeNull();
  });
});
