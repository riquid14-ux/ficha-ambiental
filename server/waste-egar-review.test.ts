// @vitest-environment jsdom
import React from "react";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { WasteEgarReview } from "../client/src/components/waste-egar/WasteEgarReview";
import { parseWasteEgarText } from "./waste-egar-parser";
import {
  SYNTHETIC_EGAR_TEXT,
  SYNTHETIC_MINIMAL_EGAR,
} from "./fixtures/waste-egar.synthetic";

const language = vi.hoisted(() => ({ current: "pt" }));
vi.mock("@/contexts/LanguageContext", () => ({
  useLanguage: () => ({ language: language.current }),
}));
// Small DOM-only stand-in; the real shared button remains unchanged.
vi.mock("@/components/ui/button", () => ({
  Button: ({ variant: _variant, ...props }: any) =>
    React.createElement("button", props),
}));
afterEach(() => {
  cleanup();
  language.current = "pt";
});

describe("e-GAR review preview (synthetic, no persistence)", () => {
  it("requires explicit confirmation and only emits an editor draft, retaining source values", () => {
    const apply = vi.fn();
    render(
      React.createElement(WasteEgarReview, {
        extraction: parseWasteEgarText(SYNTHETIC_EGAR_TEXT),
        onApply: apply,
        onCancel: vi.fn(),
      })
    );
    const button = screen.getByRole("button", {
      name: "Preencher editor · não guardar",
    }) as HTMLButtonElement;
    expect(button.disabled).toBe(true);
    expect(
      screen.getAllByText(/Quantidade estimada \(kg\)/).length
    ).toBeGreaterThan(0);
    fireEvent.click(button);
    expect(apply).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("checkbox"));
    fireEvent.click(button);
    expect(apply).toHaveBeenCalledTimes(1);
    expect(apply.mock.calls[0][0]).toMatchObject({
      date: "2026-11-02",
      month: 11,
      quantity: "1.05",
      lerCode: "170101",
    });
    expect(apply.mock.calls[0][0]).not.toHaveProperty("companyId");
    expect(apply.mock.calls[0][0]).not.toHaveProperty("destination");
    expect(screen.queryByText("SYNTH-CODE-0001")).toBeNull();
  });
  it("blocks ambiguous corrections rather than claiming validation or auto-filling", () => {
    const apply = vi.fn();
    const extraction = parseWasteEgarText(
      SYNTHETIC_MINIMAL_EGAR + "Quantidade corrigida: ilegível\n"
    );
    render(
      React.createElement(WasteEgarReview, {
        extraction,
        onApply: apply,
        onCancel: vi.fn(),
      })
    );
    expect((screen.getByRole("checkbox") as HTMLInputElement).disabled).toBe(
      true
    );
    expect(
      (
        screen.getByRole("button", {
          name: "Preencher editor · não guardar",
        }) as HTMLButtonElement
      ).disabled
    ).toBe(true);
    expect(screen.getByText(/Extração incompleta ou ambígua/)).toBeTruthy();
    expect(apply).not.toHaveBeenCalled();
  });
  it("renders English review copy and cancellation without mutating any record", () => {
    language.current = "en";
    const cancel = vi.fn();
    render(
      React.createElement(WasteEgarReview, {
        extraction: parseWasteEgarText(SYNTHETIC_EGAR_TEXT),
        onApply: vi.fn(),
        onCancel: cancel,
      })
    );
    expect(
      screen.getByRole("heading", { name: "Review before filling" })
    ).toBeTruthy();
    expect(screen.getByText("Transport date · reporting period")).toBeTruthy();
    expect(screen.getByText(/Nothing has been saved/)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(cancel).toHaveBeenCalledOnce();
  });
  it("resets acknowledgement whenever a different extraction arrives", () => {
    const first = parseWasteEgarText(SYNTHETIC_EGAR_TEXT);
    const second = parseWasteEgarText(SYNTHETIC_MINIMAL_EGAR);
    const props = { onApply: vi.fn(), onCancel: vi.fn() };
    const view = render(
      React.createElement(WasteEgarReview, { extraction: first, ...props })
    );
    fireEvent.click(screen.getByRole("checkbox"));
    expect((screen.getByRole("checkbox") as HTMLInputElement).checked).toBe(
      true
    );
    view.rerender(
      React.createElement(WasteEgarReview, { extraction: second, ...props })
    );
    expect((screen.getByRole("checkbox") as HTMLInputElement).checked).toBe(
      false
    );
  });
});
