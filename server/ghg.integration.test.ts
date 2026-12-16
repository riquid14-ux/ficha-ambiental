import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
} from "vitest";
import mysql from "mysql2/promise";
import type { TrpcContext } from "./_core/context";
import { emptyGhgSettings, type GhgSettings } from "../shared/ghg";

const enabled = process.env.RUN_GHG_INTEGRATION === "1";
const databaseUrl = process.env.DATABASE_URL || "";
function isLaboratoryUrl(value: string) {
  try {
    const url = new URL(value);
    return (
      url.protocol === "mysql:" &&
      url.username === "root" &&
      !url.password &&
      url.hostname === "127.0.0.1" &&
      url.port === "33307" &&
      url.pathname === "/northstart_ghg_test" &&
      !url.search &&
      !url.hash
    );
  } catch {
    return false;
  }
}
if (enabled && !isLaboratoryUrl(databaseUrl)) {
  throw new Error(
    "RUN_GHG_INTEGRATION exige DATABASE_URL explícita para mysql://root@127.0.0.1:33307/northstart_ghg_test; nenhuma escrita autorizada."
  );
}
const suite = enabled ? describe : describe.skip;
let conn: mysql.Connection | undefined;
let appRouter: typeof import("./routers").appRouter | undefined;
let verifiedLaboratory = false;
let projectId: number | undefined;
const users: Record<string, NonNullable<TrpcContext["user"]>> = {};
const runId = `${Date.now()}-${process.pid}`;
const triggerName = "ghg_test_fail_audit";

function caller(role: string | null = "admin") {
  if (!verifiedLaboratory || !appRouter)
    throw new Error("Laboratório não verificado");
  return appRouter.createCaller({
    user: role ? users[role] : null,
    req: { protocol: "https", headers: {} },
    res: {},
  } as unknown as TrpcContext);
}
function save(
  expectedVersion: number,
  settings: GhgSettings = emptyGhgSettings(),
  role = "admin"
) {
  return caller(role).ghg.saveSettings({
    projectId: projectId!,
    expectedVersion,
    settings,
  });
}
async function storedRows() {
  const [rows] = await conn!.execute<mysql.RowDataPacket[]>(
    "SELECT id,`key`,value,updatedAt FROM app_settings WHERE `key`=?",
    [`ghg_v1_project_${projectId}`]
  );
  return rows;
}
async function auditRows() {
  const [rows] = await conn!.execute<mysql.RowDataPacket[]>(
    "SELECT userId,userName,action,entity,entityId,oldValue,newValue FROM audit_log WHERE entity='operation_ghg' AND entityId=? ORDER BY id",
    [projectId]
  );
  return rows;
}
async function expectInjectedAuditFailure(operation: Promise<unknown>) {
  const failure = await operation.then(
    () => undefined,
    error => error
  );
  expect(failure).toMatchObject({ code: "INTERNAL_SERVER_ERROR" });
  // tRPC and Drizzle wrap the driver error. Check the actual SQLSTATE rather
  // than accepting an unrelated validation or access failure as rollback proof.
  let cause = failure;
  while (cause?.cause) cause = cause.cause;
  expect(cause).toMatchObject({
    sqlState: "45000",
    sqlMessage: "injected GHG audit failure",
  });
}
async function withFailedAudit(operation: () => Promise<void>) {
  // The trigger is created only in the verified, dedicated GHG database and
  // targets this fixture. Never replace an existing trigger silently.
  await conn!
    .query(`CREATE TRIGGER ${triggerName} BEFORE INSERT ON audit_log FOR EACH ROW
    BEGIN
      IF NEW.entity = 'operation_ghg' AND NEW.entityId = ${projectId!} THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'injected GHG audit failure';
      END IF;
    END`);
  try {
    await operation();
  } finally {
    await conn!.query(`DROP TRIGGER ${triggerName}`);
  }
  const [triggers] = await conn!.execute<mysql.RowDataPacket[]>(
    "SELECT TRIGGER_NAME FROM information_schema.TRIGGERS WHERE TRIGGER_SCHEMA=DATABASE() AND TRIGGER_NAME=?",
    [triggerName]
  );
  expect(triggers).toHaveLength(0);
}

