#!/usr/bin/env node
/**
 * Exporta a estrutura NorthStart necessária para validar/recriar um ambiente.
 * Não exporta passwords, hashes, tokens, TOTP, credenciais SMTP ou ficheiros privados.
 * Uso: DATABASE_URL='mysql://...' node scripts/export-northstart-bootstrap.mjs [ficheiro.json]
 * O ficheiro de destino não é sobrescrito; use --force apenas se essa for a intenção explícita.
 */
import fs from "node:fs/promises";
import process from "node:process";
import mysql from "mysql2/promise";

const args = process.argv.slice(2);
const force = args.includes("--force");
const output = args.find(arg => !arg.startsWith("--")) || `northstart-bootstrap-${new Date().toISOString().slice(0, 10)}.json`;
const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) throw new Error("DATABASE_URL não está definida.");
if (!force) {
  try { await fs.access(output); throw new Error(`O ficheiro ${output} já existe. Escolha outro nome ou use --force explicitamente.`); } catch (error) {
    if (error?.code !== "ENOENT") throw error;
  }
}

const pool = mysql.createPool(databaseUrl);
const rows = async (sql, params = []) => (await pool.query(sql, params))[0];
try {
  const [users, projects, companies, projectUsers, projectCompanies, settings] = await Promise.all([
    rows("SELECT id, openId, name, fullName, jobTitle, email, role, companyId, accountStatus FROM users"),
    rows("SELECT id, code, name, description, workflowDescription, enabledModules, active FROM projects"),
    rows("SELECT id, name, shortName, companyType, logoUrl, active FROM companies"),
    rows("SELECT projectId, userId, accessModules FROM project_users"),
    rows("SELECT projectId, companyId, startWeek, startYear, endWeek, endYear, bufferWeeks FROM project_companies"),
    rows("SELECT `key`, value FROM app_settings WHERE `key` LIKE 'image_%' AND `key` NOT LIKE '%\\_position' ORDER BY `key`")
  ]);
  const userTypesRow = await rows("SELECT value FROM app_settings WHERE `key` = 'admin_user_types' LIMIT 1");
  let userTypes = [];
  try { userTypes = userTypesRow[0]?.value ? JSON.parse(userTypesRow[0].value) : []; } catch { userTypes = []; }
  const institutionalImages = settings.map(item => ({
    key: String(item.key),
    value: typeof item.value === "string" ? item.value : null,
    durable: typeof item.value === "string" && (item.value.startsWith("https://") || item.value.startsWith("/manus-storage/public/"))
  }));
  const snapshot = {
    format: "northstart-admin-bootstrap",
    version: 1,
    generatedAt: new Date().toISOString(),
    warning: "Exportação estrutural somente de leitura. Não contém passwords, hashes, tokens, TOTP, segredos SMTP ou ficheiros privados.",
    users, projects, companies, projectUsers, projectCompanies,
    userTypes,
    institutionalImages
  };
  await fs.writeFile(output, JSON.stringify(snapshot, null, 2) + "\n", { flag: force ? "w" : "wx" });
  console.log(`Exportação criada: ${output}`);
  console.log(`Registos: ${users.length} utilizadores, ${projects.length} projetos, ${companies.length} empresas.`);
} finally {
  await pool.end();
}
