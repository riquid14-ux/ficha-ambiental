import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

const mocks = vi.hoisted(() => ({
  execute: vi.fn(), getDb: vi.fn(), sendMail: vi.fn(), createTransport: vi.fn(), close: vi.fn(),
}));
vi.mock("./db", () => ({ getDb: mocks.getDb }));
vi.mock("nodemailer", () => ({ default: { createTransport: mocks.createTransport } }));
import { sendAccessInvitationEmail, sendInvitationEmail, sendAccessDeniedNotification, warnEmailConfigurationAtStartup } from "./email";
// Ops is an import-safe CLI module and is exercised with the same Nodemailer mock.
import { incidentSmtpOptions, notifyIncident, sendIncidentEmail } from "../ops/notify-incident.mjs";

const input = { to: "invite@example.invalid", name: "<img src=x>", company: "A & B", role: "ee", projectCodes: ["SIN02"], token: "a".repeat(64) };
const smtpEnv = {
  SMTP_HOST: "relay.example.invalid", SMTP_USER: "synthetic-user", SMTP_PASS: "synthetic-password",
  SMTP_FROM: "no-reply.northstart.mailrelay@startcampus.pt", SMTP_PORT: "587", SMTP_REQUIRE_TLS: "true",
  STAND_RUNTIME_MODE: "corporate", INCIDENT_EMAIL_RECIPIENTS: "one@example.invalid,two@example.invalid",
};
const incident = { appName: "pga", incidentId: "synthetic-incident", detectedAt: new Date(0).toISOString(), pm2Status: "errored", restartCount: 3, backupStatus: "managed_by_it", recoveryStatus: "not_requested", incidentDirectory: "/tmp/synthetic", logExcerpt: "synthetic failure, no personal data" };
function settings(overrides: Record<string, string> = {}) {
  const base = { email_enabled: "true", email_smtp_host: "admin-relay.example.invalid", email_smtp_port: "587", email_smtp_user: "admin-synthetic-user", email_smtp_pass: "admin-synthetic-password", email_from: "no-reply.northstart.mailrelay@startcampus.pt", email_from_name: "Synthetic App", ...overrides };
  return [Object.entries(base).map(([key, value]) => ({ key, value })), []];
}

