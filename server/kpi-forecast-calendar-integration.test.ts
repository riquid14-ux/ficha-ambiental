import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { TrpcContext } from "./_core/context";

const schedulerToken = "synthetic-scheduler-token-not-a-secret";
const mocks = vi.hoisted(() => ({
  events: vi.fn(),
  event: vi.fn(),
  owner: vi.fn(),
  plan: vi.fn(),
  update: vi.fn(),
  remove: vi.fn(),
  claim: vi.fn(),
  release: vi.fn(),
  database: vi.fn(),
  execute: vi.fn(),
  email: vi.fn(),
  summary: vi.fn(),
}));
vi.mock("./db", () => ({
  getCalendarEvents: mocks.events,
  getCalendarEventById: mocks.event,
  getUserById: mocks.owner,
  getMonitoringPlanById: mocks.plan,
  updateCalendarEvent: mocks.update,
  deleteCalendarEvent: mocks.remove,
  claimCalendarReminder: mocks.claim,
  releaseCalendarReminderClaim: mocks.release,
  getDb: mocks.database,
}));
vi.mock("./email", () => ({
  sendDeadlineReminderEmail: mocks.email,
  sendOperationalSummaryEmail: mocks.summary,
}));
// Use the real scheduler authorization; only its configured credential is synthetic.
vi.mock("./_core/env", async importOriginal => {
  const actual = await importOriginal<typeof import("./_core/env")>();
  return {
    ...actual,
    ENV: { ...actual.ENV, schedulerToken: "synthetic-scheduler-token-not-a-secret" },
  };
});
// A transitive import must never load a workspace .env during these isolated drills.
vi.mock("dotenv/config", () => ({}));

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
  category: sourceType === "kpi_forecast_event" ? "forecast_context" : "reporting",
  active: 1,
});
beforeEach(() => {
  vi.resetAllMocks();
  vi.useFakeTimers();
  vi.setSystemTime(new Date(Date.UTC(2026, 10, 4)));
  mocks.events.mockResolvedValue([event("kpi_forecast_event")]);
  mocks.event.mockResolvedValue(event("kpi_forecast_event"));
  mocks.owner.mockResolvedValue({
    id: 1,
    name: "Administrador sintético",
    email: "owner@example.invalid",
    accountStatus: "active",
  });
  mocks.plan.mockResolvedValue(null);
  mocks.claim.mockResolvedValue(true);
  // INSERT IGNORE returns one affected row for a new synthetic summary claim.
  // UPDATE also succeeds; replay tests explicitly return zero for the next claim.
  mocks.database.mockResolvedValue({ execute: mocks.execute });
  mocks.execute.mockResolvedValue([{ affectedRows: 1 }]);
  mocks.email.mockResolvedValue(true);
  mocks.summary.mockResolvedValue(true);
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.useRealTimers();
});
async function runReminders(authorization: string | undefined = `Bearer ${schedulerToken}`) {
  const res = { json: vi.fn(), status: vi.fn() };
  res.status.mockReturnValue(res);
  await deadlineReminderHandler({ headers: { authorization } } as any, res as any);
  return res;
}
describe("Eventos de previsão não são prazos de reporting", () => {
  it("não envia emails nem resumos urgentes para datas de contexto KPI", async () => {
    const res = await runReminders();
    expect(mocks.email).not.toHaveBeenCalled();
    expect(mocks.summary).not.toHaveBeenCalled();
    expect(mocks.owner).not.toHaveBeenCalled();
    expect(mocks.claim).not.toHaveBeenCalled();
    expect(mocks.database).not.toHaveBeenCalled();
    expect(res.status).toHaveBeenCalledWith(200);
    expect(res.json).toHaveBeenCalledWith(
      expect.objectContaining({
        ok: true,
        remindersSent: 0,
        remindersUnconfirmed: 0,
        summaryStatus: "not_needed",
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
    expect(mocks.claim).toHaveBeenCalledOnce();
    expect(mocks.claim).toHaveBeenCalledWith({
      eventId: 2,
      deadlineDate: Date.UTC(2026, 10, 11),
      reminderDays: 7,
      recipientUserId: 1,
      recipientEmail: "owner@example.invalid",
    });
    expect(mocks.claim.mock.invocationCallOrder[0]).toBeLessThan(
      mocks.email.mock.invocationCallOrder[0]
    );
    expect(mocks.email).toHaveBeenCalledOnce();
    expect(mocks.email).toHaveBeenCalledWith(
      expect.objectContaining({ eventName: "manual", daysLeft: 7 })
    );
    expect(mocks.summary).toHaveBeenCalledOnce();
    expect(mocks.execute).toHaveBeenCalledTimes(2);
    expect(mocks.summary.mock.calls[0][0].content).not.toContain("kpi_forecast_event");
    expect(mocks.summary.mock.calls[0][0].content).toContain("manual");
    expect(res.status).toHaveBeenCalledWith(200);
    expect(res.json).toHaveBeenCalledWith(
      expect.objectContaining({
        ok: true,
        remindersSent: 1,
        remindersUnconfirmed: 0,
        summaryStatus: "sent",
        urgentDeadlines: 1,
      })
    );
  });
  it("classifica os eventos analíticos e dos planos como geridos pelo módulo de origem", () => {
    for (const sourceType of ["kpi_forecast_event", "monitoring_plan", "monitoring_plan_apa", "apa_reporting_cycle"]) {
      expect(isModuleManagedCalendarEvent(sourceType)).toBe(true);
    }
    expect(isModuleManagedCalendarEvent("manual")).toBe(false);
  });
});

describe("Lembretes — confirmação de envio e repetição segura", () => {
  it.each(["false", "exception"] as const)(
    "não conta envio %s como sucesso nem liberta a claim ambígua para replay",
    async outcome => {
      vi.spyOn(console, "error").mockImplementation(() => {});
      mocks.events.mockResolvedValue([event("manual", 2)]);
      mocks.claim.mockResolvedValueOnce(true).mockResolvedValueOnce(false);
      if (outcome === "false") mocks.email.mockResolvedValue(false);
      else mocks.email.mockRejectedValue(new Error("synthetic SMTP outcome unknown"));
      mocks.execute
        .mockResolvedValueOnce([{ affectedRows: 1 }])
        .mockResolvedValueOnce([{ affectedRows: 1 }])
        .mockResolvedValueOnce([{ affectedRows: 0 }]);

      const first = await runReminders();
      expect(first.status).toHaveBeenCalledWith(503);
      expect(first.json).toHaveBeenCalledWith(expect.objectContaining({
        ok: false, remindersSent: 0, remindersUnconfirmed: 1, summaryStatus: "sent",
      }));
      const second = await runReminders();
      expect(second.json).toHaveBeenCalledWith(expect.objectContaining({
        remindersSent: 0, remindersUnconfirmed: 0, summaryStatus: "already_claimed",
      }));
      expect(mocks.email).toHaveBeenCalledOnce();
      expect(mocks.summary).toHaveBeenCalledOnce();
      expect(mocks.release).not.toHaveBeenCalled();
    }
  );

  it("não repete um lembrete nem o resumo já reservado no mesmo período", async () => {
    mocks.events.mockResolvedValue([event("manual", 2)]);
    mocks.claim.mockResolvedValueOnce(true).mockResolvedValueOnce(false);
    mocks.execute
      .mockResolvedValueOnce([{ affectedRows: 1 }])
      .mockResolvedValueOnce([{ affectedRows: 1 }])
      .mockResolvedValueOnce([{ affectedRows: 0 }]);
    await runReminders();
    const replay = await runReminders();
    expect(mocks.email).toHaveBeenCalledOnce();
    expect(mocks.summary).toHaveBeenCalledOnce();
    expect(mocks.execute).toHaveBeenCalledTimes(3);
    expect(mocks.release).not.toHaveBeenCalled();
    expect(replay.status).toHaveBeenCalledWith(200);
    expect(replay.json).toHaveBeenCalledWith(expect.objectContaining({
      ok: true, remindersSent: 0, summaryStatus: "already_claimed", urgentDeadlines: 1,
    }));
  });

  it.each(["false", "exception"] as const)(
    "não declara resumo %s como enviado nem volta a tentar automaticamente",
    async outcome => {
      // Six days triggers an urgent summary but no 30/15/7-day reminder.
      mocks.events.mockResolvedValue([{ ...event("manual", 2), firstDate: Date.UTC(2026, 10, 10) }]);
      if (outcome === "false") mocks.summary.mockResolvedValue(false);
      else mocks.summary.mockRejectedValue(new Error("synthetic summary outcome unknown"));
      mocks.execute
        .mockResolvedValueOnce([{ affectedRows: 1 }])
        .mockResolvedValueOnce([{ affectedRows: 1 }])
        .mockResolvedValueOnce([{ affectedRows: 0 }]);
      const first = await runReminders();
      expect(first.status).toHaveBeenCalledWith(503);
      expect(first.json).toHaveBeenCalledWith(expect.objectContaining({
        ok: false, remindersSent: 0, summaryStatus: "unconfirmed", urgentDeadlines: 1,
      }));
      const second = await runReminders();
      expect(second.json).toHaveBeenCalledWith(expect.objectContaining({ summaryStatus: "already_claimed" }));
      expect(mocks.summary).toHaveBeenCalledOnce();
      expect(mocks.execute).toHaveBeenCalledTimes(3);
      expect(mocks.email).not.toHaveBeenCalled();
      expect(mocks.release).not.toHaveBeenCalled();
    }
  );

  it("não envia um email sem conseguir reservar o lembrete", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    mocks.events.mockResolvedValue([event("manual", 2)]);
    mocks.claim.mockRejectedValue(new Error("synthetic claim persistence failure"));
    const res = await runReminders();
    expect(res.status).toHaveBeenCalledWith(500);
    expect(res.json).toHaveBeenCalledWith({ error: "reminder_failed" });
    expect(mocks.email).not.toHaveBeenCalled();
    expect(mocks.summary).not.toHaveBeenCalled();
    expect(mocks.release).not.toHaveBeenCalled();
  });

  it("não envia um resumo quando a persistência da reserva está indisponível", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    mocks.events.mockResolvedValue([{ ...event("manual", 2), firstDate: Date.UTC(2026, 10, 10) }]);
    mocks.database.mockResolvedValue(null);
    const res = await runReminders();
    expect(res.status).toHaveBeenCalledWith(500);
    expect(res.json).toHaveBeenCalledWith({ error: "reminder_failed" });
    expect(mocks.email).not.toHaveBeenCalled();
    expect(mocks.summary).not.toHaveBeenCalled();
  });

  it("não envia a responsáveis inativos", async () => {
    mocks.events.mockResolvedValue([event("manual", 2)]);
    mocks.owner.mockResolvedValue({ id: 1, email: "inactive@example.invalid", accountStatus: "disabled" });
    await runReminders();
    expect(mocks.claim).not.toHaveBeenCalled();
    expect(mocks.email).not.toHaveBeenCalled();
  });

  it("deduplica o suporte do plano sem distinguir maiúsculas do email interno", async () => {
    mocks.events.mockResolvedValue([{ ...event("monitoring_plan", 2), sourceId: 3 }]);
    mocks.plan.mockResolvedValue({ id: 3, supportEmail: "OWNER@example.invalid", supportName: "Suporte sintético" });
    await runReminders();
    expect(mocks.claim).toHaveBeenCalledOnce();
    expect(mocks.email).toHaveBeenCalledOnce();
  });

  it("envia ao suporte externo distinto sem inventar uma conta de utilizador", async () => {
    mocks.events.mockResolvedValue([{ ...event("monitoring_plan", 2), sourceId: 3 }]);
    mocks.plan.mockResolvedValue({ id: 3, supportEmail: "support@example.invalid", supportName: "Suporte sintético" });
    const res = await runReminders();
    expect(mocks.claim).toHaveBeenCalledTimes(2);
    expect(mocks.claim).toHaveBeenCalledWith(expect.objectContaining({ recipientUserId: null, recipientEmail: "support@example.invalid" }));
    expect(mocks.email).toHaveBeenCalledTimes(2);
    expect(res.json).toHaveBeenCalledWith(expect.objectContaining({ remindersSent: 2, urgentDeadlines: 1 }));
  });

  it.each(["", "Bearer incorrect-synthetic-token", "Basic synthetic-token"])(
    "recusa autorização inválida %s antes de qualquer acesso ou envio",
    async authorization => {
      const res = await runReminders(authorization);
      expect(res.status).toHaveBeenCalledWith(403);
      expect(res.json).toHaveBeenCalledWith({ error: "cron-only" });
      expect(mocks.events).not.toHaveBeenCalled();
      expect(mocks.database).not.toHaveBeenCalled();
      expect(mocks.claim).not.toHaveBeenCalled();
      expect(mocks.email).not.toHaveBeenCalled();
      expect(mocks.summary).not.toHaveBeenCalled();
    }
  );
});

describe.each(["kpi_forecast_event", "monitoring_plan", "monitoring_plan_apa", "apa_reporting_cycle"])(
  "Calendário — evento gerido %s",
  sourceType => {
    it.each(["update", "delete", "updateStatus", "assignOwner"] as const)(
      "bloqueia calendarEvents.%s e evita avanço automático",
      async action => {
        mocks.event.mockResolvedValue(event(sourceType));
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
  }
);
