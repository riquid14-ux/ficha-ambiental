#!/usr/bin/env node
/**
 * Provisiona o catálogo inicial do NorthStart numa base fresh-start.
 *
 * Sem --apply faz apenas preflight de leitura. Com --apply:
 * - cria SIN01–SIN07 apenas quando o código ainda não existe;
 * - importa o catálogo SIN02 e replica sections/measures weekly+dcape para SIN03–SIN07;
 * - cria os admins conhecidos com passwords pedidas em TTY, sem guardar passwords no ficheiro;
 * - nunca elimina, substitui ou reseta registos existentes.
 *
 * Uso:
 *   DATABASE_URL='mysql://...' node handover/northstart-bootstrap/bootstrap-northstart.mjs
 *   DATABASE_URL='mysql://...' node handover/northstart-bootstrap/bootstrap-northstart.mjs --apply
 *   DATABASE_URL='mysql://...' node handover/northstart-bootstrap/bootstrap-northstart.mjs --apply --fresh-start
 */
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import readline from "node:readline/promises";
import { stdin, stdout } from "node:process";
import mysql from "mysql2/promise";
import bcrypt from "bcryptjs";

const here = path.dirname(new URL(import.meta.url).pathname);
const manifest = JSON.parse(fs.readFileSync(path.join(here, "northstart-bootstrap-manifest.json"), "utf8"));
const catalogue = JSON.parse(fs.readFileSync(path.resolve(here, "../database-fresh-start/catalogue-template-SIN02.json"), "utf8"));
const apply = process.argv.includes("--apply");
const freshStart = process.argv.includes("--fresh-start");
const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) throw new Error("DATABASE_URL ausente.");
if (manifest.format !== "northstart-installation-bootstrap/v1") throw new Error("Manifesto NorthStart inválido.");
if (manifest.projects?.length !== 7 || !manifest.projects.some(item => item.code === "SIN01")) throw new Error("Manifesto incompleto: esperados SIN01–SIN07.");
if (catalogue.project?.code !== "SIN02" || !catalogue.sections?.length || !catalogue.measures?.length) throw new Error("Catálogo SIN02 inválido ou incompleto.");

