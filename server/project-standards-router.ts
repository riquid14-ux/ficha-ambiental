import { TRPCError } from "@trpc/server";
import { and, desc, eq, inArray } from "drizzle-orm";
import { z } from "zod";
import {
  auditLog,
  leedCertifications,
  leedCredits,
  leedMaterialDocuments,
  leedMaterials,
  projects,
  projectStandardsMatrices,
  type LeedMaterial,
  type LeedMaterialDocument,
} from "../drizzle/schema";
import { STANDARD_CATALOG, getStandard } from "../shared/standards-catalog";
import { LEED_MATERIAL_LIBRARY } from "../shared/leed-material-library";
import {
  defaultMatrixConfig,
  emptyMatrixCell,
  matrixCellKey,
  matrixLeedColumnKey,
  matrixCellSchema,
  matrixConfigSchema,
  scopeMatrixClientConfig,
  type MatrixCell,
  type MatrixConfig,
  type MatrixWorkspace,
} from "../shared/project-standards-matrix";
import { protectedProcedure, router } from "./_core/trpc";
import { getDb } from "./db";
import type { StandardsAccess } from "./standards-router";
import { validateStandardsSourceUrl } from "./standards-router";
import { storageGet } from "./storage";
import { createWorkshopRouter } from "./project-standards-workshop-router";
import { WORKSHOP_KEY } from "../shared/project-standards-workshop";
import { isSafeStorageKey } from "./storage-authorization";
import {
  projectReferenceContentSchema,
  matrixDefinitionReviewInvalidation,
} from "../shared/project-standards-definitions";
import {
  applyProjectReferenceChange,
  validateProjectDefinitionKeys,
  validateProjectReferenceSources,
} from "./project-standards-definitions";

