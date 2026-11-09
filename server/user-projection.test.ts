import {
  afterAll,
  beforeEach,
  describe,
  expect,
  expectTypeOf,
  it,
  vi,
} from "vitest";
import type { User } from "../drizzle/schema";
import type { TrpcContext } from "./_core/context";
import {
  SENSITIVE_USER_FIELDS,
  toSafeUser,
  type SafeUser,
} from "./user-projection";

// DB/configuração/transportes isolados; schemas e guards LEED permanecem reais.
const isolated = vi.hoisted(() => {
  const db = {
    getDb: vi.fn(),
    getAllUsers: vi.fn<() => Promise<User[]>>(),
    getUserByOpenId: vi.fn(),
    getProjectById: vi.fn(),
    getUserProjects: vi.fn(),
    getProjectsForCompany: vi.fn(),
    getAllCompanies: vi.fn(),
    getPartnerAccessProfiles: vi.fn(),
    getAllUserProjectAssignments: vi.fn(),
    getAllProjects: vi.fn(),
    getProjectUsers: vi.fn(),
    insertAuditLog: vi.fn(),
  };
  const unexpectedDb = new Map<string, ReturnType<typeof vi.fn>>();
  const blockedFetch = vi.fn(() => {
    throw new Error("Rede proibida em T01");
  });
  const blockedAi = vi.fn(() => {
    throw new Error("LLM/PDF proibido em T01");
  });
  return { db, unexpectedDb, blockedFetch, blockedAi };
});

// Mock total, incluindo exports futuros: qualquer helper não autorizado falha fechado.
vi.mock(
  "./db",
  () =>
    new Proxy(isolated.db, {
      get(target, property) {
        if (property === "then") return undefined;
        if (typeof property !== "string") return Reflect.get(target, property);
        if (Object.hasOwn(target, property))
          return Reflect.get(target, property);
        if (!isolated.unexpectedDb.has(property)) {
          isolated.unexpectedDb.set(
            property,
            vi.fn(() => {
              throw new Error(`Helper DB inesperado em T01: ${property}`);
            })
          );
        }
        return isolated.unexpectedDb.get(property);
      },
    })
);
vi.mock("./_core/env", () => ({
  ENV: { runtimeMode: "test", publicBaseUrl: "https://example.invalid" },
}));
vi.mock("./auth/session", () => ({ createLocalSessionToken: vi.fn() }));
vi.mock("./_core/mfa", () => ({
  createMfaPendingToken: vi.fn(),
  getMfaPendingCookieOptions: vi.fn(),
  MFA_PENDING_COOKIE: "t01-fake-mfa",
  verifyMfaPendingRequest: vi.fn(),
}));
vi.mock("./auth-rate-limit", () => ({
  assertAuthenticationAttemptAllowed: vi.fn(),
  clearAuthenticationFailures: vi.fn(),
  recordAuthenticationFailure: vi.fn(),
}));
vi.mock("./storage", () => ({
  storageGet: vi.fn(),
  storageGetSignedUrl: vi.fn(),
  storagePut: vi.fn(),
}));
vi.mock("./email", () => ({
  sendFichaSubmittedNotification: vi.fn(),
  sendFichaReviewedNotification: vi.fn(),
  sendInvitationEmail: vi.fn(),
}));
vi.mock("./document-library", () => ({ canReadDocumentLibrary: vi.fn() }));
vi.mock("./health", () => ({ checkReadiness: vi.fn() }));
vi.mock("./ai-gateway", () => ({
  getApprovedAiConfig: isolated.blockedAi,
  callApprovedAi: isolated.blockedAi,
}));
vi.mock("./_core/llm", () => ({ invokeLLM: isolated.blockedAi }));
vi.mock("./leed-material-analysis", async importOriginal => {
  const actual = await importOriginal<typeof import("./leed-material-analysis")>();
  return {
    ...actual,
    analyseLeedMaterialPdf: isolated.blockedAi,
    extractLeedPdf: isolated.blockedAi,
    readLeedStoredPdf: isolated.blockedAi,
  };
});
// Estes módulos não pertencem a T01; os handlers testados continuam a ser os reais.
vi.mock("./_core/systemRouter", () => ({ systemRouter: {} }));
vi.mock("./standards-router", () => ({ createStandardsRouter: () => ({}) }));
vi.mock("./standards-register-router", () => ({
  createStandardsRegisterRouter: () => ({}),
}));
vi.mock("./project-standards-router", () => ({
  createProjectStandardsRouter: () => ({}),
}));
vi.mock("./leed-site-reports-router", () => ({
  createLeedSiteReportsRouter: () => ({}),
}));
vi.mock("./standards-training-router", () => ({ standardsTrainingRouter: {} }));
vi.mock("./monthly-inspection-router", () => ({
  createMonthlyInspectionRouter: () => ({}),
}));
vi.mock("./reporting-control-router", () => ({
  createReportingControlRouter: () => ({}),
}));
vi.mock("./kpi-forecast-router", () => ({
  createKpiForecastRouter: () => ({}),
}));
vi.mock("./dashboard-intelligence-router", () => ({
  createDashboardIntelligenceRouter: () => ({}),
}));
vi.mock("./gamma-router", () => ({ createGammaRouter: () => ({}) }));
vi.mock("./sin01-certifications-router", () => ({
  createSin01CertificationsRouter: () => ({}),
}));

