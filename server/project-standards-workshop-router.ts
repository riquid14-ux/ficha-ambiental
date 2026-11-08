import { randomUUID } from "node:crypto";
import { TRPCError } from "@trpc/server";
import { z } from "zod";
import { protectedProcedure, router } from "./_core/trpc";
import type { StandardsAccess } from "./standards-router";
import {
  WORKSHOP_SEED,
  WORKSHOP_REFERENCES,
  WORKSHOP_COLUMNS,
  WORKSHOP_SOURCE,
  workshopRowsSchema,
  workshopRowSchema,
  workshopOrigin,
  workshopChanges,
  summarizeWorkshop,
} from "../shared/project-standards-workshop";
import {
  loadWorkshop,
  changeWorkshop,
  workshopHistory,
  rowAudit,
} from "./project-standards-workshop-data";
import {
  importWorkshopFile,
  exportWorkshopCsv,
  exportWorkshopExcel,
} from "./project-standards-workshop-files";
const id = z.number().int().positive().max(2147483647);
const scope = z.strictObject({ projectId: id });
const edit = scope.extend({ expectedRevision: z.number().int().nonnegative() });
const readRoles = new Set(["admin", "dono_obra", "pm", "raa"]);
const read = protectedProcedure.use(({ ctx, next }) => {
  if (!readRoles.has(ctx.user.role))
    throw new TRPCError({
      code: "FORBIDDEN",
      message: "Sem acesso à matriz / Matrix access forbidden",
    });
  return next({ ctx });
});
const admin = read.use(({ ctx, next }) => {
  if (ctx.user.role !== "admin")
    throw new TRPCError({
      code: "FORBIDDEN",
      message: "Só Admin pode editar / Only Admin may edit",
    });
  return next({ ctx });
});
export function createWorkshopRouter(access: StandardsAccess) {
  return router({
    workspace: read.input(scope).query(async ({ ctx, input }) => {
      await access.assertProjectAccess(ctx.user, input.projectId);
      return {
        ...(await loadWorkshop(input.projectId)),
        canWrite: ctx.user.role === "admin",
      };
    }),
    references: read.input(scope).query(async ({ ctx, input }) => {
      await access.assertProjectAccess(ctx.user, input.projectId);
      return WORKSHOP_REFERENCES;
    }),
    history: read.input(scope).query(async ({ ctx, input }) => {
      await access.assertProjectAccess(ctx.user, input.projectId);
      return workshopHistory(input.projectId);
    }),
    stage: admin
      .input(
        edit.extend({
          source: z.enum(["seed", "json", "csv", "xlsx"]),
          filename: z.string().min(1).max(255).optional(),
          rows: workshopRowsSchema.optional(),
          content: z
            .string()
            .max(3 * 1024 * 1024)
            .optional(),
          replaceDraftConfirmed: z.boolean().default(false),
        })
      )
      .mutation(async ({ ctx, input }) => {
        await access.assertProjectAccess(ctx.user, input.projectId);
        let rows;
        try {
          if (input.source === "seed") rows = structuredClone(WORKSHOP_SEED);
          else if (input.source === "json")
            rows =
              input.rows ||
              workshopRowsSchema.parse(JSON.parse(input.content || ""));
          else
            rows = await importWorkshopFile(input.source, input.content || "");
        } catch (error) {
          throw new TRPCError({
            code: "BAD_REQUEST",
            message:
              error instanceof Error
                ? error.message
                : "Importação inválida / Invalid import",
          });
        }
        const draftId = randomUUID();
        return changeWorkshop(
          input.projectId,
          input.expectedRevision,
          ctx.user.id,
          (data, projectCode) => {
            if (data.draft && !input.replaceDraftConfirmed)
              throw new TRPCError({
                code: "PRECONDITION_FAILED",
                message:
                  "Confirme a substituição do rascunho existente / Confirm replacement of existing draft",
              });
            const draft = {
              id: draftId,
              rows,
              origin: workshopOrigin(
                projectCode,
                input.source === "seed"
                  ? WORKSHOP_SOURCE
                  : input.filename || `Workshop ${input.source}`
              ),
              createdBy: ctx.user.id,
              createdAt: Date.now(),
            };
            return {
              data: { ...data, draft },
              events: [
                {
                  action: "workshop_import_staged",
                  before: { draftId: data.draft?.id ?? null },
                  after: {
                    draftId,
                    source: draft.origin.source,
                    count: rows.length,
                    status: "PROPOSTA",
                    humanReviewRequired: true,
                  },
                },
              ],
            };
          }
        );
      }),
    confirm: admin
      .input(
        edit.extend({
          draftId: z.string().uuid(),
          confirmed: z.literal(true),
          overwriteConfirmed: z.boolean().default(false),
        })
      )
      .mutation(async ({ ctx, input }) => {
        await access.assertProjectAccess(ctx.user, input.projectId);
        return changeWorkshop(
          input.projectId,
          input.expectedRevision,
          ctx.user.id,
          data => {
            if (!data.draft || data.draft.id !== input.draftId)
              throw new TRPCError({
                code: "CONFLICT",
                message: "O rascunho mudou / Draft changed",
              });
            if (data.rows.length && !input.overwriteConfirmed)
              throw new TRPCError({
                code: "PRECONDITION_FAILED",
                message:
                  "Confirme explicitamente a substituição do workshop / Explicitly confirm workshop overwrite",
              });
            const next = data.draft.rows;
            const changes = workshopChanges(data.rows, next);
            const old = new Map(data.rows.map(row => [row.id, row]));
            const current = new Map(next.map(row => [row.id, row]));
            const ids = [
              ...changes.added,
              ...changes.removed,
              ...changes.changed,
            ];
            return {
              data: {
                ...data,
                rows: next,
                origin: data.draft.origin,
                draft: null,
              },
              events: [
                {
                  action: "workshop_import_confirmed",
                  before: {
                    count: data.rows.length,
                    origin: data.origin,
                    revision: input.expectedRevision,
                  },
                  after: {
                    draftId: input.draftId,
                    count: next.length,
                    changes,
                    origin: data.draft.origin,
                    confirmedBy: ctx.user.id,
                    revision: input.expectedRevision + 1,
                  },
                },
                ...ids.map(id =>
                  rowAudit(
                    old.get(id) || null,
                    current.get(id) || null,
                    input.expectedRevision
                  )
                ),
              ],
            };
          }
        );
      }),
    discard: admin
      .input(edit.extend({ draftId: z.string().uuid() }))
      .mutation(async ({ ctx, input }) => {
        await access.assertProjectAccess(ctx.user, input.projectId);
        return changeWorkshop(
          input.projectId,
          input.expectedRevision,
          ctx.user.id,
          data => {
            if (data.draft?.id !== input.draftId)
              throw new TRPCError({ code: "CONFLICT" });
            return {
              data: { ...data, draft: null },
              events: [
                {
                  action: "workshop_draft_discarded",
                  before: { draftId: input.draftId },
                  after: null,
                },
              ],
            };
          }
        );
      }),
    saveRow: admin
      .input(edit.extend({ row: workshopRowSchema }))
      .mutation(async ({ ctx, input }) => {
        await access.assertProjectAccess(ctx.user, input.projectId);
        return changeWorkshop(
          input.projectId,
          input.expectedRevision,
          ctx.user.id,
          data => {
            const before = data.rows.find(row => row.id === input.row.id);
            if (!before)
              throw new TRPCError({
                code: "PRECONDITION_FAILED",
                message:
                  "Confirme primeiro o seed/import / Confirm seed/import first",
              });
            return {
              data: {
                ...data,
                rows: data.rows.map(row =>
                  row.id === input.row.id ? input.row : row
                ),
              },
              events: [rowAudit(before, input.row, input.expectedRevision)],
            };
          }
        );
      }),
    export: read
      .input(
        scope.extend({
          format: z.enum(["csv", "xlsx"]),
          draftId: z.string().uuid().optional(),
        })
      )
      .mutation(async ({ ctx, input }) => {
        await access.assertProjectAccess(ctx.user, input.projectId);
        const data = await loadWorkshop(input.projectId);
        if (input.draftId && data.draft?.id !== input.draftId)
          throw new TRPCError({ code: "CONFLICT" });
        const rows = input.draftId ? data.draft!.rows : data.rows;
        const bytes =
          input.format === "xlsx"
            ? await exportWorkshopExcel(rows)
            : Buffer.from(exportWorkshopCsv(rows), "utf8");
        return {
          filename: `NorthStart-${data.projectCode}-workshop.${input.format}`,
          base64: bytes.toString("base64"),
          mime:
            input.format === "xlsx"
              ? "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
              : "text/csv;charset=utf-8",
          columns: WORKSHOP_COLUMNS,
          summary: summarizeWorkshop(rows),
        };
      }),
  });
}
