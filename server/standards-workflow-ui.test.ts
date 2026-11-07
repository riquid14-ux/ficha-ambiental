// @vitest-environment jsdom
import React, { createElement } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderToStaticMarkup } from "react-dom/server";
import type {
  StandardAssessment,
  StandardDefinition,
  StandardEvidence,
  StandardPlan,
  StandardWorkspace,
} from "../shared/standards-types";
const ui = vi.hoisted(() => ({
  language: "pt",
  role: "admin",
  all: true,
  data: undefined as any,
  savePlan: vi.fn(),
  refetch: vi.fn(),
  query: vi.fn(),
  mutation: vi.fn(),
}));
vi.mock("@/contexts/LanguageContext", () => ({
  useLanguage: () => ({ language: ui.language }),
}));
vi.mock("@/_core/hooks/useAuth", () => ({
  useAuth: () => ({ user: { role: ui.role } }),
}));
vi.mock("@/contexts/ProjectContext", () => ({
  useProject: () => ({
    loading: false,
    isAllProjects: ui.all,
    activeProject: ui.all ? null : { id: 11, code: "P", name: "Project" },
    projects: [],
  }),
}));
vi.mock("@/components/AppLayout", () => ({
  default: ({ children }: any) => children,
}));
vi.mock("@/components/stand/StandPageHeader", () => ({
  StandPageHeader: ({ title }: any) => createElement("header", null, title),
}));
vi.mock("@/hooks/useBrandImage", () => ({ useBrandImage: () => ({}) }));
vi.mock("@/components/standards/StandardsRegister", () => ({
  StandardsRegister: ({ children }: any) => children,
}));
vi.mock("@/components/standards/StandardsDocuments", () => ({
  StandardsDocuments: () => null,
}));
vi.mock("@/components/standards/ProjectStandardsMatrix", () => ({
  default: () => null,
}));
vi.mock("@/components/standards/StandardsSnapshot", () => ({
  StandardsPrintReport: () => null,
  standardsSnapshotCsv: () => "",
}));
vi.mock("@/lib/trpc", () => ({
  trpc: {
    standards: {
      workspace: {
        useQuery: (...args: unknown[]) => {
          ui.query(...args);
          return { data: ui.data, isLoading: false, refetch: ui.refetch };
        },
      },
      saveAssessment: {
        useMutation: () => ({ isPending: false, mutateAsync: vi.fn() }),
      },
      saveJointAssessments: {
        useMutation: () => ({ isPending: false, mutateAsync: vi.fn() }),
      },
      saveRecommendation: {
        useMutation: () => ({ isPending: false, mutateAsync: vi.fn() }),
      },
      savePlan: {
        useMutation: () => {
          ui.mutation();
          return { isPending: false, mutateAsync: ui.savePlan };
        },
      },
    },
  },
}));
import Standards from "../client/src/pages/Standards";
import {
  goalDateInput,
  goalDateTimestamp,
  StandardsPlan,
} from "../client/src/components/standards/StandardsPlan";
import { StandardsSteps } from "../client/src/components/standards/StandardsSteps";
import {
  groupStandardSteps,
  latestStandardReview,
  standardStepRows,
  stepReference,
} from "../shared/standards-steps";
import { STANDARD_CATALOG } from "../shared/standards-catalog";
import {
  standardPlanModeText,
  standardsWorkflowUIText,
} from "../client/src/lib/standards-workflow-text";

