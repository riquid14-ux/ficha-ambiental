import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
vi.mock("./_core/env", () => ({ ENV: { schedulerToken: "security10-synthetic-scheduler-token" } }));
vi.mock("./email", () => ({ sendDeadlineReminderEmail: vi.fn().mockResolvedValue(undefined), sendOperationalSummaryEmail: vi.fn().mockResolvedValue(undefined) }));
import { weeklyReminderHandler, deadlineReminderHandler } from "./scheduled-reminders";
import * as db from "./db";
import * as email from "./email";
function response() {
  const res: any = { status: vi.fn(), json: vi.fn() };
  res.status.mockReturnValue(res); res.json.mockReturnValue(res); return res;
}
beforeEach(() => { vi.clearAllMocks(); });
afterEach(() => { vi.restoreAllMocks(); });
describe("10-security scheduler: zero emails emitidos", () => {
  it("endpoints sem token não consultam DB nem pedem envio", async () => {
    const companies = vi.spyOn(db, "getAllCompanies");
    const events = vi.spyOn(db, "getCalendarEvents");
    for (const handler of [weeklyReminderHandler, deadlineReminderHandler]) {
      const res = response(); await handler({ headers: {} } as any, res);
      expect(res.status).toHaveBeenCalledWith(403);
      expect(res.json).toHaveBeenCalledWith({ error: "cron-only" });
    }
    expect(companies).not.toHaveBeenCalled(); expect(events).not.toHaveBeenCalled();
    expect(email.sendOperationalSummaryEmail).not.toHaveBeenCalled();
    expect(email.sendDeadlineReminderEmail).not.toHaveBeenCalled();
  });
});
