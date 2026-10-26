import { useMemo, useState } from "react";
import { useLanguage } from "@/contexts/LanguageContext";
import { useProject } from "@/contexts/ProjectContext";
import AppLayout from "@/components/AppLayout";
import { StandPageHeader } from "@/components/stand/StandPageHeader";
import { useBrandImage } from "@/hooks/useBrandImage";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Progress } from "@/components/ui/progress";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { CheckCircle2, CircleDashed, ExternalLink, FlaskConical, Info, Save, ShieldCheck } from "lucide-react";
import { toast } from "sonner";

const PROJECT_CODES = ["SIN02", "SIN03", "SIN04", "SIN05", "SIN06", "SIN07"] as const;
type ProjectCode = (typeof PROJECT_CODES)[number];
type CreditStatus = "confirmed" | "in_review" | "not_started";
type Credit = { id: string; category: string; title: string; points: number; status: CreditStatus; evidence: string };
type Material = { id: number; family: string; product: string; manufacturer: string; epd: boolean; ingredients: boolean; recycled: boolean; status: "approved" | "review" | "blocked"; notes: string };
type DecommissionItem = { id: string; phase: string; title: string; owner: string; evidence: string; ready: boolean };

const CATEGORIES = ["Energy & Atmosphere", "Water Efficiency", "Materials & Resources", "Indoor Environmental Quality", "Location & Transportation", "Innovation & Regional Priority"];
const CREDIT_SEED: Credit[] = [
  { id: "EA-01", category: "Energy & Atmosphere", title: "Optimise energy performance", points: 18, status: "confirmed", evidence: "Dados de consumo e modelo energético" },
  { id: "EA-04", category: "Energy & Atmosphere", title: "Refrigerant management", points: 2, status: "in_review", evidence: "Inventário de gases e fichas técnicas" },
  { id: "WE-02", category: "Water Efficiency", title: "Indoor water use reduction", points: 6, status: "in_review", evidence: "Medições e fichas de equipamentos" },
  { id: "MR-03", category: "Materials & Resources", title: "Building product disclosure", points: 8, status: "not_started", evidence: "EPD e declaração de ingredientes" },
  { id: "MR-05", category: "Materials & Resources", title: "Construction and demolition waste", points: 2, status: "confirmed", evidence: "Guias de resíduos e taxas de desvio" },
  { id: "EQ-02", category: "Indoor Environmental Quality", title: "Enhanced indoor air quality", points: 2, status: "not_started", evidence: "Plano de qualidade do ar" },
  { id: "IN-01", category: "Innovation & Regional Priority", title: "Regional priority credit", points: 2, status: "in_review", evidence: "A validar com a equipa LEED" },
];
const MATERIAL_SEED: Material[] = [
  { id: 1, family: "Betão", product: "", manufacturer: "", epd: false, ingredients: false, recycled: false, status: "review", notes: "" },
  { id: 2, family: "Aço estrutural", product: "", manufacturer: "", epd: false, ingredients: false, recycled: false, status: "review", notes: "" },
  { id: 3, family: "Isolamento", product: "", manufacturer: "", epd: false, ingredients: false, recycled: false, status: "review", notes: "" },
  { id: 4, family: "Pavimentos e acabamentos", product: "", manufacturer: "", epd: false, ingredients: false, recycled: false, status: "review", notes: "" },
  { id: 5, family: "Equipamentos de arrefecimento", product: "", manufacturer: "", epd: false, ingredients: false, recycled: false, status: "review", notes: "" },
];
const DECOMMISSION_SEED: DecommissionItem[] = [
  { id: "DC-01", phase: "Desmantelamento", title: "Plano de desligamento e segurança aprovado", owner: "PM / Operações", evidence: "Plano, autorizações e matriz de risco", ready: false },
  { id: "DC-02", phase: "Desmantelamento", title: "Inventário de equipamentos e ativos atualizado", owner: "IT / Facilities", evidence: "Inventário, números de série e cadeia de custódia", ready: false },
  { id: "DC-03", phase: "Desmantelamento", title: "Apagamento seguro e retenção de dados confirmados", owner: "IT / Segurança", evidence: "Certificado de apagamento e registo de exceções", ready: false },
  { id: "DC-04", phase: "Desmantelamento", title: "Gases fluorados, óleos e combustíveis encaminhados", owner: "Facilities", evidence: "Guias, operador autorizado e quantidades", ready: false },
  { id: "DC-05", phase: "Desmantelamento", title: "REEE, baterias, metais e RCD rastreados", owner: "Gestão Ambiental", evidence: "e-GAR, LER, quantidades e destino", ready: false },
  { id: "DC-06", phase: "Desmantelamento", title: "Área entregue, inspeccionada e encerrada", owner: "Dono de Obra", evidence: "Auto de entrega, fotografias e pendências fechadas", ready: false },
];

