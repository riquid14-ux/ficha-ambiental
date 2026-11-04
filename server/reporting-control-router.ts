import { TRPCError } from "@trpc/server";
import { and, eq, or } from "drizzle-orm";
import { z } from "zod";
import {
  appSettings,
  calendarEvents,
  companies,
  projectCompanies,
  projectUsers,
  reportingRequirements,
  partnerCompanyProfiles,
  users,
} from "../drizzle/schema";
import {
  CONTROL_DEFAULTS_KEY,
  REPORTING_KINDS,
} from "../shared/reporting-control";
import { protectedProcedure, router } from "./_core/trpc";
import type { TrpcContext } from "./_core/context";
import {
  controlDatabase,
  loadControlWorkspace,
} from "./reporting-control-data";
import { insertAuditLog } from "./db";
const identifier = z.number().int().positive().max(2147483647);
const date = z
  .number()
  .int()
  .nonnegative()
  .max(Date.UTC(2100, 0, 1));
export const controlWorkspaceInput = z.object({
  projectId: identifier.nullable(),
  year: z.number().int().min(2000).max(2099),
  month: z.number().int().min(1).max(12),
  asOf: date.optional(),
  projectCursor: identifier.optional(),
});
export const controlRequirementInput = z
  .object({
    id: identifier.optional(),
    projectId: identifier,
    kind: z.enum(REPORTING_KINDS),
    companyId: identifier.nullable(),
    ownerId: identifier.nullable(),
    label: z.string().trim().min(1).max(255),
    active: z.boolean(),
    dueDay: z.number().int().min(1).max(31),
    graceDays: z.number().int().min(0).max(60),
    cadence: z.enum(["weekly", "monthly", "one_off"]),
    startAt: date,
    endAt: date.nullable(),
    expectedCount: z.number().int().min(1).max(100),
  })
  .superRefine((input, ctx) => {
    if (input.endAt !== null && input.endAt < input.startAt)
      ctx.addIssue({
        code: "custom",
        message: "Data final anterior à inicial / End precedes start.",
        path: ["endAt"],
      });
    if (input.cadence === "weekly" && input.dueDay > 7)
      ctx.addIssue({
        code: "custom",
        message: "Prazo semanal: dia ISO 1–7 / Weekly due day: ISO 1–7.",
        path: ["dueDay"],
      });
    if (
      ["weekly_gc", "weekly_kpi"].includes(input.kind) &&
      input.cadence !== "weekly"
    )
      ctx.addIssue({
        code: "custom",
        message: "GC/KPI são semanais / GC/KPI are weekly.",
        path: ["cadence"],
      });
    if (
      input.kind === "monthly_inspection" &&
      (input.cadence !== "monthly" || input.companyId !== null)
    )
      ctx.addIssue({
        code: "custom",
        message:
          "Fiscalização mensal é por projeto / Monthly inspection is per project.",
        path: ["companyId"],
      });
    if (
      ["weekly_gc", "weekly_kpi", "monthly_inspection"].includes(input.kind) &&
      input.expectedCount !== 1
    )
      ctx.addIssue({
        code: "custom",
        message:
          "Uma ficha/contribuição por período / One form/contribution per period.",
        path: ["expectedCount"],
      });
    if (
      input.kind === "custom" &&
      (input.cadence !== "one_off" || input.expectedCount !== 1)
    )
      ctx.addIssue({
        code: "custom",
        message:
          "Eventos manuais são pontuais; uma entrega / Manual events are one-off; one delivery.",
        path: ["cadence"],
      });
  });
export const controlEventInput = z
  .object({
    id: identifier.optional(),
    projectId: identifier,
    name: z.string().trim().min(1).max(255),
    description: z.string().trim().max(3000).default(""),
    dueAt: date,
    ownerId: identifier.nullable(),
    active: z.boolean().default(true),
    status: z.enum(["pending", "reported", "confirmed"]).default("pending"),
    deliveredAt: date.nullable().default(null),
  })
  .superRefine((input, ctx) => {
    if (input.status !== "pending" && input.deliveredAt === null)
      ctx.addIssue({
        code: "custom",
        message: "Indique a data real de entrega / Enter actual delivery date.",
        path: ["deliveredAt"],
      });
  });