const standard: StandardDefinition = {
  id: "iso-example",
  code: "ISO Example",
  edition: "2026",
  kind: "guidance",
  title: { pt: "Norma exemplo", en: "Example standard" },
  domain: { pt: "Exemplo", en: "Example" },
  summary: { pt: "Resumo", en: "Summary" },
  scopeNote: { pt: "Limites", en: "Limitations" },
  sources: [],
  requirements: [
    {
      id: "scope",
      clause: "4",
      familyKey: "context",
      title: { pt: "Definir âmbito", en: "Define scope" },
      overview: { pt: "Definir", en: "Define" },
      guideline: { pt: "Preparar", en: "Prepare" },
      evidence: [{ pt: "Mapa", en: "Map" }],
      priority: "high",
      phase: "strategy",
    },
    {
      id: "lead",
      clause: "5",
      familyKey: "leadership",
      title: { pt: "Rever política", en: "Review policy" },
      overview: { pt: "Rever", en: "Review" },
      guideline: { pt: "Rever", en: "Review" },
      evidence: [{ pt: "Política", en: "Policy" }],
      priority: "medium",
      phase: "strategy",
    },
  ],
};
const evidence: StandardEvidence = {
  id: 10,
  projectId: null,
  scopeKey: "corporate",
  title: "Policy",
  familyKey: "leadership",
  sourceUrl: "https://example.org/policy",
  sourceSystem: "SharePoint",
  version: null,
  owner: null,
  validUntil: null,
  createdBy: 1,
};
const assessment: StandardAssessment = {
  projectId: null,
  standardId: standard.id,
  requirementId: "lead",
  status: "verified",
  checkedEvidenceJson: "[0]",
  evidenceIdsJson: "[10]",
  notes: "Política revista pessoalmente com evidência válida.",
  gap: null,
  responsible: "Ana",
  dueAt: null,
  justification: null,
  reviewedBy: 1,
  reviewedAt: Date.UTC(2026, 10, 2),
};
const plan: StandardPlan = {
  id: 1,
  scopeKey: "corporate",
  standardId: standard.id,
  mode: "year",
  targetYear: 2027,
  targetAt: null,
  responsible: "Admin",
  notes: "Plano interno",
  startedAt: null,
  updatedBy: 1,
  updatedAt: new Date("2026-11-03T00:00:00Z"),
};
const workspace: StandardWorkspace = {
  catalog: [standard],
  assessments: [assessment],
  evidence: [evidence],
  projects: [],
  plans: [],
  canPlan: true,
  canRead: true,
  canWrite: true,
};

beforeEach(() => {
  vi.stubGlobal("React", React);
  vi.clearAllMocks();
  ui.language = "pt";
  ui.role = "admin";
  ui.all = true;
  ui.data = workspace;
  ui.savePlan.mockResolvedValue({ success: true });
  ui.refetch.mockResolvedValue({ data: workspace });
});
afterEach(cleanup);

async function openStandard() {
  const user = userEvent.setup();
  render(createElement(Standards));
  await user.click(
    screen.getByRole("button", { name: "Continuar: ISO Example" })
  );
  return user;
}

async function openDisclosure(name: string) {
  const summary = screen.getByText(name, { selector: "summary" });
  fireEvent.click(summary);
  // Explicitly model the native disclosure state in jsdom.
  const details = summary.parentElement as HTMLDetailsElement;
  details.open = true;
  fireEvent(details, new Event("toggle"));
  return details;
}

describe("Accurate reference steps", () => {
  it("groups numeric child clauses without inventing ISO 9001 titles", () => {
    expect(stepReference("6.1.3")).toEqual({
      key: "clause:6",
      reference: "6",
      kind: "clause",
    });
    expect(stepReference("7.2–7.3").reference).toBe("7");
    expect(stepReference("9–10 — Revisão e melhoria").reference).toBe("9–10");
    expect(stepReference("4/6").reference).toBe("4/6");
    expect(stepReference("4.2; 6.1; 8.1").reference).toBe("4.2; 6.1; 8.1");
    const risk = STANDARD_CATALOG.find(item => item.id === "iso-31000")!;
    const html = renderToStaticMarkup(
      createElement(StandardsSteps, {
        standard: risk,
        rows: standardStepRows(risk, [], []),
        evidence: [],
        onOpen: vi.fn(),
      })
    );
    expect(html).toContain("Cláusula 5");
    expect(html).not.toContain("Cláusula 5 — Liderança");
  });
  it("preserves technical parts and descriptive source sections exactly", () => {
    expect(
      stepReference("Part 3, power supplies and distribution")
    ).toMatchObject({ kind: "parts", reference: "3" });
    expect(stepReference("Parts 2–6, conformance")).toMatchObject({
      kind: "parts",
      reference: "2–6",
    });
    expect(stepReference("Part 1 and Part 7, resilience")).toMatchObject({
      kind: "parts",
      reference: "1 and Part 7",
    });
    expect(stepReference("Goal and scope definition")).toMatchObject({
      kind: "reference",
      reference: "Goal and scope definition",
    });
    for (const item of STANDARD_CATALOG) {
      const groups = groupStandardSteps(standardStepRows(item, [], []));
      expect(
        groups
          .flatMap(group => group.rows)
          .map(row => row.requirement.id)
          .sort()
      ).toEqual(item.requirements.map(row => row.id).sort());
    }
  });
  it("opens the first actionable step, with accurate pending and applicable summaries", async () => {
    const rows = standardStepRows(standard, [assessment], [evidence]);
    const onOpen = vi.fn();
    const user = userEvent.setup();
    render(
      createElement(StandardsSteps, {
        standard,
        rows,
        evidence: [evidence],
        onOpen,
      })
    );
    const first = screen.getByRole("button", { name: /Cláusula 4/ });
    const second = screen.getByRole("button", { name: /Cláusula 5/ });
    expect(first.getAttribute("aria-expanded")).toBe("true");
    expect(first.textContent).toContain("0 / 1");
    expect(first.textContent).toContain("1 pendentes");
    expect(second.getAttribute("aria-expanded")).toBe("false");
    expect(second.textContent).toContain("1 / 1");
    await user.click(
      screen.getByRole("button", { name: "Abrir requisito: Definir âmbito" })
    );
    expect(onOpen).toHaveBeenCalledWith(standard, standard.requirements[0]);
    await user.click(screen.getByRole("button", { name: "Recolher todas" }));
    expect(first.getAttribute("aria-expanded")).toBe("false");
    await user.selectOptions(screen.getByLabelText("Estado"), "not_reviewed");
    expect(screen.queryByRole("button", { name: /Cláusula 5/ })).toBeNull();
    expect(
      screen
        .getByRole("button", { name: /Cláusula 4/ })
        .getAttribute("aria-expanded")
    ).toBe("true");
    await user.click(screen.getByRole("button", { name: "Recolher todas" }));
    expect(
      screen
        .getByRole("button", { name: /Cláusula 4/ })
        .getAttribute("aria-expanded")
    ).toBe("false");
  });
  it("does not treat stale verification or project records as verified corporate reviews", () => {
    const rows = standardStepRows(
      standard,
      [
        assessment,
        {
          ...assessment,
          projectId: 11,
          requirementId: "scope",
          reviewedAt: Date.UTC(2099, 0, 1),
        },
      ],
      [{ ...evidence, validUntil: 1 }]
    );
    expect(
      groupStandardSteps(rows).reduce((sum, step) => sum + step.verified, 0)
    ).toBe(0);
    expect(rows[1].needsReview).toBe(true);
    expect(latestStandardReview(rows)?.assessment?.requirementId).toBe("lead");
    expect(rows[0].reviewed).toBe(false);
  });
});

