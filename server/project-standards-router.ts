import { TRPCError } from "@trpc/server";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import {
  auditLog,
  leedCertifications,
  projects,
  projectStandardsMatrices,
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
  type MatrixCell,
  type MatrixConfig,
  type MatrixWorkspace,
} from "../shared/project-standards-matrix";
import { protectedProcedure, router } from "./_core/trpc";
import { getDb } from "./db";
import type { StandardsAccess } from "./standards-router";
import { validateStandardsSourceUrl } from "./standards-router";

const id = z.number().int().positive().max(2147483647);
const readRoles = new Set(["admin", "dono_obra", "pm", "raa"]);
const writeRoles = new Set(["admin", "dono_obra", "pm"]);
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
  return config;
}
export function validateMatrixCell(cell: z.infer<typeof matrixCellSchema>) {
  const sourceUrl = cell.sourceUrl
    ? validateStandardsSourceUrl(cell.sourceUrl)
    : "";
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
    humanReviewed: cell.status === "verified" && cell.humanReviewed,
  };
}
export function storedMatrix(row?: { configJson: string; cellsJson: string }) {
  if (!row)
    return {
      config: defaultMatrixConfig(),
      cells: {} as Record<string, MatrixCell>,
    };
  try {
    const config = validateMatrixConfig(
      matrixConfigSchema.parse(JSON.parse(row.configJson))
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
      tx: Pick<Awaited<ReturnType<typeof database>>, "select">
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
        .select({ id: projects.id })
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
      const result = await change(storedMatrix(previous), tx);
      const values = {
        configJson: JSON.stringify(result.current.config),
        cellsJson: JSON.stringify(result.current.cells),
        revision: expectedRevision + 1,
        updatedBy: actorId,
        updatedAt: Date.now(),
      };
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
    workspace: read
      .input(z.strictObject({ projectId: id }))
      .query(async ({ ctx, input }): Promise<MatrixWorkspace> => {
        const { db } = await authorisedProject(ctx.user, input.projectId);
        const [row] = await db
          .select()
          .from(projectStandardsMatrices)
          .where(eq(projectStandardsMatrices.projectId, input.projectId));
        return {
          ...storedMatrix(row),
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
    configure: configure
      .input(input.extend({ config: matrixConfigSchema }))
      .mutation(async ({ ctx, input }) => {
        await authorisedProject(ctx.user, input.projectId);
        const config = validateMatrixConfig(input.config);
        return saveChange(
          input.projectId,
          input.expectedRevision,
          ctx.user.id,
          async current => ({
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
          }),
          "project_standards_configured"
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
        const cell = validateMatrixCell(input.cell);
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
        changedColumns.some(id => key.endsWith(`:${id}`));
      return [
        key,
        changed
          ? {
              ...cell,
              humanReviewed: false,
              status:
                cell.status === "verified"
                  ? ("under_review" as const)
                  : cell.status === "not_applicable"
                    ? ("to_define" as const)
                    : cell.status,
            }
          : cell,
      ];
    })
  );
}
