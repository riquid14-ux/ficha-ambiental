import AppLayout from "@/components/AppLayout";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useProject } from "@/contexts/ProjectContext";
import { useLanguage } from "@/contexts/LanguageContext";
import { useAuth } from "@/_core/hooks/useAuth";
import { trpc } from "@/lib/trpc";
import { useState } from "react";
import { Building2, ClipboardList, Mail, Send, UserPlus } from "lucide-react";
import { toast } from "sonner";
import { accessRequestInput, accessEmailLabels, readAccessProjectIds, type accessRoleSchema } from "@shared/access-request";
import { z } from "zod";
const roles = [
  ["ee", "EE — Entidade Executante"], ["ee_partner", "EEP — Entidade Executante Parceira"],
  ["raa", "RAA — Acompanhamento Ambiental"], ["rap", "RAP — Acompanhamento Patrimonial"],
  ["pm", "PM — Gestor de Projeto"], ["observador", "Observador"], ["user", "Utilizador"],
] as const;
const statusLabels: Record<string, string> = { pending: "Pendente", approved: "Aprovado", rejected: "Rejeitado", cancelled: "Cancelado" };
export default function AccessRequests() {
  const { projects } = useProject();
  const { user } = useAuth();
  const { t } = useLanguage();
  const utils = trpc.useUtils();
  const [requestType, setRequestType] = useState<"colleague" | "company">("colleague");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [companyName, setCompanyName] = useState("");
  const [shortName, setShortName] = useState("");
  const [role, setRole] = useState<z.infer<typeof accessRoleSchema>>("ee");
  const [projectIds, setProjectIds] = useState<number[]>([]);
  const [reason, setReason] = useState("");
  const requests = trpc.accessRequests.mine.useQuery(undefined, { enabled: !!user, refetchInterval: 30000 });
  const markRead = trpc.accessRequests.markRead.useMutation({ onSuccess: () => { requests.refetch(); utils.notifications.pending.invalidate(); } });
  const create = trpc.accessRequests.create.useMutation({
    onSuccess: () => { toast.success(t("Pedido enviado para validação da Administração.")); setName(""); setEmail(""); setCompanyName(""); setShortName(""); setReason(""); setProjectIds([]); requests.refetch(); utils.notifications.pending.invalidate(); },
    onError: error => toast.error(error.message),
  });
  const input = { requestType, requestedName: name, requestedEmail: email, requestedCompanyName: requestType === "company" ? companyName : undefined, requestedCompanyShortName: requestType === "company" ? shortName : undefined, requestedRole: role, projectIds, reason };
  const valid = accessRequestInput.safeParse(input).success;
  return <AppLayout><div className="mx-auto max-w-6xl space-y-6 p-4 sm:p-6">
    <header><p className="text-xs font-semibold uppercase tracking-[0.18em] text-primary">{t("North Start · Governação")}</p><h1 className="mt-1 text-2xl font-semibold">{t("Pedidos de acesso")}</h1><p className="mt-2 max-w-3xl text-sm leading-6 text-muted-foreground">{t("Peça a entrada de um colega ou de uma nova empresa. O Admin confirma empresa, perfil e projetos antes de enviar o convite.")}</p></header>
    <div className="grid gap-6 xl:grid-cols-[1.1fr_0.9fr]">
      <Card><CardHeader><CardTitle className="flex items-center gap-2 text-base"><ClipboardList className="h-4 w-4" />{t("Novo pedido")}</CardTitle></CardHeader><CardContent>
        <form className="space-y-5" onSubmit={event => { event.preventDefault(); if (valid) create.mutate(input); }}>
          <div className="grid grid-cols-2 gap-2 rounded-xl bg-muted/50 p-1"><Button type="button" variant={requestType === "colleague" ? "default" : "ghost"} onClick={() => setRequestType("colleague")}><UserPlus className="mr-2 h-4 w-4" />{t("Colega")}</Button><Button type="button" variant={requestType === "company" ? "default" : "ghost"} onClick={() => setRequestType("company")}><Building2 className="mr-2 h-4 w-4" />{t("Nova empresa")}</Button></div>
          <div className="grid gap-4 sm:grid-cols-2"><div><Label htmlFor="access-name">{t(requestType === "colleague" ? "Nome completo" : "Pessoa de contacto")}</Label><Input id="access-name" required maxLength={255} value={name} onChange={e => setName(e.target.value)} /></div><div><Label htmlFor="access-email">{t("Email profissional")}</Label><Input id="access-email" required type="email" maxLength={320} value={email} onChange={e => setEmail(e.target.value)} placeholder="nome@empresa.pt" /></div></div>
          {requestType === "company" && <div className="grid gap-4 sm:grid-cols-2"><div><Label htmlFor="access-company">{t("Nome da empresa")}</Label><Input id="access-company" required value={companyName} onChange={e => setCompanyName(e.target.value)} /></div><div><Label htmlFor="access-shortname">{t("Sigla / identificação curta")}</Label><Input id="access-shortname" required maxLength={50} value={shortName} onChange={e => setShortName(e.target.value)} /></div></div>}
          <div><Label htmlFor="access-role">{t("Perfil pretendido")}</Label><select id="access-role" className="mt-1 h-10 w-full rounded-md border border-input bg-background px-3 text-sm" value={role} onChange={e => setRole(e.target.value as typeof role)}>{roles.map(([value, label]) => <option key={value} value={value}>{t(label)}</option>)}</select></div>
          <fieldset><legend className="text-sm font-medium">{t("Projetos a que deve ter acesso")}</legend><p className="mb-2 text-xs leading-5 text-muted-foreground">{t("O pedido indica apenas o âmbito para análise. Não altera permissões antes da aprovação.")}</p><div className="grid gap-2 rounded-lg border p-3 sm:grid-cols-2">{projects.map(project => <label key={project.id} className="flex items-center gap-2 rounded-md bg-muted/30 p-2 text-sm"><input type="checkbox" checked={projectIds.includes(project.id)} onChange={e => setProjectIds(current => e.target.checked ? [...current, project.id] : current.filter(id => id !== project.id))} /><strong>{project.code}</strong></label>)}</div></fieldset>
          <div><Label htmlFor="access-reason">{t("Porque é necessário?")}</Label><Textarea id="access-reason" required minLength={20} maxLength={4000} value={reason} onChange={e => setReason(e.target.value)} placeholder={t("Explique a responsabilidade e a necessidade de acesso (mínimo 20 caracteres).")} rows={4} /><p className="mt-1 text-xs text-muted-foreground">{t("Esta justificação fica no histórico para a decisão e auditoria.")}</p></div>
          <Button type="submit" className="w-full" disabled={!valid || create.isPending}><Send className="mr-2 h-4 w-4" />{t(create.isPending ? "A enviar…" : "Enviar pedido para aprovação")}</Button>
        </form>
      </CardContent></Card>
      <Card><CardHeader><CardTitle className="flex items-center gap-2 text-base"><Mail className="h-4 w-4" />{t("Os meus pedidos")}</CardTitle></CardHeader><CardContent className="space-y-3">
        {requests.isLoading && <p role="status">{t("A carregar...")}</p>}
        {requests.error && <div role="alert"><p className="text-sm text-destructive">{t("Não foi possível carregar os pedidos.")}</p><Button variant="outline" onClick={() => requests.refetch()}>{t("Tentar novamente")}</Button></div>}
        {requests.data?.map(request => <article key={request.id} className={`rounded-xl border p-4 ${request.status !== "pending" && !request.notificationReadAt ? "border-primary/50 bg-primary/5" : ""}`}>
          <div className="flex flex-wrap items-start justify-between gap-2"><div><p className="font-medium">{request.requestType === "company" ? request.requestedCompanyName : request.requestedName}</p><p className="break-all text-xs text-muted-foreground">{request.requestedEmail}</p></div><Badge variant={request.status === "approved" ? "default" : request.status === "rejected" ? "destructive" : "secondary"}>{t(statusLabels[request.status])}</Badge></div>
          <p className="mt-3 whitespace-pre-wrap text-sm text-muted-foreground">{request.reason}</p>
          <div className="mt-3 flex flex-wrap gap-1">{readAccessProjectIds(request.approvedProjectIdsJson || request.projectIdsJson).map(id => <Badge key={id} variant="outline">{projects.find(project => project.id === id)?.code || id}</Badge>)}</div>
          {request.status === "approved" && <div className="mt-3 rounded-lg bg-muted p-3 text-sm"><strong>{t("Pedido aceite")}</strong><p className="mt-1">{t(accessEmailLabels[request.emailStatus])}</p><p className="mt-1 text-xs text-muted-foreground">{t("O estado enviado confirma aceitação pelo servidor de email, não leitura ou chegada à caixa de entrada.")}</p></div>}
          {request.reviewNotes && <div className="mt-3 rounded-lg bg-muted p-3 text-sm"><strong>{t("Nota da Administração:")}</strong> {request.reviewNotes}</div>}
          {["approved", "rejected"].includes(request.status) && !request.notificationReadAt && <Button className="mt-3" size="sm" variant="outline" disabled={markRead.isPending} onClick={() => markRead.mutate({ id: request.id })}>{t("Marcar aviso como lido")}</Button>}
        </article>)}
        {requests.data?.length === 0 && <p className="py-8 text-center text-sm text-muted-foreground">{t("Ainda não submeteu pedidos.")}</p>}
      </CardContent></Card>
    </div>
  </div></AppLayout>;
}