import { appRouter } from "./routers";

const fixedDate = new Date("2026-01-01T00:00:00.000Z");
const fakeSecrets = [
  "T01-fake-hash-never-valid",
  "T01-fake-totp-never-valid",
  "T01-fake-reset-never-valid",
  4242424242424,
  123456789,
];
type FutureUser = User & { lastTotpStep?: number | null };
const roles = [
  "user",
  "admin",
  "ee",
  "ee_partner",
  "raa",
  "rap",
  "dono_obra",
  "observador",
  "pm",
] as const satisfies readonly User["role"][];

function fixture(overrides: Partial<FutureUser> = {}): FutureUser {
  return {
    id: 990101,
    openId: "T01-fake-user",
    name: "Pessoa Fictícia T01",
    fullName: "Pessoa Fictícia Completa T01",
    jobTitle: "Função Fictícia",
    email: "t01@example.invalid",
    loginMethod: "password",
    role: "admin",
    companyId: 990201,
    passwordHash: "T01-fake-hash-never-valid",
    mustChangePassword: 0,
    totpSecret: "T01-fake-totp-never-valid",
    totpEnabled: 1,
    twoFactorGraceUntil: null,
    accountStatus: "active",
    sessionVersion: 0,
    passwordResetToken: "T01-fake-reset-never-valid",
    passwordResetExpiry: 4242424242424,
    createdAt: fixedDate,
    updatedAt: fixedDate,
    lastSignedIn: fixedDate,
    ...overrides,
  };
}

function context(user: User | null = fixture()): TrpcContext {
  return {
    user,
    req: { protocol: "https", headers: {} } as TrpcContext["req"],
    res: { clearCookie: vi.fn() } as unknown as TrpcContext["res"],
  };
}

function assertNoSecrets(value: unknown, allowPasswordFlag = false): void {
  if (value === null || typeof value !== "object") {
    expect(fakeSecrets).not.toContain(value);
    return;
  }
  for (const [key, child] of Object.entries(value)) {
    if (key === "passwordHash" && allowPasswordFlag) {
      expect(typeof child).toBe("boolean");
    } else {
      expect(SENSITIVE_USER_FIELDS).not.toContain(key);
      assertNoSecrets(child);
    }
  }
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubGlobal("fetch", isolated.blockedFetch);
  isolated.db.getAllUsers.mockResolvedValue([]);
});

afterAll(() => {
  vi.unstubAllGlobals();
});

function assertNoUnexpectedIO(): void {
  expect(isolated.blockedFetch).not.toHaveBeenCalled();
  expect(isolated.blockedAi).not.toHaveBeenCalled();
  for (const mock of isolated.unexpectedDb.values())
    expect(mock).not.toHaveBeenCalled();
}

