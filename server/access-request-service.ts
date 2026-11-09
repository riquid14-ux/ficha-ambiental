import { and, eq, sql, inArray, isNull } from "drizzle-orm";
import { validAccessInvitationToken } from "./access-invitation-token";
import { TRPCError } from "@trpc/server";
import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import { z } from "zod";
import * as db from "./db";
import { accessRequests, invitations, users, companies, projects, projectUsers, partnerCompanyProfiles, partnerAccessProfiles, auditLog } from "../drizzle/schema";
import { accessDecisionInput, readAccessProjectIds } from "../shared/access-request";
import { sendAccessInvitationEmail } from "./email";

const conflict = (message: string): never => { throw new TRPCError({ code: "CONFLICT", message }); };
export async function decideAccessAndCreateInvite(input: z.infer<typeof accessDecisionInput>, actor: { id: number; name?: string | null; email?: string | null }) {
  const database = await db.getDb();
  if (!database) throw new Error("Database unavailable");
  return database.transaction(async tx => {
    const [request] = await tx.select().from(accessRequests).where(eq(accessRequests.id, input.id)).for("update");
    if (!request || request.status !== "pending") return conflict("O pedido já foi decidido ou não existe.");
    const notes = input.notes;
    let invitationId: number | null = null;
    if (input.status === "approved") {
      if (!request.requestedEmail) throw new TRPCError({ code: "BAD_REQUEST", message: "Este pedido antigo não tem email. Peça uma nova submissão com o contacto." });
      let companyId = input.companyId;
      if (input.createCompany) {
        if (request.requestType !== "company" || !request.requestedCompanyName || !request.requestedCompanyShortName || input.role === "ee_partner") throw new TRPCError({ code: "BAD_REQUEST", message: "Para EEP, configure primeiro a empresa e a ligação à EE principal." });
        const [duplicate] = await tx.select().from(companies).where(eq(companies.shortName, request.requestedCompanyShortName));
        if (duplicate) return conflict("A empresa já existe. Selecione-a em vez de criar uma duplicada.");
        const companyResult = await tx.insert(companies).values({ name: request.requestedCompanyName, shortName: request.requestedCompanyShortName, companyType: input.role === "user" ? "observador" : input.role! });
        companyId = Number(companyResult[0].insertId);
      }
      const [company] = await tx.select().from(companies).where(eq(companies.id, companyId!));
      if (!company || !company.active) throw new TRPCError({ code: "BAD_REQUEST", message: "Escolha uma empresa ativa." });
      if (input.role !== "user" && input.role !== "observador" && company.companyType !== input.role) throw new TRPCError({ code: "BAD_REQUEST", message: "O perfil deve corresponder ao tipo da empresa escolhida." });
      const scope = Array.from(new Set(input.projectIds!));
      const projectRows = await tx.select().from(projects).where(and(inArray(projects.id, scope), eq(projects.active, 1)));
      if (projectRows.length !== scope.length) throw new TRPCError({ code: "BAD_REQUEST", message: "Um dos projetos já não está ativo." });
      if (input.role === "ee_partner") {
        const [profile] = await tx.select().from(partnerCompanyProfiles).where(and(eq(partnerCompanyProfiles.companyId, company.id), eq(partnerCompanyProfiles.active, true)));
        if (!profile) throw new TRPCError({ code: "BAD_REQUEST", message: "Configure primeiro a ligação EEP à EE principal e os módulos autorizados." });
        const allowed = await db.getProjectsForCompany(profile.parentCompanyId);
        if (scope.some(id => !allowed.some(project => project.projectId === id))) throw new TRPCError({ code: "FORBIDDEN", message: "O âmbito EEP não pode ultrapassar a EE principal." });
      }
      const [existingUser] = await tx.select({ id: users.id }).from(users).where(eq(users.email, request.requestedEmail));
      const [existingInvite] = await tx.select({ id: invitations.id }).from(invitations).where(and(eq(invitations.email, request.requestedEmail), eq(invitations.status, "pending"))).for("update");
      if (existingUser || existingInvite) return conflict("O email já tem conta ou convite pendente. Não foi criada outra conta.");
      const result = await tx.insert(invitations).values({ email: request.requestedEmail, companyId: company.id, role: input.role!, invitedBy: actor.id, projectIdsJson: JSON.stringify(scope), accessRequestId: request.id });
      invitationId = Number(result[0].insertId);
      await tx.update(accessRequests).set({ approvedCompanyId: company.id, approvedRole: input.role, approvedProjectIdsJson: JSON.stringify(scope), invitationId, emailStatus: "not_sent" }).where(eq(accessRequests.id, request.id));
    }
    await tx.update(accessRequests).set({ status: input.status, reviewNotes: notes || null, reviewedBy: actor.id, reviewedAt: new Date(), notificationReadAt: null }).where(eq(accessRequests.id, request.id));
    await tx.insert(auditLog).values({ userId: actor.id, userName: actor.name || actor.email || String(actor.id), action: `access_request_${input.status}`, entity: "access_requests", entityId: request.id, oldValue: "pending", newValue: JSON.stringify({ status: input.status, notes, invitationId, companyId: input.companyId, role: input.role, projectIds: input.projectIds }) });
    return { invitationId };
  });
}

