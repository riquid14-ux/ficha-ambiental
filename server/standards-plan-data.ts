import { TRPCError } from "@trpc/server";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { standardsPlans, standardsScopes } from "../drizzle/schema";
import { getDb, insertAuditLog } from "./db";
import { STANDARD_CATALOG, getStandard } from "../shared/standards-catalog";
import { STANDARD_PLAN_MODES } from "../shared/standards-types";
import {
  FIRST_STANDARD_START,
  LAST_STANDARD_START,
  validStandardStart,
} from "../shared/standards-roadmap";
import type {
  StandardPlan,
  StandardPlanInput,
} from "../shared/standards-types";

const CORPORATE_SCOPE = "corporate" as const;
const LAST_TARGET_DATE = Date.UTC(2100, 11, 31);
const invalidInput =
  "Meta de preparação ISO inválida / Invalid ISO preparation goal.";
const invalidSelection =
  "Uma norma não escolhida não pode ser obrigatória internamente / An unselected standard cannot be internally mandatory.";
const invalidStartOrder =
  "O início não pode ser posterior à data-alvo ou a 31 de dezembro do ano da meta / Start cannot be later than the target date or 31 December of the target year.";

const milestoneFields = [
  "preparationAt",
  "internalAuditAt",
  "externalAuditAt",
] as const;
const invalidMilestoneOrder =
  "Os marcos com data devem seguir a ordem das etapas e não ultrapassar a meta / Dated milestones must follow the stage order and not exceed the goal.";
const milestoneSchema = z
  .number({ error: invalidInput })
  .int({ error: invalidInput })
  .min(FIRST_STANDARD_START, { error: invalidInput })
  .max(LAST_STANDARD_START, { error: invalidInput })
  .refine(validStandardStart, { error: invalidInput })
  .nullable()
  .optional();

function invalidMilestones(input: StandardPlanInput): boolean {
  const end =
    input.mode === "date"
      ? input.targetAt
      : input.mode === "year" && input.targetYear != null
        ? Date.UTC(input.targetYear, 11, 31)
        : null;
  const dates = [
    input.plannedStartAt,
    ...milestoneFields.map(field => input[field]),
    end,
  ].filter((date): date is number => date != null);
  return dates.some((date, index) => index > 0 && date < dates[index - 1]);
}

function startAfterGoal(input: {
  mode: string;
  targetAt: number | null;
  targetYear: number | null;
  plannedStartAt?: number | null;
}): boolean {
  if (input.plannedStartAt == null) return false;
  const end =
    input.mode === "date"
      ? input.targetAt
      : input.mode === "year" && input.targetYear != null
        ? Date.UTC(input.targetYear, 11, 31)
        : null;
  return end != null && input.plannedStartAt > end;
}

/** The clock is evaluated for each request, never captured at server startup. */
export const standardPlanInputSchema = z
  .strictObject(
    {
      projectId: z.null({
        error:
          "A meta ISO é corporativa, sem projeto / The ISO goal is corporate, without a project.",
      }),
      standardId: z
        .string({ error: invalidInput })
        .min(1, { error: invalidInput })
        .max(80, { error: invalidInput })
        .refine(id => Boolean(getStandard(id)), {
          error: "Norma inválida / Invalid standard.",
        }),
      mode: z.enum(STANDARD_PLAN_MODES, { error: invalidInput }),
      targetYear: z
        .number({ error: invalidInput })
        .int({ error: invalidInput })
        .max(2100, { error: invalidInput })
        .nullable(),
      targetAt: z
        .number({ error: invalidInput })
        .int({ error: invalidInput })
        .nonnegative({ error: invalidInput })
        .max(LAST_TARGET_DATE, { error: invalidInput })
        .nullable(),
      responsible: z
        .string({ error: invalidInput })
        .trim()
        .max(255, { error: invalidInput })
        .nullable(),
      notes: z
        .string({ error: invalidInput })
        .trim()
        .max(2000, { error: invalidInput })
        .nullable(),
      // Optional for old API clients. Omission means preserve, not reset.
      selected: z.boolean({ error: invalidInput }).optional(),
      mandatory: z.boolean({ error: invalidInput }).optional(),
      plannedStartAt: z
        .number({ error: invalidInput })
        .int({ error: invalidInput })
        .min(FIRST_STANDARD_START, { error: invalidInput })
        .max(LAST_STANDARD_START, { error: invalidInput })
        .refine(validStandardStart, {
          error:
            "Indique um início à meia-noite UTC entre 2000 e 2100 / Enter a UTC-midnight start between 2000 and 2100.",
        })
        .nullable()
        .optional(),
      preparationAt: milestoneSchema,
      internalAuditAt: milestoneSchema,
      externalAuditAt: milestoneSchema,
    },
    { error: invalidInput }
  )
  .superRefine((input, ctx) => {
    const now = new Date(Date.now());
    const today = Date.UTC(
      now.getUTCFullYear(),
      now.getUTCMonth(),
      now.getUTCDate()
    );
    let message: string | null = null;
    if (input.mode === "year") {
      if (
        input.targetYear === null ||
        input.targetYear < now.getUTCFullYear() ||
        input.targetAt !== null
      )
        message =
          "Escolha um ano entre o ano UTC atual e 2100, sem data exata / Choose a year from the current UTC year through 2100, without an exact date.";
    } else if (input.mode === "date") {
      const date = input.targetAt === null ? null : new Date(input.targetAt);
      if (
        input.targetYear !== null ||
        !date ||
        !Number.isFinite(date.getTime()) ||
        date.getUTCHours() !== 0 ||
        date.getUTCMinutes() !== 0 ||
        date.getUTCSeconds() !== 0 ||
        date.getUTCMilliseconds() !== 0 ||
        input.targetAt! < today
      )
        message =
          "Escolha uma data à meia-noite UTC, de hoje até 31/12/2100, sem ano separado / Choose a UTC-midnight date from today through 2100-12-31, without a separate year.";
    } else if (input.targetYear !== null || input.targetAt !== null) {
      message =
        "Agora e sem agendamento não aceitam ano ou data / Now and unscheduled do not accept a target year or date.";
    }
    if (message) ctx.addIssue({ code: "custom", message });
    if (input.selected === false && input.mandatory === true)
      ctx.addIssue({ code: "custom", message: invalidSelection });
    if (startAfterGoal(input))
      ctx.addIssue({
        code: "custom",
        path: ["plannedStartAt"],
        message: invalidStartOrder,
      });
    if (invalidMilestones(input))
      ctx.addIssue({ code: "custom", message: invalidMilestoneOrder });
  });