describe("T01 — projeção pura", () => {
  it("remove as cinco chaves, incluindo lastTotpStep artificial, sem mutar a fixture congelada", () => {
    const raw = Object.freeze(fixture({ lastTotpStep: 123456789 }));
    const before = { ...raw };
    const safe = toSafeUser(raw);
    expect(safe).not.toBe(raw);
    for (const key of SENSITIVE_USER_FIELDS)
      expect(Object.hasOwn(safe, key)).toBe(false);
    assertNoSecrets(safe);
    expect(safe).toMatchObject({
      id: raw.id,
      name: raw.name,
      email: raw.email,
      role: raw.role,
      fullName: raw.fullName,
      totpEnabled: true,
    });
    expect(safe.createdAt).toBe(raw.createdAt);
    expect(toSafeUser(raw)).toEqual(safe);
    expect(raw).toEqual(before);
    for (const key of SENSITIVE_USER_FIELDS)
      expect(Object.hasOwn(raw, key)).toBe(true);
  });

  it("remove também chaves sensíveis cujo valor é null", () => {
    const raw = Object.freeze(
      fixture({
        passwordHash: null,
        totpSecret: null,
        passwordResetToken: null,
        passwordResetExpiry: null,
        lastTotpStep: null,
        totpEnabled: null,
      })
    );
    const safe = toSafeUser(raw);
    for (const key of SENSITIVE_USER_FIELDS)
      expect(Object.hasOwn(safe, key)).toBe(false);
    expect(safe.totpEnabled).toBe(false);
    assertNoSecrets(safe);
    expect(raw.passwordResetToken).toBeNull();
    expect(raw).toHaveProperty("lastTotpStep", null);
  });

  it.each([1, 0, null] as const)(
    "normaliza totpEnabled=%s para boolean",
    flag => {
      expect(toSafeUser(fixture({ totpEnabled: flag })).totpEnabled).toBe(
        Boolean(flag)
      );
    }
  );

  it("SafeUser aceita true e false sem interseção never nem casts", () => {
    const safe = toSafeUser(fixture());
    const enabled = { ...safe, totpEnabled: true } satisfies SafeUser;
    const disabled = { ...safe, totpEnabled: false } satisfies SafeUser;
    expectTypeOf<SafeUser["totpEnabled"]>().toEqualTypeOf<boolean>();
    expect(enabled.totpEnabled).toBe(true);
    expect(disabled.totpEnabled).toBe(false);
  });
});

describe("T01 — auth.me real", () => {
  it("preserva null sem sessão e não consulta DB", async () => {
    expect(await appRouter.createCaller(context(null)).auth.me()).toBeNull();
    expect(isolated.db.getAllUsers).not.toHaveBeenCalled();
    expect(isolated.db.getUserByOpenId).not.toHaveBeenCalled();
    assertNoUnexpectedIO();
  });

  it.each([
    {
      label: "hash presente",
      passwordHash: "T01-fake-hash-never-valid",
      totpEnabled: 1,
      expected: true,
    },
    {
      label: "hash ausente",
      passwordHash: null,
      totpEnabled: null,
      expected: false,
    },
  ] as const)(
    "devolve flag estritamente booleana com $label",
    async ({ passwordHash, totpEnabled, expected }) => {
      const raw = Object.freeze(
        fixture({ passwordHash, totpEnabled, lastTotpStep: 123456789 })
      );
      const result = await appRouter.createCaller(context(raw)).auth.me();
      expect(result).not.toBeNull();
      expect(Object.hasOwn(result!, "passwordHash")).toBe(true);
      expect(result!.passwordHash).toBe(expected);
      expect(result!.totpEnabled).toBe(Boolean(totpEnabled));
      for (const key of SENSITIVE_USER_FIELDS.filter(
        key => key !== "passwordHash"
      ))
        expect(Object.hasOwn(result!, key)).toBe(false);
      assertNoSecrets(result, true);
      expect(raw.passwordHash).toBe(passwordHash);
      expect(raw.lastTotpStep).toBe(123456789);
      expect(isolated.db.getAllUsers).not.toHaveBeenCalled();
      assertNoUnexpectedIO();
    }
  );

  it.each(roles)(
    "não altera a projeção de identidade no papel %s",
    async role => {
      const result = await appRouter
        .createCaller(context(fixture({ role })))
        .auth.me();
      expect(result).toMatchObject({
        role,
        passwordHash: true,
        totpEnabled: true,
      });
      assertNoSecrets(result, true);
      assertNoUnexpectedIO();
    }
  );

  it("preserva a consulta pública de identidade mesmo com políticas de sessão pendentes", async () => {
    const user = fixture({
      mustChangePassword: 1,
      totpEnabled: 0,
      createdAt: new Date("2000-01-01T00:00:00Z"),
    });
    const result = await appRouter.createCaller(context(user)).auth.me();
    expect(result).toMatchObject({
      mustChangePassword: 1,
      passwordHash: true,
      totpEnabled: false,
    });
    assertNoSecrets(result, true);
    assertNoUnexpectedIO();
  });
});

