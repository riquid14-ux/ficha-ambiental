// @vitest-environment jsdom
import React from "react";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { WasteEgarScan, type WasteEgarScanResult } from "../client/src/components/waste-egar/WasteEgarScan";
import { parseWasteEgarText } from "./waste-egar-parser";
import { wasteEgarPrefill } from "../shared/waste-egar";
import { SYNTHETIC_EGAR_TEXT } from "./fixtures/waste-egar.synthetic";
vi.mock("@/contexts/LanguageContext", () => ({ useLanguage: () => ({ language: "pt" }) }));
vi.mock("@/components/ui/button", () => ({ Button: ({ variant: _variant, ...props }: any) => React.createElement("button", props) }));
afterEach(cleanup);
const result = (): WasteEgarScanResult => {
  const extraction = parseWasteEgarText(SYNTHETIC_EGAR_TEXT);
  return { extraction, prefill: wasteEgarPrefill(extraction), sourceMode: "pdf_text", requiresReview: true };
};

describe("e-GAR PDF scanner — transient synthetic previews", () => {
  it("sends filename/base64 to the parent callback but never applies a draft automatically", async () => {
    const scan = vi.fn().mockResolvedValue(result());
    const apply = vi.fn();
    render(React.createElement(WasteEgarScan, { contextKey: "SYNTH-PROJECT-1", onScan: scan, onApply: apply }));
    fireEvent.change(screen.getByLabelText("Selecionar PDF e-GAR"), { target: { files: [new File(["%PDF-SYNTHETIC"], "synthetic.pdf", { type: "application/pdf" })] } });
    await waitFor(() => expect(scan).toHaveBeenCalledOnce());
    expect(scan.mock.calls[0][0]).toEqual({ filename: "synthetic.pdf", data: btoa("%PDF-SYNTHETIC") });
    expect(scan.mock.calls[0][0]).not.toHaveProperty("projectId");
    await waitFor(() => expect(screen.getByRole("heading", { name: "Rever antes de preencher" })).toBeTruthy());
    expect(apply).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("checkbox"));
    fireEvent.click(screen.getByRole("button", { name: "Preencher editor · não guardar" }));
    expect(apply).toHaveBeenCalledOnce();
  });
  it("rejects unsupported/oversized input without invoking any transport", () => {
    const scan = vi.fn();
    render(React.createElement(WasteEgarScan, { contextKey: "SYNTH-1", onScan: scan, onApply: vi.fn() }));
    const input = screen.getByLabelText("Selecionar PDF e-GAR");
    fireEvent.change(input, { target: { files: [new File(["synthetic"], "synthetic.csv", { type: "text/csv" })] } });
    expect(screen.getByRole("alert").textContent).toContain("PDF válido até 10 MB");
    const large = new File(["synthetic"], "large.pdf", { type: "application/pdf" });
    Object.defineProperty(large, "size", { value: 10 * 1024 * 1024 + 1 });
    fireEvent.change(input, { target: { files: [large] } });
    expect(scan).not.toHaveBeenCalled();
  });
  it("shows a safe error and no fallback when parent analysis fails", async () => {
    const scan = vi.fn().mockRejectedValue(new Error("private gateway or parsing detail"));
    render(React.createElement(WasteEgarScan, { contextKey: "SYNTH-1", onScan: scan, onApply: vi.fn() }));
    fireEvent.change(screen.getByLabelText("Selecionar PDF e-GAR"), { target: { files: [new File(["%PDF-SYNTHETIC"], "synthetic.pdf", { type: "application/pdf" })] } });
    await waitFor(() => expect(screen.getByRole("alert").textContent).toContain("serviços alternativos"));
    expect(screen.queryByText(/private gateway/)).toBeNull();
    expect(scan).toHaveBeenCalledOnce();
  });
  it("discards a late result when project/subproject context changes", async () => {
    let finish: (result: WasteEgarScanResult) => void = () => {};
    const scan = vi.fn(() => new Promise<WasteEgarScanResult>(resolve => { finish = resolve; }));
    const props = { onScan: scan, onApply: vi.fn() };
    const view = render(React.createElement(WasteEgarScan, { contextKey: "SYNTH-1", ...props }));
    fireEvent.change(screen.getByLabelText("Selecionar PDF e-GAR"), { target: { files: [new File(["%PDF-SYNTHETIC"], "synthetic.pdf", { type: "application/pdf" })] } });
    await waitFor(() => expect(scan).toHaveBeenCalledOnce());
    view.rerender(React.createElement(WasteEgarScan, { contextKey: "SYNTH-2", ...props }));
    finish(result());
    await waitFor(() => expect(screen.queryByRole("heading", { name: "Rever antes de preencher" })).toBeNull());
    expect(props.onApply).not.toHaveBeenCalled();
  });
});