type Actor = {
  id: number;
  role: string;
  name?: string | null;
  email?: string | null;
  fullName?: string | null;
};
async function database() {
  const db = await getDb();
  if (!db)
    throw new TRPCError({
      code: "SERVICE_UNAVAILABLE",
      message: "Base de dados indisponível / Database unavailable.",
    });
  return db;
}
function assertScope(rows: { scopeKey: string }[]) {
  if (!rows.some(row => row.scopeKey === CORPORATE_SCOPE))
    throw new TRPCError({
      code: "SERVICE_UNAVAILABLE",
      message:
        "Âmbito ISO corporativo indisponível / Corporate ISO scope unavailable.",
    });
}
function corporatePlan(row: typeof standardsPlans.$inferSelect): StandardPlan {
  // Explicit projection: no project data, extra columns or document contents.
  return {
    id: row.id,
    scopeKey: CORPORATE_SCOPE,
    standardId: row.standardId,
    mode: row.mode,
    targetYear: row.targetYear,
    targetAt: row.targetAt,
    responsible: row.responsible,
    notes: row.notes,
    startedAt: row.startedAt,
    updatedBy: row.updatedBy,
    updatedAt: row.updatedAt,
    // Old fixtures/rows may omit the new optional fields; real DB rows include defaults.
    ...(row.selected !== undefined ? { selected: row.selected } : {}),
    ...(row.mandatory !== undefined ? { mandatory: row.mandatory } : {}),
    ...(row.plannedStartAt !== undefined
      ? { plannedStartAt: row.plannedStartAt }
      : {}),
    ...(row.preparationAt !== undefined
      ? { preparationAt: row.preparationAt }
      : {}),
    ...(row.internalAuditAt !== undefined
      ? { internalAuditAt: row.internalAuditAt }
      : {}),
    ...(row.externalAuditAt !== undefined
      ? { externalAuditAt: row.externalAuditAt }
      : {}),
  };
}
function metadata(
  row: typeof standardsPlans.$inferSelect | undefined
): string | null {
  return row ? JSON.stringify(corporatePlan(row)) : null;
}

/** Read-only and router-authorized; absent goals remain absent, never fabricated. */
export async function loadStandardsPlans(): Promise<StandardPlan[]> {
  const db = await database();
  assertScope(
    await db
      .select({ scopeKey: standardsScopes.scopeKey })
      .from(standardsScopes)
      .where(eq(standardsScopes.scopeKey, CORPORATE_SCOPE))
      .limit(1)
  );
  const rows = await db
    .select()
    .from(standardsPlans)
    .where(eq(standardsPlans.scopeKey, CORPORATE_SCOPE))
    .limit(STANDARD_CATALOG.length);
  return rows
    .filter(
      row =>
        row.scopeKey === CORPORATE_SCOPE && Boolean(getStandard(row.standardId))
    )
    .map(corporatePlan);
}