describe("Administrative preparation goals", () => {
  it("does not write a goal when merely browsing or opening/cancelling its form", async () => {
    const user = await openStandard();
    expect(ui.savePlan).not.toHaveBeenCalled();
    expect(ui.mutation).not.toHaveBeenCalled();
    // jsdom does not reliably omit descendants of closed native details from role queries.
    expect(
      screen
        .getByText("Meta e datas", { selector: "summary" })
        .parentElement?.hasAttribute("open")
    ).toBe(false);
    const goals = await openDisclosure("Meta e datas");
    expect(ui.savePlan).not.toHaveBeenCalled();
    expect(ui.mutation).not.toHaveBeenCalled();
    expect(
      within(goals).getByRole("button", { name: "Definir meta" })
    ).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Definir meta" }));
    expect(
      screen
        .getAllByRole("radio")
        .every(input => !(input as HTMLInputElement).checked)
    ).toBe(true);
    await user.click(screen.getByRole("button", { name: "Cancelar" }));
    expect(ui.savePlan).not.toHaveBeenCalled();
  });
  it("supports any bounded year with a strict null corporate payload and refresh", async () => {
    const user = await openStandard();
    await openDisclosure("Meta e datas");
    await user.click(screen.getByRole("button", { name: "Definir meta" }));
    await user.click(screen.getByRole("radio", { name: /Ano/ }));
    fireEvent.change(screen.getByLabelText("Ano da meta"), {
      target: { value: "2034" },
    });
    await user.type(screen.getByLabelText("Responsável pela meta"), "  Ana  ");
    await user.type(
      screen.getByLabelText("Notas de planeamento"),
      "Preparar o âmbito"
    );
    await user.click(screen.getByRole("button", { name: "Guardar meta" }));
    await waitFor(() =>
      expect(ui.savePlan).toHaveBeenCalledWith({
        projectId: null,
        standardId: standard.id,
        mode: "year",
        targetYear: 2034,
        targetAt: null,
        responsible: "Ana",
        notes: "Preparar o âmbito",
        selected: false,
        mandatory: false,
        plannedStartAt: null,
      })
    );
    expect(ui.refetch).toHaveBeenCalled();
    expect(screen.queryByRole("radio")).toBeNull();
  });
  it("requires an exact date and persists UTC midnight without extra fields", async () => {
    const user = userEvent.setup();
    const onSaved = vi.fn().mockResolvedValue({});
    render(
      createElement(StandardsPlan, {
        standardId: standard.id,
        canPlan: true,
        onSaved,
      })
    );
    await user.click(screen.getByRole("button", { name: "Definir meta" }));
    await user.click(screen.getByRole("radio", { name: /Data exata/ }));
    expect(
      (screen.getByLabelText("Data da meta") as HTMLInputElement).required
    ).toBe(true);
    await user.click(screen.getByRole("button", { name: "Guardar meta" }));
    expect(ui.savePlan).not.toHaveBeenCalled();
    fireEvent.change(screen.getByLabelText("Data da meta"), {
      target: { value: "2028-02-29" },
    });
    await user.click(screen.getByRole("button", { name: "Guardar meta" }));
    await waitFor(() =>
      expect(ui.savePlan).toHaveBeenCalledWith({
        projectId: null,
        standardId: standard.id,
        mode: "date",
        targetYear: null,
        targetAt: Date.UTC(2028, 1, 29),
        responsible: null,
        notes: null,
        selected: false,
        mandatory: false,
        plannedStartAt: null,
      })
    );
    expect(onSaved).toHaveBeenCalledOnce();
    expect(goalDateTimestamp("2027-02-29")).toBeNull();
    expect(goalDateInput(goalDateTimestamp("2028-02-29"))).toBe("2028-02-29");
  });
  it.each(["now", "unscheduled"] as const)(
    "clears irrelevant target fields for %s",
    async mode => {
      const user = userEvent.setup();
      render(
        createElement(StandardsPlan, {
          standardId: standard.id,
          plan,
          canPlan: true,
          onSaved: vi.fn().mockResolvedValue({}),
        })
      );
      await user.click(screen.getByRole("button", { name: "Editar meta" }));
      await user.click(
        screen.getByRole("radio", {
          name: mode === "now" ? /Agora/ : /Sem meta/,
        })
      );
      await user.click(screen.getByRole("button", { name: "Guardar meta" }));
      await waitFor(() =>
        expect(ui.savePlan).toHaveBeenCalledWith({
          projectId: null,
          standardId: standard.id,
          mode,
          targetYear: null,
          targetAt: null,
          responsible: "Admin",
          notes: "Plano interno",
          selected: false,
          mandatory: false,
          plannedStartAt: null,
        })
      );
    }
  );
  it("shows goals to owners but no edit affordance or mutation hook", async () => {
    ui.role = "dono_obra";
    ui.data = { ...workspace, canPlan: false, plans: [plan] };
    await openStandard();
    const goals = await openDisclosure("Meta e datas");
    expect(screen.getByText(/Ano 2027/)).toBeTruthy();
    expect(within(goals).queryByRole("button", { name: /meta/ })).toBeNull();
    expect(screen.getByText(/Apenas a Administração/)).toBeTruthy();
    expect(ui.mutation).not.toHaveBeenCalled();
  });
  it("resets the draft when switching standards and retains server-only goals", async () => {
    const other = { ...standard, id: "other-standard", code: "ISO Other" };
    ui.data = { ...workspace, catalog: [standard, other], plans: [plan] };
    const user = await openStandard();
    await openDisclosure("Meta e datas");
    await user.click(screen.getByRole("button", { name: "Editar meta" }));
    await user.clear(screen.getByLabelText("Responsável pela meta"));
    await user.type(
      screen.getByLabelText("Responsável pela meta"),
      "Unsaved owner"
    );
    await user.selectOptions(screen.getByLabelText("Mudar de norma"), other.id);
    expect(screen.queryByRole("radio")).toBeNull();
    expect(
      screen
        .getByText("Meta e datas", { selector: "summary" })
        .parentElement?.hasAttribute("open")
    ).toBe(false);
    await openDisclosure("Meta e datas");
    await user.click(screen.getByRole("button", { name: "Definir meta" }));
    expect(
      (screen.getByLabelText("Responsável pela meta") as HTMLInputElement).value
    ).toBe("");
    expect(ui.savePlan).not.toHaveBeenCalled();
    await user.selectOptions(
      screen.getByLabelText("Mudar de norma"),
      standard.id
    );
    expect(screen.queryByRole("radio")).toBeNull();
    await openDisclosure("Meta e datas");
    expect(screen.getByText(/Ano 2027/)).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Editar meta" }));
    expect(
      (screen.getByLabelText("Responsável pela meta") as HTMLInputElement).value
    ).toBe("Admin");
    expect(ui.savePlan).not.toHaveBeenCalled();
  });
  it("keeps an actionable error after save failure and avoids fake confirmation", async () => {
    ui.savePlan.mockRejectedValue(new Error("Server rejected goal"));
    const user = await openStandard();
    await openDisclosure("Meta e datas");
    await user.click(screen.getByRole("button", { name: "Definir meta" }));
    await user.click(screen.getByRole("radio", { name: /Agora/ }));
    await user.click(screen.getByRole("button", { name: "Guardar meta" }));
    await waitFor(() =>
      expect(screen.getByRole("alert").textContent).toContain(
        "Server rejected goal"
      )
    );
    expect(screen.getByRole("button", { name: "Guardar meta" })).toBeTruthy();
    expect(ui.refetch).not.toHaveBeenCalled();
  });
});