/** The database is the durable send state; SMTP acceptance is not inbox delivery. */
export async function sendApprovedAccessInvite(requestId: number) {
  const database = await db.getDb();
  if (!database) throw new Error("Database unavailable");
  const claim = await database.transaction(async tx => {
    const [request] = await tx.select().from(accessRequests).where(eq(accessRequests.id, requestId)).for("update");
    if (!request || request.status !== "approved" || !request.invitationId || !request.requestedEmail) throw new TRPCError({ code: "BAD_REQUEST", message: "Não existe um convite aprovado para este pedido." });
    if (request.emailStatus === "sent" || (request.emailStatus === "sending" && (request.emailAttemptAt || 0) > Date.now() - 120000)) return null;
    const [invite] = await tx.select().from(invitations).where(eq(invitations.id, request.invitationId));
    if (!invite || invite.status !== "pending") throw new TRPCError({ code: "CONFLICT", message: "O convite já foi utilizado ou eliminado." });
    const token = randomBytes(32).toString("hex");
    await tx.update(invitations).set({ tokenHash: createHash("sha256").update(token).digest("hex"), tokenExpiresAt: Date.now() + 7 * 86400000 }).where(eq(invitations.id, invite.id));
    await tx.update(accessRequests).set({ emailStatus: "sending", emailAttemptAt: Date.now() }).where(eq(accessRequests.id, requestId));
    return { request, invite, token };
  });
  if (!claim) return { emailStatus: "sending_or_sent" as const };
  const company = await db.getCompanyById(claim.invite.companyId);
  const projectCodes = (await db.getAllProjects()).filter(project => readAccessProjectIds(claim.invite.projectIdsJson).includes(project.id)).map(project => project.code);
  let result: "sent" | "failed" | "disabled";
  try { result = await sendAccessInvitationEmail({ to: claim.request.requestedEmail!, name: claim.request.requestedName, company: company?.name || "", role: claim.invite.role, projectCodes, token: claim.token }); } catch { result = "failed"; }
  await database.update(accessRequests).set({ emailStatus: result, notificationReadAt: null }).where(eq(accessRequests.id, requestId));
  await database.insert(auditLog).values({ userId: claim.request.reviewedBy!, action: `access_invite_email_${result}`, entity: "access_requests", entityId: requestId, newValue: JSON.stringify({ invitationId: claim.invite.id, emailStatus: result }) });
  return { emailStatus: result };
}

/** Email registration accepts only the token from the approved invitation. */
export async function applyApprovedAccessInvitation(userId: number, email: string, token: string) {
  const database = await db.getDb();
  if (!database) throw new Error("Database unavailable");
  return database.transaction(async tx => {
    const [invite] = await tx.select().from(invitations).where(and(eq(invitations.email, email), eq(invitations.status, "pending"))).for("update");
    if (!validAccessInvitationToken(invite || null, token)) throw new TRPCError({ code: "BAD_REQUEST", message: "Convite inválido, expirado ou já utilizado. Contacte o administrador." });
    const [company] = await tx.select().from(companies).where(eq(companies.id, invite.companyId));
    if (!company?.active) throw new TRPCError({ code: "FORBIDDEN", message: "A empresa do convite está inativa." });
    const [user] = await tx.select().from(users).where(eq(users.id, userId)).for("update");
    if (!user || user.email !== email || user.accountStatus !== "pending") throw new TRPCError({ code: "FORBIDDEN", message: "O convite não corresponde à conta pendente." });
    const scope = readAccessProjectIds(invite.projectIdsJson);
    if (!scope.length) throw new TRPCError({ code: "BAD_REQUEST", message: "O convite não tem projetos autorizados." });
    if (invite.role === "ee_partner") {
      const [profile] = await tx.select().from(partnerCompanyProfiles).where(and(eq(partnerCompanyProfiles.companyId, company.id), eq(partnerCompanyProfiles.active, true)));
      if (!profile) throw new TRPCError({ code: "FORBIDDEN", message: "A ligação EEP foi desativada." });
      const parentProjects = await db.getProjectsForCompany(profile.parentCompanyId);
      if (scope.some(id => !parentProjects.some(project => project.projectId === id))) throw new TRPCError({ code: "FORBIDDEN", message: "O âmbito EEP foi alterado. Peça um novo convite." });
      await tx.insert(partnerAccessProfiles).values({ userId, parentCompanyId: profile.parentCompanyId, allowKpi: profile.allowKpi, allowWaste: profile.allowWaste, configuredBy: invite.invitedBy });
    }
    await tx.update(users).set({ companyId: company.id, role: invite.role, accountStatus: "active" }).where(eq(users.id, userId));
    await tx.delete(projectUsers).where(eq(projectUsers.userId, userId));
    await tx.insert(projectUsers).values(scope.map(projectId => ({ projectId, userId })));
    await tx.update(invitations).set({ status: "accepted", acceptedAt: new Date(), tokenHash: null }).where(eq(invitations.id, invite.id));
    await tx.insert(auditLog).values({ userId, action: "access_invite_accepted", entity: "invitations", entityId: invite.id, newValue: JSON.stringify({ companyId: company.id, role: invite.role, scope }) });
    return true;
  });
}
export async function markAccessDecisionRead(userId: number, requestId: number) {
  const database = await db.getDb();
  if (!database) throw new Error("Database unavailable");
  await database.update(accessRequests).set({ notificationReadAt: Date.now() }).where(and(eq(accessRequests.id, requestId), eq(accessRequests.requestedByUserId, userId), inArray(accessRequests.status, ["approved", "rejected"])));
}
