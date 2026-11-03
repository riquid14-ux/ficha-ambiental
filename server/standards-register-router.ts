import { TRPCError } from "@trpc/server";
import { and, eq, inArray } from "drizzle-orm";
import { z } from "zod";
import { projects, standardsRegister } from "../drizzle/schema";
import { REGULATORY_DOSSIERS, getRegulatoryDossier } from "../shared/regulatory-catalog";
import { getStandard } from "../shared/standards-catalog";
import { REGISTER_KINDS, REGISTER_STATUSES } from "../shared/standards-register-types";
import type { RegisterInput, RegisterWorkspace, StandardsRegisterRecord } from "../shared/standards-register-types";
import { protectedProcedure, router } from "./_core/trpc";
import { getDb, insertAuditLog } from "./db";
import { validateStandardsSourceUrl } from "./standards-router";
import type { StandardsAccess } from "./standards-router";

const identifier = z.number().int().positive().max(2147483647);
const timestamp = z.number().int().nonnegative().max(Date.UTC(2100, 0, 1)).nullable();
const metadata = z.string().trim().max(2000).nullable();
const registerInput = z.strictObject({
  id: identifier.optional(),
  projectId: identifier,
  kind: z.enum(REGISTER_KINDS),
  title: z.string().trim().min(3).max(255),
  status: z.enum(REGISTER_STATUSES),
  jurisdiction: z.enum(["PT", "EU", "UK"]),
  authority: z.string().trim().max(255).nullable(),
  legalReference: z.string().trim().max(1000).nullable(),
  sourceUrl: z.string().trim().min(1).max(2048).nullable().default(null),
  dossierId: z.string().trim().min(1).max(120).nullable().default(null),
  linkedIsoIds: z.array(z.string().min(1).max(80)).max(100),
  responsible: z.string().trim().max(255).nullable(),
  dueAt: timestamp,
  nextReviewAt: timestamp,
  decision: metadata,
  notes: metadata,
  capacityMw: z.number().finite().nonnegative().max(1000000).nullable(),
  capacityKind: z.enum(["none", "requested", "confirmed"]),
});
const readRoles = new Set(["admin", "dono_obra", "pm", "raa"]);
const writeRoles = new Set(["admin", "dono_obra", "pm"]);
const readProcedure = protectedProcedure.use(({ ctx, next }) => {
  if (!readRoles.has(ctx.user.role))
    throw new TRPCError({ code: "FORBIDDEN", message: "Sem acesso às Normas / Standards access forbidden." });
  return next({ ctx });
});
const writeProcedure = readProcedure.use(({ ctx, next }) => {
  if (!writeRoles.has(ctx.user.role))
    throw new TRPCError({ code: "FORBIDDEN", message: "Perfil apenas de leitura / Read-only role." });
  return next({ ctx });
});
async function database() {
  const db = await getDb();
  if (!db) throw new TRPCError({ code: "SERVICE_UNAVAILABLE", message: "Base de dados indisponível / Database unavailable." });
  return db;
}
function validate(input: RegisterInput): RegisterInput {
  const invalid = (message: string): never => { throw new TRPCError({ code: "BAD_REQUEST", message }); };
  if (new Set(input.linkedIsoIds).size !== input.linkedIsoIds.length || input.linkedIsoIds.some(id => !getStandard(id)))
    invalid("Normas ligadas inválidas / Invalid linked ISO standards.");
  if (input.dossierId !== null) {
    const dossier = getRegulatoryDossier(input.dossierId);
    if (!dossier) invalid("Dossier inválido / Invalid regulatory dossier.");
    if (dossier!.jurisdiction !== input.jurisdiction)
      invalid("Jurisdição diferente da fonte / Jurisdiction differs from the source.");
  }
  // Reference validation is syntactic only. Never fetch or infer applicability,
  // confirmation, capacity, or ISO progress from a curated dossier (including UK).
  const sourceUrl = input.sourceUrl === null ? null : validateStandardsSourceUrl(input.sourceUrl);
  if (["confirmed", "not_applicable"].includes(input.status) && (input.decision?.length ?? 0) < 15)
    invalid("Decisão fundamentada com pelo menos 15 caracteres / A reasoned decision of at least 15 characters is required.");
  if (input.status === "confirmed" && !sourceUrl)
    invalid("Confirmação exige fonte HTTPS e revisão humana / Confirmation requires an HTTPS source and human review.");
  if (input.kind !== "grid" && (input.capacityMw !== null || input.capacityKind !== "none"))
    invalid("Capacidade apenas nos registos de rede / Capacity is allowed only for grid records.");
  if (input.capacityKind === "none" && input.capacityMw !== null)
    invalid("Sem tipo de capacidade, o valor deve ser nulo / Capacity without a capacity type must be null.");
  if (input.capacityKind !== "none" && input.capacityMw === null)
    invalid("Indique a capacidade efetiva, incluindo zero / Supply the actual capacity, including zero.");
  if (input.capacityKind === "confirmed" && input.status !== "confirmed")
    invalid("Capacidade confirmada exige estado confirmado, fonte e decisão / Confirmed capacity requires confirmed status, source and decision.");
  return { ...input, sourceUrl };
}
function auditMetadata(row: StandardsRegisterRecord | null): string | null {
  if (!row) return null;
  const { id, projectId, kind, title, status, jurisdiction, authority, legalReference,
    sourceUrl, dossierId, linkedIsoIdsJson, responsible, dueAt, nextReviewAt,
    decision, notes, capacityMw, capacityKind, createdBy, reviewedBy, reviewedAt, updatedAt } = row;
  return JSON.stringify({ id, projectId, kind, title, status, jurisdiction, authority, legalReference,
    sourceUrl, dossierId, linkedIsoIdsJson, responsible, dueAt, nextReviewAt,
    decision, notes, capacityMw, capacityKind, createdBy, reviewedBy, reviewedAt, updatedAt });
}