describe("Focused corporate workspace", () => {
  it("shows latest human review and real attention counts without made-up findings", async () => {
    ui.data = {
      ...workspace,
      projects: [{ id: 11, code: "P", name: "Project" }],
      assessments: [
        assessment,
        {
          ...assessment,
          projectId: 11,
          requirementId: "scope",
          notes: "Project confidential",
        },
      ],
      evidence: [
        evidence,
        { ...evidence, id: 11, projectId: 11, title: "Project document" },
      ],
    };
    const user = await openStandard();
    const header = screen
      .getByRole("heading", { level: 2, name: "ISO Example" })
      .closest("header")!;
    expect(header.textContent).toContain("1 / 2 checkpoints verificados");
    expect(header.textContent).toContain("1 em aberto");
    const pending = screen.getByRole("button", { name: /Cláusula 4/ });
    const verified = screen.getByRole("button", { name: /Cláusula 5/ });
    expect(pending.textContent).toContain("0 / 1");
    expect(pending.textContent).toContain("1 pendentes");
    expect(verified.textContent).toContain("1 / 1");
    expect(screen.queryByText(/Minor|Major/i)).toBeNull();
    expect(screen.queryByText("100%")).toBeNull();
    expect(screen.queryByText("Project confidential")).toBeNull();
    expect(screen.queryByText("Project document")).toBeNull();
    expect(
      screen.getByText("Preparação interna · não é certificação externa.")
    ).toBeTruthy();
    await user.click(verified);
    const reviewedRow = screen
      .getByRole("button", { name: "Abrir requisito: Rever política" })
      .closest(".std-checkpoint")!;
    expect(reviewedRow.textContent).toContain("02/11/2026");
    await user.click(
      within(reviewedRow).getByRole("button", {
        name: "Abrir requisito: Rever política",
      })
    );
    let dialog = screen.getByRole("dialog");
    await user.click(
      within(dialog).getByRole("tab", { name: "Ajuda e histórico" })
    );
    const latest = within(dialog).getByRole("region", {
      name: "Última avaliação",
    });
    expect(latest.textContent).toContain("Política revista pessoalmente");
    expect(latest.textContent).toContain("02/11/2026");
    expect(dialog.textContent).not.toContain("Project confidential");
    await user.click(
      within(dialog).getAllByRole("button", { name: "Fechar", exact: true })[0]
    );
    await user.click(
      screen.getByRole("button", { name: "Abrir requisito: Definir âmbito" })
    );
    dialog = screen.getByRole("dialog");
    expect(
      within(dialog).getByRole("heading", { name: "Definir âmbito" })
    ).toBeTruthy();
    expect(dialog.textContent).toContain("Corporativo · Todos os Projetos");
    expect(dialog.textContent).not.toContain("Project confidential");
    expect(dialog.textContent).not.toContain("Project document");
  });
  it.each(["pm", "raa"])(
    "disables confidential ISO queries and goals for %s",
    role => {
      ui.role = role;
      render(createElement(Standards));
      expect(ui.query).toHaveBeenCalledWith(
        {},
        expect.objectContaining({ enabled: false })
      );
      expect(screen.queryByText("ISO Example")).toBeNull();
      expect(ui.mutation).not.toHaveBeenCalled();
      expect(screen.getByText("Acesso ISO corporativo restrito")).toBeTruthy();
    }
  );
  it("makes no corporate ISO query or plan mutation in an individual project", () => {
    ui.all = false;
    render(createElement(Standards));
    expect(ui.query).not.toHaveBeenCalled();
    expect(ui.mutation).not.toHaveBeenCalled();
  });
  it("provides both languages for all local feature text and goal modes", () => {
    for (const vocabulary of [standardsWorkflowUIText, standardPlanModeText])
      for (const text of Object.values(vocabulary)) {
        expect(text.pt.trim()).not.toBe("");
        expect(text.en.trim()).not.toBe("");
      }
  });
});
