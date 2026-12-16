import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { TRPCError } from "@trpc/server";
import type { TrpcContext } from "./_core/context";
import {
  canReadAppSetting,
  isAdministrativeAppSetting,
  isSecretAppSetting,
} from "./app-settings-policy";
import { assertGenericSettingAllowed } from "./standards-settings-policy";

// No importOriginal: the managed DB module and its credentials are never loaded.
// Only external boundaries are replaced; routers, middleware and guards stay real.
const isolated = vi.hoisted(() => ({
  getDb: vi.fn(),
  execute: vi.fn(),
  unexpectedDb: vi.fn(() => {
    throw new Error("Unexpected database helper in isolated settings test");
  }),
  externalEffect: vi.fn(() => {
    throw new Error("External side effect forbidden in settings security test");
  }),
}));
vi.mock("./db", () => new Proxy({ getDb: isolated.getDb }, {
  get(target, property) {
    if (property === "then") return undefined;
    if (property === "getDb") return target.getDb;
    return isolated.unexpectedDb;
  },
}));
vi.mock("./_core/env", () => ({
  ENV: { runtimeMode: "test", publicBaseUrl: "https://settings.example.invalid" },
}));
vi.mock("./email", () => new Proxy({}, {
  get: (_, property) => property === "then" ? undefined : isolated.externalEffect,
}));
vi.mock("./storage", () => new Proxy({}, {
  get: (_, property) => property === "then" ? undefined : isolated.externalEffect,
}));
vi.mock("./ai-gateway", () => new Proxy({}, {
  get: (_, property) => property === "then" ? undefined : isolated.externalEffect,
}));
vi.mock("./_core/llm", () => new Proxy({}, {
  get: (_, property) => property === "then" ? undefined : isolated.externalEffect,
}));
vi.mock("./auth-rate-limit", () => ({
  assertAuthenticationAttemptAllowed: isolated.externalEffect,
  clearAuthenticationFailures: isolated.externalEffect,
  recordAuthenticationFailure: isolated.externalEffect,
}));

import { appRouter } from "./routers";

const roles = [
  "admin", "dono_obra", "pm", "raa", "rap", "ee", "ee_partner", "op", "user", "observador",
] as const;
const reservedContentKeys = [
  "studio_page:1:/operacao",
  "studio_pages:1",
  "ghg_project:1",
  "ghg:1:data",
];
const unicodeAliases = [
  ["U+2060 WORD JOINER", "\u2060"],
  ["U+180E MONGOLIAN VOWEL SEPARATOR", "\u180e"],
  ["U+FE0F VARIATION SELECTOR", "\ufe0f"],
  ["U+200B ZERO WIDTH SPACE", "\u200b"],
] as const;
// unicode_ci may ignore these characters. Test leading, embedded and trailing
// aliases without relying on the database to reproduce its collation behavior.
const aliasCases = reservedContentKeys.flatMap(key =>
  unicodeAliases.flatMap(([label, character]) => [
    { label: `${label} leading ${key}`, key: `${character}${key}` },
    { label: `${label} embedded ${key}`, key: `${key[0]}${character}${key.slice(1)}` },
    { label: `${label} trailing ${key}`, key: `${key}${character}` },
  ])
);
const invalidKeys = [
  { label: "empty", key: "" },
  { label: "256 ASCII characters", key: "a".repeat(256) },
  { label: "NUL prefix", key: "\0image_dashboard" },
  { label: "NUL suffix", key: "image_dashboard\0" },
  { label: "embedded tab", key: "image_\tdashboard" },
  { label: "DEL", key: "image_dashboard\u007f" },
  { label: "carriage return", key: "image_dashboard\r" },
  { label: "final newline", key: "image_dashboard\n" },
  { label: "final CRLF", key: "image_dashboard\r\n" },
  { label: "embedded newline", key: "image_\ndashboard" },
  { label: "leading space", key: " image_dashboard" },
  { label: "trailing space", key: "image_dashboard " },
  { label: "embedded space", key: "image dashboard" },
  { label: "nonbreaking space", key: "image_dashboard\u00a0" },
  { label: "accented content alias", key: "stúdío_page:1:/operacao" },
  { label: "accented ordinary key", key: "imagem_operação" },
  { label: "combining accent", key: "image_dashboard\u0301" },
  { label: "fullwidth alias", key: "ｓｔｕｄｉｏ_page:1:/operacao" },
  { label: "UTF-8 BOM", key: "\ufeffimage_dashboard" },
  { label: "Unicode line separator", key: "image_dashboard\u2028" },
  { label: "Unicode paragraph separator", key: "image_dashboard\u2029" },
  ...["\\", "'", '"', ";", "=", "?", "#", "%", "@", "[", "]", "(", ")", "<", ">", "*", "+", "`", "|", "&"].map(character => ({
    label: `disallowed ASCII ${JSON.stringify(character)}`,
    key: `image_${character}dashboard`,
  })),
];
const standardsKeys = [
  "standards:corporate:recommendation:1",
  "STANDARDS:CORPORATE:RECOMMENDATION:1",
  "Standards:Corporate:Recommendation:leed-v4.1",
  "sTaNdArDs:CoRpOrAtE:rEcOmMeNdAtIoN:project/1",
  "standards:CORPORATE:recommendation:1",
  "STANDARDS:corporate:recommendation:1",
  "standards:corporate:RECOMMENDATION:1",
];
const dedicatedKeys = [
  ...reservedContentKeys,
  ...reservedContentKeys.map(key => key.toUpperCase()),
  ...standardsKeys,
];
const rejectedCases = [
  ...aliasCases,
  ...invalidKeys,
  ...dedicatedKeys.map(key => ({ label: `dedicated ${key}`, key })),
];
const ordinaryKeys = [
  "a",
  "a".repeat(255),
  "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789_.:/-",
  "image_dashboard",
  "image_dashboard_position",
  "welcome:project/1/header-title.v2",
  "brand/logo-main",
  "IMAGE_DASHBOARD",
  "standards:corporate:display:1",
];
const administrativeKeys = [
  "email_smtp_host", "EMAIL_SMTP_HOST", "Email_Smtp_Host", "eMaIl_enabled",
];
const schedulerKeys = [
  "scheduler_internal_last_run",
  "SCHEDULER_INTERNAL_LAST_RUN",
  "scheduler_INTERNAL_last_run",
  "Scheduler_Internal_State",
];