beforeEach(() => {
  vi.clearAllMocks();
  for (const key of ["SMTP_HOST", "SMTP_PORT", "SMTP_USER", "SMTP_PASS", "SMTP_FROM", "SMTP_REQUIRE_TLS", "SMTP_SECURE", "NODE_TLS_REJECT_UNAUTHORIZED"]) vi.stubEnv(key, "");
  vi.stubEnv("STAND_RUNTIME_MODE", "managed");
  mocks.getDb.mockResolvedValue({ execute: mocks.execute });
  mocks.execute.mockResolvedValue([[], []]);
  mocks.createTransport.mockReturnValue({ sendMail: mocks.sendMail, close: mocks.close });
  mocks.sendMail.mockResolvedValue({ accepted: [input.to] });
  vi.spyOn(console, "warn").mockImplementation(() => {});
  vi.spyOn(console, "log").mockImplementation(() => {});
  vi.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => { vi.unstubAllEnvs(); vi.restoreAllMocks(); });

function corporateConfig(overrides: Record<string, string> = {}) {
  vi.stubEnv("STAND_RUNTIME_MODE", "corporate");
  mocks.execute.mockResolvedValue(settings(overrides));
}

describe("07 email: disabled by default and admin compatibility", () => {
  it("does not use a public relay when SMTP_HOST is missing; startup warns without connecting", async () => {
    expect(await warnEmailConfigurationAtStartup()).toEqual({ enabled: false, reason: "smtp_host_missing" });
    expect(await sendAccessInvitationEmail(input)).toBe("disabled");
    expect(await sendInvitationEmail(input.to, "Synthetic", "Synthetic", "ee", "Synthetic")).toBe(false);
    expect(mocks.createTransport).not.toHaveBeenCalled();
    expect(console.warn).toHaveBeenCalledWith(expect.stringContaining("Email desativado"));
  });
  it("does not fall back to gmail when the database is unavailable", async () => {
    mocks.getDb.mockResolvedValue(null);
    expect(await sendAccessInvitationEmail(input)).toBe("disabled");
    expect(mocks.createTransport).not.toHaveBeenCalled();
  });
  it("uses explicit environment config when the DB is unavailable", async () => {
    mocks.getDb.mockResolvedValue(null);
    for (const [key, value] of Object.entries(smtpEnv)) vi.stubEnv(key, value);
    expect(await sendAccessInvitationEmail(input)).toBe("sent");
    expect(mocks.createTransport).toHaveBeenCalledWith(expect.objectContaining({ host: smtpEnv.SMTP_HOST, port: 587, secure: false, requireTLS: true }));
  });
  it("activates the internal relay without SMTP credentials and omits auth", async () => {
    mocks.getDb.mockResolvedValue(null);
    vi.stubEnv("SMTP_HOST", "mailrelay.int.startcampus.pt");
    vi.stubEnv("SMTP_FROM", "no-reply.northstart.mailrelay@startcampus.pt");
    vi.stubEnv("SMTP_PORT", "587");
    vi.stubEnv("SMTP_REQUIRE_TLS", "true");
    vi.stubEnv("STAND_RUNTIME_MODE", "corporate");
    expect(await sendAccessInvitationEmail(input)).toBe("sent");
    const options = mocks.createTransport.mock.calls[0][0];
    expect(options).toMatchObject({ host: "mailrelay.int.startcampus.pt", port: 587, secure: false, requireTLS: true, tls: { rejectUnauthorized: true, minVersion: "TLSv1.2" } });
    expect(options).not.toHaveProperty("auth");
  });
  it("keeps admin app_settings usable even without an environment relay", async () => {
    corporateConfig();
    expect(await warnEmailConfigurationAtStartup()).toEqual({ enabled: true });
    expect(mocks.createTransport).not.toHaveBeenCalled();
    expect(await sendAccessInvitationEmail(input)).toBe("sent");
    expect(mocks.createTransport).toHaveBeenCalledWith(expect.objectContaining({ host: "admin-relay.example.invalid", auth: { user: "admin-synthetic-user", pass: "admin-synthetic-password" } }));
    expect(mocks.sendMail.mock.calls[0][0].from).toBe('"Synthetic App" <no-reply.northstart.mailrelay@startcampus.pt>');
  });
  it("admin disabled setting takes precedence over fully configured environment", async () => {
    for (const [key, value] of Object.entries(smtpEnv)) vi.stubEnv(key, value);
    mocks.execute.mockResolvedValue(settings({ email_enabled: "false" }));
    expect(await sendAccessInvitationEmail(input)).toBe("disabled");
    expect(mocks.createTransport).not.toHaveBeenCalled();
  });
  it("missing SMTP host disables all senders, including legacy notifications", async () => {
    mocks.execute.mockResolvedValue(settings({ email_smtp_host: "" }));
    expect(await sendAccessInvitationEmail(input)).toBe("disabled");
    expect(await sendAccessDeniedNotification("synthetic@example.invalid")).toBe(false);
    expect(mocks.createTransport).not.toHaveBeenCalled();
  });
  it("empty DB credentials do not override a configured environment relay", async () => {
    vi.stubEnv("SMTP_HOST", "mailrelay.int.startcampus.pt");
    vi.stubEnv("SMTP_FROM", "no-reply.northstart.mailrelay@startcampus.pt");
    mocks.execute.mockResolvedValue(settings({ email_smtp_host: "", email_smtp_user: "", email_smtp_pass: "", email_from: "" }));
    expect(await sendAccessInvitationEmail(input)).toBe("sent");
    expect(mocks.createTransport.mock.calls[0][0]).not.toHaveProperty("auth");
  });
  it("missing SMTP_FROM rejects an otherwise configured relay", async () => {
    vi.stubEnv("SMTP_HOST", "mailrelay.int.startcampus.pt");
    vi.stubEnv("SMTP_FROM", "");
    mocks.execute.mockResolvedValue(settings({ email_smtp_host: "", email_from: "" }));
    expect(await sendAccessInvitationEmail(input)).toBe("disabled");
  });
  it("missing SMTP credentials still sends through the relay", async () => {
    mocks.execute.mockResolvedValue(settings({ email_smtp_user: "", email_smtp_pass: "" }));
    expect(await sendAccessInvitationEmail(input)).toBe("sent");
    expect(await sendAccessDeniedNotification("synthetic@example.invalid")).toBe(true);
    expect(mocks.createTransport.mock.calls[0][0]).not.toHaveProperty("auth");
  });
});

describe("07 email: SMTP security and invitation result contract", () => {
  it("enforces STARTTLS by default on 587, verifies certificates and avoids opportunistic downgrade", async () => {
    corporateConfig();
    expect(await sendAccessInvitationEmail(input)).toBe("sent");
    expect(mocks.createTransport).toHaveBeenCalledWith(expect.objectContaining({ port: 587, secure: false, requireTLS: true, ignoreTLS: false, opportunisticTLS: false, tls: { rejectUnauthorized: true, minVersion: "TLSv1.2" } }));
  });
  it.each([
    ["SMTP_REQUIRE_TLS", "false"], ["SMTP_REQUIRE_TLS", "garbage"], ["SMTP_SECURE", "true"], ["NODE_TLS_REJECT_UNAUTHORIZED", "0"],
  ])("rejects corporate %s=%s before any SMTP connection", async (key, value) => {
    corporateConfig(); vi.stubEnv(key, value);
    expect(await warnEmailConfigurationAtStartup()).toEqual({ enabled: false, reason: "smtp_policy_rejected" });
    expect(await sendAccessInvitationEmail(input)).toBe("failed");
    expect(mocks.createTransport).not.toHaveBeenCalled();
  });
  it.each(["25", "465", "0", "NaN", "65536"])("rejects corporate port %s", async port => {
    corporateConfig({ email_smtp_port: port });
    expect(await sendAccessInvitationEmail(input)).toBe("failed");
    expect(mocks.createTransport).not.toHaveBeenCalled();
  });
  it("allows a configured corporate From without a hard-coded address policy", async () => {
    corporateConfig({ email_from: "northstart-relay@example.invalid" });
    expect(await sendAccessInvitationEmail(input)).toBe("sent");
    expect(mocks.createTransport).toHaveBeenCalled();
    expect(mocks.sendMail.mock.calls[0][0].from).toContain("northstart-relay@example.invalid");
  });
  it("allows explicit opportunistic TLS opt-out only outside corporate mode", async () => {
    mocks.execute.mockResolvedValue(settings()); vi.stubEnv("SMTP_REQUIRE_TLS", "false");
    expect(await sendAccessInvitationEmail(input)).toBe("sent");
    expect(mocks.createTransport).toHaveBeenCalledWith(expect.objectContaining({ requireTLS: false, ignoreTLS: false, opportunisticTLS: false }));
  });
  it("returns sent only for the intended accepted recipient, otherwise failed", async () => {
    corporateConfig();
    expect(await sendAccessInvitationEmail(input)).toBe("sent");
    mocks.sendMail.mockResolvedValue({ accepted: ["other@example.invalid"], rejected: [input.to] });
    expect(await sendAccessInvitationEmail(input)).toBe("failed");
    mocks.sendMail.mockRejectedValue(new Error(`Synthetic provider error: ${input.token} ${input.to} synthetic-password`));
    expect(await sendAccessInvitationEmail(input)).toBe("failed");
    expect(JSON.stringify(vi.mocked(console.warn).mock.calls)).not.toContain(input.token);
    expect(JSON.stringify(vi.mocked(console.warn).mock.calls)).not.toContain(input.to);
    expect(JSON.stringify(vi.mocked(console.warn).mock.calls)).not.toContain("synthetic-password");
  });
  it("keeps HTML escaping and the single-use 7-day invite link", async () => {
    corporateConfig(); await sendAccessInvitationEmail(input);
    const html = mocks.sendMail.mock.calls[0][0].html;
    expect(html).toContain("&lt;img src=x&gt;"); expect(html).not.toContain("<img src=x>");
    expect(html).toContain("A &amp; B"); expect(html).toContain("/login?invite="); expect(html).toContain("7 dias");
  });
});

describe("07 incidents: same SMTP policy and no corporate external dispatch", () => {
  it("defaults to disabled with no host, never constructs SMTP", async () => {
    expect(incidentSmtpOptions({})).toBeNull();
    expect(await sendIncidentEmail(incident, {})).toEqual({ sent: false, reason: "smtp_not_configured" });
    expect(mocks.createTransport).not.toHaveBeenCalled();
  });
  it("defaults to authenticated STARTTLS 587 with the approved From", async () => {
    const env = { ...smtpEnv }; delete (env as any).SMTP_PORT; delete (env as any).SMTP_REQUIRE_TLS;
    expect(incidentSmtpOptions(env)).toMatchObject({ port: 587, secure: false, requireTLS: true, ignoreTLS: false, opportunisticTLS: false, tls: { rejectUnauthorized: true, minVersion: "TLSv1.2" } });
    mocks.sendMail.mockResolvedValue({ accepted: ["one@example.invalid", "two@example.invalid"] });
    expect(await sendIncidentEmail(incident, env)).toEqual({ sent: true });
    expect(mocks.sendMail.mock.calls[0][0].from).toBe("no-reply.northstart.mailrelay@startcampus.pt");
    expect(mocks.close).toHaveBeenCalledOnce();
  });
  it("supports incident alerts through the internal relay without auth", async () => {
    const env = {
      SMTP_HOST: "mailrelay.int.startcampus.pt",
      SMTP_FROM: "no-reply.northstart.mailrelay@startcampus.pt",
      SMTP_PORT: "587",
      SMTP_REQUIRE_TLS: "true",
      STAND_RUNTIME_MODE: "corporate",
      INCIDENT_EMAIL_RECIPIENTS: "one@example.invalid,two@example.invalid",
    };
    mocks.sendMail.mockResolvedValue({ accepted: env.INCIDENT_EMAIL_RECIPIENTS.split(",") });
    expect(await sendIncidentEmail(incident, env)).toEqual({ sent: true });
    expect(mocks.createTransport.mock.calls[0][0]).not.toHaveProperty("auth");
    expect(mocks.sendMail.mock.calls[0][0].from).toBe(env.SMTP_FROM);
  });
  it.each([
    ["SMTP_REQUIRE_TLS", "false"], ["SMTP_REQUIRE_TLS", "invalid"], ["SMTP_PORT", "465"], ["SMTP_PORT", "abc"], ["SMTP_SECURE", "true"], ["NODE_TLS_REJECT_UNAUTHORIZED", "0"],
  ])("blocks incident %s=%s locally", (key, value) => {
    expect(() => incidentSmtpOptions({ ...smtpEnv, [key]: value })).toThrow();
    expect(mocks.createTransport).not.toHaveBeenCalled();
  });
  it("does not claim alert delivery when any recipient was rejected", async () => {
    mocks.sendMail.mockResolvedValue({ accepted: ["one@example.invalid"] });
    expect(await sendIncidentEmail(incident, smtpEnv)).toEqual({ sent: false, reason: "smtp_recipients_rejected" });
  });
  it("never exports incident data to GitHub in corporate mode even with old credentials", async () => {
    const fetch = vi.fn(); vi.stubGlobal("fetch", fetch);
    try {
      expect(await notifyIncident(incident, { STAND_RUNTIME_MODE: "corporate", GITHUB_INCIDENT_TOKEN: "synthetic-token", GITHUB_INCIDENT_REPOSITORY: "synthetic/repository" })).toBe(false);
      expect(fetch).not.toHaveBeenCalled(); expect(mocks.createTransport).not.toHaveBeenCalled();
    } finally { vi.unstubAllGlobals(); }
  });
  it("CLI reports nonzero when SMTP is disabled and no channel exists", () => {
    const root = mkdtempSync(join(tmpdir(), "07-email-cli-"));
    try {
      const file = join(root, "incident.json"); writeFileSync(file, JSON.stringify(incident));
      const result = spawnSync(process.execPath, [resolve("ops/notify-incident.mjs"), file], { encoding: "utf8", env: { PATH: process.env.PATH || "", STAND_RUNTIME_MODE: "corporate" } });
      expect(result.status).toBe(1); expect(result.stderr).toContain("SMTP_HOST não configurado"); expect(result.stderr).toContain("Nenhum canal de alerta");
    } finally { rmSync(root, { recursive: true, force: true }); }
  });
});