export function createStandardsRegisterRouter(access: StandardsAccess) {
  return router({
    workspace: readProcedure
      .input(z.strictObject({ projectId: identifier.optional() }))
      .query(async ({ ctx, input }): Promise<RegisterWorkspace> => {
        let ids: number[];
        if (input.projectId !== undefined) {
          await access.assertProjectAccess(ctx.user, input.projectId);
          ids = [input.projectId];
        } else {
          ids = [];
          const candidates = Array.from(new Set(await access.getAccessibleProjectIds(ctx.user)))
            .filter(id => Number.isInteger(id) && id > 0 && id <= 2147483647);
          // Recheck each project and its documentacao module grant, even for a
          // portfolio view. A stale discovery list must not grant data access.
          for (const id of candidates) {
            try {
              await access.assertProjectAccess(ctx.user, id);
              ids.push(id);
            } catch (error) {
              if (!(error instanceof TRPCError) || !["FORBIDDEN", "NOT_FOUND"].includes(error.code)) throw error;
            }
          }
        }
        const allowed = new Set(ids);
        const records = ids.length
          ? await (await database()).select().from(standardsRegister).where(inArray(standardsRegister.projectId, ids))
          : [];
        return {
          records: records.filter(row => allowed.has(row.projectId)),
          dossiers: REGULATORY_DOSSIERS,
          canWrite: input.projectId !== undefined && writeRoles.has(ctx.user.role),
        };
      }),
    save: writeProcedure.input(registerInput).mutation(async ({ ctx, input }): Promise<{ id: number }> => {
      await access.assertProjectAccess(ctx.user, input.projectId);
      const checked = validate(input);
      const db = await database();
      return db.transaction(async tx => {
        // Lock the parent project, including when no register row exists yet.
        const locked = await tx.select({ id: projects.id }).from(projects)
          .where(eq(projects.id, checked.projectId)).for("update");
        if (!locked.length)
          throw new TRPCError({ code: "NOT_FOUND", message: "Projeto não encontrado / Project not found." });
        const { id, linkedIsoIds, projectId, ...fields } = checked;
        const key = id === undefined ? undefined : and(eq(standardsRegister.id, id), eq(standardsRegister.projectId, projectId));
        const [previous] = key ? await tx.select().from(standardsRegister).where(key).limit(1).for("update") : [];
        if (id !== undefined && !previous)
          throw new TRPCError({ code: "NOT_FOUND", message: "Registo não encontrado neste projeto / Register record not found in this project." });
        const next = {
          ...fields,
          linkedIsoIdsJson: JSON.stringify(linkedIsoIds),
          reviewedBy: checked.status === "confirmed" ? ctx.user.id : null,
          reviewedAt: checked.status === "confirmed" ? Date.now() : null,
          updatedAt: new Date(),
        };
        let savedId = id;
        if (key) await tx.update(standardsRegister).set(next).where(key);
        else {
          const inserted = await tx.insert(standardsRegister)
            .values({ ...next, projectId, createdBy: ctx.user.id }).$returningId();
          savedId = inserted[0]?.id;
        }
        if (!savedId) throw new Error("Register write could not be confirmed");
        const [saved] = await tx.select().from(standardsRegister)
          .where(and(eq(standardsRegister.id, savedId), eq(standardsRegister.projectId, projectId))).limit(1);
        if (!saved) throw new Error("Register write could not be confirmed");
        // Await the existing audit helper before commit so an audit exception
        // rolls back the register write. No ISO tables are read or changed.
        await insertAuditLog(ctx.user.id, ctx.user.fullName || ctx.user.name || ctx.user.email || null,
          previous ? "standards_register_updated" : "standards_register_created", "standards_register", savedId,
          auditMetadata(previous || null), auditMetadata(saved));
        return { id: savedId };
      });
    }),
  });
}