const storageKey = (project: string, type: string) => `stand-leed-${type}-${project}`;
function readDraft<T>(key: string, fallback: T): T {
  try { const raw = localStorage.getItem(key); return raw ? JSON.parse(raw) as T : fallback; } catch { return fallback; }
}
function statusLabel(status: CreditStatus, t: (value: string) => string) {
  return status === "confirmed" ? t("Confirmado") : status === "in_review" ? t("Em revisão") : t("Por iniciar");
}
function materialStatus(material: Material): Material["status"] {
  if (!material.product.trim()) return "review";
  if (!material.epd || !material.ingredients) return "review";
  return "approved";
}

export default function Leed() {
  const { t } = useLanguage();
  const { activeProject, projects, setActiveProjectId } = useProject();
  const image = useBrandImage("certificacoes");
  const initialProject = (activeProject?.code && PROJECT_CODES.includes(activeProject.code as ProjectCode) ? activeProject.code : "SIN02") as ProjectCode;
  const [projectCode, setProjectCode] = useState<ProjectCode>(initialProject);
  const [tab, setTab] = useState("scorecard");
  const [credits, setCredits] = useState<Credit[]>(() => readDraft(storageKey(initialProject, "credits"), CREDIT_SEED));
  const [materials, setMaterials] = useState<Material[]>(() => readDraft(storageKey(initialProject, "materials"), MATERIAL_SEED));
  const [dismantling, setDismantling] = useState<DecommissionItem[]>(() => readDraft(storageKey(initialProject, "dismantling"), DECOMMISSION_SEED));

  const totals = useMemo(() => {
    const confirmed = credits.filter(item => item.status === "confirmed").reduce((sum, item) => sum + item.points, 0);
    const inReview = credits.filter(item => item.status === "in_review").reduce((sum, item) => sum + item.points, 0);
    const possible = credits.reduce((sum, item) => sum + item.points, 0);
    return { confirmed, inReview, possible };
  }, [credits]);
  const materialApproved = materials.filter(item => materialStatus(item) === "approved").length;
  const materialReady = Math.round((materialApproved / materials.length) * 100);

  const loadProject = (code: ProjectCode) => {
    setProjectCode(code);
    const project = projects.find(item => item.code === code);
    if (project) setActiveProjectId(project.id);
    setCredits(readDraft(storageKey(code, "credits"), CREDIT_SEED));
    setMaterials(readDraft(storageKey(code, "materials"), MATERIAL_SEED));
    setDismantling(readDraft(storageKey(code, "dismantling"), DECOMMISSION_SEED));
  };
  const saveDraft = () => {
    localStorage.setItem(storageKey(projectCode, "credits"), JSON.stringify(credits));
    localStorage.setItem(storageKey(projectCode, "materials"), JSON.stringify(materials));
    localStorage.setItem(storageKey(projectCode, "dismantling"), JSON.stringify(dismantling));
    toast.success(t("Rascunho LEED guardado neste dispositivo"));
  };
  const cycleCredit = (id: string) => setCredits(current => current.map(item => item.id !== id ? item : ({ ...item, status: item.status === "not_started" ? "in_review" : item.status === "in_review" ? "confirmed" : "not_started" })));
  const updateMaterial = (id: number, patch: Partial<Material>) => setMaterials(current => current.map(item => item.id === id ? { ...item, ...patch } : item));
  const toggleDismantling = (id: string) => setDismantling(current => current.map(item => item.id === id ? { ...item, ready: !item.ready } : item));
  const dismantlingReady = dismantling.filter(item => item.ready).length;

  return (
    <AppLayout>
      <div className="space-y-6 stand-page-enter">
        <StandPageHeader eyebrow={`STAND · LEED · ${projectCode}`} title={t("Scorecard LEED e seleção de materiais")} description={t("Avalie os créditos por projeto, ligue cada decisão a evidências e verifique se os materiais cumprem os requisitos definidos.")} context={projectCode} tone="governance" image={image.url} imagePosition={image.position} imageMode={image.mode} />

        <div className="flex flex-wrap items-end justify-between gap-3 rounded-2xl border border-border bg-card p-4 shadow-sm">
          <div className="space-y-1"><p className="stand-kicker text-primary">{t("Âmbito de avaliação")}</p><p className="text-sm text-muted-foreground">{t("Os dados de cada SIN ficam separados. SIN01 mantém o fluxo de Operação e certificações existente.")}</p></div>
          <div className="flex items-center gap-2"><Select value={projectCode} onValueChange={value => loadProject(value as ProjectCode)}><SelectTrigger className="w-[170px]"><SelectValue /></SelectTrigger><SelectContent>{PROJECT_CODES.map(code => <SelectItem key={code} value={code}>{code}</SelectItem>)}</SelectContent></Select><Button onClick={saveDraft}><Save className="mr-2 size-4" />{t("Guardar rascunho")}</Button></div>
        </div>

        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <Card className="stand-metric-card"><CardContent className="p-4"><p className="text-xs uppercase tracking-wide text-muted-foreground">{t("Pontos confirmados")}</p><p className="mt-2 text-3xl font-semibold text-foreground">{totals.confirmed}</p><p className="mt-1 text-xs text-muted-foreground">{t("evidência considerada suficiente")}</p></CardContent></Card>
          <Card className="stand-metric-card"><CardContent className="p-4"><p className="text-xs uppercase tracking-wide text-muted-foreground">{t("Em revisão")}</p><p className="mt-2 text-3xl font-semibold text-foreground">{totals.inReview}</p><p className="mt-1 text-xs text-muted-foreground">{t("potencial ainda não confirmado")}</p></CardContent></Card>
          <Card className="stand-metric-card"><CardContent className="p-4"><p className="text-xs uppercase tracking-wide text-muted-foreground">{t("Potencial do scorecard")}</p><p className="mt-2 text-3xl font-semibold text-foreground">{totals.possible}</p><p className="mt-1 text-xs text-muted-foreground">{t("pontos monitorizados neste espaço")}</p></CardContent></Card>
          <Card className="stand-metric-card"><CardContent className="p-4"><p className="text-xs uppercase tracking-wide text-muted-foreground">{t("Materiais prontos")}</p><p className="mt-2 text-3xl font-semibold text-foreground">{materialReady}%</p><Progress value={materialReady} className="mt-3" /><p className="mt-1 text-xs text-muted-foreground">{materialApproved}/{materials.length} {t("famílias com documentação")}</p></CardContent></Card>
        </div>

        <Tabs value={tab} onValueChange={setTab} className="space-y-4">
          <TabsList className="h-auto flex-wrap rounded-xl border border-border bg-muted/45 p-1"><TabsTrigger value="scorecard">{t("Scorecard")}</TabsTrigger><TabsTrigger value="materials">{t("Materiais")}</TabsTrigger><TabsTrigger value="compare">{t("Comparar SIN")}</TabsTrigger><TabsTrigger value="lifecycle">{t("Ciclo de vida")}</TabsTrigger></TabsList>
          <TabsContent value="scorecard" className="space-y-4">
            <Card><CardHeader><div className="flex flex-wrap items-start justify-between gap-3"><div><CardTitle>{t("Créditos e pré-requisitos")}</CardTitle><p className="mt-1 text-sm text-muted-foreground">{t("Clique no estado para avançar entre por iniciar, em revisão e confirmado. A confirmação final continua dependente da evidência e da equipa responsável.")}</p></div><Badge variant="outline">{projectCode} · LEED</Badge></div></CardHeader><CardContent className="space-y-3">{CATEGORIES.map(category => { const rows = credits.filter(item => item.category === category); if (!rows.length) return null; return <section key={category} className="rounded-xl border border-border bg-muted/20 p-3"><div className="mb-2 flex items-center gap-2"><ShieldCheck className="size-4 text-primary" /><h3 className="font-semibold text-foreground">{t(category)}</h3></div><div className="space-y-2">{rows.map(item => <div key={item.id} className="grid gap-3 rounded-lg border border-border bg-card p-3 md:grid-cols-[90px_minmax(0,1fr)_auto] md:items-center"><span className="stand-mono text-xs text-muted-foreground">{item.id} · {item.points} pt</span><div><p className="font-medium text-foreground">{t(item.title)}</p><p className="text-xs text-muted-foreground">{t("Evidência:")} {t(item.evidence)}</p></div><Button size="sm" variant="outline" onClick={() => cycleCredit(item.id)} className="justify-self-start md:justify-self-end">{item.status === "confirmed" ? <CheckCircle2 className="mr-2 size-4 text-primary" /> : <CircleDashed className="mr-2 size-4 text-muted-foreground" />}{statusLabel(item.status, t)}</Button></div>)}</div></section>; })}</CardContent></Card>
          </TabsContent>
          <TabsContent value="materials" className="space-y-4">
            <Card><CardHeader><CardTitle>{t("Verificador de materiais")}</CardTitle><p className="text-sm text-muted-foreground">{t("Registe o produto proposto e valide EPD, ingredientes e conteúdo reciclado antes de o considerar elegível para o scorecard.")}</p></CardHeader><CardContent className="space-y-3">{materials.map(material => { const status = materialStatus(material); return <div key={material.id} className="rounded-xl border border-border bg-card p-4"><div className="mb-3 flex flex-wrap items-center justify-between gap-2"><div><p className="text-xs uppercase tracking-wide text-muted-foreground">{t(material.family)}</p><p className="font-semibold text-foreground">{material.product || t("Produto por definir")}</p></div><Badge variant={status === "approved" ? "default" : "outline"}>{status === "approved" ? t("Apto para revisão LEED") : t("Documentação pendente")}</Badge></div><div className="grid gap-3 md:grid-cols-2"><Input aria-label={`${t("Produto")} ${material.family}`} placeholder={t("Nome do produto / referência")} value={material.product} onChange={event => updateMaterial(material.id, { product: event.target.value })} /><Input aria-label={`${t("Fabricante")} ${material.family}`} placeholder={t("Fabricante")} value={material.manufacturer} onChange={event => updateMaterial(material.id, { manufacturer: event.target.value })} /></div><div className="mt-3 flex flex-wrap gap-4"><label className="flex items-center gap-2 text-sm"><Checkbox checked={material.epd} onCheckedChange={checked => updateMaterial(material.id, { epd: checked === true })} />{t("EPD disponível")}</label><label className="flex items-center gap-2 text-sm"><Checkbox checked={material.ingredients} onCheckedChange={checked => updateMaterial(material.id, { ingredients: checked === true })} />{t("Ingredientes declarados")}</label><label className="flex items-center gap-2 text-sm"><Checkbox checked={material.recycled} onCheckedChange={checked => updateMaterial(material.id, { recycled: checked === true })} />{t("Conteúdo reciclado")}</label></div><Textarea className="mt-3" placeholder={t("Notas, fonte ou ligação para a evidência...")} value={material.notes} onChange={event => updateMaterial(material.id, { notes: event.target.value })} /></div>; })}<div className="flex items-start gap-2 rounded-xl border border-primary/25 bg-primary/5 p-4 text-sm text-muted-foreground"><Info className="mt-0.5 size-4 shrink-0 text-primary" /><span>{t("Apto para revisão LEED não significa certificação automática: a equipa deve confirmar a versão aplicável, o âmbito do projeto e a evidência documental antes de submeter.")}</span></div></CardContent></Card>
          </TabsContent>
          <TabsContent value="compare"><Card><CardHeader><CardTitle>{t("Comparação entre projetos")}</CardTitle><p className="text-sm text-muted-foreground">{t("Use esta visão para identificar onde uma decisão de materiais ou evidência pode ser replicada, sem misturar os scorecards.")}</p></CardHeader><CardContent><div className="grid gap-3 md:grid-cols-3">{PROJECT_CODES.map(code => <button key={code} type="button" onClick={() => loadProject(code)} className={`stand-interactive rounded-xl border p-4 text-left ${code === projectCode ? "border-primary bg-primary/5" : "border-border bg-card"}`}><div className="flex items-center justify-between"><span className="font-semibold">{code}</span><ExternalLink className="size-4 text-muted-foreground" /></div><p className="mt-3 text-2xl font-semibold">{code === projectCode ? totals.confirmed : "—"}</p><p className="text-xs text-muted-foreground">{t("pontos confirmados neste dispositivo")}</p></button>)}</div></CardContent></Card></TabsContent>
          <TabsContent value="lifecycle" className="space-y-4"><Card><CardHeader><div className="flex flex-wrap items-start justify-between gap-3"><div><CardTitle>{t("Ciclo de vida e desmantelamento")}</CardTitle><p className="text-sm text-muted-foreground">{t("Área preparada para ligar requisitos de materiais ao ciclo de vida do projeto e à checklist de desmantelamento.")}</p></div><Badge variant={dismantlingReady === dismantling.length ? "default" : "outline"}>{dismantlingReady}/{dismantling.length} {t("controlos prontos")}</Badge></div></CardHeader><CardContent className="space-y-4"><div className="grid gap-3 md:grid-cols-4">{["Pré-projeto", "Construção", "Operação", "Desmantelamento"].map((phase, index) => <div key={phase} className="rounded-xl border border-border bg-muted/20 p-4"><div className="mb-3 flex size-8 items-center justify-center rounded-full bg-primary/15 text-primary"><FlaskConical className="size-4" /></div><p className="font-semibold">{index + 1}. {t(phase)}</p><p className="mt-2 text-xs leading-5 text-muted-foreground">{t("Requisitos, evidências e responsáveis a validar no âmbito do projeto.")}</p></div>)}</div><div className="rounded-xl border border-border"><div className="border-b border-border bg-muted/20 p-4"><p className="font-semibold">{t("Checklist de desmantelamento")}</p><p className="mt-1 text-xs text-muted-foreground">{t("Marque apenas controlos com evidência documental; o estado é um rascunho por projeto.")}</p></div><div className="divide-y divide-border">{dismantling.map(item => <label key={item.id} className="flex cursor-pointer items-start gap-3 p-4 transition-colors hover:bg-muted/20"><Checkbox checked={item.ready} onCheckedChange={() => toggleDismantling(item.id)} className="mt-1" /><div className="min-w-0 flex-1"><div className="flex flex-wrap items-center gap-2"><span className="stand-mono text-xs text-muted-foreground">{item.id}</span><span className="font-medium text-foreground">{t(item.title)}</span>{item.ready && <Badge variant="default" className="text-[10px]">{t("Pronto")}</Badge>}</div><p className="mt-1 text-xs text-muted-foreground">{t("Responsável:")} {t(item.owner)} · {t("Evidência:")} {t(item.evidence)}</p></div></label>)}</div></div><div className="flex items-start gap-2 rounded-xl border border-amber-500/25 bg-amber-500/5 p-4 text-sm text-muted-foreground"><Info className="mt-0.5 size-4 shrink-0 text-amber-600" /><span>{t("Esta checklist é uma base de trabalho: não substitui o plano de desmantelamento, os requisitos legais, a avaliação de riscos nem a validação do operador autorizado.")}</span></div></CardContent></Card></TabsContent>
        </Tabs>
      </div>
    </AppLayout>
  );
}
