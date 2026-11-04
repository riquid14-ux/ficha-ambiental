// @vitest-environment jsdom
import React, { createElement } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { getLeedDeliveryChecklistTemplates, leedDeliveryTaskTitle } from "../shared/leed-delivery-checklists";

const mocks = vi.hoisted(() => ({ language: "en", seed: vi.fn(), update: vi.fn(), invalidate: vi.fn() }));
vi.mock("@/contexts/LanguageContext", () => ({ useLanguage: () => ({ language: mocks.language }) }));
vi.mock("@/lib/trpc", () => ({ trpc: {
  useUtils: () => ({ leed: { workspace: { invalidate: mocks.invalidate } } }),
  leed: {
    seedDeliveryChecklist: { useMutation: () => ({ mutate: mocks.seed, isPending: false }) },
    updateTask: { useMutation: () => ({ mutate: mocks.update, isPending: false }) },
  },
} }));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
import { LeedDeliveryChecklist } from "../client/src/components/leed/LeedDeliveryChecklist";

const entry = getLeedDeliveryChecklistTemplates()[0];
const task = { id: 701, certificationId: 7, lifecycleStage: entry.stage, title: leedDeliveryTaskTitle(entry), status: "not_started", externalReferenceUrl: null, completionNote: null, responsibleName: "Owner", dueAt: null };
const renderChecklist = (tasks: any[] = [], credits: any[] = []) => render(createElement(LeedDeliveryChecklist, { certificationId: 7, tasks, credits }));
function firstRow() { return screen.getByText(entry.title[mocks.language as "en" | "pt"]).closest("article")!; }
async function editor(user: ReturnType<typeof userEvent.setup>) {
  const row = firstRow();
  await user.click(within(row).getByText("Evidence, owner and suggested requirements"));
  return within(row);
}
beforeEach(() => {
  vi.stubGlobal("React", React); mocks.language = "en"; vi.clearAllMocks();
  // Radix Select browser APIs not implemented by jsdom.
  if (!HTMLElement.prototype.hasPointerCapture) HTMLElement.prototype.hasPointerCapture = () => false;
  if (!HTMLElement.prototype.setPointerCapture) HTMLElement.prototype.setPointerCapture = () => undefined;
  if (!HTMLElement.prototype.releasePointerCapture) HTMLElement.prototype.releasePointerCapture = () => undefined;
  if (!HTMLElement.prototype.scrollIntoView) HTMLElement.prototype.scrollIntoView = () => undefined;
});
afterEach(cleanup);

