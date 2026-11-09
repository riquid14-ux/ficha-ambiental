import AppLayout from "@/components/AppLayout";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useProject } from "@/contexts/ProjectContext";
import { trpc } from "@/lib/trpc";
import { useState } from "react";
import { Building2, CheckCircle2, ClipboardList, Mail, Send, UserPlus } from "lucide-react";
import { toast } from "sonner";

const roles = [
  ["ee", "EE — Entidade Executante"], ["ee_partner", "EEP — Entidade Executante Parceira"],
  ["raa", "RAA — Acompanhamento Ambiental"], ["rap", "RAP — Acompanhamento Patrimonial"],
  ["pm", "PM — Gestor de Projeto"], ["observador", "Observador"], ["user", "Utilizador"],
] as const;
const statusLabels: Record<string, string> = { pending: "Pendente", approved: "Aprovado", rejected: "Rejeitado", cancelled: "Cancelado" };

export default function AccessRequests() {
  const { projects } = useProject();
  const [requestType, setRequestType] = useState<"colleague" | "company">("colleague");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [companyName, setCompanyName] = useState("");
  const [shortName, setShortName] = useState("");
  const [role, setRole] = useState("ee");
  const [projectIds, setProjectIds] = useState<number[]>([]);
  const [reason, setReason] = useState("");
  const requests = trpc.accessRequests.mine.useQuery();
  const create = trpc.accessRequests.create.useMutation({
    onSuccess: () => { toast.success("Pedido enviado para validação da Administração."); setName(""); setEmail(""); setCompanyName(""); setShortName(""); setReason(""); setProjectIds([]); requests.refetch(); },
    onError: error => toast.error(error.message),
  });
  const canSubmit = name.trim().length >= 2 && reason.trim().length >= 20 && projectIds.length > 0 && (requestType === "colleague" ? email.trim().length > 3 : companyName.trim().length >= 2 && shortName.trim().length >= 2);
  const submit = () => create.mutate({ requestType, requestedName: name, requestedEmail: requestType === "colleague" ? email : undefined, requestedCompanyName: requestType === "company" ? companyName : undefined, requestedCompanyShortName: requestType === "company" ? shortName : undefined, requestedRole: requestType === "colleague" ? role as any : undefined, projectIds, reason });
  return <AppLayout><div className="mx-auto max-w-6xl space-y-6 p-6">
    <div><p className="text-xs font-semibold uppercase tracking-[0.18em] text-primary">NorthStart · Governação</p><h1 className="mt-1 text-2xl font-semibold">Pedidos de acesso</h1><p className="mt-1 max-w-3xl text-sm text-muted-foreground">Peça a entrada de um colega da sua equipa ou de uma nova empresa. O pedido fica registado e só a Administração pode aprovar o acesso, a função e os projetos.</p></div>
    <div className="grid gap-6 lg:grid-cols-[1.1fr_0.9fr]">
      <Card><CardHeader><CardTitle className="flex items-center gap-2 text-base"><ClipboardList className="h-4 w-4" />Novo pedido</CardTitle></CardHeader><CardContent className="space-y-5">
        <div className="grid grid-cols-2 gap-2 rounded-xl bg-muted/50 p-1"><Button type="button" variant={requestType === "colleague" ? "default" : "ghost"} onClick={() => setRequestType("colleague")}><UserPlus className="mr-2 h-4 w-4" />Colega</Button><Button type="button" variant={requestType === "company" ? "default" : "ghost"} onClick={() => setRequestType("company")}><Building2 className="mr-2 h-4 w-4" />Nova empresa</Button></div>
        <div className="grid gap-4 sm:grid-cols-2"><div><Label>{requestType === "colleague" ? "Nome completo" : "Pessoa de contacto / designação"}</Label><Input value={name} onChange={e => setName(e.target.value)} placeholder="Nome a associar ao pedido" /></div>{requestType === "colleague" ? <div><Label>Email profissional</Label><Input type="email" value={email} onChange={e => setEmail(e.target.value)} placeholder="nome@empresa.pt" /></div> : <div><Label>Nome da empresa</Label><Input value={companyName} onChange={e => setCompanyName(e.target.value)} placeholder="Empresa a integrar" /></div>}</div>
        {requestType === "company" ? <div><Label>Sigla / identificação curta</Label><Input value={shortName} onChange={e => setShortName(e.target.value)} placeholder="Ex.: NOVA-EE" /></div> : <div><Label>Perfil pretendido</Label><select className="mt-1 flex h-10 w-full rounded-md border border-input bg-background px-3 text-sm" value={role} onChange={e => setRole(e.target.value)}>{roles.map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></div>}
        <div><Label>Projetos a que deve ter acesso</Label><p className="mb-2 text-xs text-muted-foreground">O pedido não concede acesso automaticamente; indica apenas o âmbito para análise.</p><div className="grid gap-2 rounded-lg border p-3 sm:grid-cols-2">{projects.map(project => <label key={project.id} className="flex items-center gap-2 text-sm"><input type="checkbox" checked={projectIds.includes(project.id)} onChange={e => setProjectIds(current => e.target.checked ? [...current, project.id] : current.filter(id => id !== project.id))} />{project.code} <span className="text-muted-foreground">{project.name}</span></label>)}</div></div>
        <div><Label>Porque é necessário?</Label><Textarea value={reason} onChange={e => setReason(e.target.value)} placeholder="Explique a responsabilidade, a necessidade operacional e o motivo pelo qual este âmbito de acesso é adequado (mínimo 20 caracteres)." rows={5} /><p className="mt-1 text-xs text-muted-foreground">Esta justificação fica no histórico para a decisão e auditoria.</p></div>
        <Button className="w-full" disabled={!canSubmit || create.isPending} onClick={submit}><Send className="mr-2 h-4 w-4" />{create.isPending ? "A enviar…" : "Enviar pedido para aprovação"}</Button>
      </CardContent></Card>
      <Card><CardHeader><CardTitle className="flex items-center gap-2 text-base"><Mail className="h-4 w-4" />Os meus pedidos</CardTitle></CardHeader><CardContent className="space-y-3">{requests.data?.map(request => <div key={request.id} className="rounded-xl border p-4"><div className="flex items-start justify-between gap-3"><div><p className="font-medium">{request.requestType === "company" ? request.requestedCompanyName : request.requestedName}</p><p className="text-xs text-muted-foreground">{request.requestType === "company" ? `Empresa · ${request.requestedCompanyShortName}` : `${request.requestedEmail} · ${request.requestedRole || "perfil a definir"}`}</p></div><Badge variant={request.status === "approved" ? "default" : request.status === "rejected" ? "destructive" : "secondary"}>{statusLabels[request.status]}</Badge></div><p className="mt-3 line-clamp-3 text-sm text-muted-foreground">{request.reason}</p>{request.reviewNotes && <div className="mt-3 rounded-lg bg-muted p-2 text-xs"><strong>Nota da Administração:</strong> {request.reviewNotes}</div>}</div>)}{requests.data?.length === 0 && <div className="py-10 text-center text-sm text-muted-foreground">Ainda não submeteu pedidos.</div>}<div className="rounded-lg border border-dashed p-3 text-xs leading-5 text-muted-foreground"><CheckCircle2 className="mr-1 inline h-3.5 w-3.5 text-primary" />A aprovação é sempre separada da criação do convite e da atribuição aos projetos. Assim evita-se que um pedido altere permissões por acidente.</div></CardContent></Card>
    </div>
  </div></AppLayout>;
}