function expectDeniedByBothGuards(key: string) {
  for (const role of roles) expect(canReadAppSetting(role, key), role).toBe(false);
  expect(() => assertGenericSettingAllowed(key)).toThrow(TRPCError);
  try {
    assertGenericSettingAllowed(key);
  } catch (error) {
    expect(error).toMatchObject({ code: "FORBIDDEN" });
  }
}

function caller(role: "admin" | "dono_obra" | "pm" = "admin") {
  return appRouter.createCaller({
    user: {
      id: 990901,
      name: "Synthetic settings security user",
      role,
      totpEnabled: 1,
      mustChangePassword: 0,
    },
    req: {},
    res: {},
  } as unknown as TrpcContext);
}

function expectNoDatabaseAccess() {
  expect(isolated.getDb).not.toHaveBeenCalled();
  expect(isolated.execute).not.toHaveBeenCalled();
  expect(isolated.unexpectedDb).not.toHaveBeenCalled();
}

beforeEach(() => {
  vi.clearAllMocks();
  isolated.getDb.mockResolvedValue({ execute: isolated.execute });
  isolated.execute.mockResolvedValue([[{ value: "synthetic-value" }], []]);
});

afterEach(() => {
  expect(isolated.externalEffect).not.toHaveBeenCalled();
  expect(isolated.unexpectedDb).not.toHaveBeenCalled();
});

describe("App settings — strict ASCII read/write boundary", () => {
  it.each(rejectedCases)("rejects $label for reads and generic writes", ({ key }) => {
    expectDeniedByBothGuards(key);
    expectNoDatabaseAccess();
  });

  it.each(ordinaryKeys)("preserves ordinary ASCII key %s", key => {
    for (const role of roles) expect(canReadAppSetting(role, key), role).toBe(true);
    expect(() => assertGenericSettingAllowed(key)).not.toThrow();
    expectNoDatabaseAccess();
  });

  it.each(administrativeKeys)("keeps %s admin-only regardless of case", key => {
    expect(isAdministrativeAppSetting(key)).toBe(true);
    expect(isSecretAppSetting(key)).toBe(false);
    expect(canReadAppSetting("admin", key)).toBe(true);
    for (const role of roles.filter(role => role !== "admin")) {
      expect(canReadAppSetting(role, key), role).toBe(false);
    }
    expectNoDatabaseAccess();
  });

  it.each(schedulerKeys)("never reveals scheduler state %s, even to admin", key => {
    expect(isSecretAppSetting(key)).toBe(true);
    expect(isAdministrativeAppSetting(key)).toBe(true);
    for (const role of roles) expect(canReadAppSetting(role, key), role).toBe(false);
    expectNoDatabaseAccess();
  });
});