describe("LEED delivery checklist UI", () => {
  it("renders unsaved templates separately and never seeds or updates on mount", async () => {
    const user = userEvent.setup(); renderChecklist();
    expect(screen.getByText("Handover checklists")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Create 36 missing items" })).toBeTruthy();
    expect(screen.getAllByText("Not created")).toHaveLength(12);
    expect(mocks.seed).not.toHaveBeenCalled(); expect(mocks.update).not.toHaveBeenCalled();
    await user.click(screen.getByRole("button", { name: "Create 36 missing items" }));
    expect(mocks.seed).toHaveBeenCalledWith({ certificationId: 7 });
  });
  it("uses local Portuguese pairs and provides 12 templates on every stage tab", async () => {
    mocks.language = "pt"; const user = userEvent.setup(); renderChecklist();
    expect(screen.getByText("Checklists de entrega")).toBeTruthy();
    await user.click(screen.getByRole("tab", { name: /Fim de construção/ }));
    expect(screen.getAllByText("Por criar")).toHaveLength(12);
    expect(screen.getByText("Fechar resíduos e destinos com rastreabilidade")).toBeTruthy();
    await user.click(screen.getByRole("tab", { name: /Commissioning e operação/ }));
    expect(screen.getByText("Concluir formação e aceitação pela operação")).toBeTruthy();
    expect(mocks.seed).not.toHaveBeenCalled(); expect(mocks.update).not.toHaveBeenCalled();
  });
  it("requires valid HTTPS evidence and a sufficient note before checkbox completion", async () => {
    const user = userEvent.setup(); renderChecklist([task]); const row = firstRow();
    const checkbox = within(row).getByRole("checkbox") as HTMLButtonElement;
    expect(checkbox.disabled).toBe(true);
    const fields = await editor(user);
    await user.type(fields.getByLabelText("Evidence reference (HTTPS)"), "http://example.org/report");
    await user.type(fields.getByLabelText("Completion note / non-applicability reason"), "Checked approved drawing page 4.");
    expect(checkbox.disabled).toBe(true);
    await user.clear(fields.getByLabelText("Evidence reference (HTTPS)"));
    await user.type(fields.getByLabelText("Evidence reference (HTTPS)"), "https://example.org/report");
    expect(checkbox.disabled).toBe(false);
    await user.click(checkbox);
    expect(mocks.update).toHaveBeenCalledWith(expect.objectContaining({ taskId: 701, status: "done", externalReferenceUrl: "https://example.org/report", completionNote: "Checked approved drawing page 4." }));
  });
  it("persists owner, due date and documentary fields with an explicit save", async () => {
    const user = userEvent.setup(); renderChecklist([task]); const fields = await editor(user);
    await user.clear(fields.getByLabelText("Assigned owner")); await user.type(fields.getByLabelText("Assigned owner"), "LEED reviewer");
    await user.type(fields.getByLabelText("Handover due date"), "2026-12-01");
    await user.type(fields.getByLabelText("Evidence reference (HTTPS)"), "https://example.org/design");
    await user.type(fields.getByLabelText("Completion note / non-applicability reason"), "Review in progress; drawing 4.");
    expect(mocks.update).not.toHaveBeenCalled();
    await user.click(fields.getByRole("button", { name: "Save record" }));
    expect(mocks.update).toHaveBeenCalledWith(expect.objectContaining({ taskId: 701, responsibleName: "LEED reviewer", dueAt: expect.any(Number), externalReferenceUrl: "https://example.org/design", completionNote: "Review in progress; drawing 4." }));
  });
  it("requires a reason for N/A and does not count N/A as documented completion", async () => {
    const user = userEvent.setup(); renderChecklist([task]); const fields = await editor(user);
    await user.click(fields.getByRole("combobox"));
    await user.click(await screen.findByRole("option", { name: "Not applicable — justify" }));
    expect((fields.getByRole("button", { name: "Save record" }) as HTMLButtonElement).disabled).toBe(true);
    await user.type(fields.getByLabelText("Completion note / non-applicability reason"), "Excluded from registered project scope, confirmed by AP.");
    await user.click(fields.getByRole("button", { name: "Save record" }));
    expect(mocks.update).toHaveBeenCalledWith(expect.objectContaining({ status: "not_applicable", completionNote: expect.stringContaining("Excluded"), externalReferenceUrl: null }));
    expect(within(firstRow()).getByRole("checkbox").getAttribute("aria-checked")).toBe("false");
  });
  it("shows incomplete legacy done rows as gaps, and duplicate IDs disable edits", () => {
    renderChecklist([{ ...task, status: "done" }, { ...task, id: 702 }]);
    const row = within(firstRow());
    expect(row.getByText("Completed without sufficient documentation")).toBeTruthy();
    expect(row.getByText(/Duplicate tasks exist/)).toBeTruthy();
    expect((row.getByRole("checkbox") as HTMLButtonElement).disabled).toBe(true);
  });
  it("suggests imported credits for human review without writing or altering selected state", async () => {
    const user = userEvent.setup();
    const credit = { id: 91, itemCode: "IPc1", title: "Integrative process", requirements: "Review project-wide coordination", selectedForTarget: false, creditType: "credit" };
    renderChecklist([task], [credit]); const fields = await editor(user);
    expect(fields.getByText("Keyword suggestions — not confirmed requirements")).toBeTruthy();
    expect(fields.getByText("IPc1 · Integrative process")).toBeTruthy();
    expect(credit.selectedForTarget).toBe(false); expect(mocks.update).not.toHaveBeenCalled();
  });
});