describe("T01 — users.list real e Admin ONLY", () => {
  it("projeta todos os itens sem qualquer chave passwordHash, nem segredos nulos", async () => {
    const rows = Object.freeze([
      Object.freeze(fixture({ lastTotpStep: 123456789 })),
      Object.freeze(
        fixture({
          id: 990102,
          role: "ee",
          passwordHash: null,
          totpSecret: null,
          passwordResetToken: null,
          passwordResetExpiry: null,
          lastTotpStep: null,
          totpEnabled: 0,
        })
      ),
    ]);
    isolated.db.getAllUsers.mockResolvedValue([...rows]);
    const result = await appRouter.createCaller(context()).users.list();
    expect(isolated.db.getAllUsers).toHaveBeenCalledTimes(1);
    expect(result).toHaveLength(2);
    assertNoSecrets(result);
    result.forEach((item, index) => {
      expect(item).not.toBe(rows[index]);
      for (const key of SENSITIVE_USER_FIELDS)
        expect(Object.hasOwn(item, key)).toBe(false);
      expect(typeof item.totpEnabled).toBe("boolean");
    });
    expect(result.map(item => item.totpEnabled)).toEqual([true, false]);
    expect(rows[0].passwordHash).toBe("T01-fake-hash-never-valid");
    expect(rows[1].passwordResetToken).toBeNull();
    assertNoUnexpectedIO();
  });

  it("preserva lista vazia", async () => {
    expect(await appRouter.createCaller(context()).users.list()).toEqual([]);
    assertNoUnexpectedIO();
  });

  it.each(roles.filter(role => role !== "admin"))(
    "nega %s antes de consultar dados",
    async role => {
      await expect(
        appRouter.createCaller(context(fixture({ role }))).users.list()
      ).rejects.toMatchObject({ code: "FORBIDDEN" });
      expect(isolated.db.getAllUsers).not.toHaveBeenCalled();
      assertNoUnexpectedIO();
    }
  );

  it("nega anónimo com UNAUTHORIZED antes de consultar dados", async () => {
    await expect(
      appRouter.createCaller(context(null)).users.list()
    ).rejects.toMatchObject({ code: "UNAUTHORIZED" });
    expect(isolated.db.getAllUsers).not.toHaveBeenCalled();
    assertNoUnexpectedIO();
  });

  it("preserva a barreira de troca obrigatória de palavra-passe", async () => {
    await expect(
      appRouter
        .createCaller(context(fixture({ mustChangePassword: 1 })))
        .users.list()
    ).rejects.toMatchObject({
      code: "FORBIDDEN",
      message:
        "Altere a palavra-passe temporária antes de aceder à plataforma.",
    });
    expect(isolated.db.getAllUsers).not.toHaveBeenCalled();
    assertNoUnexpectedIO();
  });

  it("preserva a barreira de inscrição 2FA ultrapassada", async () => {
    await expect(
      appRouter
        .createCaller(
          context(
            fixture({
              totpEnabled: 0,
              createdAt: new Date("2000-01-01T00:00:00Z"),
              twoFactorGraceUntil: null,
            })
          )
        )
        .users.list()
    ).rejects.toMatchObject({
      code: "FORBIDDEN",
      message:
        "A autenticação de dois fatores tem de ser configurada antes de continuar.",
    });
    expect(isolated.db.getAllUsers).not.toHaveBeenCalled();
    assertNoUnexpectedIO();
  });
});