describe("App settings — real tRPC callers, in-memory database stub only", () => {
  it.each(rejectedCases)("denies get/update/delete before DB access: $label", async ({ key }) => {
    await expect(caller("admin").appSettings.get({ key })).rejects.toMatchObject({ code: "FORBIDDEN" });
    expectNoDatabaseAccess();
    for (const role of ["admin", "dono_obra"] as const) {
      await expect(caller(role).appSettings.update({ key, value: "synthetic-value" })).rejects.toMatchObject({ code: "FORBIDDEN" });
      expectNoDatabaseAccess();
      await expect(caller(role).appSettings.delete({ key })).rejects.toMatchObject({ code: "FORBIDDEN" });
      expectNoDatabaseAccess();
    }
  });

  it.each(ordinaryKeys)("allows get/update/delete for normal ASCII key %s", async key => {
    await expect(caller("pm").appSettings.get({ key })).resolves.toBe("synthetic-value");
    for (const role of ["admin", "dono_obra"] as const) {
      await expect(caller(role).appSettings.update({ key, value: "synthetic-value" })).resolves.toEqual({ success: true });
      await expect(caller(role).appSettings.delete({ key })).resolves.toEqual({ success: true });
    }
    expect(isolated.getDb).toHaveBeenCalledTimes(5);
    expect(isolated.execute).toHaveBeenCalledTimes(5);
  });

  it.each(administrativeKeys)("blocks non-admin reads and updates of %s before DB access", async key => {
    for (const role of ["dono_obra", "pm"] as const) {
      await expect(caller(role).appSettings.get({ key })).rejects.toMatchObject({ code: "FORBIDDEN" });
      expectNoDatabaseAccess();
      await expect(caller(role).appSettings.update({ key, value: "smtp.example.invalid" })).rejects.toMatchObject({ code: "FORBIDDEN" });
      expectNoDatabaseAccess();
    }
    await expect(caller("admin").appSettings.get({ key })).resolves.toBe("synthetic-value");
    await expect(caller("admin").appSettings.update({ key, value: "smtp.example.invalid" })).resolves.toEqual({ success: true });
    expect(isolated.execute).toHaveBeenCalledTimes(2);
  });

  it.each(schedulerKeys)("denies every caller read of %s before DB access", async key => {
    for (const role of ["admin", "dono_obra", "pm"] as const) {
      await expect(caller(role).appSettings.get({ key })).rejects.toMatchObject({ code: "FORBIDDEN" });
      expectNoDatabaseAccess();
    }
  });

  it.each(administrativeKeys)("keeps administrative deletion Admin-only: %s", async key => {
    for (const role of ["dono_obra", "pm"] as const) {
      await expect(caller(role).appSettings.delete({ key })).rejects.toMatchObject({ code: "FORBIDDEN" });
      expectNoDatabaseAccess();
    }
    await expect(caller("admin").appSettings.delete({ key })).resolves.toEqual({ success: true });
    expect(isolated.execute).toHaveBeenCalledTimes(1);
  });

  it.each(["admin", "dono_obra", "pm"] as const)("getAll filters reserved, invalid and secret aliases for %s", async role => {
    const hiddenRows = [
      ...rejectedCases.map(({ key }) => ({ key, value: "must-not-leak" })),
      ...schedulerKeys.map(key => ({ key, value: "must-not-leak" })),
      { key: "EMAIL_SMTP_PASS", value: "must-not-leak" },
    ];
    const publicRow = { key: "image_dashboard", value: "public-logo" };
    const emailRows = administrativeKeys.map(key => ({ key, value: "smtp.example.invalid" }));
    isolated.execute.mockResolvedValueOnce([[...hiddenRows, publicRow, ...emailRows], []]);
    await expect(caller(role).appSettings.getAll()).resolves.toEqual({
      image_dashboard: "public-logo",
      ...(role === "admin" ? Object.fromEntries(emailRows.map(row => [row.key, row.value])) : {}),
    });
    expect(isolated.getDb).toHaveBeenCalledTimes(1);
    expect(isolated.execute).toHaveBeenCalledTimes(1);
  });
});
