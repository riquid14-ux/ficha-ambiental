// @vitest-environment jsdom
import React, { createElement } from "react";
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  within,
  waitFor,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
const mocks = vi.hoisted(() => ({
  language: "pt",
  create: vi.fn(),
  update: vi.fn(),
  upload: vi.fn(),
  analyse: vi.fn(),
  review: vi.fn(),
  invalidate: vi.fn(),
  options: {} as Record<string, any>,
}));
vi.mock("@/_core/hooks/useAuth", () => ({
  useAuth: () => ({ user: { role: "admin" } }),
}));
vi.mock("@/contexts/ProjectContext", () => ({
  useProject: () => ({ activeProject: { id: 31 } }),
}));
vi.mock("@/contexts/LanguageContext", () => ({
  useLanguage: () => ({ language: mocks.language }),
}));
vi.mock("@/lib/trpc", () => ({
  trpc: {
    useUtils: () => ({
      leed: {
        workspace: { invalidate: mocks.invalidate },
        materialHistory: { invalidate: mocks.invalidate },
      },
    }),
    leed: {
      elementRequirementsWorkspace: {
        useQuery: () => ({
          data: { revision: 0, confirmed: [], suggestions: [] },
          isLoading: false,
        }),
      },
      confirmElementRequirement: { useMutation: () => ({ mutate: vi.fn() }) },
      removeElementRequirement: { useMutation: () => ({ mutate: vi.fn() }) },
      createMaterial: {
        useMutation: (options: unknown) => {
          mocks.options.create = options;
          return { mutate: mocks.create, isPending: false };
        },
      },
      updateMaterial: {
        useMutation: (options: unknown) => {
          mocks.options.update = options;
          return { mutate: mocks.update, isPending: false };
        },
      },
      uploadMaterialDocument: {
        useMutation: (options: unknown) => {
          mocks.options.upload = options;
          return { mutate: mocks.upload, isPending: false };
        },
      },
      analyseMaterialDocument: {
        useMutation: (options: unknown) => {
          mocks.options.analyse = options;
          return { mutate: mocks.analyse, isPending: false };
        },
      },
      reviewMaterial: {
        useMutation: () => ({ mutate: mocks.review, isPending: false }),
      },
      materialHistory: { useQuery: () => ({ data: [], isLoading: false }) },
    },
  },
}));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
import { LeedMaterialWorkbench } from "../client/src/components/leed/LeedMaterialWorkbench";
import { LeedMaterialEvidence } from "../client/src/components/leed/LeedMaterialEvidence";
import { MaterialIdentityCard } from "../client/src/components/leed/LeedMaterialSubmission";
import { createLeedMaterialInputSchema } from "../shared/leed-material-record";
const material = {
  id: 12,
  certificationId: 2,
  buildingArea: "estrutura",
  elementName: "Pilar",
  materialFamily: "Betão pronto",
  productName: "Mix C35",
  manufacturer: "Acme",
  metadataJson: JSON.stringify({ reference: "C35-REF-2026" }),
  updatedAt: "2026-11-04T10:30:00Z",
  recordStatus: "to_verify",
  technicalStatus: "evidence_pending",
};
const second = {
  ...material,
  id: 81,
  elementName: "Laje",
  productName: "Mix C40",
  manufacturer: "Outro fabricante",
};
const document = {
  id: 33,
  materialId: 12,
  filename: "acme-epd.pdf",
  documentType: "epd",
  fileKey: "leed/materials/2/12/acme-epd.pdf",
  analysisStatus: "completed",
  analysisJson: JSON.stringify({
    version: "LEED v4",
    epdSnapshot: { productName: "Mix C35", manufacturer: "Acme" },
    checks: [],
    gaps: [],
  }),
};
const props = {
  certificationId: 2,
  leedSystem: "LEED v4.1",
  credits: [],
  materials: [material, second],
  documentsByMaterial: {},
  activeArea: "estrutura",
  onAreaChange: vi.fn(),
};
const evidenceProps = {
  material,
  certificationId: 2,
  leedSystem: "LEED v4.1",
  language: "pt" as const,
  documents: [],
  guides: [],
};
const pdf = (name = "pilar.pdf") =>
  new File(["%PDF-1.4\n%%EOF"], name, { type: "application/pdf" });