describe("T01 — regressão dos caminhos explícitos já diagnosticados", () => {
  it("profile.get mantém somente identidade selecionada", async () => {
    const user = fixture({ lastTotpStep: 123456789 });
    isolated.db.getUserByOpenId.mockResolvedValue(user);
    const result = await appRouter.createCaller(context()).profile.get();
    expect(result).toEqual({
      id: user.id,
      name: user.name,
      fullName: user.fullName,
      jobTitle: user.jobTitle,
      email: user.email,
      role: user.role,
    });
    assertNoSecrets(result);
    assertNoUnexpectedIO();
  });

  it("partners.list mantém projeção explícita sem spreads de User", async () => {
    const user = fixture({ role: "ee_partner", lastTotpStep: 123456789 });
    isolated.db.getAllUsers.mockResolvedValue([user]);
    isolated.db.getAllCompanies.mockResolvedValue([]);
    isolated.db.getPartnerAccessProfiles.mockResolvedValue([]);
    isolated.db.getAllUserProjectAssignments.mockResolvedValue([]);
    isolated.db.getAllProjects.mockResolvedValue([]);
    const result = await appRouter.createCaller(context()).partners.list();
    expect(result).toHaveLength(1);
    expect(Object.keys(result[0]).sort()).toEqual(
      [
        "id",
        "name",
        "email",
        "companyId",
        "companyName",
        "parentCompanyId",
        "parentCompanyName",
        "allowKpi",
        "allowWaste",
        "active",
        "projectIds",
        "projects",
      ].sort()
    );
    assertNoSecrets(result);
    assertNoUnexpectedIO();
  });

  it.each(["monitoringPlans", "projectPhases", "phaseMeasures"] as const)(
    "%s.responsibleCandidates mantém os quatro campos explícitos",
    async route => {
      const user = fixture({ lastTotpStep: 123456789 });
      isolated.db.getAllUsers.mockResolvedValue([user]);
      isolated.db.getProjectById.mockResolvedValue({
        id: 990301,
        enabledModules: null,
      });
      const result = await appRouter
        .createCaller(context())
        [route].responsibleCandidates({ projectId: 990301 });
      expect(result).toHaveLength(1);
      expect(Object.keys(result[0]).sort()).toEqual(
        ["id", "name", "email", "role"].sort()
      );
      assertNoSecrets(result);
      assertNoUnexpectedIO();
    }
  );

  it("projects.getUsers e allUserAssignments mantêm associações, não linhas User", async () => {
    const assignments = [
      { id: 990401, projectId: 990301, userId: 990101, accessModules: null },
    ];
    isolated.db.getProjectById.mockResolvedValue({ id: 990301 });
    isolated.db.getProjectUsers.mockResolvedValue(assignments);
    isolated.db.getAllUserProjectAssignments.mockResolvedValue(assignments);
    const caller = appRouter.createCaller(context());
    expect(await caller.projects.getUsers({ projectId: 990301 })).toEqual(
      assignments
    );
    expect(await caller.projects.allUserAssignments()).toEqual(assignments);
    expect(isolated.db.getProjectUsers).toHaveBeenCalledWith(990301);
    expect(isolated.db.getAllUsers).not.toHaveBeenCalled();
    assertNoSecrets(assignments);
    assertNoUnexpectedIO();
  });
});

// Regression for the new recommendation settings: no generic bypass, even for Admin.
describe("Standards — prefixo dedicado no router real", () => {
  const key = "standards:corporate:recommendation:iso-14001";
  it.each(roles)(
    "nega leitura/escrita genérica no perfil %s antes de DB",
    async role => {
      const caller = appRouter.createCaller(context(fixture({ role })));
      await expect(caller.appSettings.get({ key })).rejects.toMatchObject({
        code: "FORBIDDEN",
      });
      await expect(
        caller.appSettings.update({ key, value: "{}" })
      ).rejects.toMatchObject({ code: "FORBIDDEN" });
      await expect(caller.appSettings.delete({ key })).rejects.toMatchObject({
        code: "FORBIDDEN",
      });
      expect(isolated.db.getDb).not.toHaveBeenCalled();
      assertNoUnexpectedIO();
    }
  );
  it("não inclui recomendações dedicadas no getAll, mesmo para Admin", async () => {
    const execute = vi.fn().mockResolvedValue([
      [
        { key, value: '{"recommended":true}' },
        { key: "welcomeVideoUrl", value: "approved-legacy-value" },
      ],
    ]);
    isolated.db.getDb.mockResolvedValue({ execute });
    const result = await appRouter.createCaller(context()).appSettings.getAll();
    expect(result).toEqual({ welcomeVideoUrl: "approved-legacy-value" });
    expect(execute).toHaveBeenCalledTimes(1);
    assertNoUnexpectedIO();
  });
});

