// @vitest-environment jsdom
import React, { createElement, useState } from "react";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
const mocks = vi.hoisted(() => ({
  create: vi.fn(),
  update: vi.fn(),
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
      createMaterial: {
        useMutation: () => ({ mutate: mocks.create, isPending: false }),
      },
      updateMaterial: {
        useMutation: () => ({ mutate: mocks.update, isPending: false }),
      },
    },
  },
}));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
import { LeedMaterialAssemblyEditor } from "../client/src/components/leed/LeedMaterialAssemblyEditor";
import { LeedMaterialAssemblySummary } from "../client/src/components/leed/LeedMaterialAssemblySummary";
import { LeedMaterialRecordForm } from "../client/src/components/leed/LeedMaterialRecordForm";
import { assemblyText } from "../client/src/components/leed/leed-material-assembly-text";
import { LEED_MATERIAL_LIBRARY } from "../shared/leed-material-library";
import {
  createLeedMaterialInputSchema,
  updateLeedMaterialInputSchema,
} from "../shared/leed-material-record";
import type { LeedMaterialAssembly } from "../shared/leed-material-assembly";

const initial: LeedMaterialAssembly = {
  layers: [
    {
      id: "outer",
      role: "cladding",
      categoryId: "facade-panels",
      thicknessMM: 2.5,
      productName: "Panel actual A",
      manufacturer: "Panel maker",
      evidenceReference: "Ficha PA R2 p. 4",
    },
    {
      id: "inner",
      role: "insulation",
      categoryId: "insulation",
      thicknessMM: 140,
      weightKgM2: 8.3,
      productName: "Insulation actual B",
    },
  ],
  notes: "Drawing F-01 R2",
};
const material = {
  id: 12,
  certificationId: 2,
  buildingArea: "fachada",
  elementName: "Fachada norte",
  productName: "Facade actual assembly",
  manufacturer: "Assembly maker",
  recordStatus: "proposed",
  metadataJson: JSON.stringify({
    assembly: initial,
    identityConfirmed: true,
    reference: "Old ref",
    epdNumber: "Old EPD",
    asBuiltRequirements: [],
  }),
};
const formProps = {
  certificationId: 2,
  activeArea: "fachada",
  language: "pt" as const,
  credits: [],
  onClose: vi.fn(),
  onSaved: vi.fn(),
};
function EditorHarness({
  initialValue,
  language = "pt",
  onChange = vi.fn(),
  disabled = false,
}: {
  initialValue?: LeedMaterialAssembly;
  language?: "pt" | "en";
  onChange?: (value?: LeedMaterialAssembly) => void;
  disabled?: boolean;
}) {
  const [value, setValue] = useState(initialValue);
  return createElement(LeedMaterialAssemblyEditor, {
    value,
    language,
    disabled,
    onChange: next => {
      setValue(next);
      onChange(next);
    },
  });
}
const layerGroups = () => screen.getAllByRole("group");
beforeEach(() => {
  vi.stubGlobal("React", React);
  vi.clearAllMocks();
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("multilayer assembly editor", () => {
  it.each(["pt", "en"] as const)(
    "starts empty with truthful disclaimers and no product autofill in %s",
    async language => {
      const user = userEvent.setup();
      const onChange = vi.fn();
      render(createElement(EditorHarness, { language, onChange }));
      expect(screen.getByText(assemblyText.disclaimer[language])).toBeTruthy();
      expect(screen.getByText(assemblyText.limit[language])).toBeTruthy();
      expect(screen.getByText(assemblyText.empty[language])).toBeTruthy();
      await user.click(
        screen.getByRole("button", { name: assemblyText.add[language] })
      );
      expect(
        screen.getByLabelText(assemblyText.productName[language])
      ).toHaveProperty("value", "");
      expect(
        screen.getByLabelText(assemblyText.manufacturer[language])
      ).toHaveProperty("value", "");
      const category = screen.getByLabelText(assemblyText.category[language]);
      expect(category).toHaveProperty("required", true);
      expect(within(category).getAllByRole("option")).toHaveLength(
        LEED_MATERIAL_LIBRARY.length + 1
      );
      await user.selectOptions(category, "facade-panels");
      expect(onChange.mock.calls.at(-1)?.[0].layers[0]).toMatchObject({
        role: "other",
        categoryId: "facade-panels",
      });
      expect(onChange.mock.calls.at(-1)?.[0].layers[0]).not.toHaveProperty(
        "productName"
      );
      expect(
        screen.getByLabelText(assemblyText.thicknessMM[language])
      ).toHaveProperty("value", "");
      expect(
        screen.getByLabelText(assemblyText.weightKgM2[language])
      ).toHaveProperty("value", "");
    }
  );
  it("lets users choose all facade component roles and independent library categories", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(
      createElement(EditorHarness, {
        initialValue: { layers: [initial.layers[0]] },
        onChange,
      })
    );
    for (const [role, categoryId] of [
      ["cladding", "facade-panels"],
      ["insulation", "insulation"],
      ["membrane", "roof-membrane"],
      ["frame", "facade-frames"],
      ["glazing", "glazing"],
      ["fixing", "anchors"],
    ]) {
      await user.selectOptions(
        screen.getByLabelText(assemblyText.role.pt),
        role
      );
      await user.selectOptions(
        screen.getByLabelText(assemblyText.category.pt),
        categoryId
      );
      expect(onChange.mock.calls.at(-1)?.[0].layers[0]).toMatchObject({
        role,
        categoryId,
        productName: "Panel actual A",
      });
    }
  });
  it("reorders and removes stable layer data exterior to interior, clearing the last assembly", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(createElement(EditorHarness, { initialValue: initial, onChange }));
    expect(
      screen.getByRole("button", { name: "Mover para o exterior · Camada 1" })
    ).toHaveProperty("disabled", true);
    expect(
      screen.getByRole("button", { name: "Mover para o interior · Camada 2" })
    ).toHaveProperty("disabled", true);
    await user.click(
      screen.getByRole("button", { name: "Mover para o exterior · Camada 2" })
    );
    expect(
      onChange.mock.calls.at(-1)?.[0].layers.map((layer: any) => layer.id)
    ).toEqual(["inner", "outer"]);
    expect(
      within(layerGroups()[0]).getByLabelText(assemblyText.productName.pt)
    ).toHaveProperty("value", "Insulation actual B");
    await user.click(
      screen.getByRole("button", { name: "Mover para o interior · Camada 1" })
    );
    expect(
      onChange.mock.calls.at(-1)?.[0].layers.map((layer: any) => layer.id)
    ).toEqual(["outer", "inner"]);
    await user.click(
      screen.getByRole("button", { name: "Remover camada · Camada 1" })
    );
    expect(onChange.mock.calls.at(-1)?.[0]).toEqual({
      ...initial,
      layers: [initial.layers[1]],
    });
    await user.click(
      screen.getByRole("button", { name: "Remover camada · Camada 1" })
    );
    expect(onChange.mock.calls.at(-1)?.[0]).toBeUndefined();
    expect(screen.getByText(assemblyText.empty.pt)).toBeTruthy();
  });
  it("stores explicit kg/m² independently and clearing thickness does not convert or change weight", () => {
    const onChange = vi.fn();
    render(
      createElement(EditorHarness, {
        initialValue: { layers: [initial.layers[1]] },
        onChange,
      })
    );
    fireEvent.change(screen.getByLabelText(assemblyText.thicknessMM.pt), {
      target: { value: "160" },
    });
    expect(onChange.mock.calls.at(-1)?.[0].layers[0]).toMatchObject({
      thicknessMM: 160,
      weightKgM2: 8.3,
    });
    fireEvent.change(screen.getByLabelText(assemblyText.weightKgM2.pt), {
      target: { value: "12.7" },
    });
    expect(onChange.mock.calls.at(-1)?.[0].layers[0]).toMatchObject({
      thicknessMM: 160,
      weightKgM2: 12.7,
    });
    fireEvent.change(screen.getByLabelText(assemblyText.thicknessMM.pt), {
      target: { value: "" },
    });
    expect(onChange.mock.calls.at(-1)?.[0].layers[0]).toMatchObject({
      thicknessMM: undefined,
      weightKgM2: 12.7,
    });
  });
  it("supports notes, finish, location and non-URL document references without evidence state", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(
      createElement(EditorHarness, {
        initialValue: { layers: [initial.layers[0]] },
        onChange,
      })
    );
    await user.type(screen.getByLabelText(assemblyText.finish.pt), "Lacado");
    await user.type(screen.getByLabelText(assemblyText.location.pt), "Norte");
    await user.type(
      screen.getByLabelText(assemblyText.productReference.pt),
      "PA-01"
    );
    await user.type(
      screen.getByLabelText(assemblyText.notes.pt),
      "Componente associado"
    );
    await user.type(
      screen.getByLabelText(assemblyText.assemblyNotes.pt),
      "Drawing R2"
    );
    expect(onChange.mock.calls.at(-1)?.[0]).toMatchObject({
      notes: "Drawing R2",
      layers: [
        {
          finish: "Lacado",
          location: "Norte",
          productReference: "PA-01",
          notes: "Componente associado",
          evidenceReference: "Ficha PA R2 p. 4",
        },
      ],
    });
    expect(screen.getByText(assemblyText.evidenceHelp.pt)).toBeTruthy();
    expect(screen.queryByRole("link")).toBeNull();
    expect(screen.queryByRole("checkbox")).toBeNull();
  });
  it("blocks adding beyond 20 layers, but permits removal and then adding a unique layer", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    const many = {
      layers: Array.from({ length: 20 }, (_, i) => ({
        ...initial.layers[0],
        id: `layer_${i}`,
      })),
    };
    render(createElement(EditorHarness, { initialValue: many, onChange }));
    expect(
      screen.getByRole("button", { name: assemblyText.add.pt })
    ).toHaveProperty("disabled", true);
    await user.click(
      screen.getByRole("button", { name: "Remover camada · Camada 1" })
    );
    await user.click(screen.getByRole("button", { name: assemblyText.add.pt }));
    const saved = onChange.mock.calls.at(-1)?.[0].layers;
    expect(saved).toHaveLength(20);
    expect(new Set(saved.map((layer: any) => layer.id)).size).toBe(20);
  });
  it("disables assembly mutations while form submission is pending", () => {
    render(
      createElement(EditorHarness, { initialValue: initial, disabled: true })
    );
    expect(
      screen.getByRole("button", { name: assemblyText.add.pt })
    ).toHaveProperty("disabled", true);
    expect(
      layerGroups().every(group => (group as HTMLFieldSetElement).disabled)
    ).toBe(true);
    expect(screen.getByLabelText(assemblyText.assemblyNotes.pt)).toHaveProperty(
      "disabled",
      true
    );
  });
});

