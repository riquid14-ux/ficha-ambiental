import { useState } from "react";
import { trpc } from "@/lib/trpc";
import { useLanguage } from "@/contexts/LanguageContext";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { accessEmailLabels, readAccessProjectIds } from "@shared/access-request";
import { toast } from "sonner";

type Request = { id: number; requestedName: string; requestedEmail: string | null; requestedRole: string | null; requesterCompanyId: number | null; requestedCompanyName: string | null; requestType: string; projectIdsJson: string };
const roles = ["ee", "ee_partner", "raa", "rap", "pm", "observador", "user"] as const;
export default function AccessRequestsAdmin() {
  const { t } = useLanguage();
  const utils = trpc.useUtils();
  const requests = trpc.accessRequests.list.useQuery(undefined, { refetchInterval: 30000 });
  const companies = trpc.companies.list.useQuery();
  const projects = trpc.projects.list.useQuery();
  const [selected, setSelected] = useState<Request | null>(null);
  const [decision, setDecision] = useState<"approved" | "rejected">("approved");
  const [company, setCompany] = useState("");
  const [role, setRole] = useState<typeof roles[number]>("ee");
  const [scope, setScope] = useState<number[]>([]);
  const [notes, setNotes] = useState("");
  const decide = trpc.accessRequests.decide.useMutation({ onSuccess: result => { toast.success(t(result.emailStatus === "sent" ? "Pedido aprovado e email enviado" : result.emailStatus === "not_sent" ? "Pedido rejeitado; autor notificado na app" : "Pedido aprovado; verifique o estado do email")); setSelected(null); requests.refetch(); utils.notifications.pending.invalidate(); }, onError: error => toast.error(error.message) });
  const retry = trpc.accessRequests.retryEmail.useMutation({ onSuccess: () => requests.refetch(), onError: error => toast.error(error.message) });
  const open = (request: Request, decision: "approved" | "rejected") => { setSelected(request); setDecision(decision); setCompany(request.requestType === "company" ? "new" : String(request.requesterCompanyId || "")); setRole(roles.includes(request.requestedRole as typeof roles[number]) ? request.requestedRole as typeof roles[number] : "ee"); setScope(readAccessProjectIds(request.projectIdsJson)); setNotes(""); };
  return <section className="space-y-4">
    <div><h3 className="text-lg font-semibold">{t("Pedidos de colegas e empresas")}</h3><p className="mt-1 text-sm leading-6 text-muted-foreground">{t("Reveja empresa, perfil e projetos. Ao aprovar, o convite é criado e o envio de email é tentado automaticamente.")}</p></div>
    {requests.isLoading && <p>{t("A carregar...")}</p>}
    {requests.error && <p role="alert" className="text-destructive">{t("Não foi possível carregar os pedidos.")}</p>}
    {requests.data?.map(request => <Card key={request.id}><CardContent className="space-y-3 p-5">
      <div className="flex flex-wrap items-start justify-between gap-3"><div><p className="font-semibold">{request.requestedName}</p><p className="break-all text-sm text-muted-foreground">{request.requestedEmail || t("Sem email")}</p></div><Badge variant={request.status === "rejected" ? "destructive" : request.status === "approved" ? "default" : "secondary"}>{t(request.status === "pending" ? "Pendente" : request.status === "approved" ? "Aprovado" : "Rejeitado")}</Badge></div>
      <p className="text-sm"><strong>{t("Pedido por")}: </strong>{request.requesterName} · {request.requesterCompanyName}</p>
      <p className="text-sm"><strong>{t("Empresa")}: </strong>{request.requestedCompanyName || request.requesterCompanyName} · {request.requestedRole}</p>
      <p className="whitespace-pre-wrap rounded-lg bg-muted/60 p-3 text-sm leading-6">{request.reason}</p>
      <div className="flex flex-wrap gap-1">{readAccessProjectIds(request.approvedProjectIdsJson || request.projectIdsJson).map(id => <Badge key={id} variant="outline">{projects.data?.find(project => project.id === id)?.code || id}</Badge>)}</div>
      {request.reviewNotes && <p className="text-sm"><strong>{t("Nota da Administração:")} </strong>{request.reviewNotes}</p>}
      {request.status === "pending" && <div className="flex gap-2"><Button onClick={() => open(request, "approved")}>{t("Rever e aprovar")}</Button><Button variant="outline" onClick={() => open(request, "rejected")}>{t("Rejeitar")}</Button></div>}
      {request.status === "approved" && <div className="rounded-lg border p-3 text-sm"><p>{t(accessEmailLabels[request.emailStatus])}</p><p className="mt-1 text-xs text-muted-foreground">{t("O estado enviado confirma aceitação pelo servidor de email, não leitura ou chegada à caixa de entrada.")}</p>{["not_sent", "failed", "disabled", "sending"].includes(request.emailStatus) && <Button className="mt-2" size="sm" variant="outline" disabled={retry.isPending} onClick={() => retry.mutate({ id: request.id })}>{t("Tentar envio novamente")}</Button>}</div>}
    </CardContent></Card>)}
    {requests.data?.length === 0 && <p className="py-6 text-sm text-muted-foreground">{t("Ainda não existem pedidos de colegas ou empresas.")}</p>}
    <Dialog open={!!selected} onOpenChange={open => { if (!open && !decide.isPending) setSelected(null); }}><DialogContent className="max-h-[90vh] overflow-auto"><DialogHeader><DialogTitle>{t(decision === "approved" ? "Aprovar acesso e enviar convite" : "Rejeitar pedido de acesso")}</DialogTitle><DialogDescription>{selected?.requestedName} · {selected?.requestedEmail}</DialogDescription></DialogHeader>
      {decision === "approved" && <div className="space-y-4"><div><Label htmlFor="approval-company">{t("Empresa")}</Label><select id="approval-company" value={company} onChange={e => setCompany(e.target.value)} className="mt-1 h-10 w-full rounded border bg-background px-3"><option value="">{t("Selecionar empresa")}</option>{selected?.requestType === "company" && <option value="new">{t("Criar a empresa solicitada")}: {selected.requestedCompanyName}</option>}{companies.data?.filter(company => company.active).map(company => <option key={company.id} value={company.id}>{company.name}</option>)}</select></div>
        <div><Label htmlFor="approval-role">{t("Perfil aprovado")}</Label><select id="approval-role" value={role} onChange={e => setRole(e.target.value as typeof role)} className="mt-1 h-10 w-full rounded border bg-background px-3">{roles.map(role => <option key={role} value={role}>{role.toUpperCase()}</option>)}</select></div>
        <fieldset><legend className="text-sm font-medium">{t("Projetos aprovados")}</legend><div className="mt-2 grid grid-cols-2 gap-2">{projects.data?.filter(project => project.active).map(project => <label key={project.id} className="flex gap-2 rounded border p-2 text-sm"><input type="checkbox" checked={scope.includes(project.id)} onChange={e => setScope(current => e.target.checked ? [...current, project.id] : current.filter(id => id !== project.id))} />{project.code}</label>)}</div></fieldset>
        {role === "ee_partner" && <p className="text-xs leading-5 text-muted-foreground">{t("Para EEP, selecione uma empresa já ligada à EE principal com os módulos autorizados.")}</p>}
      </div>}
      <div><Label htmlFor="approval-notes">{t(decision === "rejected" ? "Motivo da rejeição" : "Nota para quem pediu (opcional)")}</Label><Textarea id="approval-notes" value={notes} onChange={e => setNotes(e.target.value)} maxLength={2000} /></div>
      <Button disabled={decide.isPending || (decision === "approved" ? !company || !scope.length : notes.trim().length < 3)} onClick={() => { if (selected) decide.mutate({ id: selected.id, status: decision, notes, ...(decision === "approved" ? { companyId: company !== "new" ? Number(company) : undefined, createCompany: company === "new", role, projectIds: scope } : {}) }); }}>{t(decide.isPending ? "A processar…" : decision === "approved" ? "Confirmar aprovação e enviar convite" : "Confirmar rejeição")}</Button>
    </DialogContent></Dialog>
  </section>;
}