describe("e-GAR scan — caller real sem transportes nem DB", () => {
  // PDF sintético pesquisável, com offsets/xref corretos e zero dados reais.
  const pdfText = "BT /F1 12 Tf 20 40 Td (Documento ficticio T01 sem dados pessoais) Tj ET";
  const pdfObjects = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 300 100] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>",
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
    `<< /Length ${Buffer.byteLength(pdfText)} >>\nstream\n${pdfText}\nendstream`,
  ];
  let syntheticPdf = "%PDF-1.4\n";
  const offsets = [0];
  pdfObjects.forEach((object, index) => {
    offsets.push(Buffer.byteLength(syntheticPdf));
    syntheticPdf += `${index + 1} 0 obj\n${object}\nendobj\n`;
  });
  const xrefOffset = Buffer.byteLength(syntheticPdf);
  syntheticPdf += `xref\n0 ${offsets.length}\n0000000000 65535 f \n`;
  syntheticPdf += offsets.slice(1).map(offset => `${String(offset).padStart(10, "0")} 00000 n \n`).join("");
  syntheticPdf += `trailer\n<< /Size ${offsets.length} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`;
  it.each(["pm", "raa", "rap", "observador", "user"] as const)(
    "nega scan ao perfil %s",
    async role => {
      const caller = appRouter.createCaller(context(fixture({ role })));
      await expect(
        caller.wasteEgars.scanPdf({
          projectId: 1,
          filename: "synthetic.pdf",
          data: Buffer.from(syntheticPdf).toString("base64"),
        })
      ).rejects.toMatchObject({ code: "FORBIDDEN" });
      expect(isolated.db.getDb).not.toHaveBeenCalled();
      expect(isolated.db.getProjectById).not.toHaveBeenCalled();
      assertNoUnexpectedIO();
    }
  );
  it("nega também o papel desconhecido observer antes de dados ou transportes", async () => {
    // Valor deliberadamente inválido para preservar o negativo original.
    const unknownRole = { ...fixture(), role: "observer" } as unknown as User;
    await expect(
      appRouter.createCaller(context(unknownRole)).wasteEgars.scanPdf({
        projectId: 1,
        filename: "synthetic.pdf",
        data: Buffer.from(syntheticPdf).toString("base64"),
      })
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
    expect(isolated.db.getDb).not.toHaveBeenCalled();
    expect(isolated.db.getProjectById).not.toHaveBeenCalled();
    assertNoUnexpectedIO();
  });
});

describe("RDCD monthly presentation — real caller round trip", () => {
  it.each(["compiled_by_measure", "individual_reports"] as const)(
    "retains %s in saved content and restores it from list",
    async mode => {
      let saved: Record<string, unknown> | undefined;
      const insertValues = vi.fn((value: Record<string, unknown>) => {
        saved = { ...value, id: 990901 };
        return { $returningId: async () => [{ id: 990901 }] };
      });
      const select = vi.fn(() => ({
        from: () => ({ where: () => ({ orderBy: async () => [saved] }) }),
      }));
      isolated.db.getProjectById.mockResolvedValue({
        id: 990301,
        code: "SIN02",
      });
      isolated.db.getDb.mockResolvedValue({
        insert: () => ({ values: insertValues }),
        select,
      });
      const audit = vi.fn().mockResolvedValue(undefined);
      isolated.db.insertAuditLog.mockImplementation(audit);
      const caller = appRouter.createCaller(context());
      await caller.rdcd.save({
        projectId: 990301,
        reportYear: 2026,
        startWeek: 1,
        endWeek: 26,
        sourceType: "monthly_inspection",
        startMonth: "2026-01",
        endMonth: "2026-06",
        monthlyReportIds: [],
        reportPhase: "Construção",
        revision: "R00",
        brandProfile: "startcampus",
        includePlans: false,
        includeWaste: false,
        planIds: [],
        content: { monthlyPresentation: mode },
        selections: {},
      });
      expect(JSON.parse(saved!.contentJson as string).monthlyPresentation).toBe(
        mode
      );
      const restored = await caller.rdcd.list({ projectId: 990301 });
      expect(restored[0].content.monthlyPresentation).toBe(mode);
      expect(JSON.parse(audit.mock.calls[0][6]).monthlyPresentation).toBe(mode);
      expect(isolated.blockedFetch).not.toHaveBeenCalled();
    }
  );
});