describe("read-only assembly summary", () => {
  it.each(["pt", "en"] as const)(
    "shows declared ordered layers and missing independent values without links or approval in %s",
    language => {
      render(
        createElement(LeedMaterialAssemblySummary, { value: initial, language })
      );
      expect(
        screen.getByRole("region", { name: assemblyText.title[language] })
      ).toBeTruthy();
      const items = screen.getAllByRole("listitem");
      expect(items[0].textContent).toContain("Panel actual A");
      expect(items[1].textContent).toContain("Insulation actual B");
      expect(items[0].textContent).toContain("2.5 mm");
      expect(items[0].textContent).toContain(
        assemblyText.notDeclared[language]
      );
      expect(items[1].textContent).toContain("8.3 kg/m²");
      expect(screen.getByText(assemblyText.disclaimer[language])).toBeTruthy();
      expect(screen.queryByRole("button")).toBeNull();
      expect(screen.queryByRole("link")).toBeNull();
      expect(screen.queryByRole("status")).toBeNull();
    }
  );
  it("renders nothing for historical records with no assembly", () => {
    const { container } = render(
      createElement(LeedMaterialAssemblySummary, { language: "pt" })
    );
    expect(container.innerHTML).toBe("");
  });
});

describe("existing material form assembly persistence", () => {
  it("loads the saved assembly, preserves unrelated metadata and resets identity confirmation on edit", async () => {
    const user = userEvent.setup();
    render(createElement(LeedMaterialRecordForm, { ...formProps, material }));
    const editor = within(
      screen.getByRole("region", { name: assemblyText.title.pt })
    );
    expect(
      editor.getAllByLabelText(assemblyText.productName.pt)[0]
    ).toHaveProperty("value", "Panel actual A");
    fireEvent.change(editor.getAllByLabelText(assemblyText.thicknessMM.pt)[0], {
      target: { value: "3.5" },
    });
    await user.click(screen.getByRole("button", { name: "Guardar registo" }));
    expect(mocks.update).toHaveBeenCalledOnce();
    expect(mocks.create).not.toHaveBeenCalled();
    const input = mocks.update.mock.calls[0][0];
    expect(updateLeedMaterialInputSchema.safeParse(input).success).toBe(true);
    expect(input.metadata).toMatchObject({
      reference: "Old ref",
      epdNumber: "Old EPD",
      identityConfirmed: false,
      assembly: {
        notes: "Drawing F-01 R2",
        layers: [{ ...initial.layers[0], thicknessMM: 3.5 }, initial.layers[1]],
      },
    });
    expect(input).not.toHaveProperty("technicalStatus");
  });
  it("removes assembly from metadata when the final layer is removed, preserving unrelated facts", async () => {
    const user = userEvent.setup();
    render(createElement(LeedMaterialRecordForm, { ...formProps, material }));
    await user.click(
      screen.getByRole("button", { name: "Remover camada · Camada 2" })
    );
    await user.click(
      screen.getByRole("button", { name: "Remover camada · Camada 1" })
    );
    await user.click(screen.getByRole("button", { name: "Guardar registo" }));
    expect(mocks.update.mock.calls[0][0].metadata).not.toHaveProperty(
      "assembly"
    );
    expect(mocks.update.mock.calls[0][0].metadata.reference).toBe("Old ref");
  });
  it("creates one material with declared layers through the existing create mutation, not separate inventory records", async () => {
    const user = userEvent.setup();
    render(createElement(LeedMaterialRecordForm, formProps));
    await user.type(
      screen.getByLabelText("Elemento / aplicação"),
      "Fachada norte"
    );
    await user.click(screen.getByRole("button", { name: assemblyText.add.pt }));
    await user.selectOptions(
      screen.getByLabelText(assemblyText.category.pt),
      "glazing"
    );
    await user.selectOptions(
      screen.getByLabelText(assemblyText.role.pt),
      "glazing"
    );
    fireEvent.change(screen.getByLabelText(assemblyText.thicknessMM.pt), {
      target: { value: "12" },
    });
    await user.click(screen.getByRole("button", { name: "Guardar registo" }));
    expect(mocks.create).toHaveBeenCalledOnce();
    expect(mocks.update).not.toHaveBeenCalled();
    const input = mocks.create.mock.calls[0][0];
    expect(createLeedMaterialInputSchema.safeParse(input).success).toBe(true);
    expect(input.metadata.assembly.layers[0]).toMatchObject({
      categoryId: "glazing",
      role: "glazing",
      thicknessMM: 12,
    });
    expect(input.metadata.assembly.layers[0]).not.toHaveProperty("weightKgM2");
  });
  it.each(["zero", "url"])(
    "blocks invalid declared assembly %s before API mutation",
    async kind => {
      const user = userEvent.setup();
      render(createElement(LeedMaterialRecordForm, { ...formProps, material }));
      if (kind === "zero")
        fireEvent.change(
          screen.getAllByLabelText(assemblyText.thicknessMM.pt)[0],
          { target: { value: "0" } }
        );
      else
        fireEvent.change(
          screen.getAllByLabelText(assemblyText.evidenceReference.pt)[0],
          { target: { value: "https://example.com/evidence.pdf" } }
        );
      await user.click(screen.getByRole("button", { name: "Guardar registo" }));
      expect(mocks.update).not.toHaveBeenCalled();
      expect(mocks.create).not.toHaveBeenCalled();
      expect(screen.getByRole("alert")).toBeTruthy();
    }
  );
  it("keeps records without assembly unchanged until explicitly adding a layer", async () => {
    const user = userEvent.setup();
    render(
      createElement(LeedMaterialRecordForm, {
        ...formProps,
        material: {
          ...material,
          metadataJson: '{"reference":"Old ref","identityConfirmed":true}',
        },
      })
    );
    await user.click(screen.getByRole("button", { name: "Guardar registo" }));
    expect(mocks.update.mock.calls[0][0].metadata).toMatchObject({
      reference: "Old ref",
      identityConfirmed: true,
    });
    expect(mocks.update.mock.calls[0][0].metadata).not.toHaveProperty(
      "assembly"
    );
  });
});