beforeEach(() => {
  vi.stubGlobal("React", React);
  mocks.language = "pt";
  vi.clearAllMocks();
  mocks.options = {};
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("material identity before PDF association", () => {
  it("starts verification without opening the inventory or reference library automatically", async () => {
    const user = userEvent.setup();
    render(
      createElement(LeedMaterialWorkbench, { ...props, activeArea: "all" })
    );
    expect(
      screen
        .getAllByRole("button", { name: "Verificar material" })
        .find(x => x.getAttribute("aria-pressed") === "true")!
        .getAttribute("aria-pressed")
    ).toBe("true");
    expect(
      screen.queryByRole("searchbox", { name: /biblioteca de referência/ })
    ).toBeNull();
    expect(screen.getByLabelText("2 · Elemento a verificar")).toHaveProperty(
      "disabled",
      true
    );
    expect(screen.queryByLabelText("Ficha técnica privada (PDF)")).toBeNull();
    await user.click(
      screen.getByRole("button", { name: "Dossiês e materiais utilizados" })
    );
    expect(screen.getByText("Estrutura · dossiê #12")).toBeTruthy();
    expect(mocks.create).not.toHaveBeenCalled();
  });

  it("shows saved element, family, actual product, manufacturer, reference and certification before choosing a file", async () => {
    const user = userEvent.setup();
    render(createElement(LeedMaterialEvidence, evidenceProps));
    const context = screen.getByRole("region", {
      name: "Este PDF será associado a:",
    });
    expect(context.textContent).toContain(
      "Pilar · Mix C35 · Acme / dossiê #12"
    );
    expect(context.textContent).toContain("Betão pronto");
    expect(context.textContent).toContain("C35-REF-2026");
    expect(context.textContent).toContain(
      "Projeto de destino — certificação#2"
    );
    expect(context.textContent).toContain("LEED v4.1");
    expect(context.textContent).toContain("Registo atualizado em");
    expect(context.textContent).not.toMatch(/SIN/i);
    const chooser = screen.getByLabelText("Anexar PDF");
    expect(
      context.compareDocumentPosition(chooser) &
        Node.DOCUMENT_POSITION_FOLLOWING
    ).toBeTruthy();
    await user.selectOptions(screen.getByLabelText("Tipo de documento"), "epd");
    await user.upload(chooser, pdf());
    expect(mocks.upload).not.toHaveBeenCalled();
    const pending = screen.getByRole("status");
    expect(pending.textContent).toContain("pilar.pdf");
    expect(pending.textContent).toContain("ID do material guardado: #12");
    expect(pending.textContent).toContain("EPD — declaração ambiental");
    const save = screen.getByRole("button", {
      name: "Guardar PDF neste dossiê",
    });
    fireEvent.click(save);
    fireEvent.click(save);
    await waitFor(() => expect(mocks.upload).toHaveBeenCalledOnce());
    expect(mocks.upload).toHaveBeenCalledWith({
      materialId: 12,
      documentType: "epd",
      filename: "pilar.pdf",
      data: expect.any(String),
    });
    expect(mocks.create).not.toHaveBeenCalled();
  });

  it("clears a chosen PDF and its document type when selection changes, even without an external key", async () => {
    const user = userEvent.setup();
    const view = render(createElement(LeedMaterialEvidence, evidenceProps));
    await user.selectOptions(screen.getByLabelText("Tipo de documento"), "epd");
    await user.upload(
      screen.getByLabelText("Anexar PDF"),
      pdf("old-pilar.pdf")
    );
    const oldConfirm = screen.getByRole("button", {
      name: "Guardar PDF neste dossiê",
    });
    view.rerender(
      createElement(LeedMaterialEvidence, {
        ...evidenceProps,
        material: second,
      })
    );
    expect(screen.queryByText(/old-pilar.pdf/)).toBeNull();
    expect(
      screen.queryByRole("button", { name: "Guardar PDF neste dossiê" })
    ).toBeNull();
    expect(screen.getByLabelText("Anexar PDF")).toHaveProperty("value", "");
    expect(screen.getByLabelText("Tipo de documento")).toHaveProperty(
      "value",
      "datasheet"
    );
    fireEvent.click(oldConfirm);
    expect(mocks.upload).not.toHaveBeenCalled();
    await user.upload(screen.getByLabelText("Anexar PDF"), pdf("laje.pdf"));
    await user.click(
      screen.getByRole("button", { name: "Guardar PDF neste dossiê" })
    );
    await waitFor(() => expect(mocks.upload).toHaveBeenCalledOnce());
    expect(mocks.upload).toHaveBeenCalledWith(
      expect.objectContaining({
        materialId: 81,
        filename: "laje.pdf",
        documentType: "datasheet",
      })
    );
  });

  it.each([false, true])(
    "does not dispatch a stale upload while FileReader is pending (keyed unmount: %s)",
    async keyed => {
      const user = userEvent.setup();
      let reader: any;
      vi.stubGlobal(
        "FileReader",
        class {
          result = "data:application/pdf;base64,JVBERg==";
          onload: null | (() => void) = null;
          onerror = null;
          constructor() {
            reader = this;
          }
          readAsDataURL() {}
        }
      );
      const view = render(
        createElement(LeedMaterialEvidence, {
          ...evidenceProps,
          key: keyed ? 12 : undefined,
        })
      );
      await user.upload(screen.getByLabelText("Anexar PDF"), pdf("old.pdf"));
      await user.click(
        screen.getByRole("button", { name: "Guardar PDF neste dossiê" })
      );
      expect(reader).toBeTruthy();
      view.rerender(
        createElement(LeedMaterialEvidence, {
          ...evidenceProps,
          material: second,
          key: keyed ? 81 : undefined,
        })
      );
      await act(async () => reader.onload());
      expect(mocks.upload).not.toHaveBeenCalled();
      expect(screen.queryByText(/old.pdf/)).toBeNull();
    }
  );

  it("does not reuse a pending read after switching away and back to the same material", async () => {
    const user = userEvent.setup();
    let reader: any;
    vi.stubGlobal(
      "FileReader",
      class {
        result = "data:application/pdf;base64,JVBERg==";
        onload: null | (() => void) = null;
        onerror = null;
        constructor() {
          reader = this;
        }
        readAsDataURL() {}
      }
    );
    const view = render(createElement(LeedMaterialEvidence, evidenceProps));
    await user.upload(screen.getByLabelText("Anexar PDF"), pdf("old.pdf"));
    await user.click(
      screen.getByRole("button", { name: "Guardar PDF neste dossiê" })
    );
    view.rerender(
      createElement(LeedMaterialEvidence, {
        ...evidenceProps,
        material: second,
      })
    );
    view.rerender(createElement(LeedMaterialEvidence, evidenceProps));
    await act(async () => reader.onload());
    expect(mocks.upload).not.toHaveBeenCalled();
    expect(
      screen.queryByRole("button", { name: "Guardar PDF neste dossiê" })
    ).toBeNull();
  });

  it("does not show a prior material's completed upload in the newly selected dossier", async () => {
    const user = userEvent.setup();
    const view = render(createElement(LeedMaterialEvidence, evidenceProps));
    await user.upload(screen.getByLabelText("Anexar PDF"), pdf("old.pdf"));
    await user.click(
      screen.getByRole("button", { name: "Guardar PDF neste dossiê" })
    );
    await waitFor(() => expect(mocks.upload).toHaveBeenCalledOnce());
    const input = mocks.upload.mock.calls[0][0];
    const oldSuccess = mocks.options.upload.onSuccess;
    view.rerender(
      createElement(LeedMaterialEvidence, {
        ...evidenceProps,
        material: second,
      })
    );
    await act(async () =>
      oldSuccess(
        {
          id: 55,
          filename: "old.pdf",
          url: "/api/storage/object/leed/materials/2/12/old.pdf",
        },
        input
      )
    );
    expect(screen.queryByText(/old.pdf/)).toBeNull();
    expect(mocks.invalidate).toHaveBeenCalledWith({ materialId: 12 });
  });

  it("blocks historical records without actual product identity but preserves their existing PDFs and analysis", async () => {
    const user = userEvent.setup();
    const oldMaterial = { ...material, productName: null, manufacturer: null };
    render(
      createElement(LeedMaterialWorkbench, {
        ...props,
        materials: [oldMaterial],
        documentsByMaterial: { 12: [document] },
      })
    );
    await user.click(
      screen.getByRole("button", { name: "Dossiês e materiais utilizados" })
    );
    await user.click(screen.getByRole("button", { name: "Abrir dossiê" }));
    const detail = within(screen.getByRole("dialog"));
    expect(detail.getByLabelText("Anexar PDF")).toHaveProperty(
      "disabled",
      true
    );
    expect(
      detail.getByText(/Os documentos existentes ficam preservados/)
    ).toBeTruthy();
    expect(
      detail.getByRole("link", { name: "Abrir / descarregar PDF original" })
    ).toBeTruthy();
    expect(
      detail.getByRole("button", { name: "Comparar evidência com requisitos" })
    ).toBeTruthy();
    await user.click(
      detail.getByRole("button", { name: "Editar produto real" })
    );
    expect(screen.getByLabelText("Produto / modelo exato")).toHaveProperty(
      "required",
      true
    );
    expect(screen.getByLabelText("Fabricante")).toHaveProperty(
      "required",
      true
    );
    expect(
      screen.getByRole("button", { name: "Guardar registo" })
    ).toHaveProperty("disabled", true);
    await user.type(screen.getByLabelText("Produto / modelo exato"), "Mix C35");
    await user.type(
      within(screen.getByRole("dialog")).getByLabelText("Fabricante"),
      "Acme"
    );
    await user.click(screen.getByRole("button", { name: "Guardar registo" }));
    expect(mocks.update).toHaveBeenCalledWith(
      expect.objectContaining({
        materialId: 12,
        productName: "Mix C35",
        manufacturer: "Acme",
      })
    );
    expect(mocks.upload).not.toHaveBeenCalled();
    expect(mocks.create).not.toHaveBeenCalled();
  });

  it("creates explicit identity first, selects only the returned actual ID, and waits for that saved record", async () => {
    const user = userEvent.setup();
    const view = render(
      createElement(LeedMaterialWorkbench, { ...props, materials: [] })
    );
    await user.click(
      screen.getByRole("button", { name: "Dossiês e materiais utilizados" })
    );
    await user.click(screen.getByRole("button", { name: "Novo material" }));
    await user.selectOptions(
      screen.getByLabelText("1 · Área do edifício"),
      "estrutura"
    );
    await user.selectOptions(
      screen.getByLabelText("2 · Elemento a verificar"),
      "concrete"
    );
    await user.click(
      screen.getByRole("button", { name: /Criar produto e anexar ficha/ })
    );
    const form = within(screen.getByRole("dialog"));
    expect(form.queryByLabelText("Anexar PDF")).toBeNull();
    expect(
      form.getByText(/O ID do material será atribuído depois de guardar/)
    ).toBeTruthy();
    await user.type(form.getByLabelText("Elemento / aplicação"), "Pilar");
    expect(
      form.getByRole("button", { name: "Guardar registo" })
    ).toHaveProperty("disabled", true);
    await user.type(form.getByLabelText("Produto / modelo exato"), "Mix C35");
    await user.type(form.getByLabelText("Fabricante"), "Acme");
    const save = form.getByRole("button", { name: "Guardar registo" });
    fireEvent.click(save);
    fireEvent.click(save);
    expect(mocks.create).toHaveBeenCalledOnce();
    const input = mocks.create.mock.calls[0][0];
    expect(input).not.toHaveProperty("materialId");
    expect(input).not.toHaveProperty("id");
    expect(input).toMatchObject({
      productName: "Mix C35",
      manufacturer: "Acme",
      certificationId: 2,
    });
    await act(async () => mocks.options.create.onSuccess({ id: 777 }));
    expect(screen.queryByLabelText("Anexar PDF")).toBeNull();
    expect(
      screen.getByText(/A carregar o novo registo selecionado/)
    ).toBeTruthy();
    view.rerender(
      createElement(LeedMaterialWorkbench, {
        ...props,
        materials: [{ ...material, id: 777 }],
      })
    );
    const context = screen.getByRole("region", {
      name: "Este PDF será associado a:",
    });
    expect(context.textContent).toContain("dossiê #777");
    expect(screen.getByLabelText("Anexar PDF")).toHaveProperty(
      "disabled",
      false
    );
    expect(mocks.upload).not.toHaveBeenCalled();
  });

  it("does not manufacture an ID when create responds without a valid saved material ID", async () => {
    const user = userEvent.setup();
    render(createElement(LeedMaterialWorkbench, { ...props, materials: [] }));
    await user.click(
      screen.getByRole("button", { name: "Dossiês e materiais utilizados" })
    );
    await user.click(screen.getByRole("button", { name: "Novo material" }));
    await user.selectOptions(
      screen.getByLabelText("1 · Área do edifício"),
      "estrutura"
    );
    await user.selectOptions(
      screen.getByLabelText("2 · Elemento a verificar"),
      "concrete"
    );
    await user.click(
      screen.getByRole("button", { name: /Criar produto e anexar ficha/ })
    );
    await user.type(screen.getByLabelText("Elemento / aplicação"), "Pilar");
    await user.type(screen.getByLabelText("Produto / modelo exato"), "Mix C35");
    await user.type(
      within(screen.getByRole("dialog")).getByLabelText("Fabricante"),
      "Acme"
    );
    await user.click(screen.getByRole("button", { name: "Guardar registo" }));
    await act(async () => mocks.options.create.onSuccess({ id: undefined }));
    expect(screen.getByRole("dialog")).toBeTruthy();
    expect(screen.queryByLabelText("Anexar PDF")).toBeNull();
    expect(screen.getByRole("alert").textContent).toContain(
      "certificação de destino"
    );
    expect(mocks.invalidate).not.toHaveBeenCalled();
    expect(mocks.upload).not.toHaveBeenCalled();
  });

  it("keeps external 3D focus working and resets pending file on certification changes", async () => {
    const user = userEvent.setup();
    const onFocusConsumed = vi.fn();
    const view = render(
      createElement(LeedMaterialWorkbench, {
        ...props,
        focusMaterialId: 12,
        onFocusConsumed,
      })
    );
    expect(onFocusConsumed).toHaveBeenCalledOnce();
    await user.upload(
      screen.getByLabelText("Anexar PDF"),
      pdf("old-project.pdf")
    );
    view.rerender(
      createElement(LeedMaterialWorkbench, {
        ...props,
        certificationId: 9,
        materials: [{ ...material, certificationId: 9 }],
        focusMaterialId: null,
      })
    );
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(screen.queryByText(/old-project.pdf/)).toBeNull();
    expect(mocks.upload).not.toHaveBeenCalled();
  });

  it("shows source filename, document role, registered/extracted identity and both LEED versions on every document row", () => {
    render(
      createElement(LeedMaterialEvidence, {
        ...evidenceProps,
        documents: [document],
      })
    );
    const article = screen.getByRole("article");
    expect(article.textContent).toContain("Ficheiro de origem: acme-epd.pdf");
    expect(article.textContent).toContain(
      "Função do documento: EPD — declaração ambiental"
    );
    expect(article.textContent).toContain(
      "Pilar · Mix C35 · Acme / dossiê #12"
    );
    expect(article.textContent).toContain(
      "Versão LEED atual do projeto: LEED v4.1"
    );
    expect(article.textContent).toContain("Versão usada na análise: LEED v4");
    expect(article.textContent).toContain(
      "Identidade extraída do PDF: Mix C35 · Acme"
    );
    expect(article.textContent).toContain("PDF #33");
  });

  it("does not invent SIN/project identity and blocks upload when destination certification is missing or inconsistent", () => {
    const view = render(
      createElement(MaterialIdentityCard, {
        material: { id: 12, elementName: "Pilar" },
        language: "pt",
      })
    );
    expect(screen.getByRole("region").textContent).not.toMatch(/SIN/i);
    expect(screen.getByRole("region").textContent).toContain(
      "Projeto de destino — certificaçãoNão indicado"
    );
    view.rerender(
      createElement(LeedMaterialEvidence, {
        ...evidenceProps,
        certificationId: undefined,
        material: { ...material, certificationId: undefined },
      })
    );
    expect(screen.getByLabelText("Anexar PDF")).toHaveProperty(
      "disabled",
      true
    );
    view.rerender(
      createElement(LeedMaterialEvidence, {
        ...evidenceProps,
        certificationId: 9,
      })
    );
    expect(screen.getByLabelText("Anexar PDF")).toHaveProperty(
      "disabled",
      true
    );
    expect(mocks.upload).not.toHaveBeenCalled();
  });

  it("keeps optional legacy API identity validation unchanged and sets authored font sizes to at least 13px", () => {
    expect(
      createLeedMaterialInputSchema.safeParse({
        certificationId: 2,
        buildingArea: "estrutura",
        elementName: "Historic record",
      }).success
    ).toBe(true);
    for (const name of [
      "leed-material-workbench.css",
      "leed-material-submission.css",
    ]) {
      const css = readFileSync(
        new URL(`../client/src/components/leed/${name}`, import.meta.url),
        "utf8"
      );
      for (const match of css.matchAll(/font-size:\s*([.\d]+)(rem|px)/g)) {
        const min = match[2] === "rem" ? 0.8125 : 13;
        expect(Number(match[1])).toBeGreaterThanOrEqual(min);
      }
    }
  });
});