const id = z.number().int().positive().max(2147483647);
const readRoles = new Set(["admin", "dono_obra", "pm", "raa"]);
const writeRoles = new Set(["admin"]);
const documentReadRoles = new Set(["admin", "dono_obra", "pm"]);
const read = protectedProcedure.use(({ ctx, next }) => {
  if (!readRoles.has(ctx.user.role))
    throw new TRPCError({
      code: "FORBIDDEN",
      message: "Sem acesso à matriz / Matrix access forbidden.",
    });
  return next({ ctx });
});
const write = read.use(({ ctx, next }) => {
  if (!writeRoles.has(ctx.user.role))
    throw new TRPCError({
      code: "FORBIDDEN",
      message: "Apenas consulta / Read-only access.",
    });
  return next({ ctx });
});
const configure = write.use(({ ctx, next }) => {
  if (ctx.user.role !== "admin")
    throw new TRPCError({
      code: "FORBIDDEN",
      message:
        "A seleção de colunas e áreas requer Admin / Configuration requires Admin.",
    });
  return next({ ctx });
});
async function database() {
  const db = await getDb();
  if (!db)
    throw new TRPCError({
      code: "SERVICE_UNAVAILABLE",
      message: "Base de dados indisponível / Database unavailable.",
    });
  return db;
}
export function validateMatrixConfig(config: MatrixConfig) {
  const bad = () => {
    throw new TRPCError({
      code: "BAD_REQUEST",
      message: "Linhas ou colunas inválidas / Invalid matrix configuration.",
    });
  };
  if (
    new Set(config.rows.map(r => r.id)).size !== config.rows.length ||
    new Set(config.columns.map(c => c.id)).size !== config.columns.length
  )
    bad();
  for (const row of config.rows)
    if (
      row.templateId &&
      !LEED_MATERIAL_LIBRARY.some(item => item.id === row.templateId)
    )
      bad();
  for (const column of config.columns) {
    if (column.id === "leed") bad();
    if (
      column.kind === "iso" &&
      (!column.standardId ||
        !getStandard(column.standardId) ||
        column.id !== column.standardId)
    )
      bad();
    if (column.kind !== "iso" && column.standardId) bad();
  }
  if (
    (config.hiddenRowIds || []).some(id =>
      config.rows.some(row => row.id === id)
    )
  )
    bad();
  validateProjectDefinitionKeys(config);
  for (const definition of Object.values(config.referenceDefinitions || {})) {
    for (const language of ["pt", "en"] as const) {
      const content = definition[language];
      if (content)
        definition[language] = validateProjectReferenceSources(
          content,
          validateStandardsSourceUrl
        );
    }
  }
  return config;
}
export function validateMatrixCell(cell: z.infer<typeof matrixCellSchema>) {
  const sourceUrl = cell.sourceUrl
    ? validateStandardsSourceUrl(cell.sourceUrl)
    : "";
  const numericRequirements = cell.numericRequirements?.map(requirement => ({
    ...requirement,
    sourceUrl: validateStandardsSourceUrl(requirement.sourceUrl),
  }));
  if (
    cell.status === "verified" &&
    (!cell.humanReviewed ||
      cell.requirement.length < 5 ||
      cell.evidence.length < 5 ||
      !sourceUrl)
  )
    throw new TRPCError({
      code: "BAD_REQUEST",
      message:
        "Verificação exige requisito, fonte HTTPS, evidência e revisão humana / Verification requires requirement, HTTPS source, evidence and human review.",
    });
  if (cell.status === "not_applicable" && cell.gap.length < 15)
    throw new TRPCError({
      code: "BAD_REQUEST",
      message:
        "Justifique a não aplicabilidade / Explain non-applicability (15 characters).",
    });
  return {
    ...cell,
    sourceUrl,
    ...(numericRequirements !== undefined ? { numericRequirements } : {}),
    humanReviewed: cell.status === "verified" && cell.humanReviewed,
  };
}
export function storedMatrix(
  row?: { configJson: string; cellsJson: string },
  projectCode?: string
) {
  if (!row)
    return {
      config: defaultMatrixConfig(projectCode),
      cells: {} as Record<string, MatrixCell>,
    };
  try {
    const { [WORKSHOP_KEY]: _workshop, ...legacyConfig } = JSON.parse(
      row.configJson
    );
    const config = validateMatrixConfig(
      scopeMatrixClientConfig(
        matrixConfigSchema.parse(legacyConfig),
        projectCode
      )
    );
    const raw = z
      .record(
        z.string().max(512),
        matrixCellSchema.extend({
          updatedBy: id.optional(),
          updatedAt: z.number().optional(),
        })
      )
      .parse(JSON.parse(row.cellsJson));
    for (const cell of Object.values(raw)) {
      if (cell.numericRequirements !== undefined)
        cell.numericRequirements = cell.numericRequirements.map(
          requirement => ({
            ...requirement,
            sourceUrl: validateStandardsSourceUrl(requirement.sourceUrl),
          })
        );
    }
    return { config, cells: raw };
  } catch {
    throw new TRPCError({
      code: "INTERNAL_SERVER_ERROR",
      message:
        "Matriz guardada inválida; contacte Admin / Invalid saved matrix; contact Admin.",
    });
  }
}
async function certification(
  db: Pick<Awaited<ReturnType<typeof database>>, "select">,
  projectId: number
) {
  const entries = await db
    .select({
      id: leedCertifications.id,
      name: leedCertifications.name,
      leedSystem: leedCertifications.leedSystem,
      status: leedCertifications.status,
    })
    .from(leedCertifications)
    .where(eq(leedCertifications.projectId, projectId))
    .orderBy(leedCertifications.id);
  return (
    entries.find(entry => entry.status === "active") ||
    [...entries].reverse().find(entry => entry.status !== "archived") ||
    null
  );
}

type ElementDocumentsResult = {
  canReadDocuments: boolean;
  certification: Awaited<ReturnType<typeof certification>>;
  // A bounded candidate scan can miss later records; never imply a full inventory.
  truncated: boolean;
  materials: (Pick<
    LeedMaterial,
    | "id"
    | "elementName"
    | "productName"
    | "manufacturer"
    | "recordStatus"
    | "technicalStatus"
    | "requirementsSnapshot"
  > & { creditIds: number[] })[];
  documents: {
    id: number;
    materialId: number;
    filename: string;
    documentType: LeedMaterialDocument["documentType"];
    url: string;
  }[];
  credits: {
    id: number;
    name: string;
    category: string;
    requirements: string | null;
    selectedForTarget: boolean;
  }[];
};

function elementNameKey(value: string) {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim()
    .replace(/\s+/g, " ");
}