suite("GHG — integração real MariaDB / tRPC (laboratório isolado)", () => {
  beforeAll(async () => {
    // Check the explicit URL again immediately before connecting. Only SELECTs
    // run until server identity and transactional table engines are confirmed.
    if (
      !isLaboratoryUrl(process.env.DATABASE_URL || "") ||
      process.env.DATABASE_URL !== databaseUrl
    ) {
      throw new Error("DATABASE_URL alterada ou laboratório incompatível");
    }
    conn = await mysql.createConnection(databaseUrl);
    const [identity] = await conn.query<mysql.RowDataPacket[]>(
      "SELECT DATABASE() AS db, @@port AS port, @@socket AS socket"
    );
    expect(identity[0]).toMatchObject({
      db: "northstart_ghg_test",
      port: 33307,
      socket: "/tmp/northstart-test-db.sock",
    });
    const [tables] = await conn.query<mysql.RowDataPacket[]>(
      "SELECT TABLE_NAME,ENGINE FROM information_schema.TABLES WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME IN ('app_settings','audit_log') ORDER BY TABLE_NAME"
    );
    expect(tables).toEqual([
      expect.objectContaining({ TABLE_NAME: "app_settings", ENGINE: "InnoDB" }),
      expect.objectContaining({ TABLE_NAME: "audit_log", ENGINE: "InnoDB" }),
    ]);
    verifiedLaboratory = true;
    ({ appRouter } = await import("./routers"));
    for (const role of ["admin", "op", "pm"]) {
      const openId = `ghg-${runId}-${role}`;
      const [result] = await conn.execute<mysql.ResultSetHeader>(
        "INSERT INTO users (openId,email,name,role,accountStatus,totpEnabled) VALUES (?,?,?,?,'active',1)",
        [openId, `${role}@ghg.example.invalid`, `GHG synthetic ${role}`, role]
      );
      users[role] = {
        id: result.insertId,
        openId,
        name: `GHG synthetic ${role}`,
        role,
        accountStatus: "active",
        totpEnabled: 1,
        mustChangePassword: 0,
        createdAt: new Date(),
        updatedAt: new Date(),
        sessionVersion: 0,
      } as NonNullable<TrpcContext["user"]>;
    }
  }, 20_000);

  beforeEach(async () => {
    const [result] = await conn!.execute<mysql.ResultSetHeader>(
      "INSERT INTO projects (code,name,active,enabledModules) VALUES (?,?,1,?)",
      [
        "SIN01",
        "GHG synthetic laboratory",
        JSON.stringify(["dashboard", "operacao", "documentacao"]),
      ]
    );
    projectId = result.insertId;
    for (const role of ["op", "pm"]) {
      await conn!.execute(
        "INSERT INTO project_users (userId,projectId,accessModules) VALUES (?,?,?)",
        [
          users[role].id,
          projectId,
          JSON.stringify(["dashboard", "operacao", "documentacao"]),
        ]
      );
    }
  });

  afterEach(async () => {
    if (!verifiedLaboratory || !conn || !projectId) return;
    await conn.execute("DELETE FROM app_settings WHERE `key`=?", [
      `ghg_v1_project_${projectId}`,
    ]);
    await conn.execute(
      "DELETE FROM audit_log WHERE entity='operation_ghg' AND entityId=?",
      [projectId]
    );
    await conn.execute("DELETE FROM project_users WHERE projectId=?", [
      projectId,
    ]);
    await conn.execute("DELETE FROM projects WHERE id=?", [projectId]);
    projectId = undefined;
  });

  afterAll(async () => {
    try {
      if (verifiedLaboratory && conn) {
        for (const user of Object.values(users))
          await conn.execute("DELETE FROM users WHERE id=?", [user.id]);
      }
    } finally {
      if (appRouter) await (await import("./db")).closeDatabasePool();
      await conn?.end();
    }
  });

  it("lê inventário vazio sem seed; sessão anónima e OP/PM não escrevem", async () => {
    await expect(
      caller(null).ghg.workspace({ projectId: projectId! })
    ).rejects.toMatchObject({ code: "UNAUTHORIZED" });
    await expect(
      caller(null).ghg.saveSettings({
        projectId: projectId!,
        expectedVersion: 0,
        settings: emptyGhgSettings(),
      })
    ).rejects.toMatchObject({ code: "UNAUTHORIZED" });
    expect(
      await caller("op").ghg.workspace({ projectId: projectId! })
    ).toMatchObject({
      version: 0,
      data: { energy: [], waste: [], wasteMonthly: [] },
    });
    for (const role of ["op", "pm"])
      await expect(save(0, emptyGhgSettings(), role)).rejects.toMatchObject({
        code: "FORBIDDEN",
      });
    expect(await storedRows()).toHaveLength(0);
    expect(await auditRows()).toHaveLength(0);
  });

  it("módulo Operação desligado fecha leitura e escrita mesmo a admin", async () => {
    await conn!.execute("UPDATE projects SET enabledModules=? WHERE id=?", [
      JSON.stringify(["dashboard"]),
      projectId,
    ]);
    await expect(
      caller().ghg.workspace({ projectId: projectId! })
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(save(0)).rejects.toMatchObject({ code: "FORBIDDEN" });
    expect(await storedRows()).toHaveLength(0);
    expect(await auditRows()).toHaveLength(0);
  });

  it("saveSettings rejeita staleVersion sem alterar dados, versão ou auditoria", async () => {
    const settings = {
      ...emptyGhgSettings(),
      locationFactor: 0.123,
      locationReference: "Synthetic laboratory factor",
      scope2Method: "location" as const,
    };
    expect(await save(0, settings)).toMatchObject({ version: 1, settings });
    const before = await storedRows();
    const auditBefore = await auditRows();
    expect(before).toHaveLength(1);
    expect(auditBefore).toEqual([
      expect.objectContaining({
        userId: users.admin.id,
        userName: users.admin.name,
        action: "ghg.settings",
        entity: "operation_ghg",
        entityId: projectId,
        oldValue: JSON.stringify({ version: 0 }),
        newValue: JSON.stringify({ version: 1, import: null }),
      }),
    ]);
    await expect(
      save(0, {
        ...emptyGhgSettings(),
        marketFactor: 0.999,
        marketReference: "Synthetic stale factor",
      })
    ).rejects.toMatchObject({ code: "CONFLICT" });
    expect(await storedRows()).toEqual(before);
    expect(await auditRows()).toEqual(auditBefore);
    expect(
      await caller("op").ghg.workspace({ projectId: projectId! })
    ).toMatchObject({ version: 1, settings });
    expect(await save(1, settings)).toMatchObject({ version: 2 });
    expect(await auditRows()).toHaveLength(2);
  });

  it("duas primeiras gravações concorrentes preservam um vencedor e devolvem CONFLICT à outra", async () => {
    const inputs = [
      {
        ...emptyGhgSettings(),
        locationFactor: 0.111,
        locationReference: "Synthetic concurrent factor A",
      },
      {
        ...emptyGhgSettings(),
        locationFactor: 0.222,
        locationReference: "Synthetic concurrent factor B",
      },
    ];
    const results = await Promise.allSettled(
      inputs.map(settings => save(0, settings))
    );
    expect(
      results.filter(result => result.status === "fulfilled")
    ).toHaveLength(1);
    const failure = results.find(
      result => result.status === "rejected"
    ) as PromiseRejectedResult;
    const winnerIndex = results.findIndex(
      result => result.status === "fulfilled"
    );
    const rows = await storedRows();
    expect(rows).toHaveLength(1);
    expect(JSON.parse(rows[0].value)).toMatchObject({
      version: 1,
      settings: inputs[winnerIndex],
    });
    expect(await auditRows()).toHaveLength(1);
    expect(
      await caller().ghg.workspace({ projectId: projectId! })
    ).toMatchObject({ version: 1, settings: inputs[winnerIndex] });
    let driverError = failure.reason;
    while (driverError?.cause) driverError = driverError.cause;
    expect(
      failure.reason,
      `Concurrent loser: SQL code=${driverError?.code}, SQLSTATE=${driverError?.sqlState}`
    ).toMatchObject({ code: "CONFLICT" });
  });

  it("falha de auditoria por trigger reverte a primeira inserção e permite repetir versão zero", async () => {
    await withFailedAudit(async () => {
      await expectInjectedAuditFailure(save(0));
      expect(await storedRows()).toHaveLength(0);
      expect(await auditRows()).toHaveLength(0);
      expect(
        await caller().ghg.workspace({ projectId: projectId! })
      ).toMatchObject({ version: 0 });
    });
    expect(await save(0)).toMatchObject({ version: 1 });
    expect(await auditRows()).toHaveLength(1);
  });

  it("falha de auditoria por trigger reverte atualização, versão e updatedAt existentes", async () => {
    const original = {
      ...emptyGhgSettings(),
      locationFactor: 0.321,
      locationReference: "Synthetic original factor",
    };
    await save(0, original);
    const before = await storedRows();
    const auditBefore = await auditRows();
    await withFailedAudit(async () => {
      await expectInjectedAuditFailure(
        save(1, { ...original, locationFactor: 0.654 })
      );
      expect(await storedRows()).toEqual(before);
      expect(await auditRows()).toEqual(auditBefore);
      expect(
        await caller().ghg.workspace({ projectId: projectId! })
      ).toMatchObject({ version: 1, settings: original });
    });
    expect(await save(1, original)).toMatchObject({ version: 2 });
    expect(await auditRows()).toHaveLength(2);
  });
});
