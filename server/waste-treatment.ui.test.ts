// @vitest-environment jsdom
import React from "react";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  WasteTreatmentEditor,
  WasteTreatmentFields,
  wasteTreatmentDraft,
} from "../client/src/components/waste-decision/WasteTreatmentEditor";
import {
  WasteTreatmentSummary,
  WasteTreatmentRecordSummary,
} from "../client/src/components/waste-decision/WasteTreatmentSummary";
import {
  EMPTY_WASTE_TREATMENT,
  buildWasteTreatmentStored,
} from "../shared/waste-treatment";
let language = "pt";
vi.mock("@/contexts/LanguageContext", () => ({
  useLanguage: () => ({ language }),
}));
vi.mock("@/components/ui/button", () => ({
  Button: ({ variant: _variant, size: _size, ...props }: any) =>
    React.createElement("button", props),
}));
afterEach(() => {
  cleanup();
  language = "pt";
});
const record = {
  id: 1,
  projectId: 10,
  lerCode: "170101",
  month: 1,
  year: 2026,
  quantity: "100",
  correctedQuantity: "2",
  destination: "recycled",
};
describe("waste treatment UI — explicit draft and persistence feedback", () => {
  it("starts empty, does not insert zero and saves unknown without guessing from destination", async () => {
    const save = vi.fn().mockResolvedValue(undefined);
    render(
      React.createElement(WasteTreatmentEditor, {
        values: null,
        onSave: save,
        onCancel: vi.fn(),
      })
    );
    expect(
      (screen.getByLabelText("Reciclagem (%)") as HTMLInputElement).value
    ).toBe("");
    fireEvent.click(screen.getByRole("button", { name: "Guardar repartição" }));
    await waitFor(() => expect(save).toHaveBeenCalledOnce());
    expect(save.mock.calls[0][0]).toEqual(EMPTY_WASTE_TREATMENT);
  });
  it("rejects overflow and incomplete 100% confirmation, then saves explicit complete values", async () => {
    const save = vi.fn().mockResolvedValue(undefined);
    render(
      React.createElement(WasteTreatmentEditor, {
        values: null,
        onSave: save,
        onCancel: vi.fn(),
      })
    );
    fireEvent.change(screen.getByLabelText("Reciclagem (%)"), {
      target: { value: "80" },
    });
    fireEvent.change(screen.getByLabelText("Incineração (%)"), {
      target: { value: "30" },
    });
    expect(screen.getByRole("alert").textContent).toContain(
      "não pode exceder 100%"
    );
    expect(
      (
        screen.getByRole("button", {
          name: "Guardar repartição",
        }) as HTMLButtonElement
      ).disabled
    ).toBe(true);
    fireEvent.change(screen.getByLabelText("Incineração (%)"), {
      target: { value: "20" },
    });
    fireEvent.click(screen.getByRole("checkbox"));
    expect(screen.getByRole("alert")).toBeTruthy();
    fireEvent.change(
      screen.getByLabelText("Aterro / eliminação, sem incineração (%)"),
      { target: { value: "0" } }
    );
    fireEvent.change(screen.getByLabelText("Outro tratamento (%)"), {
      target: { value: "0" },
    });
    fireEvent.change(screen.getByLabelText("Contexto da incineração"), {
      target: { value: "energy_recovery" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Guardar repartição" }));
    await waitFor(() => expect(save).toHaveBeenCalledOnce());
    expect(save.mock.calls[0][0]).toMatchObject({
      recycling: 80,
      incineration: 20,
      landfillDisposal: 0,
      other: 0,
      complete: true,
      incinerationContext: "energy_recovery",
    });
  });
  it("shows English labels, failure and retry without clearing entered values", async () => {
    language = "en";
    const save = vi
      .fn()
      .mockRejectedValue(new Error("private database details"));
    render(
      React.createElement(WasteTreatmentEditor, {
        values: null,
        onSave: save,
        onCancel: vi.fn(),
      })
    );
    fireEvent.change(screen.getByLabelText("Recycling (%)"), {
      target: { value: "45,5" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Save breakdown" }));
    await waitFor(() =>
      expect(screen.getByRole("alert").textContent).toContain("Could not save")
    );
    expect(
      (screen.getByLabelText("Recycling (%)") as HTMLInputElement).value
    ).toBe("45,5");
    expect(screen.queryByText(/private database/)).toBeNull();
  });
  it("shows unknown without a fictitious 0% when historical destination is recycled", () => {
    render(React.createElement(WasteTreatmentRecordSummary, { record }));
    expect(screen.getByText("Sem percentagens registadas")).toBeTruthy();
    expect(screen.queryByText(/0%/)).toBeNull();
  });
  it("has an honest empty and error state and a final-weight coverage summary", () => {
    const view = render(
      React.createElement(WasteTreatmentSummary, { records: [] })
    );
    expect(
      screen.getByText(/Sem percentagens de tratamento registadas/)
    ).toBeTruthy();
    view.rerender(
      React.createElement(WasteTreatmentSummary, {
        records: [record],
        error: "private backend detail",
      })
    );
    expect(screen.getByRole("alert").textContent).toContain(
      "Atualize os registos"
    );
    view.rerender(
      React.createElement(WasteTreatmentSummary, {
        records: [
          {
            ...record,
            treatmentBreakdown: buildWasteTreatmentStored(
              { ...EMPTY_WASTE_TREATMENT, recycling: 50 },
              30
            ),
          },
        ],
      })
    );
    expect(screen.getByText("50,00%")).toBeTruthy();
    expect(screen.getByText(/Massa final: 2,000 t/)).toBeTruthy();
    expect(
      screen.getByText(/Por atribuir \/ desconhecida: 1,000 t/)
    ).toBeTruthy();
  });
  it("renders mobile-first layout with semantic theme tokens and labeled inputs", () => {
    const view = render(
      React.createElement(WasteTreatmentFields, {
        draft: wasteTreatmentDraft(),
        onChange: vi.fn(),
      })
    );
    const fieldset = view.container.querySelector("fieldset")!;
    expect(fieldset.className).toContain("bg-background");
    expect(fieldset.className).toContain("text-foreground");
    expect(view.container.querySelector(".sm\\:grid-cols-2")).toBeTruthy();
    expect(
      screen.getByLabelText("Reciclagem (%)").getAttribute("inputmode")
    ).toBe("decimal");
  });
});

it("does not fabricate zero tonnes for unrecorded incineration contexts", () => {
  render(
    React.createElement(WasteTreatmentSummary, {
      records: [
        {
          ...record,
          treatmentBreakdown: buildWasteTreatmentStored(
            { ...EMPTY_WASTE_TREATMENT, recycling: 50 },
            30
          ),
        },
      ],
    })
  );
  const context = screen.getByText(/Contexto da incineração/).textContent!;
  expect(context).not.toContain("0,000 t");
  expect(context.match(/—/g)).toHaveLength(3);
});
