import { describe, it, expect, vi, beforeEach } from "vitest";
const mocks = vi.hoisted(() => ({ execute: vi.fn(), sendMail: vi.fn() }));
vi.mock("./db", () => ({ getDb: vi.fn(async () => ({ execute: mocks.execute })) }));
vi.mock("nodemailer", () => ({ default: { createTransport: () => ({ sendMail: mocks.sendMail }) } }));
import { sendAccessInvitationEmail } from "./email";
const input = { to: "test@example.invalid", name: "<img src=x>", company: "A & B", role: "ee", projectCodes: ["SIN02"], token: "a".repeat(64) };
const settings = (enabled: string) => [[{ key: "email_enabled", value: enabled }, { key: "email_smtp_host", value: "smtp.example.invalid" }, { key: "email_smtp_user", value: "sender" }, { key: "email_smtp_pass", value: "test-only" }, { key: "email_from", value: "no-reply.northstart.mailrelay@startcampus.pt" }], []];
beforeEach(() => { vi.clearAllMocks(); mocks.execute.mockResolvedValue(settings("true")); mocks.sendMail.mockResolvedValue({ accepted: [input.to] }); });
describe("access invitation email", () => {
  it("reports disabled accurately and sends nothing", async () => { mocks.execute.mockResolvedValue(settings("false")); expect(await sendAccessInvitationEmail(input)).toBe("disabled"); expect(mocks.sendMail).not.toHaveBeenCalled(); });
  it("reports accepted only when the requested recipient was accepted", async () => { expect(await sendAccessInvitationEmail(input)).toBe("sent"); mocks.sendMail.mockResolvedValue({ accepted: [] }); expect(await sendAccessInvitationEmail(input)).toBe("failed"); });
  it("reports SMTP failures instead of a false success", async () => { mocks.sendMail.mockRejectedValue(new Error("Mocked SMTP failure")); expect(await sendAccessInvitationEmail(input)).toBe("failed"); });
  it("escapes untrusted names and supplies a single-use invitation link", async () => { await sendAccessInvitationEmail(input); const html = mocks.sendMail.mock.calls[0][0].html; expect(html).toContain("&lt;img src=x&gt;"); expect(html).not.toContain("<img src=x>"); expect(html).toContain("/login?invite="); expect(html).toContain("7 dias"); });
});
