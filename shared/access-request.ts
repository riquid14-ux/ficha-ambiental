import { z } from "zod";
export const accessRoleSchema = z.enum(["user", "ee", "ee_partner", "raa", "rap", "observador", "pm"]);
export const accessRequestInput = z.object({
  requestType: z.enum(["colleague", "company"]),
  requestedName: z.string().trim().min(2).max(255),
  requestedEmail: z.string().trim().toLowerCase().email(),
  requestedCompanyName: z.string().trim().min(2).max(255).optional(),
  requestedCompanyShortName: z.string().trim().min(2).max(50).optional(),
  requestedRole: accessRoleSchema,
  projectIds: z.array(z.number().int().positive()).min(1).max(50).transform(ids => Array.from(new Set(ids))),
  reason: z.string().trim().min(20).max(4000),
}).superRefine((input, ctx) => {
  if (input.requestType === "company" && (!input.requestedCompanyName || !input.requestedCompanyShortName)) ctx.addIssue({ code: "custom", message: "Indique nome e sigla da empresa." });
});
export const accessDecisionInput = z.object({
  id: z.number().int().positive(), status: z.enum(["approved", "rejected"]),
  notes: z.string().trim().max(2000).default(""),
  companyId: z.number().int().positive().optional(),
  createCompany: z.boolean().default(false),
  role: accessRoleSchema.optional(),
  projectIds: z.array(z.number().int().positive()).min(1).max(50).optional(),
}).superRefine((input, ctx) => {
  if (input.status === "approved" && ((!input.companyId && !input.createCompany) || !input.role || !input.projectIds?.length)) ctx.addIssue({ code: "custom", message: "Confirme empresa, perfil e projetos antes de aprovar." });
  if (input.status === "rejected" && input.notes.length < 3) ctx.addIssue({ code: "custom", message: "Indique o motivo da rejeição." });
});
export function readAccessProjectIds(value: string | null | undefined): number[] {
  try { const parsed = JSON.parse(value || "[]"); return z.array(z.number().int().positive()).parse(parsed); } catch { return []; }
}
export function accessDecisionLabel(status: string, emailStatus: string) {
  if (status === "rejected") return "Pedido de acesso rejeitado";
  return emailStatus === "sent" ? "Pedido aceite — convite enviado por email" : "Pedido aceite — email por enviar";
}
export const accessEmailLabels: Record<string, string> = {
  not_sent: "Email por enviar", sending: "Envio em curso", sent: "Email aceite pelo servidor de envio",
  failed: "Falha no envio do email", disabled: "Serviço de email desativado",
};
