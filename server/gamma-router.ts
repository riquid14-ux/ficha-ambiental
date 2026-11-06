import { TRPCError } from "@trpc/server";
import { and, asc, eq } from "drizzle-orm";
import { randomUUID } from "node:crypto";
import { z } from "zod";
import { gammaEditions, auditLog, type GammaEdition } from "../drizzle/schema";
import type { GammaEditionMetadata } from "../shared/gamma-state";
import type { GammaWorkbook } from "../shared/gamma-workbook";
import { deriveGammaWorkbook } from "../shared/gamma-workbook";
import {
  gammaIdentifierSchema,
  gammaValuesSchema,
} from "../shared/gamma-state";
import { protectedProcedure, router } from "./_core/trpc";
import gammaWorkbookSource from "./gamma-workbook-source.json";
import { getDb } from "./db";
import {
  gammaSourceDocument,
  parseGammaDocument,
  gammaDocumentWorkbook,
  gammaPublicWorkbook,
  validateGammaDocument,
  validateGammaRecordPatch,
  gammaSectionRequiresAdmin,
  gammaSectionReadOnly,
  syncGammaProgrammeRules,
  validateGammaProgramme,
  validateGammaOperationalRecord,
  type GammaSourceAdapter,
} from "./gamma-data";

const id = z.number().int().positive().max(2147483647);
const revision = z.number().int().nonnegative().max(2147483646);
const read = protectedProcedure.use(({ ctx, next }) => {
  if (!["admin", "dono_obra"].includes(ctx.user.role)) {
    throw new TRPCError({
      code: "FORBIDDEN",
      message: "GAMMA está reservado à gestão corporativa.",
    });
  }
  return next({ ctx });
});
const configure = read.use(({ ctx, next }) => {
  if (ctx.user.role !== "admin")
    throw new TRPCError({
      code: "FORBIDDEN",
      message: "A configuração do programa requer administrador.",
    });
  return next({ ctx });
});
async function database() {
  const db = await getDb();
  if (!db)
    throw new TRPCError({
      code: "SERVICE_UNAVAILABLE",
      message: "Base de dados indisponível.",
    });
  return db;
}
export function gammaEditionMetadata(
  row: GammaEdition | undefined,
  role: string,
  name = "GAMMA 2.0 — Work in Progress"
): GammaEditionMetadata {
  return {
    id: row?.id ?? 1,
    name: row?.name ?? name,
    revision: row?.revision ?? 0,
    updatedAt: row?.updatedAt ?? null,
    updatedBy: row?.updatedBy ?? null,
    appliedAt: row?.appliedAt ?? null,
    persisted: !!row,
    canEdit: ["admin", "dono_obra"].includes(role),
    canConfigure: role === "admin",
  };
}
// The real source adapter is supplied by the source module; no source data is imported into shared/client files.
const defaultSource: GammaSourceAdapter = {
  load: () => gammaWorkbookSource as unknown as GammaWorkbook,
  derive: deriveGammaWorkbook,
};
export function createGammaRouter(
  sourceAdapter: GammaSourceAdapter = defaultSource
) {
  let sourcePromise: Promise<GammaWorkbook> | undefined;
  const loadSource = () =>
    (sourcePromise ??= Promise.resolve(sourceAdapter.load()));
  async function initial() {
    const source = await loadSource();
    return { source, document: gammaSourceDocument(source) };
  }
  async function change(
    input: {
      editionId: number;
      expectedRevision: number;
      sectionId: string;
      recordId?: string;
    },
    actor: { id: number; role: string },
    archive: boolean,
    values?: z.infer<typeof gammaValuesSchema>
  ) {
    const { source, document: fallback } = await initial();
    const section = source.sections.find(item => item.id === input.sectionId);
    if (!section)
      throw new TRPCError({
        code: "BAD_REQUEST",
        message: "Secção desconhecida.",
      });
    if (gammaSectionReadOnly(section))
      throw new TRPCError({
        code: "FORBIDDEN",
        message: "Secção fonte apenas de consulta.",
      });
    if (gammaSectionRequiresAdmin(section) && actor.role !== "admin")
      throw new TRPCError({
        code: "FORBIDDEN",
        message: "A configuração do programa requer administrador.",
      });
    const db = await database();
    return db.transaction(async tx => {
      if (input.editionId === 1) {
        // Unique PK insert-ignore serialises a simultaneous first write without overwriting any existing document.
        await tx
          .insert(gammaEditions)
          .ignore()
          .values({
            id: 1,
            name: source.title,
            documentJson: JSON.stringify(fallback),
            revision: 0,
            updatedAt: Date.now(),
            updatedBy: actor.id,
            appliedAt: null,
          });
      }
      const [row] = await tx
        .select()
        .from(gammaEditions)
        .where(eq(gammaEditions.id, input.editionId))
        .for("update");
      if (!row)
        throw new TRPCError({
          code: "NOT_FOUND",
          message: "Edição inexistente.",
        });
      if (row.revision !== input.expectedRevision)
        throw new TRPCError({
          code: "CONFLICT",
          message: "A edição foi alterada. Atualize antes de guardar.",
        });
      const document = parseGammaDocument(row.documentJson, source);
      const rows = document.sections[input.sectionId];
      let record = input.recordId
        ? rows.find(item => item.id === input.recordId)
        : undefined;
      if (input.recordId && !record)
        throw new TRPCError({
          code: "NOT_FOUND",
          message: "Registo inexistente.",
        });
      if (archive) {
        if (!record) throw new TRPCError({ code: "NOT_FOUND" });
        if (record.archivedAt != null)
          return {
            edition: gammaEditionMetadata(row, actor.role),
            recordId: record.id,
          };
        record.archivedAt = Date.now();
      } else {
        if (record?.archivedAt != null)
          throw new TRPCError({
            code: "BAD_REQUEST",
            message: "Registo arquivado.",
          });
        const patch = validateGammaRecordPatch(section, values!, record);
        if (!record) {
          record = { id: `record-${randomUUID()}`, values: {} };
          rows.push(record);
        }
        record.values = { ...record.values, ...patch };
        validateGammaOperationalRecord(
          section,
          record.values,
          Object.keys(patch)
        );
      }
      validateGammaDocument(document, source);
      // Calling the same pure derivation here and in queries also validates programme configuration.
      const synced = syncGammaProgrammeRules(
        gammaDocumentWorkbook(source, document)
      );
      validateGammaProgramme(
        sourceAdapter.derive ? sourceAdapter.derive(synced) : synced
      );
      const next = {
        ...row,
        documentJson: JSON.stringify(document),
        revision: row.revision + 1,
        updatedAt: Date.now(),
        updatedBy: actor.id,
      };
      await tx
        .update(gammaEditions)
        .set({
          documentJson: next.documentJson,
          revision: next.revision,
          updatedAt: next.updatedAt,
          updatedBy: next.updatedBy,
        })
        .where(
          and(
            eq(gammaEditions.id, row.id),
            eq(gammaEditions.revision, input.expectedRevision)
          )
        );
      await tx
        .insert(auditLog)
        .values({
          userId: actor.id,
          action: archive ? "gamma.record.archive" : "gamma.record.save",
          entity: "gamma_edition",
          entityId: row.id,
          oldValue: JSON.stringify({ revision: row.revision }),
          newValue: JSON.stringify({
            sectionId: input.sectionId,
            recordId: record.id,
            revision: next.revision,
          }),
          createdAt: new Date(next.updatedAt),
        });
      return {
        edition: gammaEditionMetadata(next, actor.role),
        recordId: record.id,
      };
    });
  }
  return router({
    listEditions: read.query(async ({ ctx }) => {
      const db = await database();
      const rows = await db
        .select({
          id: gammaEditions.id,
          name: gammaEditions.name,
          revision: gammaEditions.revision,
          updatedAt: gammaEditions.updatedAt,
          updatedBy: gammaEditions.updatedBy,
          appliedAt: gammaEditions.appliedAt,
        })
        .from(gammaEditions)
        .orderBy(asc(gammaEditions.id));
      const editions = rows.map(row =>
        gammaEditionMetadata(row as GammaEdition, ctx.user.role)
      );
      if (!editions.some(edition => edition.id === 1))
        editions.unshift(
          gammaEditionMetadata(
            undefined,
            ctx.user.role,
            (await loadSource()).title
          )
        );
      return editions;
    }),
    workspace: read
      .input(
        z.strictObject({ editionId: id.default(1) }).default({ editionId: 1 })
      )
      .query(async ({ ctx, input }) => {
        const { source, document: fallback } = await initial();
        const db = await database();
        const [row] = await db
          .select()
          .from(gammaEditions)
          .where(eq(gammaEditions.id, input.editionId));
        if (!row && input.editionId !== 1)
          throw new TRPCError({
            code: "NOT_FOUND",
            message: "Edição inexistente.",
          });
        const document = row
          ? parseGammaDocument(row.documentJson, source)
          : fallback;
        const workbook = syncGammaProgrammeRules(
          gammaDocumentWorkbook(source, document)
        );
        const derived = sourceAdapter.derive
          ? sourceAdapter.derive(workbook)
          : workbook;
        return {
          edition: gammaEditionMetadata(row, ctx.user.role, source.title),
          workbook: gammaPublicWorkbook(derived),
          derived: derived.calculation,
        };
      }),
    createEdition: configure
      .input(z.strictObject({ name: z.string().trim().min(1).max(160) }))
      .mutation(async ({ ctx, input }) => {
        const { source, document } = await initial();
        const db = await database();
        return db.transaction(async tx => {
          // Reserve id 1 for the actual user's imported WIP edition, atomically.
          await tx
            .insert(gammaEditions)
            .ignore()
            .values({
              id: 1,
              name: source.title,
              documentJson: JSON.stringify(document),
              revision: 0,
              updatedAt: Date.now(),
              updatedBy: ctx.user.id,
              appliedAt: null,
            });
          const next = {
            name: input.name,
            documentJson: JSON.stringify(document),
            revision: 0,
            updatedAt: Date.now(),
            updatedBy: ctx.user.id,
            appliedAt: null,
          };
          const ids = await tx
            .insert(gammaEditions)
            .values(next)
            .$returningId();
          const editionId = ids[0]?.id;
          if (!editionId)
            throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
          await tx
            .insert(auditLog)
            .values({
              userId: ctx.user.id,
              action: "gamma.edition.create",
              entity: "gamma_edition",
              entityId: editionId,
              newValue: JSON.stringify({ revision: 0 }),
              createdAt: new Date(next.updatedAt),
            });
          return gammaEditionMetadata(
            { id: editionId, ...next },
            ctx.user.role
          );
        });
      }),
    saveRecord: read
      .input(
        z.strictObject({
          editionId: id,
          sectionId: gammaIdentifierSchema,
          recordId: gammaIdentifierSchema.optional(),
          values: gammaValuesSchema,
          expectedRevision: revision,
        })
      )
      .mutation(({ ctx, input }) =>
        change(input, ctx.user, false, input.values)
      ),
    archiveRecord: read
      .input(
        z.strictObject({
          editionId: id,
          sectionId: gammaIdentifierSchema,
          recordId: gammaIdentifierSchema,
          expectedRevision: revision,
        })
      )
      .mutation(({ ctx, input }) => change(input, ctx.user, true)),
  });
}
