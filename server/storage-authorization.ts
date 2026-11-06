import type { User } from "../drizzle/schema";
import { sql } from "drizzle-orm";
import * as db from "./db";
import { canReadStandardsTrainingObject } from "./standards-training-data";
import { canReadSin01ProjectDocuments } from "./sin01-certifications-data";
import { requiresTwoFactorEnrollment } from "../shared/two-factor-policy";
import { NORTHSTART_ASSET_KEYS } from "../shared/northstart-brand";

const PUBLIC_BRANDING_KEYS = new Set([
  ...Object.values(NORTHSTART_ASSET_KEYS),
  "start_campus_logo_be5e1215.png",
  "sc-aerial-1_176e4635.jpg",
  "sc-aerial-2_18fcfe53.png",
  "sc-datacenter-1_78c8d65f.jpg",
  "sc-sin01_2c20c2d5.png",
  "start-campus-1_fdbe2fde.jpg",
  "start-campus-2_23725165.jpg",
  "start-campus-4_9ce4d2bc.jpg",
  "start-campus-5_5d8e4400.jpg",
  "start-campus-6_49846847.jpg",
  "start-campus-7_9876e6c3.jpg",
  "start-campus-8_1bdb1eb1.jpg",
  "start-campus-9_0e9ab8b0.jpg",
  "start-campus-10_f1d3919f.jpg",
  "start-campus-11_fced6e75.jpg",
  "start-campus-12_e458c914.jpg",
  "start-campus-13_c68ebb45.jpg",
  "start-campus-14_ed04207a.jpg",
  "start-campus-15_72f83746.jpg",
  "start-campus-16_e7622842.jpg",
  "start-campus-17_de17c18d.jpg",
  "start-campus-18_9a4385f8.jpg",
  "start-campus-19_1fd1e617.jpg",
  "start-campus-rdcd_d271a631.png",
  "gleeds-rdcd_56c50b11.png",
  "quadrante-rdcd_c9e7bf7d.jpg",
]);

const ADMIN_ROLES = new Set(["admin", "dono_obra"]);
const OPERATION_PROJECT_CODE = "SIN01";

type ProjectModule = "ficha" | "timeline" | "planos" | "operacao" | "documentacao";

export function isPublicBrandingKey(key: string) {
  // Apenas administradores podem criar objetos com o prefixo branding/. O
  // conteúdo é fotografia institucional, deliberadamente pública para poder
  // aparecer antes da autenticação no login e na entrada da plataforma.
  return PUBLIC_BRANDING_KEYS.has(key) || key.startsWith("branding/");
}

export function isSafeStorageKey(key: string) {
  return (
    Boolean(key) &&
    key.length <= 500 &&
    /^[A-Za-z0-9][A-Za-z0-9._/-]*$/.test(key) &&
    !key.split("/").some(segment => segment === "." || segment === "..")
  );
}

function parsePmModules(value: unknown) {
  if (typeof value !== "string" || !value.trim()) return null;
  try {
    const parsed = JSON.parse(value);
    return Array.isArray(parsed)
      ? new Set(
          parsed.filter((item): item is string => typeof item === "string")
        )
      : null;
  } catch {
    return null;
  }
}

async function canAccessProject(
  user: User,
  projectId: number,
  module: ProjectModule
) {
  const project = await db.getProjectById(projectId);
  if (!project) return false;
  if (ADMIN_ROLES.has(user.role)) return true;

  const [userProjects, companyProjects] = await Promise.all([
    db.getUserProjects(user.id),
    user.companyId
      ? db.getProjectsForCompany(user.companyId)
      : Promise.resolve([]),
  ]);
  const assignment = userProjects.find(item => item.projectId === projectId);
  const assigned =
    user.role === "pm"
      ? Boolean(assignment)
      : Boolean(
          assignment ||
            companyProjects.some(item => item.projectId === projectId)
        );
  if (!assigned) return false;

  if (user.role === "pm") {
    const modules = parsePmModules(assignment?.accessModules);
    if (modules && !modules.has(module)) return false;
  }
  if (module === "operacao" && project.code !== OPERATION_PROJECT_CODE)
    return false;
  return true;
}

async function canReadSubmission(
  user: User,
  row: { projectId: number | null; companyId: number }
) {
  if (!row.projectId || !(await canAccessProject(user, row.projectId, "ficha")))
    return false;
  if (
    ADMIN_ROLES.has(user.role) ||
    user.role === "raa" ||
    user.role === "observador" ||
    user.role === "pm"
  )
    return true;
  return user.companyId === row.companyId;
}

async function findRows(query: ReturnType<typeof sql>) {
  const database = await db.getDb();
  if (!database) return [] as any[];
  const result = await database.execute(query);
  return (result as any)?.[0] || [];
}

