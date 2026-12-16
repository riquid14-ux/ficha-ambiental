import { beforeAll, afterAll, describe, expect, it } from "vitest";
import mysql from "mysql2/promise";
import { appRouter } from "./routers";
import type { TrpcContext } from "./_core/context";
import { emptyPageDocument } from "../shared/page-studio";

const isolated = process.env.NORTHSTART_STUDIO_TEST_DB === "1" && /^mysql:\/\/[^@]*@127\.0\.0\.1:33307\/northstart_studio_test$/.test(process.env.DATABASE_URL || "");
if (process.env.NORTHSTART_STUDIO_TEST_DB === "1" && !isolated) throw new Error(`Ambiente de teste incompatível: ${process.env.DATABASE_URL ? new URL(process.env.DATABASE_URL).host + new URL(process.env.DATABASE_URL).pathname : "sem DB"}`);
const suite = isolated ? describe : describe.skip;
let conn: mysql.Connection;
const users: Record<string, any> = {};
const projects: Record<string, number> = {};
const roles = ["admin", "dono_obra", "pm", "ee", "ee_partner", "raa", "rap", "observador", "user", "lap", "client", "op"];
function caller(role: string | null = "admin") {
  return appRouter.createCaller({ user: role ? users[role] : null, req: { protocol: "https", headers: {} }, res: {} } as unknown as TrpcContext);
}
const doc = () => ({ ...emptyPageDocument(), title: { pt: "Indicadores aprovados", en: "Approved indicators" } });
suite("Studio — integração real MariaDB / tRPC", () => {
  beforeAll(async () => {
    conn = await mysql.createConnection(process.env.DATABASE_URL!);
    for (const role of roles) {
      const [r] = await conn.execute<mysql.ResultSetHeader>("INSERT INTO users (openId,email,name,role,accountStatus,totpEnabled) VALUES (?,?,?,?,'active',1)", [`studio-${role}`, `${role}@studio.example.invalid`, role, role]);
      users[role] = { id: r.insertId, openId: `studio-${role}`, email: `${role}@studio.example.invalid`, name: role, role, accountStatus: "active", totpEnabled: 1, mustChangePassword: 0, createdAt: new Date(), updatedAt: new Date(), sessionVersion: 0 };
    }
    for (const code of ["SIN01", "SIN02", "SIN03"]) {
      const [r] = await conn.execute<mysql.ResultSetHeader>("INSERT INTO projects (code,name,active,enabledModules) VALUES (?,?,1,?)", [code, code, JSON.stringify(code === "SIN01" ? ["dashboard", "operacao", "documentacao"] : ["dashboard", "ficha", "kpi", "leed", "documentacao"])]);
      projects[code] = r.insertId;
    }
    for (const role of ["pm", "op", "ee"]) await conn.execute("INSERT INTO project_users (userId,projectId,accessModules) VALUES (?,?,?)", [users[role].id, projects.SIN01, JSON.stringify(["dashboard", "operacao", "documentacao"])]);
    await conn.execute("INSERT INTO project_users (userId,projectId,accessModules) VALUES (?,?,?)", [users.pm.id, projects.SIN02, JSON.stringify(["dashboard", "ficha"])]);
  }, 20000);
  afterAll(async () => { await conn?.end(); });
  it("sessão anónima não consulta nem escreve", async () => {
    await expect(caller(null).pageStudio.getPage({ projectId: projects.SIN01, route: "/operacao" })).rejects.toMatchObject({ code: "UNAUTHORIZED" });
    await expect(caller(null).pageStudio.savePage({ projectId: projects.SIN01, route: "/operacao", expectedRevision: 0, document: doc() })).rejects.toMatchObject({ code: "UNAUTHORIZED" });
  });
  it("admin guarda e nova leitura conserva documentos PT/EN e revisão", async () => {
    const input = { projectId: projects.SIN01, route: "/operacao", expectedRevision: 0, document: doc() };
    expect(await caller().pageStudio.savePage(input)).toMatchObject({ revision: 1, updatedBy: users.admin.id, document: doc() });
    expect(await caller("op").pageStudio.getPage({ projectId: projects.SIN01, route: "/operacao" })).toMatchObject({ revision: 1, document: doc() });
  });
  it.each(roles.filter(r => r !== "admin"))("%s não grava conteúdo nem abas mesmo com atribuição", async role => {
    await expect(caller(role).pageStudio.savePage({ projectId: projects.SIN01, route: "/operacao", expectedRevision: 1, document: doc() })).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(caller(role).pageStudio.saveOperationPages({ projectId: projects.SIN01, expectedRevision: 0, pages: [] })).rejects.toMatchObject({ code: "FORBIDDEN" });
  });
  it("PM não consulta projeto sem atribuição nem módulo sem ACL", async () => {
    await expect(caller("pm").pageStudio.getPage({ projectId: projects.SIN03, route: "/dashboard" })).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(caller("pm").pageStudio.getPage({ projectId: projects.SIN02, route: "/leed" })).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(caller("pm").pageStudio.getPage({ projectId: projects.SIN02, route: "/ficha" })).resolves.toMatchObject({ revision: 0 });
  });
  it("papel EE não ganha Operação pela atribuição; admin não contorna módulo desligado", async () => {
    await expect(caller("ee").pageStudio.getPage({ projectId: projects.SIN01, route: "/operacao" })).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(caller().pageStudio.getPage({ projectId: projects.SIN02, route: "/operacao" })).rejects.toMatchObject({ code: "FORBIDDEN" });
  });
  it("revogação do módulo fecha conteúdo anteriormente autorizado sem o eliminar", async () => {
    await conn.execute("UPDATE projects SET enabledModules=? WHERE id=?", [JSON.stringify(["dashboard"]), projects.SIN01]);
    await expect(caller("op").pageStudio.getPage({ projectId: projects.SIN01, route: "/operacao" })).rejects.toMatchObject({ code: "FORBIDDEN" });
    await conn.execute("UPDATE projects SET enabledModules=? WHERE id=?", [JSON.stringify(["dashboard", "operacao", "documentacao"]), projects.SIN01]);
    expect((await caller("op").pageStudio.getPage({ projectId: projects.SIN01, route: "/operacao" })).revision).toBe(1);
  });
  it("revisão antiga rejeitada não altera o documento", async () => {
    await expect(caller().pageStudio.savePage({ projectId: projects.SIN01, route: "/operacao", expectedRevision: 0, document: emptyPageDocument() })).rejects.toMatchObject({ code: "CONFLICT" });
    expect((await caller().pageStudio.getPage({ projectId: projects.SIN01, route: "/operacao" })).document.title.pt).toBe("Indicadores aprovados");
  });
  it("duas primeiras gravações concorrentes não se sobrepõem", async () => {
    const input = { projectId: projects.SIN01, route: "/operacao/ghg", expectedRevision: 0, document: doc() };
    const results = await Promise.allSettled([caller().pageStudio.savePage(input), caller().pageStudio.savePage(input)]);
    expect(results.filter(r => r.status === "fulfilled")).toHaveLength(1);
    const failure = results.find(r => r.status === "rejected") as PromiseRejectedResult;
    expect(failure.reason.code).toBe("CONFLICT");
  });
  it("abas desativadas não são enumeradas ou abertas por OP; preserva conteúdo", async () => {
    const page = { slug: "agua", title: { pt: "Água", en: "Water" }, enabled: true };
    await caller().pageStudio.saveOperationPages({ projectId: projects.SIN01, expectedRevision: 0, pages: [page] });
    await caller().pageStudio.savePage({ projectId: projects.SIN01, route: "/operacao/p/agua", expectedRevision: 0, document: doc() });
    expect((await caller("op").pageStudio.listOperationPages({ projectId: projects.SIN01 })).pages).toHaveLength(1);
    await caller().pageStudio.saveOperationPages({ projectId: projects.SIN01, expectedRevision: 1, pages: [{ ...page, enabled: false }] });
    expect((await caller("op").pageStudio.listOperationPages({ projectId: projects.SIN01 })).pages).toEqual([]);
    await expect(caller("op").pageStudio.getPage({ projectId: projects.SIN01, route: "/operacao/p/agua" })).rejects.toMatchObject({ code: "NOT_FOUND" });
    expect((await caller().pageStudio.getPage({ projectId: projects.SIN01, route: "/operacao/p/agua" })).document).toEqual(doc());
  });
  it("aba inexistente e caminhos maliciosos são rejeitados", async () => {
    await expect(caller().pageStudio.getPage({ projectId: projects.SIN01, route: "/operacao/p/inexistente" })).rejects.toMatchObject({ code: "NOT_FOUND" });
    await expect(caller().pageStudio.getPage({ projectId: projects.SIN01, route: "/operacao/p/../admin" })).rejects.toMatchObject({ code: "BAD_REQUEST" });
  });
  it("conteúdo global não é consultável por PM; admin segue exclusivo", async () => {
    await caller().pageStudio.savePage({ projectId: null, route: "/dashboard", expectedRevision: 0, document: doc() });
    await expect(caller("pm").pageStudio.getPage({ projectId: null, route: "/dashboard" })).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(caller("dono_obra").pageStudio.getPage({ projectId: null, route: "/admin" })).rejects.toMatchObject({ code: "FORBIDDEN" });
  });
  it("API genérica não lê, enumera, altera ou elimina os documentos dedicados", async () => {
    const key = `studio_page:${projects.SIN01}:/operacao`;
    await expect(caller().appSettings.get({ key })).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(caller().appSettings.update({ key, value: "{}" })).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(caller().appSettings.delete({ key })).rejects.toMatchObject({ code: "FORBIDDEN" });
    expect(await caller().appSettings.getAll()).not.toHaveProperty(key);
  });
  it("auditoria falhada reverte conteúdo e primeira inserção", async () => {
    await conn.query("CREATE TRIGGER studio_test_fail_audit BEFORE INSERT ON audit_log FOR EACH ROW SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='injected audit failure'");
    try { await expect(caller().pageStudio.savePage({ projectId: projects.SIN02, route: "/dashboard", expectedRevision: 0, document: doc() })).rejects.toThrow(); }
    finally { await conn.query("DROP TRIGGER studio_test_fail_audit"); }
    const [rows] = await conn.execute<any[]>("SELECT * FROM app_settings WHERE `key`=?", [`studio_page:${projects.SIN02}:/dashboard`]);
    expect(rows).toHaveLength(0);
  });
  it("configuração corrompida fecha leitura e não é substituída silenciosamente", async () => {
    const key = `studio_page:${projects.SIN03}:/dashboard`;
    await conn.execute("INSERT INTO app_settings (`key`,value) VALUES (?,'not-json')", [key]);
    await expect(caller().pageStudio.getPage({ projectId: projects.SIN03, route: "/dashboard" })).rejects.toMatchObject({ code: "PRECONDITION_FAILED" });
    await expect(caller().pageStudio.savePage({ projectId: projects.SIN03, route: "/dashboard", expectedRevision: 0, document: doc() })).rejects.toMatchObject({ code: "PRECONDITION_FAILED" });
  });
  it("guarda auditoria identificando ator, conteúdo e revisão", async () => {
    const [rows] = await conn.execute<any[]>("SELECT userId,newValue FROM audit_log WHERE action='page_studio_saved'");
    expect(rows.length).toBeGreaterThan(3);
    expect(rows.every(row => row.userId === users.admin.id && JSON.parse(row.newValue).revision > 0)).toBe(true);
  });
});
