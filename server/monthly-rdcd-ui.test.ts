// @vitest-environment jsdom
import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { Packer } from "docx";
const ui = vi.hoisted(() => ({
  reports: [] as any[],
  compilation: undefined as any,
  drafts: [] as any[],
  query: vi.fn(),
  save: vi.fn(),
  saveAs: vi.fn(),
  toast: vi.fn(),
  word: undefined as any,
}));
vi.mock("@/_core/hooks/useAuth", () => ({
  useAuth: () => ({ user: { id: 1, role: "admin" } }),
}));
vi.mock("@/contexts/LanguageContext", () => ({
  useLanguage: () => ({ language: "pt", t: (text: string) => text }),
}));
vi.mock("@/contexts/ProjectContext", () => ({
  useProject: () => ({
    activeProject: { id: 2, code: "SIN02", name: "Projeto dois" },
    projects: [
      { id: 1, code: "SIN01", name: "Operação" },
      { id: 2, code: "SIN02", name: "Projeto dois" },
    ],
  }),
}));
vi.mock("@/components/AppLayout", () => ({
  default: ({ children }: any) => children,
}));
vi.mock("@/hooks/useBrandImage", () => ({ useBrandImage: () => ({}) }));
vi.mock("@/components/stand/StandPageHeader", () => ({
  StandPageHeader: ({ title, children }: any) =>
    React.createElement("header", null, title, children),
}));
vi.mock("sonner", () => ({
  toast: { error: ui.toast, success: vi.fn(), info: vi.fn() },
}));
vi.mock("file-saver", () => ({ saveAs: ui.saveAs }));
vi.mock("@/lib/trpc", () => ({
  trpc: {
    useUtils: () => ({ rdcd: { list: { invalidate: vi.fn() } } }),
    projects: { list: { useQuery: () => ({ data: [] }) } },
    monthlyInspection: {
      list: { useQuery: () => ({ data: ui.reports, isLoading: false }) },
      compile: {
        useQuery: (input: any, options: any) => {
          ui.query(input, options);
          return {
            data: options.enabled ? ui.compilation : undefined,
            isFetching: false,
          };
        },
      },
    },
    rdcd: {
      list: { useQuery: () => ({ data: ui.drafts }) },
      wasteRows: { useQuery: () => ({ data: [] }) },
      save: { useMutation: () => ({ mutateAsync: ui.save }) },
      uploadLogo: { useMutation: () => ({}) },
      uploadFigure: { useMutation: () => ({}) },
    },
    monitoringPlans: { list: { useQuery: () => ({ data: [] }) } },
    phaseEvidence: { list: { useQuery: () => ({ data: [] }) } },
    phaseMeasures: { transitionReport: { useQuery: () => ({}) } },
    operation: { overview: { useQuery: () => ({}) } },
  },
}));
import RDCD from "../client/src/pages/RDCD";

const next = () =>
  fireEvent.click(screen.getByRole("button", { name: /Seguinte/ }));
