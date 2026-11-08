// @vitest-environment jsdom
import React from "react";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
const mocks = vi.hoisted(() => ({
  create: vi.fn(),
  upload: vi.fn(),
  invalidate: vi.fn(),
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
      createMaterial: { useMutation: () => ({ mutateAsync: mocks.create }) },
      uploadMaterialDocument: {
        useMutation: () => ({ mutateAsync: mocks.upload }),
      },
    },
  },
}));
import { LeedMaterialQuickUpload } from "../client/src/components/leed/LeedMaterialQuickUpload";
import { LEED_MATERIAL_LIBRARY } from "../shared/leed-material-library";
const concrete = LEED_MATERIAL_LIBRARY.find(x => x.id === "concrete")!;
const props = {
  template: concrete,
  certificationId: 21,
  language: "en" as const,
  onOpen: vi.fn(),
};
function pdf() {
  return new File(["%PDF-1.4\n%%EOF"], "technical.pdf", {
    type: "application/pdf",
  });
}
function selectFile(file = pdf()) {
  fireEvent.change(screen.getByLabelText("Private technical sheet (PDF)"), {
    target: { files: [file] },
  });
}
function consent() {
  fireEvent.click(screen.getByRole("checkbox"));
}
beforeEach(() => {
  vi.clearAllMocks();
  mocks.create.mockResolvedValue({ id: 11 });
  mocks.upload.mockResolvedValue({ id: 41 });
});
afterEach(cleanup);
describe("Procurement — one private datasheet without a pre-created product", () => {
  it("keeps save disabled until a PDF and explicit scope permission are selected", () => {
    render(React.createElement(LeedMaterialQuickUpload, props));
    expect(
      (
        screen.getByRole("button", {
          name: "Save sheet and open comparison",
        }) as HTMLButtonElement
      ).disabled
    ).toBe(true);
    selectFile();
    expect(
      (
        screen.getByRole("button", {
          name: "Save sheet and open comparison",
        }) as HTMLButtonElement
      ).disabled
    ).toBe(true);
    expect(mocks.create).not.toHaveBeenCalled();
  });
  it("saves an unconfirmed product identity, uploads privately, then opens its dossier", async () => {
    render(React.createElement(LeedMaterialQuickUpload, props));
    selectFile();
    consent();
    fireEvent.click(
      screen.getByRole("button", { name: "Save sheet and open comparison" })
    );
    await waitFor(() => expect(props.onOpen).toHaveBeenCalledWith(11));
    expect(mocks.create).toHaveBeenCalledWith(
      expect.objectContaining({
        certificationId: 21,
        buildingArea: "estrutura",
        productName: null,
        manufacturer: null,
        recordStatus: "to_verify",
        metadata: {
          procurementCategoryId: "concrete",
          identityConfirmed: false,
        },
      })
    );
    expect(mocks.upload).toHaveBeenCalledWith(
      expect.objectContaining({
        materialId: 11,
        documentType: "datasheet",
        filename: "technical.pdf",
      })
    );
    expect(mocks.create).toHaveBeenCalledTimes(1);
    expect(mocks.upload).toHaveBeenCalledTimes(1);
  });
  it("does not create another dossier when storage fails and the user retries", async () => {
    mocks.upload.mockRejectedValueOnce(
      new Error("Storage temporarily unavailable")
    );
    render(React.createElement(LeedMaterialQuickUpload, props));
    selectFile();
    consent();
    fireEvent.click(
      screen.getByRole("button", { name: "Save sheet and open comparison" })
    );
    await screen.findByRole("alert");
    fireEvent.click(
      screen.getByRole("button", { name: "Retry datasheet upload" })
    );
    await waitFor(() => expect(props.onOpen).toHaveBeenCalledWith(11));
    expect(mocks.create).toHaveBeenCalledTimes(1);
    expect(mocks.upload).toHaveBeenCalledTimes(2);
  });
  it("rejects an invalid file before any API write and clears permission on change", () => {
    render(React.createElement(LeedMaterialQuickUpload, props));
    selectFile();
    consent();
    selectFile(
      new File(["not pdf"], "bad.exe", { type: "application/octet-stream" })
    );
    expect(screen.getByRole("alert").textContent).toContain("valid PDF");
    expect((screen.getByRole("checkbox") as HTMLInputElement).checked).toBe(
      false
    );
    expect(mocks.create).not.toHaveBeenCalled();
    expect(mocks.upload).not.toHaveBeenCalled();
  });
  it("resets an unsubmitted draft when the caller changes category by key", () => {
    const view = render(
      React.createElement(LeedMaterialQuickUpload, {
        ...props,
        key: "concrete",
      })
    );
    selectFile();
    consent();
    const facade = LEED_MATERIAL_LIBRARY.find(x => x.id === "facade-panels")!;
    view.rerender(
      React.createElement(LeedMaterialQuickUpload, {
        ...props,
        template: facade,
        key: "facade",
      })
    );
    expect((screen.getByRole("checkbox") as HTMLInputElement).checked).toBe(
      false
    );
    expect(
      (
        screen.getByRole("button", {
          name: "Save sheet and open comparison",
        }) as HTMLButtonElement
      ).disabled
    ).toBe(true);
  });
  it("has Portuguese labels and never auto-approves or calls an AI endpoint", () => {
    render(
      React.createElement(LeedMaterialQuickUpload, { ...props, language: "pt" })
    );
    expect(screen.getByText("Submeter ficha do material")).toBeTruthy();
    expect(screen.getByText(/Guardar não chama IA nem aprova/)).toBeTruthy();
    expect(mocks.create).not.toHaveBeenCalled();
  });
  it("persists the two facade layers and their independent thickness values with the private datasheet dossier", async () => {
    const facade = LEED_MATERIAL_LIBRARY.find(x => x.id === "facade-panels")!;
    render(
      React.createElement(LeedMaterialQuickUpload, {
        ...props,
        template: facade,
      })
    );
    fireEvent.click(screen.getByRole("button", { name: "Add layer" }));
    fireEvent.change(screen.getByLabelText("Library category"), {
      target: { value: "facade-panels" },
    });
    fireEvent.change(
      screen.getByLabelText("Declared thickness (mm, optional)"),
      { target: { value: "2.5" } }
    );
    fireEvent.click(screen.getByRole("button", { name: "Add layer" }));
    fireEvent.change(screen.getAllByLabelText("Library category")[1], {
      target: { value: "insulation" },
    });
    fireEvent.change(screen.getAllByLabelText("Assembly role")[1], {
      target: { value: "insulation" },
    });
    fireEvent.change(
      screen.getAllByLabelText("Declared thickness (mm, optional)")[1],
      { target: { value: "140" } }
    );
    selectFile();
    consent();
    fireEvent.click(
      screen.getByRole("button", { name: "Save sheet and open comparison" })
    );
    await waitFor(() => expect(mocks.create).toHaveBeenCalledOnce());
    const metadata = mocks.create.mock.calls[0][0].metadata;
    expect(metadata.assembly.layers).toEqual([
      expect.objectContaining({
        categoryId: "facade-panels",
        thicknessMM: 2.5,
      }),
      expect.objectContaining({
        role: "insulation",
        categoryId: "insulation",
        thicknessMM: 140,
      }),
    ]);
    expect(metadata).not.toHaveProperty("uValue");
    await waitFor(() => expect(props.onOpen).toHaveBeenCalledWith(11));
  });
});
