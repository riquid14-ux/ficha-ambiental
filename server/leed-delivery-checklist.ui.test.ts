// @vitest-environment jsdom
import React, { createElement } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import {
  getLeedDeliveryChecklistTemplates,
  leedDeliveryTaskTitle,
} from "../shared/leed-delivery-checklists";

const mocks = vi.hoisted(() => ({
  language: "en",
  role: "pm",
  seedPending: false,
  seed: vi.fn(),
  update: vi.fn(),
  invalidate: vi.fn(),
}));
vi.mock("@/contexts/LanguageContext", () => ({
  useLanguage: () => ({ language: mocks.language }),
}));
vi.mock("@/_core/hooks/useAuth", () => ({
  useAuth: () => ({ user: { role: mocks.role } }),
}));
vi.mock("@/lib/trpc", () => ({
  trpc: {
    useUtils: () => ({ leed: { workspace: { invalidate: mocks.invalidate } } }),
    leed: {
      seedDeliveryChecklist: {
        useMutation: () => ({
          mutate: mocks.seed,
          isPending: mocks.seedPending,
        }),
      },
      updateTask: {
        useMutation: () => ({ mutate: mocks.update, isPending: false }),
      },
    },
  },
}));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
import { LeedDeliveryChecklist } from "../client/src/components/leed/LeedDeliveryChecklist";

const templates = getLeedDeliveryChecklistTemplates();
const entry = templates[0];
const task = {
  id: 701,
  certificationId: 7,
  lifecycleStage: entry.stage,
  title: leedDeliveryTaskTitle(entry),
  status: "not_started",
  externalReferenceUrl: null,
  completionNote: null,
  responsibleName: "Owner",
  dueAt: null,
};
const evidence = {
  externalReferenceUrl: "https://example.org/report",
  completionNote: "Checked approved drawing page 4.",
};
const renderChecklist = (tasks: any[] = [], credits: any[] = []) =>
  render(
    createElement(LeedDeliveryChecklist, { certificationId: 7, tasks, credits })
  );
function firstRow() {
  return document
    .getElementById(`leed-delivery-check-${entry.id}`)!
    .closest("article")!;
}
async function editor(user: ReturnType<typeof userEvent.setup>) {
  await user.click(within(firstRow()).getByRole("button", { name: "Details" }));
  return within(screen.getByRole("dialog"));
}
beforeEach(() => {
  vi.stubGlobal("React", React);
  mocks.language = "en";
  mocks.role = "pm";
  mocks.seedPending = false;
  vi.clearAllMocks();
  if (!HTMLElement.prototype.hasPointerCapture)
    HTMLElement.prototype.hasPointerCapture = () => false;
  if (!HTMLElement.prototype.setPointerCapture)
    HTMLElement.prototype.setPointerCapture = () => undefined;
  if (!HTMLElement.prototype.releasePointerCapture)
    HTMLElement.prototype.releasePointerCapture = () => undefined;
  if (!HTMLElement.prototype.scrollIntoView)
    HTMLElement.prototype.scrollIntoView = () => undefined;
});
afterEach(cleanup);