/** Preparation metadata only: this helper never reads or changes assessments. */
export async function persistStandardsPlan(
  actor: Actor,
  input: StandardPlanInput
): Promise<StandardPlan> {
  if (actor.role !== "admin")
    throw new TRPCError({
      code: "FORBIDDEN",
      message:
        "Só administradores podem definir metas ISO / Only administrators may set ISO goals.",
    });
  const parsed = standardPlanInputSchema.safeParse(input);
  if (!parsed.success)
    throw new TRPCError({
      code: "BAD_REQUEST",
      message: parsed.error.issues[0]?.message || invalidInput,
    });
  const fields = parsed.data;
  const db = await database();
  return db.transaction(async tx => {
    // Same parent as corporate assessments: serializes first inserts and updates.
    assertScope(
      await tx
        .select({ scopeKey: standardsScopes.scopeKey })
        .from(standardsScopes)
        .where(eq(standardsScopes.scopeKey, CORPORATE_SCOPE))
        .for("update")
    );
    const key = and(
      eq(standardsPlans.scopeKey, CORPORATE_SCOPE),
      eq(standardsPlans.standardId, fields.standardId)
    );
    const [previous] = await tx
      .select()
      .from(standardsPlans)
      .where(key)
      .limit(1);
    const existing =
      previous?.scopeKey === CORPORATE_SCOPE &&
      previous.standardId === fields.standardId
        ? previous
        : undefined;
    const selected = fields.selected ?? existing?.selected ?? false;
    const mandatory = fields.mandatory ?? existing?.mandatory ?? false;
    const plannedStartAt =
      fields.plannedStartAt === undefined
        ? (existing?.plannedStartAt ?? null)
        : fields.plannedStartAt;
    const milestones = {
      preparationAt:
        fields.preparationAt === undefined
          ? (existing?.preparationAt ?? null)
          : fields.preparationAt,
      internalAuditAt:
        fields.internalAuditAt === undefined
          ? (existing?.internalAuditAt ?? null)
          : fields.internalAuditAt,
      externalAuditAt:
        fields.externalAuditAt === undefined
          ? (existing?.externalAuditAt ?? null)
          : fields.externalAuditAt,
    };
    // Revalidate merged state inside the lock: omitted fields must not create invalid state.
    if (!selected && mandatory)
      throw new TRPCError({ code: "BAD_REQUEST", message: invalidSelection });
    if (plannedStartAt != null && !validStandardStart(plannedStartAt))
      throw new TRPCError({ code: "BAD_REQUEST", message: invalidInput });
    if (startAfterGoal({ ...fields, plannedStartAt }))
      throw new TRPCError({ code: "BAD_REQUEST", message: invalidStartOrder });
    if (
      milestoneFields.some(
        field =>
          milestones[field] != null && !validStandardStart(milestones[field])
      )
    )
      throw new TRPCError({ code: "BAD_REQUEST", message: invalidInput });
    if (invalidMilestones({ ...fields, plannedStartAt, ...milestones }))
      throw new TRPCError({
        code: "BAD_REQUEST",
        message: invalidMilestoneOrder,
      });
    const now = Date.now();
    const next = {
      scopeKey: CORPORATE_SCOPE,
      standardId: fields.standardId,
      mode: fields.mode,
      targetYear: fields.targetYear,
      targetAt: fields.targetAt,
      responsible: fields.responsible,
      notes: fields.notes,
      selected,
      mandatory,
      plannedStartAt,
      ...milestones,
      startedAt:
        fields.mode === "now"
          ? previous?.scopeKey === CORPORATE_SCOPE &&
            previous.standardId === fields.standardId &&
            previous.mode === "now" &&
            previous.startedAt !== null &&
            Number.isSafeInteger(previous.startedAt) &&
            previous.startedAt >= 0 &&
            previous.startedAt <= now
            ? previous.startedAt
            : now
          : null,
      updatedBy: actor.id,
      updatedAt: new Date(now),
    };
    await tx
      .insert(standardsPlans)
      .values(next)
      .onDuplicateKeyUpdate({ set: next });
    const [saved] = await tx.select().from(standardsPlans).where(key).limit(1);
    if (
      !saved ||
      saved.scopeKey !== CORPORATE_SCOPE ||
      saved.standardId !== fields.standardId
    )
      throw new TRPCError({
        code: "INTERNAL_SERVER_ERROR",
        message:
          "Não foi possível confirmar a meta ISO / Could not confirm the ISO goal.",
      });
    // Existing audit pattern: audit failure throws and rolls back the goal write.
    await insertAuditLog(
      actor.id,
      actor.fullName || actor.name || actor.email || null,
      "standards_plan_saved",
      "standards_plans",
      saved.id,
      metadata(
        previous?.scopeKey === CORPORATE_SCOPE &&
          previous.standardId === fields.standardId
          ? previous
          : undefined
      ),
      metadata(saved)
    );
    return corporatePlan(saved);
  });
}
