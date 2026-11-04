import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { TrpcContext } from "./_core/context";
const mocks = vi.hoisted(() => ({
  events: vi.fn(),
  event: vi.fn(),
  owner: vi.fn(),
  update: vi.fn(),
  remove: vi.fn(),
  claim: vi.fn(),
  release: vi.fn(),
  email: vi.fn(),
  summary: vi.fn(),
}));
vi.mock("./db", () => ({
  getCalendarEvents: mocks.events,
  getCalendarEventById: mocks.event,
  getUserById: mocks.owner,
  updateCalendarEvent: mocks.update,
  deleteCalendarEvent: mocks.remove,
  claimCalendarReminder: mocks.claim,
  releaseCalendarReminderClaim: mocks.release,
}));
vi.mock("./email", () => ({
  sendDeadlineReminderEmail: mocks.email,
  sendOperationalSummaryEmail: mocks.summary,
}));
vi.mock("./scheduled-auth", () => ({
  isAuthorizedSchedulerRequest: () => true,
}));
import { deadlineReminderHandler } from "./scheduled-reminders";
import { appRouter, isModuleManagedCalendarEvent } from "./routers";
const context = {
  user: {
    id: 1,
    role: "admin",
    accountStatus: "active",
    totpEnabled: 1,
    mustChangePassword: 0,
  },
  req: { protocol: "https", headers: {} },
  res: {},
} as unknown as TrpcContext;
const event = (sourceType: string, id = 1) => ({
  id,
  sourceType,
  sourceId: null,
  projectId: 1,
  ownerId: 1,
  name: sourceType,
  firstDate: Date.UTC(2026, 10, 11),
  nextDate: null,
  category: "forecast_context",
  active: 1,
});
beforeEach(() => {
  vi.clearAllMocks();
  vi.useFakeTimers();
  vi.setSystemTime(new Date(Date.UTC(2026, 10, 4)));
  mocks.events.mockResolvedValue([event("kpi_forecast_event")]);
  mocks.event.mockResolvedValue(event("kpi_forecast_event"));
  mocks.owner.mockResolvedValue({
    id: 1,
    name: "Admin",
    email: "test@example.com",
    accountStatus: "active",
  });
  mocks.claim.mockResolvedValue(true);
  mocks.email.mockResolvedValue(undefined);
  mocks.summary.mockResolvedValue(undefined);
});
afterEach(() => vi.useRealTimers());
async function runReminders() {
  const res = { json: vi.fn(), status: vi.fn() };
  res.status.mockReturnValue(res);
  await deadlineReminderHandler({} as any, res as any);
  return res;
}
describe("Eventos de previsão não são prazos de reporting", () => {
  it("não envia emails nem resumos urgentes para datas de contexto KPI", async () => {
    const res = await runReminders();
    expect(mocks.email).not.toHaveBeenCalled();
    expect(mocks.summary).not.toHaveBeenCalled();
    expect(mocks.owner).not.toHaveBeenCalled();
    expect(mocks.claim).not.toHaveBeenCalled();
    expect(res.json).toHaveBeenCalledWith(
      expect.objectContaining({
        ok: true,
        remindersSent: 0,
        urgentDeadlines: 0,
      })
    );
  });
  it("mantém os lembretes normais sem incluir eventos analíticos na contagem", async () => {
    mocks.events.mockResolvedValue([
      event("kpi_forecast_event"),
      event("manual", 2),
    ]);
    const res = await runReminders();
    expect(mocks.email).toHaveBeenCalledOnce();
    expect(mocks.email).toHaveBeenCalledWith(
      expect.objectContaining({ eventName: "manual", daysLeft: 7 })
    );
    expect(mocks.summary).toHaveBeenCalledOnce();
    expect(mocks.summary.mock.calls[0][0].content).not.toContain(
      "kpi_forecast_event"
    );
    expect(res.json).toHaveBeenCalledWith(
      expect.objectContaining({ remindersSent: 1, urgentDeadlines: 1 })
    );
  });
  it("classifica os eventos analíticos como geridos pelo módulo de origem", () => {
    expect(isModuleManagedCalendarEvent("kpi_forecast_event")).toBe(true);
    expect(isModuleManagedCalendarEvent("monitoring_plan")).toBe(true);
    expect(isModuleManagedCalendarEvent("manual")).toBe(false);
  });
  it.each(["update", "delete", "updateStatus", "assignOwner"] as const)(
    "bloqueia calendarEvents.%s e evita avanço automático",
    async action => {
      const api = appRouter.createCaller(context).calendarEvents;
      const call =
        action === "update"
          ? api.update({ id: 1, name: "Alterado" })
          : action === "delete"
            ? api.delete({ id: 1 })
            : action === "updateStatus"
              ? api.updateStatus({ id: 1, status: "reported" })
              : api.assignOwner({ id: 1, ownerId: 2, ownerName: "Outro" });
      await expect(call).rejects.toMatchObject({ code: "BAD_REQUEST" });
      expect(mocks.update).not.toHaveBeenCalled();
      expect(mocks.remove).not.toHaveBeenCalled();
      expect(mocks.events).not.toHaveBeenCalled();
    }
  );
});