async function enterSources() {
  render(React.createElement(RDCD));
  await waitFor(() => expect(screen.getByText("Projeto dois")).toBeTruthy());
  expect(screen.queryByText("Operação")).toBeNull();
  next();
  fireEvent.change(screen.getByLabelText("Mês de início"), {
    target: { value: "2025-10" },
  });
  fireEvent.change(screen.getByLabelText("Mês de fim"), {
    target: { value: "2026-03" },
  });
  next();
  await waitFor(() =>
    expect(screen.getByText("Relatórios mensais de fiscalização")).toBeTruthy()
  );
}
const fixture = () => {
  const keys = [
    "2025-10",
    "2025-11",
    "2025-12",
    "2026-01",
    "2026-02",
    "2026-03",
  ];
  ui.reports = keys.map((key, i) => ({
    id: i + 1,
    projectId: 2,
    year: Number(key.slice(0, 4)),
    month: Number(key.slice(5)),
    status: "finalized",
    revision: 7,
    finalizedAt: 1,
    summary: `Resumo mensal ${i + 1}`,
  }));
  ui.reports.push({
    ...ui.reports[0],
    id: 90,
    status: "draft",
    summary: "Origem draft não elegível",
  });
  ui.compilation = {
    project: { id: 2 },
    period: { startMonth: keys[0], endMonth: keys[5] },
    months: ui.reports
      .filter(r => r.status === "finalized")
      .map(r => ({ ...r, conclusion: "Conclusão fiscalização" })),
    missingMonths: [],
    measures: [
      {
        id: 101,
        number: "A.2",
        sectionName: "Água",
        description: "Medida mensal snapshot",
        monthly: ui.reports
          .filter(r => r.status === "finalized")
          .map(r => ({
            reportId: r.id,
            year: r.year,
            month: r.month,
            status: r.id === 2 ? "NC" : "C",
            comment: `Decisão RAA ${r.id}`,
          })),
        evidence: [],
      },
    ],
  };
};
beforeEach(() => {
  vi.clearAllMocks();
  vi.stubGlobal("React", React);
  fixture();
  ui.drafts = [];
  ui.save.mockResolvedValue({ id: 44, created: true });
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: false }));
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("RDCD mensal — percurso funcional", () => {
  it("seleciona só finalizados e guarda meses/IDs, mantendo campos compatíveis", async () => {
    await enterSources();
    expect(
      (
        screen.getByRole("checkbox", {
          name: "2025-10 · Relatório #90",
        }) as HTMLInputElement
      ).getAttribute("data-disabled")
    ).not.toBeNull();
    expect(ui.query.mock.lastCall?.[0]).toEqual({
      projectId: 2,
      startMonth: "2025-10",
      endMonth: "2026-03",
      reportIds: [1, 2, 3, 4, 5, 6],
    });
    fireEvent.click(screen.getByRole("button", { name: "Guardar rascunho" }));
    await waitFor(() => expect(ui.save).toHaveBeenCalled());
    expect(ui.save.mock.lastCall?.[0]).toMatchObject({
      sourceType: "monthly_inspection",
      startMonth: "2025-10",
      endMonth: "2026-03",
      monthlyReportIds: [1, 2, 3, 4, 5, 6],
      reportYear: 2025,
      startWeek: 1,
      endWeek: 53,
    });
  });
  it("mantém comentários/NC no preview e no XML DOCX, mesmo com nota editorial", async () => {
    await enterSources();
    fireEvent.change(screen.getByLabelText("Nota editorial opcional"), {
      target: { value: "Nota humana distinta" },
    });
    fireEvent.click(
      screen.getByRole("button", { name: /Completar capítulos/ })
    );
    const preview = document.querySelector(
      ".rdcd-full-document"
    ) as HTMLElement;
    expect(
      within(preview).getAllByText("Decisão RAA 2").length
    ).toBeGreaterThan(0);
    expect(within(preview).getAllByText("Não Conforme").length).toBeGreaterThan(
      0
    );
    expect(
      within(preview).getAllByText("Nota humana distinta").length
    ).toBeGreaterThan(0);
    fireEvent.click(screen.getByRole("button", { name: /Rever emissão/ }));
    const original = Packer.toBlob.bind(Packer);
    vi.spyOn(Packer, "toBlob").mockImplementation(async doc => {
      ui.word = doc;
      return original(doc);
    });
    fireEvent.click(screen.getByRole("button", { name: "Gerar RDCD (.docx)" }));
    await waitFor(() => expect(ui.saveAs).toHaveBeenCalled(), {
      timeout: 10000,
    });
    const xml = Packer.compiler
      .compile(ui.word, false)
      .file("word/document.xml")!;
    const text = await xml.async("string");
    expect(text).toContain(
      "Anexo I — Ficha Semestral Compilada da Fiscalização Mensal"
    );
    expect(text).toContain("2025-11 · #2: Não Conforme — Decisão RAA 2");
    expect(text).toContain("Nota humana distinta");
    expect(text).not.toContain("Ficha Semanal");
    expect(ui.saveAs.mock.lastCall?.[1]).toContain("2025-10_2026-03.docx");
  });
  it("permite guardar quando se retira um mês, mas bloqueia a emissão", async () => {
    await enterSources();
    fireEvent.click(
      screen.getByRole("checkbox", { name: "2026-03 · Relatório #6" })
    );
    expect(ui.query.mock.lastCall?.[0].reportIds).toEqual([1, 2, 3, 4, 5]);
    fireEvent.click(screen.getByRole("button", { name: "Guardar rascunho" }));
    await waitFor(() => expect(ui.save).toHaveBeenCalled());
    fireEvent.click(
      screen.getByRole("button", { name: /Completar capítulos/ })
    );
    fireEvent.click(screen.getByRole("button", { name: /Rever emissão/ }));
    expect(
      (
        screen.getByRole("button", {
          name: "Gerar RDCD (.docx)",
        }) as HTMLButtonElement
      ).disabled
    ).toBe(true);
    expect(
      screen.getAllByText(/Faltam relatórios.*2026-03/).length
    ).toBeGreaterThan(0);
    expect(ui.saveAs).not.toHaveBeenCalled();
  });
  it("restaura fonte mensal sem auto-selecionar meses não guardados", async () => {
    ui.drafts = [
      {
        id: 12,
        projectId: 2,
        sourceType: "monthly_inspection",
        startMonth: "2025-10",
        endMonth: "2026-03",
        monthlyReportIds: [1, 4],
        reportNumber: "Guardado",
        reportYear: 2025,
        startWeek: 1,
        endWeek: 53,
        selections: {},
        content: {},
      },
    ];
    await enterSources();
    fireEvent.click(
      screen.getByRole("button", { name: /Completar capítulos/ })
    );
    fireEvent.click(screen.getByRole("button", { name: /Guardado ·/ }));
    expect(ui.query.mock.lastCall?.[0].reportIds).toEqual([1, 4]);
    expect(
      screen.queryByText(
        "Rascunho do fluxo anterior — rever origem antes de emitir"
      )
    ).toBeNull();
  });
  it("preserva o rascunho legacy e exige confirmar a nova origem", async () => {
    const selections = {
      11: {
        selectedWeeks: ["2026-W08"],
        selectedImageUrls: ["/legacy.jpg"],
        notes: "Nota do fluxo anterior",
      },
    };
    ui.drafts = [
      {
        id: 13,
        projectId: 2,
        reportNumber: "Antigo",
        reportYear: 2026,
        startWeek: 8,
        endWeek: 20,
        selections,
        content: { introduction: "Texto legacy preservado" },
      },
    ];
    await enterSources();
    fireEvent.click(
      screen.getByRole("button", { name: /Completar capítulos/ })
    );
    fireEvent.click(screen.getByRole("button", { name: /Antigo ·/ }));
    expect(
      screen.getAllByText(
        "Rascunho do fluxo anterior — rever origem antes de emitir"
      ).length
    ).toBeGreaterThan(0);
    expect(ui.query.mock.lastCall?.[1].enabled).toBe(false);
    fireEvent.click(screen.getByRole("button", { name: "Guardar rascunho" }));
    await waitFor(() => expect(ui.save).toHaveBeenCalled());
    expect(ui.save.mock.lastCall?.[0]).toMatchObject({
      sourceType: "legacy_weekly",
      selections,
      content: { introduction: "Texto legacy preservado" },
    });
    fireEvent.click(
      screen.getByRole("button", { name: "Rever e usar fiscalização mensal" })
    );
    expect(
      screen.queryByText(
        "Rascunho do fluxo anterior — rever origem antes de emitir"
      )
    ).toBeNull();
    expect(ui.query.mock.lastCall?.[0].reportIds).toEqual([]);
    next();
    fireEvent.click(screen.getByRole("button", { name: "Guardar rascunho" }));
    await waitFor(() => expect(ui.save).toHaveBeenCalledTimes(2));
    expect(ui.save.mock.lastCall?.[0]).toMatchObject({
      sourceType: "monthly_inspection",
      selections: {},
      content: { introduction: "Texto legacy preservado" },
    });
    expect(ui.save.mock.lastCall?.[0].id).toBeUndefined();
  });
});