async function canReadMonthlyEvidence(user: User, key: string) {
  if (!["admin", "dono_obra", "raa", "pm"].includes(user.role)) return false;
  // Snapshots retain exact references even after a draft is corrected. Never
  // grant access solely from the project/report numbers in an object key.
  const currentRows = await findRows(sql`
    SELECT report.projectId, report.status
      FROM monthly_inspection_evidence evidence
      INNER JOIN monthly_inspection_items item ON item.id = evidence.itemId
      INNER JOIN monthly_inspection_reports report ON report.id = item.reportId
      WHERE evidence.fileKey = ${key}
  `);
  const hasGrant = async (rows: any[]) => {
    for (const row of rows) {
      if (["dono_obra", "pm"].includes(user.role) && row.status !== "finalized") continue;
      const project = await db.getProjectById(Number(row.projectId));
      if (!project || project.code.toUpperCase() === "SIN01") continue;
      if (project.enabledModules) {
        try { if (!JSON.parse(project.enabledModules).includes("ficha")) continue; } catch { continue; }
      }
      if (await canAccessProject(user, Number(row.projectId), "ficha")) return true;
    }
    return false;
  };
  if (await hasGrant(currentRows)) return true;
  const reportId = key.match(/^monthly-inspection\/\d+\/(\d+)\//)?.[1];
  const historyRows = await findRows(sql`
    SELECT report.projectId, 'finalized' AS status
      FROM monthly_inspection_revisions revision
      INNER JOIN monthly_inspection_reports report ON report.id = revision.reportId
      WHERE ${reportId ? sql`report.id = ${Number(reportId)} AND` : sql``}
        JSON_CONTAINS(JSON_EXTRACT(IF(JSON_VALID(revision.snapshotJson), revision.snapshotJson, '{}'), '$.evidence'), JSON_OBJECT('fileKey', ${key})) = 1
  `);
  return hasGrant(historyRows);
}

async function canReadSiteReportEvidence(user: User, key: string) {
  if (!["admin", "ee", "raa", "pm", "dono_obra"].includes(user.role)) return false;
  const rows = await findRows(sql`
    SELECT DISTINCT report.projectId, report.companyId
      FROM leed_site_report_photos photo
      INNER JOIN leed_site_reports report ON report.id = photo.reportId
      INNER JOIN companies company ON company.id = report.companyId AND company.companyType = 'ee' AND company.active = 1
      INNER JOIN project_companies assignment ON assignment.projectId = report.projectId AND assignment.companyId = report.companyId
      WHERE photo.fileKey = ${key}
  `);
  for (const row of rows) {
    if (user.role === "ee" && user.companyId !== Number(row.companyId)) continue;
    const project = await db.getProjectById(Number(row.projectId));
    if (!project || project.active === 0 || project.code.toUpperCase() === "SIN01") continue;
    if (project.enabledModules) {
      try { if (!JSON.parse(project.enabledModules).includes("ficha")) continue; } catch { continue; }
    }
    if (await canAccessProject(user, Number(row.projectId), "ficha")) return true;
  }
  return false;
}

/**
 * Resolves a stored object by exact key and checks the same resource scope used
 * by the application. Unknown, malformed and ambiguous keys are denied.
 */
export async function authorizeStorageRead(user: User, key: string) {
  if (!isSafeStorageKey(key)) return false;

  if (key.startsWith("sin01-certifications/")) {
    const match = key.match(/^sin01-certifications\/([1-9]\d*)\/(20\d{2}|2100)\/[A-Za-z0-9_-]+\.(pdf|jpg|png|webp)$/);
    if (!match || user.mustChangePassword || requiresTwoFactorEnrollment(user) || !Number.isSafeInteger(user.id) || user.id < 1) return false;
    const projectId = Number(match[1]), year = Number(match[2]);
    if (projectId > 2147483647 || !(await canReadSin01ProjectDocuments(user, projectId))) return false;
    const project = await db.getProjectById(projectId);
    // The operation module and PM operation grant are also required by the RPC.
    try {
      if (!project || !JSON.parse(project.enabledModules).includes("operacao")) return false;
    } catch { return false; }
    if (user.role === "pm") {
      const assignment = (await db.getUserProjects(user.id)).find(item => item.projectId === projectId);
      if (assignment?.accessModules) {
        try { if (!JSON.parse(assignment.accessModules).includes("operacao")) return false; } catch { return false; }
      }
    }
    // Never authorize by prefix/project alone: only an exact key in this year's
    // authoritative server-owned evidence array grants a private download.
    const rows = await findRows(sql`
      SELECT projectId, year FROM sin01_certification_workspaces
      WHERE projectId = ${projectId} AND year = ${year}
        AND JSON_CONTAINS(JSON_EXTRACT(IF(JSON_VALID(stateJson), stateJson, '{}'), '$.evidence'), JSON_OBJECT('fileKey', ${key})) = 1
    `);
    return rows.length === 1 && Number(rows[0].projectId) === projectId && Number(rows[0].year) === year;
  }

  if (key.startsWith("standards-training/")) {
    return canReadStandardsTrainingObject(user, key);
  }

  if (key.startsWith("monthly-inspection/")) {
    return canReadMonthlyEvidence(user, key);
  }

  if (key.startsWith("leed-reports/")) {
    return canReadSiteReportEvidence(user, key);
  }

  // LEED files are never public assets. Resolve the exact persisted key;
  // a project number or a guessed filename in the URL is not authorization.
  if (key.startsWith("leed/")) {
    if (!ADMIN_ROLES.has(user.role) && user.role !== "pm") return false;
    const rows = await findRows(sql`
      SELECT certification.projectId FROM leed_material_documents document
        INNER JOIN leed_materials material ON material.id = document.materialId
        INNER JOIN leed_certifications certification ON certification.id = material.certificationId
      WHERE document.fileKey = ${key}
      UNION ALL
      SELECT projectId FROM leed_certifications WHERE sourceFileKey = ${key}
    `);
    return rows.length === 1 && canAccessProject(user, Number(rows[0].projectId), "documentacao");
  }

  const submissionRows = await findRows(sql`
    SELECT ws.projectId, ws.companyId FROM evidence_images ei
      INNER JOIN measure_responses mr ON mr.id = ei.responseId
      INNER JOIN weekly_submissions ws ON ws.id = mr.submissionId
    WHERE ei.fileKey = ${key}
    UNION ALL
    SELECT ws.projectId, ws.companyId FROM evidence_files ef
      INNER JOIN measure_responses mr ON mr.id = ef.responseId
      INNER JOIN weekly_submissions ws ON ws.id = mr.submissionId
    WHERE ef.fileKey = ${key}
    UNION ALL
    SELECT hp.projectId, hp.companyId FROM historical_pdfs hp WHERE hp.fileKey = ${key}
  `);
  if (submissionRows.length > 0) {
    if (submissionRows.length === 1 && await canReadSubmission(user, submissionRows[0])) return true;
    // A selected weekly photo can be stored in both legacy source tables. Only
    // an exact report reference grants report readers access in that case.
    return canReadSiteReportEvidence(user, key);
  }

  const phaseRows = await findRows(
    sql`SELECT projectId FROM phase_evidence WHERE fileKey = ${key}`
  );
  if (phaseRows.length > 0)
    return (
      phaseRows.length === 1 &&
      canAccessProject(user, Number(phaseRows[0].projectId), "timeline")
    );

  const planRows = await findRows(sql`
    SELECT assignment.projectId FROM monitoring_plan_attachments attachment
      INNER JOIN monitoring_plan_assignments assignment ON assignment.id = attachment.assignmentId
    WHERE attachment.fileKey = ${key}
    UNION ALL
    SELECT assignment.projectId FROM monitoring_plans plan
      INNER JOIN monitoring_plan_assignments assignment ON assignment.planId = plan.id
    WHERE plan.submittedFileKey = ${key}
  `);
  if (planRows.length > 0) {
    const grants = await Promise.all(
      planRows.map((row: { projectId: number }) =>
        canAccessProject(user, Number(row.projectId), "planos")
      )
    );
    return grants.some(Boolean);
  }

  const operationRows = await findRows(sql`
    SELECT projectId FROM operation_import_batches WHERE sourceFileKey = ${key}
    UNION ALL
    SELECT projectId FROM operation_invoices WHERE fileKey = ${key}
    UNION ALL
    SELECT projectId FROM operation_infrastructure_points WHERE chartFileKey = ${key} OR cardImageKey = ${key}
  `);
  if (operationRows.length > 0)
    return (
      operationRows.length === 1 &&
      canAccessProject(user, Number(operationRows[0].projectId), "operacao")
    );

  // As marcas escolhidas para um RDCD não são ativos públicos: a chave contém
  // o projeto e só é disponibilizada a quem pode elaborar o relatório desse
  // projeto. Isto também cobre rascunhos ainda não guardados na base de dados.
  const rdcdBrandMatch = key.match(/^rdcd-branding\/(\d+)\/[A-Za-z0-9._-]+$/);
  if (rdcdBrandMatch) {
    return (
      ADMIN_ROLES.has(user.role) &&
      canAccessProject(user, Number(rdcdBrandMatch[1]), "timeline")
    );
  }

  // Figuras, gráficos e imagens editoriais pertencem ao rascunho do relatório.
  // Tal como as marcas, ficam confinadas ao projecto indicado no próprio caminho.
  const rdcdAssetMatch = key.match(/^rdcd-assets\/(\d+)\/[A-Za-z0-9._-]+$/);
  if (rdcdAssetMatch) {
    return (
      ADMIN_ROLES.has(user.role) &&
      canAccessProject(user, Number(rdcdAssetMatch[1]), "timeline")
    );
  }

  // A Biblioteca Documental e as pré-visualizações de importação têm rotas ou
  // ciclos de vida próprios; uma chave avulsa nunca pode autorizar a descarga.
  // GC photos retain their original key; only an exact monthly snapshot can
  // preserve access if the original weekly reference no longer exists.
  return await canReadSiteReportEvidence(user, key) || canReadMonthlyEvidence(user, key);
}