const strictAdmin = protectedProcedure.use(({ ctx, next }) => {
  if (ctx.user.role !== "admin")
    throw new TRPCError({
      code: "FORBIDDEN",
      message: "Painel exclusivo de Admin / Admin-only control room.",
    });
  return next({ ctx });
});
export interface ReportingControlDependencies {
  assertProjectAccess: (
    user: NonNullable<TrpcContext["user"]>,
    projectId: number
  ) => Promise<unknown>;
}
export async function validateControlOwner(
  projectId: number,
  ownerId: number | null
) {
  if (ownerId === null) return null;
  const db = await controlDatabase();
  const [owner] = await db
    .select({
      id: users.id,
      name: users.name,
      fullName: users.fullName,
      role: users.role,
      projectId: projectUsers.projectId,
    })
    .from(users)
    .leftJoin(
      projectUsers,
      and(
        eq(projectUsers.userId, users.id),
        eq(projectUsers.projectId, projectId)
      )
    )
    .leftJoin(
      projectCompanies,
      and(
        eq(projectCompanies.companyId, users.companyId),
        eq(projectCompanies.projectId, projectId)
      )
    )
    .where(
      and(
        eq(users.id, ownerId),
        eq(users.accountStatus, "active"),
        or(
          eq(users.role, "admin"),
          eq(projectUsers.projectId, projectId),
          and(
            eq(projectCompanies.projectId, projectId),
            or(
              eq(users.role, "raa"),
              eq(users.role, "rap"),
              eq(users.role, "ee"),
              eq(users.role, "ee_partner"),
              eq(users.role, "dono_obra"),
              eq(users.role, "observador"),
              eq(users.role, "user")
            )
          )
        )
      )
    )
    .limit(1);
  if (!owner)
    throw new TRPCError({
      code: "BAD_REQUEST",
      message:
        "Responsável inativo ou não atribuído ao projeto / Owner inactive or not assigned to project.",
    });
  return owner.fullName || owner.name || `#${owner.id}`;
}
export function createReportingControlRouter({
  assertProjectAccess,
}: ReportingControlDependencies) {
  return router({
    workspace: strictAdmin
      .input(controlWorkspaceInput)
      .query(async ({ ctx, input }) => {
        if (input.projectId !== null)
          await assertProjectAccess(ctx.user, input.projectId);
        return loadControlWorkspace({
          ...input,
          asOf: Math.min(input.asOf ?? Date.now(), Date.now()),
        });
      }),
    saveDefaults: strictAdmin
      .input(
        z.object({
          weeklyGcDueDay: z.number().int().min(1).max(7),
          weeklyKpiDueDay: z.number().int().min(1).max(7),
          monthlyDueDay: z.number().int().min(1).max(31),
          graceDays: z.number().int().min(0).max(60),
        })
      )
      .mutation(async ({ ctx, input }) => {
        const db = await controlDatabase();
        const value = JSON.stringify(input);
        await db
          .insert(appSettings)
          .values({ key: CONTROL_DEFAULTS_KEY, value })
          .onDuplicateKeyUpdate({ set: { value } });
        await insertAuditLog(
          ctx.user.id,
          ctx.user.fullName || ctx.user.name,
          "reporting_defaults_updated",
          "app_settings",
          null,
          null,
          value
        );
        return { success: true as const };
      }),
    saveRequirement: strictAdmin
      .input(controlRequirementInput)
      .mutation(async ({ ctx, input }) => {
        await assertProjectAccess(ctx.user, input.projectId);
        const db = await controlDatabase();
        const ownerName = await validateControlOwner(
          input.projectId,
          input.ownerId
        );
        if (input.companyId !== null) {
          const [company] = await db
            .select({ id: companies.id, type: companies.companyType })
            .from(projectCompanies)
            .innerJoin(companies, eq(companies.id, projectCompanies.companyId))
            .where(
              and(
                eq(projectCompanies.projectId, input.projectId),
                eq(projectCompanies.companyId, input.companyId),
                eq(companies.active, 1)
              )
            )
            .limit(1);
          if (
            !company ||
            (input.kind === "weekly_gc" && company.type !== "ee") ||
            (input.kind === "weekly_kpi" &&
              !["ee", "ee_partner"].includes(company.type))
          )
            throw new TRPCError({
              code: "BAD_REQUEST",
              message:
                "Empresa inválida para este projeto/tipo / Invalid company for project/kind.",
            });
          if (input.kind === "weekly_kpi" && company.type === "ee_partner") {
            const [profile] = await db
              .select()
              .from(partnerCompanyProfiles)
              .where(
                and(
                  eq(partnerCompanyProfiles.companyId, company.id),
                  eq(partnerCompanyProfiles.active, true),
                  eq(partnerCompanyProfiles.allowKpi, true)
                )
              )
              .limit(1);
            if (!profile)
              throw new TRPCError({
                code: "BAD_REQUEST",
                message:
                  "EEP sem permissão KPI ativa / EEP without active KPI permission.",
              });
          }
        }
        const current = input.id
          ? (
              await db
                .select()
                .from(reportingRequirements)
                .where(eq(reportingRequirements.id, input.id))
                .limit(1)
            )[0]
          : null;
        if (input.id && !current) throw new TRPCError({ code: "NOT_FOUND" });
        if (current && current.kind !== input.kind)
          throw new TRPCError({
            code: "BAD_REQUEST",
            message:
              "Não é permitido alterar o tipo; crie outro prazo / Cannot change kind; create another deadline.",
          });
        if (current && current.projectId !== input.projectId)
          throw new TRPCError({
            code: "BAD_REQUEST",
            message:
              "Não é permitido mover prazos entre projetos / Cannot move deadlines between projects.",
          });
        const { id: optionalId, ...fields } = input;
        const id = await db.transaction(async tx => {
          let id = optionalId;
          if (id)
            await tx
              .update(reportingRequirements)
              .set({ ...fields, updatedBy: ctx.user.id })
              .where(
                and(
                  eq(reportingRequirements.id, id),
                  eq(reportingRequirements.projectId, input.projectId)
                )
              );
          else {
            const [result] = await tx
              .insert(reportingRequirements)
              .values({
                ...fields,
                createdBy: ctx.user.id,
                updatedBy: ctx.user.id,
              });
            id = result.insertId;
          }
          // Only one-off custom obligations are linked to a real calendar event, atomically.
          if (input.kind === "custom") {
            const [existing] = await tx
              .select()
              .from(calendarEvents)
              .where(
                and(
                  eq(calendarEvents.sourceType, "reporting_control"),
                  eq(calendarEvents.sourceId, id!)
                )
              )
              .limit(1);
            const event = {
              projectId: input.projectId,
              name: input.label,
              firstDate: input.startAt,
              nextDate: input.startAt,
              periodicity: "Pontual",
              ownerId: input.ownerId,
              ownerName,
              active: input.active ? 1 : 0,
              sourceType: "reporting_control",
              sourceId: id!,
              sourceKey: `reporting_control:${id}`,
            };
            if (existing)
              await tx
                .update(calendarEvents)
                .set(event)
                .where(eq(calendarEvents.id, existing.id));
            else
              await tx
                .insert(calendarEvents)
                .values({ ...event, createdBy: ctx.user.id });
          }
          return id!;
        });
        await insertAuditLog(
          ctx.user.id,
          ctx.user.fullName || ctx.user.name,
          current
            ? "reporting_requirement_updated"
            : "reporting_requirement_created",
          "reporting_requirements",
          id,
          current ? JSON.stringify(current) : null,
          JSON.stringify(fields)
        );
        return { id };
      }),
    deleteRequirement: strictAdmin
      .input(z.object({ id: identifier, projectId: identifier }))
      .mutation(async ({ ctx, input }) => {
        await assertProjectAccess(ctx.user, input.projectId);
        const db = await controlDatabase();
        const [current] = await db
          .select()
          .from(reportingRequirements)
          .where(
            and(
              eq(reportingRequirements.id, input.id),
              eq(reportingRequirements.projectId, input.projectId)
            )
          )
          .limit(1);
        if (!current) throw new TRPCError({ code: "NOT_FOUND" });
        // Archive rather than erase the audit/history contract.
        await db.transaction(async tx => {
          await tx
            .update(reportingRequirements)
            .set({ active: false, updatedBy: ctx.user.id })
            .where(eq(reportingRequirements.id, input.id));
          await tx
            .update(calendarEvents)
            .set({ active: 0 })
            .where(
              and(
                eq(calendarEvents.sourceType, "reporting_control"),
                eq(calendarEvents.sourceId, input.id),
                eq(calendarEvents.projectId, input.projectId)
              )
            );
        });
        await insertAuditLog(
          ctx.user.id,
          ctx.user.fullName || ctx.user.name,
          "reporting_requirement_archived",
          "reporting_requirements",
          input.id,
          JSON.stringify(current),
          null
        );
        return { success: true as const };
      }),
    saveEvent: strictAdmin
      .input(controlEventInput)
      .mutation(async ({ ctx, input }) => {
        await assertProjectAccess(ctx.user, input.projectId);
        const db = await controlDatabase();
        const ownerName = await validateControlOwner(
          input.projectId,
          input.ownerId
        );
        const current = input.id
          ? (
              await db
                .select()
                .from(calendarEvents)
                .where(
                  and(
                    eq(calendarEvents.id, input.id),
                    eq(calendarEvents.projectId, input.projectId)
                  )
                )
                .limit(1)
            )[0]
          : null;
        if (input.id && !current) throw new TRPCError({ code: "NOT_FOUND" });
        if (
          current &&
          !["reporting_control_manual", "reporting_control"].includes(
            current.sourceType || ""
          )
        )
          throw new TRPCError({
            code: "BAD_REQUEST",
            message:
              "Evento gerido no módulo de origem / Event managed in source module.",
          });
        const data = {
          projectId: input.projectId,
          name: input.name,
          description: input.description,
          firstDate: input.dueAt,
          nextDate: input.dueAt,
          periodicity: "Pontual",
          ownerId: input.ownerId,
          ownerName,
          active: input.active ? 1 : 0,
          status: input.status,
          lastDeliveredDate:
            input.status === "pending" ? null : input.deliveredAt,
        };
        const id = await db.transaction(async tx => {
          if (current) {
            await tx
              .update(calendarEvents)
              .set(data)
              .where(eq(calendarEvents.id, current.id));
            if (current.sourceType === "reporting_control" && current.sourceId)
              await tx
                .update(reportingRequirements)
                .set({
                  label: input.name,
                  startAt: input.dueAt,
                  ownerId: input.ownerId,
                  active: input.active,
                  updatedBy: ctx.user.id,
                })
                .where(
                  and(
                    eq(reportingRequirements.id, current.sourceId),
                    eq(reportingRequirements.projectId, input.projectId)
                  )
                );
            return current.id;
          }
          const [result] = await tx
            .insert(calendarEvents)
            .values({
              ...data,
              sourceType: "reporting_control_manual",
              createdBy: ctx.user.id,
            });
          return result.insertId;
        });
        await insertAuditLog(
          ctx.user.id,
          ctx.user.fullName || ctx.user.name,
          current ? "reporting_event_updated" : "reporting_event_created",
          "calendar_events",
          id,
          current ? JSON.stringify(current) : null,
          JSON.stringify(data)
        );
        return { id };
      }),
    event: strictAdmin
      .input(z.object({ id: identifier, projectId: identifier }))
      .query(async ({ ctx, input }) => {
        await assertProjectAccess(ctx.user, input.projectId);
        const db = await controlDatabase();
        const [event] = await db
          .select()
          .from(calendarEvents)
          .where(
            and(
              eq(calendarEvents.id, input.id),
              eq(calendarEvents.projectId, input.projectId)
            )
          )
          .limit(1);
        if (
          !event ||
          !["reporting_control_manual", "reporting_control"].includes(
            event.sourceType || ""
          )
        )
          throw new TRPCError({ code: "NOT_FOUND" });
        return event;
      }),
  });
}