const connection = await mysql.createConnection(databaseUrl);
const result = { mode: apply ? (freshStart ? "apply:fresh-start" : "apply:idempotent") : (freshStart ? "preflight:fresh-start" : "preflight"), projectsCreated: [], projectsExisting: [], cataloguesCreated: [], adminsCreated: [], adminsExisting: [] };
try {
  if (freshStart) {
    const [counts] = await connection.query("SELECT (SELECT COUNT(*) FROM projects) AS projects, (SELECT COUNT(*) FROM users) AS users, (SELECT COUNT(*) FROM sections) AS sections, (SELECT COUNT(*) FROM measures) AS measures");
    const occupied = Object.entries(counts[0]).filter(([, value]) => Number(value) > 0);
    if (occupied.length) throw new Error(`--fresh-start recusado: a base já contém dados (${occupied.map(([key, value]) => `${key}=${value}`).join(", ")}). Use uma base nova ou execute sem --fresh-start para o modo aditivo.`);
  }
  const [existingProjects] = await connection.query("SELECT id, code, enabledModules, active FROM projects WHERE code IN (?)", [manifest.projects.map(item => item.code)]);
  const projectByCode = new Map(existingProjects.map(row => [String(row.code), row]));
  for (const project of manifest.projects) (projectByCode.has(project.code) ? result.projectsExisting : result.projectsCreated).push(project.code);

  const [existingUsers] = await connection.query("SELECT id, email, role, accountStatus FROM users WHERE email IN (?)", [manifest.knownAccounts.map(item => item.email)]);
  const userByEmail = new Map(existingUsers.filter(row => row.email).map(row => [String(row.email).toLowerCase(), row]));
  for (const account of manifest.knownAccounts) (userByEmail.has(account.email) ? result.adminsExisting : result.adminsCreated).push(account.email);

  if (!apply) {
    console.log(JSON.stringify({ ...result, note: "Preflight sem INSERT/UPDATE/DELETE. Use --apply depois de rever o plano." }, null, 2));
    await connection.end();
    process.exit(0);
  }
  if (!stdin.isTTY) throw new Error("--apply requer TTY para pedir passwords; não passe passwords em argumentos ou ficheiros.");

  await connection.beginTransaction();
  for (const project of manifest.projects) {
    if (!projectByCode.has(project.code)) {
      const [created] = await connection.execute(
        "INSERT INTO projects (code, name, description, workflowDescription, enabledModules, active) VALUES (?, ?, ?, ?, ?, ?)",
        [project.code, project.name, project.description, `NorthStart ${project.context}: ${project.featureCatalog.join(", ")}`, JSON.stringify(project.enabledModules), project.active]
      );
      projectByCode.set(project.code, { id: Number(created.insertId), code: project.code });
    }
  }

  const sin02 = projectByCode.get("SIN02");
  if (!sin02) throw new Error("SIN02 não ficou disponível.");
  const [sin02Sections] = await connection.execute("SELECT id, catalogueScope, name, orderIndex, phase FROM sections WHERE projectId = ? ORDER BY catalogueScope, orderIndex, id", [sin02.id]);
  if (!sin02Sections.length) {
    const ids = new Map();
    for (const section of catalogue.sections) {
      const [created] = await connection.execute("INSERT INTO sections (projectId, catalogueScope, name, orderIndex, phase) VALUES (?, ?, ?, ?, ?)", [sin02.id, section.catalogueScope, section.name, section.orderIndex, section.phase]);
      ids.set(section.key, Number(created.insertId));
    }
    for (const measure of catalogue.measures) {
      const sectionId = ids.get(measure.sectionKey);
      if (!sectionId) throw new Error(`Secção ausente para a medida ${measure.number}.`);
      await connection.execute("INSERT INTO measures (projectId, catalogueScope, number, description, responsible, sectionId, orderIndex) VALUES (?, ?, ?, ?, ?, ?, ?)", [sin02.id, measure.catalogueScope, measure.number, measure.description, measure.responsible, sectionId, measure.orderIndex]);
    }
    result.cataloguesCreated.push({ code: "SIN02", sections: catalogue.sections.length, measures: catalogue.measures.length });
  }

  const [sourceSections] = await connection.execute("SELECT id, catalogueScope, name, orderIndex, phase FROM sections WHERE projectId = ? ORDER BY catalogueScope, orderIndex, id", [sin02.id]);
  const [sourceMeasures] = await connection.execute("SELECT catalogueScope, number, description, responsible, sectionId, orderIndex FROM measures WHERE projectId = ? ORDER BY catalogueScope, orderIndex, id", [sin02.id]);
  for (const code of ["SIN03", "SIN04", "SIN05", "SIN06", "SIN07"]) {
    const target = projectByCode.get(code);
    const [countRows] = await connection.execute("SELECT COUNT(*) AS total FROM sections WHERE projectId = ?", [target.id]);
    if (Number(countRows[0].total) > 0) continue;
    const sectionIds = new Map();
    for (const section of sourceSections) {
      const [created] = await connection.execute("INSERT INTO sections (projectId, catalogueScope, name, orderIndex, phase) VALUES (?, ?, ?, ?, ?)", [target.id, section.catalogueScope, section.name, section.orderIndex, section.phase]);
      sectionIds.set(Number(section.id), Number(created.insertId));
    }
    for (const measure of sourceMeasures) {
      await connection.execute("INSERT INTO measures (projectId, catalogueScope, number, description, responsible, sectionId, orderIndex) VALUES (?, ?, ?, ?, ?, ?, ?)", [target.id, measure.catalogueScope, measure.number, measure.description, measure.responsible, sectionIds.get(Number(measure.sectionId)), measure.orderIndex]);
    }
    result.cataloguesCreated.push({ code, sections: sourceSections.length, measures: sourceMeasures.length });
  }

  const rl = readline.createInterface({ input: stdin, output: stdout });
  try {
    for (const account of manifest.knownAccounts) {
      if (userByEmail.has(account.email)) continue;
      const fullName = (await rl.question(`Nome completo para ${account.email}: `)).trim();
      if (!fullName) throw new Error(`Nome vazio para ${account.email}.`);
      const password = await askHidden(`Password inicial para ${account.email} (mínimo 12 caracteres): `);
      const confirmation = await askHidden(`Repetir password para ${account.email}: `);
      if (password.length < 12 || password !== confirmation) throw new Error(`Password inválida ou diferente para ${account.email}.`);
      const hash = await bcrypt.hash(password, 12);
      const openId = `bootstrap_${crypto.randomBytes(24).toString("hex")}`;
      const [created] = await connection.execute("INSERT INTO users (openId, name, fullName, email, loginMethod, role, passwordHash, mustChangePassword, totpEnabled, accountStatus, sessionVersion) VALUES (?, ?, ?, ?, 'email', 'admin', ?, 0, 0, 'active', 0)", [openId, fullName, fullName, account.email, hash]);
      await connection.execute("INSERT INTO audit_log (userId, userName, action, entity, entityId, newValue) VALUES (?, ?, 'northstart_bootstrap_admin_created', 'users', ?, ?)", [created.insertId, fullName, created.insertId, JSON.stringify({ email: account.email, source: "northstart-bootstrap-v1" })]);
    }
  } finally { rl.close(); }
  await connection.commit();
  console.log(JSON.stringify(result, null, 2));
} catch (error) {
  if (apply) await connection.rollback().catch(() => undefined);
  throw error;
} finally { await connection.end(); }

function askHidden(prompt) {
  return new Promise((resolve, reject) => {
    stdout.write(prompt);
    if (!stdin.isTTY) return reject(new Error("Password interativa requer TTY."));
    let value = "";
    const onData = chunk => {
      for (const character of chunk.toString("utf8")) {
        if (character === "\n" || character === "\r") { stdin.setRawMode?.(false); stdin.pause(); stdin.removeListener("data", onData); stdout.write("\n"); resolve(value); }
        else if (character === "\u0003") { stdin.setRawMode?.(false); stdin.pause(); stdin.removeListener("data", onData); reject(new Error("Operação cancelada.")); }
        else if (character === "\u007f") value = value.slice(0, -1);
        else value += character;
      }
    };
    stdin.setRawMode(true); stdin.resume(); stdin.setEncoding("utf8"); stdin.on("data", onData);
  });
}
