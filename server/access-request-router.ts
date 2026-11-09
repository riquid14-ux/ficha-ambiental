import { TRPCError } from "@trpc/server";
import { z } from "zod";
import { adminProcedure, partnerAllowedProcedure, router } from "./_core/trpc";
import * as db from "./db";
import { accessDecisionInput, accessRequestInput } from "../shared/access-request";
import { decideAccessAndCreateInvite, sendApprovedAccessInvite, markAccessDecisionRead } from "./access-request-service";
const onlyAdmin = (user: { role: string }) => { if (user.role !== "admin") throw new TRPCError({ code: "FORBIDDEN", message: "Só o Admin pode decidir pedidos e emitir convites." }); };
export function createAccessRequestRouter(getProjectIds: (user: any) => Promise<number[]>) {
  return router({
    mine: partnerAllowedProcedure.query(({ ctx }) => db.getAccessRequestsByUser(ctx.user.id)),
    create: partnerAllowedProcedure.input(accessRequestInput).mutation(async ({ ctx, input }) => {
      const allowed = await getProjectIds(ctx.user);
      if (input.projectIds.some(id => !allowed.includes(id))) throw new TRPCError({ code: "FORBIDDEN", message: "Só pode pedir acesso a projetos do seu âmbito." });
      if (ctx.user.role === "ee_partner") {
        const profile = await db.getPartnerAccessProfile(ctx.user.id);
        if (!profile?.active) throw new TRPCError({ code: "FORBIDDEN", message: "O acesso parceiro não está ativo." });
        const partnerScope = await db.getPartnerAllowedProjectIds(ctx.user.id, profile.parentCompanyId);
        if (input.projectIds.some(id => !partnerScope.includes(id))) throw new TRPCError({ code: "FORBIDDEN", message: "O pedido ultrapassa o âmbito EEP autorizado." });
      }
      const [users, invites, mine] = await Promise.all([db.getAllUsers(), db.getAllInvitations(), db.getAccessRequestsByUser(ctx.user.id)]);
      if (users.some(user => user.email?.toLowerCase() === input.requestedEmail) || invites.some(invite => invite.email.toLowerCase() === input.requestedEmail && invite.status === "pending") || mine.some(request => request.requestedEmail === input.requestedEmail && request.status === "pending")) throw new TRPCError({ code: "CONFLICT", message: "Já existe uma conta, convite ou pedido pendente para este email." });
      const requestId = await db.createAccessRequest({ requestedByUserId: ctx.user.id, requesterCompanyId: ctx.user.companyId, requestType: input.requestType, requestedName: input.requestedName, requestedEmail: input.requestedEmail, requestedCompanyName: input.requestedCompanyName || null, requestedCompanyShortName: input.requestedCompanyShortName?.toUpperCase() || null, requestedRole: input.requestedRole, projectIdsJson: JSON.stringify(input.projectIds), reason: input.reason });
      await db.insertAuditLog(ctx.user.id, ctx.user.name || ctx.user.email || "", "access_request_created", "access_requests", requestId, null, JSON.stringify(input));
      return { success: true, requestId };
    }),
    list: adminProcedure.query(async ({ ctx }) => { onlyAdmin(ctx.user); const [requests, users, companies] = await Promise.all([db.getAllGenericAccessRequests(), db.getAllUsers(), db.getAllCompanies()]);
      return requests.map(request => ({ ...request, requesterName: users.find(user => user.id === request.requestedByUserId)?.name || "—", requesterCompanyName: companies.find(company => company.id === request.requesterCompanyId)?.name || "—" })); }),
    decide: adminProcedure.input(accessDecisionInput).mutation(async ({ ctx, input }) => {
      onlyAdmin(ctx.user);
      const result = await decideAccessAndCreateInvite(input, ctx.user);
      const email = input.status === "approved" ? await sendApprovedAccessInvite(input.id) : { emailStatus: "not_sent" as const };
      return { success: true, ...result, ...email };
    }),
    retryEmail: adminProcedure.input(z.object({ id: z.number().int().positive() })).mutation(async ({ ctx, input }) => { onlyAdmin(ctx.user); return sendApprovedAccessInvite(input.id); }),
    markRead: partnerAllowedProcedure.input(z.object({ id: z.number().int().positive() })).mutation(async ({ ctx, input }) => { await markAccessDecisionRead(ctx.user.id, input.id); return { success: true }; }),
  });
}