function linkedCreditIds(value: string): number[] {
  try {
    const parsed: unknown = JSON.parse(value);
    if (!Array.isArray(parsed)) return [];
    return Array.from(
      new Set(
        parsed.filter(
          (item): item is number =>
            typeof item === "number" &&
            Number.isInteger(item) &&
            item > 0 &&
            item <= 2147483647
        )
      )
    ).slice(0, 50);
  } catch {
    return [];
  }
}

export function createProjectStandardsRouter(access: StandardsAccess) {
  async function authorisedProject(
    user: Parameters<StandardsAccess["assertProjectAccess"]>[0],
    projectId: number
  ) {
    await access.assertProjectAccess(user, projectId);
    const db = await database();
    const [project] = await db
      .select({ id: projects.id, code: projects.code })
      .from(projects)
      .where(eq(projects.id, projectId));
    if (!project) throw new TRPCError({ code: "NOT_FOUND" });
    return { db, project };
  }
  const input = z.strictObject({
    projectId: id,
    expectedRevision: z.number().int().nonnegative(),
  });
  async function saveChange(
    projectId: number,
    expectedRevision: number,
    actorId: number,
    change: (
      current: ReturnType<typeof storedMatrix>,
      tx: Pick<Awaited<ReturnType<typeof database>>, "select">,
      projectCode: string
    ) => Promise<{
      current: ReturnType<typeof storedMatrix>;
      before: unknown;
      after: unknown;
    }>,
    action: string
  ) {
    const db = await database();
    return db.transaction(async tx => {
      const locked = await tx
        .select({ id: projects.id, code: projects.code })
        .from(projects)
        .where(eq(projects.id, projectId))
        .for("update");
      if (!locked.length) throw new TRPCError({ code: "NOT_FOUND" });
      const [previous] = await tx
        .select()
        .from(projectStandardsMatrices)
        .where(eq(projectStandardsMatrices.projectId, projectId))
        .for("update");
      if ((previous?.revision ?? 0) !== expectedRevision)
        throw new TRPCError({
          code: "CONFLICT",
          message:
            "A matriz foi alterada. Atualize antes de guardar / Matrix changed. Refresh before saving.",
        });
      const result = await change(
        storedMatrix(previous, locked[0].code),
        tx,
        locked[0].code
      );
      const values = {
        configJson: JSON.stringify({
          ...result.current.config,
          ...(previous &&
          Object.prototype.hasOwnProperty.call(
            JSON.parse(previous.configJson),
            WORKSHOP_KEY
          )
            ? { [WORKSHOP_KEY]: JSON.parse(previous.configJson)[WORKSHOP_KEY] }
            : {}),
        }),
        cellsJson: JSON.stringify(result.current.cells),
        revision: expectedRevision + 1,
        updatedBy: actorId,
        updatedAt: Date.now(),
      };
      if (Buffer.byteLength(values.configJson) > 2 * 1024 * 1024)
        throw new TRPCError({
          code: "PAYLOAD_TOO_LARGE",
          message: "As definições excedem 2 MB / Settings exceed 2 MB.",
        });
      if (Buffer.byteLength(values.cellsJson) > 2 * 1024 * 1024)
        throw new TRPCError({
          code: "PAYLOAD_TOO_LARGE",
          message:
            "A matriz excede 2 MB. Reduza os textos / Matrix exceeds 2 MB. Shorten the texts.",
        });
      if (previous)
        await tx
          .update(projectStandardsMatrices)
          .set(values)
          .where(eq(projectStandardsMatrices.projectId, projectId));
      else
        await tx
          .insert(projectStandardsMatrices)
          .values({ projectId, ...values });
      await tx.insert(auditLog).values({
        userId: actorId,
        action,
        entity: "project_standards_matrix",
        entityId: projectId,
        oldValue: JSON.stringify(result.before),
        newValue: JSON.stringify(result.after),
      });
      return { revision: values.revision };
    });
  }
  return router({
    workshop: createWorkshopRouter(access),
    workspace: read
      .input(z.strictObject({ projectId: id }))
      .query(async ({ ctx, input }): Promise<MatrixWorkspace> => {
        const { db, project } = await authorisedProject(
          ctx.user,
          input.projectId
        );
        const [row] = await db
          .select()
          .from(projectStandardsMatrices)
          .where(eq(projectStandardsMatrices.projectId, input.projectId));
        return {
          ...storedMatrix(row, project.code),
          revision: row?.revision ?? 0,
          canConfigure: ctx.user.role === "admin",
          canWrite: writeRoles.has(ctx.user.role),
          leed: await certification(db, input.projectId),
          isoOptions: STANDARD_CATALOG.map(({ id, code, edition }) => ({
            id,
            code,
            edition,
          })),
          updatedAt: row?.updatedAt ?? null,
        };
      }),
    elementDocuments: read
      .input(
        z.strictObject({
          projectId: id,
          rowId: z.string().regex(/^[a-z0-9][a-z0-9_-]{0,79}$/),
        })
      )
      .query(async ({ ctx, input }): Promise<ElementDocumentsResult> => {
        // The injected grant also checks the documentacao module, as in workspace.
        const { db, project } = await authorisedProject(
          ctx.user,
          input.projectId
        );
        const [saved] = await db
          .select()
          .from(projectStandardsMatrices)
          .where(eq(projectStandardsMatrices.projectId, input.projectId));
        const current = storedMatrix(saved, project.code);
        const row = current.config.rows.find(item => item.id === input.rowId);
        if (!row) throw new TRPCError({ code: "NOT_FOUND" });
        const result: ElementDocumentsResult = {
          // Exactly the existing LEED roles; reading guides does not grant dossiers.
          canReadDocuments: documentReadRoles.has(ctx.user.role),
          certification: null,
          truncated: false,
          materials: [],
          documents: [],
          credits: [],
        };
        if (!result.canReadDocuments || !current.config.includeLeed)
          return result;
        result.certification = await certification(db, input.projectId);
        if (!result.certification) return result;

        const template = LEED_MATERIAL_LIBRARY.find(
          item => item.id === row.templateId
        );
        const names = new Set(
          [row.label, template?.elementName, template?.elementNameEn]
            .filter((name): name is string => Boolean(name))
            .map(elementNameKey)
        );
        // No area/family/product heuristics: LED is not BMS, and concrete is not steel.
        // The schema stores no template id on materials, so compare exact pt/en names.
        const candidates = await db
          .select({
            id: leedMaterials.id,
            elementName: leedMaterials.elementName,
            productName: leedMaterials.productName,
            manufacturer: leedMaterials.manufacturer,
            recordStatus: leedMaterials.recordStatus,
            technicalStatus: leedMaterials.technicalStatus,
            requirementsSnapshot: leedMaterials.requirementsSnapshot,
            creditIdsJson: leedMaterials.creditIdsJson,
          })
          .from(leedMaterials)
          .where(
            and(
              eq(leedMaterials.certificationId, result.certification.id),
              eq(leedMaterials.buildingArea, row.area)
            )
          )
          .orderBy(leedMaterials.id)
          .limit(100);
        result.truncated = candidates.length === 100;
        const materials = candidates.filter(material =>
          names.has(elementNameKey(material.elementName))
        );
        if (!materials.length) return result;

        const materialIds = materials.map(material => material.id);
        // Batch metadata only, matching getLeedMaterialDocuments' newest-first order.
        // Never fetch bytes, analyses, corporate ISO evidence, or arbitrary file URLs.
        const documents = await db
          .select({
            id: leedMaterialDocuments.id,
            materialId: leedMaterialDocuments.materialId,
            filename: leedMaterialDocuments.filename,
            documentType: leedMaterialDocuments.documentType,
            fileKey: leedMaterialDocuments.fileKey,
          })
          .from(leedMaterialDocuments)
          .where(inArray(leedMaterialDocuments.materialId, materialIds))
          .orderBy(
            desc(leedMaterialDocuments.uploadedAt),
            desc(leedMaterialDocuments.id)
          )
          .limit(200);
        result.truncated ||= documents.length === 200;
        result.documents = await Promise.all(
          documents
            .filter(
              document =>
                document.fileKey.startsWith("leed/") &&
                isSafeStorageKey(document.fileKey)
            )
            .map(async ({ fileKey, ...document }) => ({
              ...document,
              // Same-origin private endpoint retains exact-key download authorization.
              url: (await storageGet(fileKey)).url,
            }))
        );

        const links = new Map(
          materials.map(material => [
            material.id,
            linkedCreditIds(material.creditIdsJson),
          ])
        );
        const creditIds = Array.from(
          new Set(Array.from(links.values()).flat())
        );
        if (creditIds.length) {
          const credits = await db
            .select({
              id: leedCredits.id,
              name: leedCredits.title,
              category: leedCredits.category,
              requirements: leedCredits.requirements,
              selectedForTarget: leedCredits.selectedForTarget,
            })
            .from(leedCredits)
            .where(
              and(
                eq(leedCredits.certificationId, result.certification.id),
                inArray(leedCredits.id, creditIds)
              )
            )
            .orderBy(leedCredits.id)
            .limit(50);
          result.credits = credits.map(credit => ({
            ...credit,
            requirements: credit.requirements?.slice(0, 5000) ?? null,
          }));
          result.truncated ||= credits.length === 50;
        }
        const scopedCreditIds = new Set(
          result.credits.map(credit => credit.id)
        );
        result.materials = materials.map(
          ({ creditIdsJson: _rawLinks, ...material }) => ({
            ...material,
            requirementsSnapshot:
              material.requirementsSnapshot?.slice(0, 5000) ?? null,
            creditIds: (links.get(material.id) || []).filter(creditId =>
              scopedCreditIds.has(creditId)
            ),
          })
        );
        return result;
      }),
    configure: configure
      .input(input.extend({ config: matrixConfigSchema }))
      .mutation(async ({ ctx, input }) => {
        await authorisedProject(ctx.user, input.projectId);
        return saveChange(
          input.projectId,
          input.expectedRevision,
          ctx.user.id,
          async (current, _tx, projectCode) => {
            const config = validateMatrixConfig(
              scopeMatrixClientConfig(input.config, projectCode)
            );
            // Preserve the catalogue hide decision on later reads/restarts.
            config.hiddenRowIds = Array.from(
              new Set([
                ...(config.hiddenRowIds || []),
                ...current.config.rows
                  .filter(
                    row => !input.config.rows.some(next => next.id === row.id)
                  )
                  .map(row => row.id),
              ])
            ).filter(id => !input.config.rows.some(row => row.id === id));
            config.rows = config.rows.filter(
              row => !config.hiddenRowIds?.includes(row.id)
            );
            return {
              current: {
                config,
                cells: reconcileMatrixCells(
                  current.config,
                  config,
                  current.cells
                ),
              },
              before: current.config,
              after: config,
            };
          },
          "project_standards_configured"
        );
      }),
    saveReference: configure
      .input(
        input.extend({
          rowId: z.string().regex(/^[a-z0-9][a-z0-9_-]{0,79}$/),
          columnId: z.string().regex(/^[a-z0-9][a-z0-9_-]{0,79}$/),
          certificationId: id.nullable(),
          certificationSystem: z.string().min(1).max(120).nullable(),
          language: z.enum(["pt", "en"]),
          content: projectReferenceContentSchema.nullable(),
        })
      )
      .mutation(async ({ ctx, input }) => {
        await authorisedProject(ctx.user, input.projectId);
        return saveChange(
          input.projectId,
          input.expectedRevision,
          ctx.user.id,
          async (current, tx) => {
            if (
              !current.config.rows.some(row => row.id === input.rowId) ||
              !(input.columnId === "leed"
                ? current.config.includeLeed
                : current.config.columns.some(
                    column => column.id === input.columnId
                  ))
            )
              throw new TRPCError({ code: "NOT_FOUND" });
            let columnKey = input.columnId;
            if (input.columnId === "leed") {
              const active = await certification(tx, input.projectId);
              if (!active)
                throw new TRPCError({
                  code: "PRECONDITION_FAILED",
                  message:
                    "Defina primeiro a certificação LEED / Set the LEED certification first.",
                });
              if (
                active.id !== input.certificationId ||
                active.leedSystem !== input.certificationSystem
              )
                throw new TRPCError({
                  code: "CONFLICT",
                  message:
                    "A certificação LEED mudou / LEED certification changed.",
                });
              columnKey = matrixLeedColumnKey(active.id, active.leedSystem);
            }
            const content =
              input.content === null
                ? null
                : validateProjectReferenceSources(
                    input.content,
                    validateStandardsSourceUrl
                  );
            return applyProjectReferenceChange(
              current,
              matrixCellKey(input.rowId, columnKey),
              input.language,
              content
            );
          },
          "project_standards_reference_updated"
        );
      }),
    saveCell: write
      .input(
        input.extend({
          rowId: z.string().max(80),
          columnId: z.string().max(80),
          certificationId: id.nullable(),
          certificationSystem: z.string().max(120).nullable(),
          cell: matrixCellSchema,
        })
      )
      .mutation(async ({ ctx, input }) => {
        await authorisedProject(ctx.user, input.projectId);
        return saveChange(
          input.projectId,
          input.expectedRevision,
          ctx.user.id,
          async (current, tx) => {
            if (
              !current.config.rows.some(row => row.id === input.rowId) ||
              !(input.columnId === "leed"
                ? current.config.includeLeed
                : current.config.columns.some(
                    column => column.id === input.columnId
                  ))
            )
              throw new TRPCError({ code: "NOT_FOUND" });
            // Scope is already corrected using the locked DB project's code.
            // In particular legacy Orange cells cannot be saved outside SIN04.
            const cell = validateMatrixCell(input.cell);
            const currentLeed =
              input.columnId === "leed"
                ? await certification(tx, input.projectId)
                : null;
            if (
              input.columnId === "leed" &&
              (currentLeed?.leedSystem ?? null) !== input.certificationSystem
            )
              throw new TRPCError({
                code: "CONFLICT",
                message: "A versão LEED mudou / LEED version changed.",
              });
            // LEED decisions are scoped to the exact currently selected certification/version.
            if (
              input.columnId === "leed" &&
              (await certification(tx, input.projectId))?.id !==
                input.certificationId
            )
              throw new TRPCError({
                code: "CONFLICT",
                message:
                  "A certificação LEED mudou / LEED certification changed.",
              });
            if (input.columnId === "leed" && input.certificationId === null)
              throw new TRPCError({
                code: "PRECONDITION_FAILED",
                message:
                  "Configure primeiro a certificação na área LEED / Configure the LEED certification first.",
              });
            const columnKey =
              input.columnId === "leed"
                ? matrixLeedColumnKey(
                    input.certificationId,
                    input.certificationSystem
                  )
                : input.columnId;
            const cellKey = matrixCellKey(input.rowId, columnKey);
            const before = current.cells[cellKey] || emptyMatrixCell();
            const after: MatrixCell = {
              ...cell,
              // Legacy/text-only editors may omit the optional structured field.
              ...(cell.numericRequirements === undefined &&
              before.numericRequirements !== undefined
                ? { numericRequirements: before.numericRequirements }
                : {}),
              updatedBy: ctx.user.id,
              updatedAt: Date.now(),
            };
            return {
              current: {
                ...current,
                cells: { ...current.cells, [cellKey]: after },
              },
              before: { cellKey, cell: before },
              after: { cellKey, cell: after },
            };
          },
          "project_standards_cell_updated"
        );
      }),
  });
}

/** Preserve hidden evidence, but a changed row/column definition needs a new review. */
export function reconcileMatrixCells(
  previous: MatrixConfig,
  next: MatrixConfig,
  cells: Record<string, MatrixCell>
) {
  const changedRows = previous.rows
    .filter(row => {
      const other = next.rows.find(item => item.id === row.id);
      return (
        other &&
        (row.label !== other.label ||
          row.area !== other.area ||
          row.templateId !== other.templateId)
      );
    })
    .map(row => row.id);
  const changedColumns = previous.columns
    .filter(column => {
      const other = next.columns.find(item => item.id === column.id);
      return (
        other &&
        (column.label !== other.label ||
          column.kind !== other.kind ||
          column.standardId !== other.standardId)
      );
    })
    .map(column => column.id);
  return Object.fromEntries(
    Object.entries(cells).map(([key, cell]) => {
      const changed =
        changedRows.some(id => key.startsWith(`${id}:`)) ||
        changedColumns.some(id => key.endsWith(`:${id}`)) ||
        JSON.stringify(previous.referenceDefinitions?.[key]) !==
          JSON.stringify(next.referenceDefinitions?.[key]);
      return [key, changed ? matrixDefinitionReviewInvalidation(cell) : cell];
    })
  );
}