describe("LEED delivery checklist UI", () => {
  it("renders zero-state templates without dates or automatic mutations", async () => {
    const user = userEvent.setup();
    renderChecklist();
    expect(screen.getByText("Handover plan")).toBeTruthy();
    expect(
      screen.getByRole("button", { name: "Create missing points (36)" })
    ).toBeTruthy();
    expect(screen.getAllByText("Not created")).toHaveLength(12);
    expect(screen.getAllByRole("checkbox")).toHaveLength(12);
    expect(screen.queryByText(/2027/)).toBeNull();
    expect(mocks.seed).not.toHaveBeenCalled();
    expect(mocks.update).not.toHaveBeenCalled();
    await user.click(
      screen.getByRole("button", { name: "Create missing points (36)" })
    );
    expect(mocks.seed).toHaveBeenCalledWith({ certificationId: 7 });
    expect(screen.getAllByText("Not created")).toHaveLength(12);
  });
  it("supports bilingual three-phase focused lists and arrow-key phase selection", async () => {
    mocks.language = "pt";
    const user = userEvent.setup();
    renderChecklist();
    expect(screen.getByText("Plano de entregas")).toBeTruthy();
    await user.click(screen.getByRole("tab", { name: /Final de construção/ }));
    expect(screen.getAllByText("Por criar")).toHaveLength(12);
    expect(
      screen.getByText("Fechar resíduos e destinos com rastreabilidade")
    ).toBeTruthy();
    await user.keyboard("{ArrowRight}");
    expect(
      screen.getByText("Concluir formação e aceitação pela operação")
    ).toBeTruthy();
    expect(mocks.seed).not.toHaveBeenCalled();
    expect(mocks.update).not.toHaveBeenCalled();
  });
  it("opens evidence editor from an enabled checkbox and requires explicit save to complete", async () => {
    const user = userEvent.setup();
    renderChecklist([task]);
    const checkbox = within(firstRow()).getByRole(
      "checkbox"
    ) as HTMLButtonElement;
    expect(checkbox.disabled).toBe(false);
    await user.click(checkbox);
    const fields = within(screen.getByRole("dialog"));
    expect(fields.getByText("Complete handover point")).toBeTruthy();
    expect(mocks.update).not.toHaveBeenCalled();
    expect(checkbox.getAttribute("aria-checked")).toBe("false");
    await user.type(
      fields.getByLabelText("Evidence reference (HTTPS)"),
      "http://example.org/report"
    );
    await user.type(
      fields.getByLabelText("Completion note / non-applicability reason"),
      evidence.completionNote
    );
    expect(
      (
        fields.getByRole("button", {
          name: "Save and complete point",
        }) as HTMLButtonElement
      ).disabled
    ).toBe(true);
    await user.clear(fields.getByLabelText("Evidence reference (HTTPS)"));
    await user.type(
      fields.getByLabelText("Evidence reference (HTTPS)"),
      evidence.externalReferenceUrl
    );
    expect(mocks.update).not.toHaveBeenCalled();
    await user.click(
      fields.getByRole("button", { name: "Save and complete point" })
    );
    expect(mocks.update).toHaveBeenCalledWith(
      expect.objectContaining({ taskId: 701, status: "done", ...evidence })
    );
    expect(checkbox.getAttribute("aria-checked")).toBe("false");
  });
  it("ticks directly only when the persisted evidence and note already pass the completion gate", async () => {
    const user = userEvent.setup();
    renderChecklist([{ ...task, ...evidence }]);
    await user.click(within(firstRow()).getByRole("checkbox"));
    expect(mocks.update).toHaveBeenCalledWith({ taskId: 701, status: "done" });
    expect(screen.queryByRole("dialog")).toBeNull();
  });
  it("uncreated checkbox opens explicit creation and waits for persisted data before ticking", async () => {
    const user = userEvent.setup();
    const view = renderChecklist();
    await user.click(within(firstRow()).getByRole("checkbox"));
    expect(mocks.seed).not.toHaveBeenCalled();
    expect(mocks.update).not.toHaveBeenCalled();
    const dialog = within(screen.getByRole("dialog"));
    expect(dialog.getByText("Create handover points")).toBeTruthy();
    await user.click(
      dialog.getByRole("button", { name: "Create missing points" })
    );
    expect(mocks.seed).toHaveBeenCalledTimes(1);
    expect(
      document
        .getElementById(`leed-delivery-check-${entry.id}`)!
        .getAttribute("aria-checked")
    ).toBe("false");
    mocks.seedPending = true;
    view.rerender(
      createElement(LeedDeliveryChecklist, {
        certificationId: 7,
        tasks: [],
        credits: [],
      })
    );
    expect(
      (
        document.getElementById(
          `leed-delivery-check-${entry.id}`
        ) as HTMLButtonElement
      ).disabled
    ).toBe(true);
    expect(mocks.update).not.toHaveBeenCalled();
  });
  it("persists owner and real dueAt only after explicit editor save", async () => {
    const user = userEvent.setup();
    renderChecklist([task]);
    const fields = await editor(user);
    await user.clear(fields.getByLabelText("Assigned owner"));
    await user.type(fields.getByLabelText("Assigned owner"), "LEED reviewer");
    const dateInput = fields.getByLabelText(/Handover due date/);
    await user.type(dateInput, "2026-12-01");
    await user.type(
      fields.getByLabelText("Evidence reference (HTTPS)"),
      "https://example.org/design"
    );
    await user.type(
      fields.getByLabelText("Completion note / non-applicability reason"),
      "Review in progress; drawing 4."
    );
    expect(mocks.update).not.toHaveBeenCalled();
    await user.click(fields.getByRole("button", { name: "Save record" }));
    expect(mocks.update).toHaveBeenCalledWith(
      expect.objectContaining({
        taskId: 701,
        responsibleName: "LEED reviewer",
        dueAt: new Date("2026-12-01T23:59:59").getTime(),
      })
    );
  });
  it("requires N/A reason without counting it as documented completion", async () => {
    const user = userEvent.setup();
    renderChecklist([task]);
    const fields = await editor(user);
    await user.click(fields.getByRole("combobox"));
    await user.click(
      await screen.findByRole("option", { name: "Not applicable — justify" })
    );
    expect(
      (fields.getByRole("button", { name: "Save record" }) as HTMLButtonElement)
        .disabled
    ).toBe(true);
    await user.type(
      fields.getByLabelText("Completion note / non-applicability reason"),
      "Excluded from registered scope, confirmed by AP."
    );
    await user.click(fields.getByRole("button", { name: "Save record" }));
    expect(mocks.update).toHaveBeenCalledWith(
      expect.objectContaining({
        status: "not_applicable",
        completionNote: expect.stringContaining("Excluded"),
        externalReferenceUrl: null,
      })
    );
    expect(
      document
        .getElementById(`leed-delivery-check-${entry.id}`)!
        .getAttribute("aria-checked")
    ).toBe("false");
  });
  it("reopens only after explicit confirmation, retaining evidence and history by status-only update", async () => {
    const user = userEvent.setup();
    renderChecklist([{ ...task, status: "done", ...evidence }]);
    await user.click(within(firstRow()).getByRole("checkbox"));
    expect(mocks.update).not.toHaveBeenCalled();
    await user.click(screen.getByRole("button", { name: "Confirm reopen" }));
    expect(mocks.update).toHaveBeenCalledWith({
      taskId: 701,
      status: "not_started",
    });
  });
  it("shows legacy evidence gaps and disables duplicate edits", () => {
    renderChecklist([
      { ...task, status: "done" },
      { ...task, id: 702 },
    ]);
    const row = within(firstRow());
    expect(
      row.getByText("Completed without sufficient documentation")
    ).toBeTruthy();
    expect(row.getByText(/Duplicate tasks exist/)).toBeTruthy();
    expect((row.getByRole("checkbox") as HTMLButtonElement).disabled).toBe(
      true
    );
    expect(
      (row.getByRole("button", { name: "Details" }) as HTMLButtonElement)
        .disabled
    ).toBe(true);
  });
  it("shows actual chronological markers with selectable real years and opens the task editor", async () => {
    const user = userEvent.setup();
    renderChecklist([
      { ...task, dueAt: new Date("2026-01-01T12:00:00Z").getTime() },
      {
        ...task,
        id: 702,
        title: leedDeliveryTaskTitle(templates[12]),
        lifecycleStage: "construction",
        dueAt: new Date("2028-12-01T12:00:00Z").getTime(),
      },
    ]);
    const timeline = screen.getByLabelText(
      "Due-date chronology — scroll horizontally"
    );
    const dates = Array.from(timeline.querySelectorAll("time")).map(node =>
      node.getAttribute("datetime")
    );
    expect(dates).toEqual([
      "2026-01-01T12:00:00.000Z",
      "2028-12-01T12:00:00.000Z",
    ]);
    expect(within(timeline).getByText("Overdue")).toBeTruthy();
    expect(screen.queryByRole("option", { name: "2027" })).toBeNull();
    await user.selectOptions(screen.getByLabelText("Year"), "2028");
    expect(timeline.querySelectorAll("time")).toHaveLength(1);
    await user.click(within(timeline).getByRole("button"));
    expect(
      within(screen.getByRole("dialog")).getByText(templates[12].title.en)
    ).toBeTruthy();
    expect(mocks.update).not.toHaveBeenCalled();
  });
  it("keeps read-only roles from creating, ticking, or saving while allowing evidence details", async () => {
    mocks.role = "fiscalizacao";
    const user = userEvent.setup();
    renderChecklist([task]);
    expect(
      (within(firstRow()).getByRole("checkbox") as HTMLButtonElement).disabled
    ).toBe(true);
    expect(
      (
        screen.getByRole("button", {
          name: "Create missing points (35)",
        }) as HTMLButtonElement
      ).disabled
    ).toBe(true);
    const fields = await editor(user);
    expect(
      (fields.getByRole("button", { name: "Save record" }) as HTMLButtonElement)
        .disabled
    ).toBe(true);
    expect(mocks.seed).not.toHaveBeenCalled();
    expect(mocks.update).not.toHaveBeenCalled();
  });
  it("keeps keyword suggestions review-only without changing imported credit state", async () => {
    const user = userEvent.setup();
    const credit = {
      id: 91,
      itemCode: "IPc1",
      title: "Integrative process",
      requirements: "Review project-wide coordination",
      selectedForTarget: false,
      creditType: "credit",
    };
    renderChecklist([task], [credit]);
    const fields = await editor(user);
    await user.click(
      fields.getByText("Suggested requirements for human review")
    );
    expect(
      fields.getByText("Keyword suggestions — not confirmed requirements")
    ).toBeTruthy();
    expect(fields.getByText("IPc1 · Integrative process")).toBeTruthy();
    expect(credit.selectedForTarget).toBe(false);
    expect(mocks.update).not.toHaveBeenCalled();
  });
});
