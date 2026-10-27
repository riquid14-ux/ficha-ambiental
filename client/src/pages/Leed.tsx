import { ChangeEvent, useEffect, useMemo, useRef, useState } from "react";
import { useLanguage } from "@/contexts/LanguageContext";
import { useProject } from "@/contexts/ProjectContext";
import AppLayout from "@/components/AppLayout";
import { StandPageHeader } from "@/components/stand/StandPageHeader";
import { useBrandImage } from "@/hooks/useBrandImage";
import { LeedBuildingExplorer, BUILDING_AREAS } from "@/components/leed/LeedBuildingExplorer";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Progress } from "@/components/ui/progress";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { trpc } from "@/lib/trpc";
import { toast } from "sonner";
import { AlertTriangle, ArrowUpRight, Bot, Boxes, CheckCircle2, CircleDashed, FileSearch, FileUp, FolderOpen, Layers3, LoaderCircle, Plus, ShieldCheck, Upload, XCircle } from "lucide-react";

type TechnicalStatus = "not_assessed" | "evidence_pending" | "under_review" | "conform" | "non_conform" | "not_applicable";
type ReviewStatus = "conform" | "non_conform" | "evidence_pending" | "not_applicable";
const ALLOWED_PROJECTS = new Set(["SIN02", "SIN03", "SIN04", "SIN05", "SIN06", "SIN07"]);

const technicalPresentation: Record<TechnicalStatus, { label: string; className: string; icon: typeof CircleDashed }> = {
  not_assessed: { label: "Não avaliado", className: "border-slate-400/30 bg-slate-500/10 text-slate-600 dark:text-slate-300", icon: CircleDashed },
  evidence_pending: { label: "Evidência pendente", className: "border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300", icon: AlertTriangle },
  under_review: { label: "Em revisão", className: "border-blue-500/30 bg-blue-500/10 text-blue-700 dark:text-blue-300", icon: FileSearch },
  conform: { label: "Conforme", className: "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300", icon: CheckCircle2 },
  non_conform: { label: "Não conforme", className: "border-red-500/30 bg-red-500/10 text-red-700 dark:text-red-300", icon: XCircle },
  not_applicable: { label: "Não aplicável", className: "border-slate-400/30 bg-slate-500/10 text-slate-600 dark:text-slate-300", icon: CircleDashed },
};

function points(value: unknown) {
  const parsed = Number.parseFloat(String(value ?? "").replace(",", "."));
  return Number.isFinite(parsed) ? parsed : 0;
}

function fileToBase64(file: File) {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => typeof reader.result === "string" ? resolve(reader.result.split(",")[1] || "") : reject(new Error("Não foi possível ler o ficheiro."));
    reader.onerror = () => reject(new Error("Não foi possível ler o ficheiro."));
    reader.readAsDataURL(file);
  });
}

function TechnicalBadge({ status }: { status: TechnicalStatus }) {
  const presentation = technicalPresentation[status] || technicalPresentation.not_assessed;
  const Icon = presentation.icon;
  return <Badge variant="outline" className={`gap-1.5 whitespace-nowrap font-medium ${presentation.className}`}><Icon className="h-3.5 w-3.5" />{presentation.label}</Badge>;
}

export default function Leed() {
  const { t } = useLanguage();
  const { activeProject } = useProject();
  const image = useBrandImage("certificacoes");
  const utils = trpc.useUtils();
  const activeProjectId = activeProject?.id || 0;
  const supportedProject = !!activeProject && ALLOWED_PROJECTS.has(activeProject.code);
  const [selectedCertificationId, setSelectedCertificationId] = useState<number | undefined>();
  const [tab, setTab] = useState("scorecard");
  const [area, setArea] = useState("estrutura");
  const [newCertificationOpen, setNewCertificationOpen] = useState(false);
  const [newMaterialOpen, setNewMaterialOpen] = useState(false);
  const [certificationDraft, setCertificationDraft] = useState({ name: "", leedSystem: "LEED v4 BD+C: Data Centers", targetLevel: "platinum" as "certified" | "silver" | "gold" | "platinum", templateCertificationId: "" });
  const [materialDraft, setMaterialDraft] = useState({ elementName: "", materialFamily: "", productName: "", manufacturer: "", supplier: "", creditIds: [] as number[] });
  const [reviewDrafts, setReviewDrafts] = useState<Record<number, { status: ReviewStatus; conclusion: string }>>({});
  const importInputRef = useRef<HTMLInputElement>(null);

  const workspaceQuery = trpc.leed.workspace.useQuery(
    { projectId: activeProjectId, certificationId: selectedCertificationId },
    { enabled: supportedProject && activeProjectId > 0 },
  );
  const workspace = workspaceQuery.data;
  const certification = workspace?.certification;
  const credits = workspace?.credits || [];
  const materials = workspace?.materials || [];
  const documentsByMaterial: Record<number, any[]> = workspace?.documentsByMaterial || {};

  useEffect(() => {
    setSelectedCertificationId(undefined);
    setArea("estrutura");
  }, [activeProjectId]);

  const createCertification = trpc.leed.create.useMutation({
    onSuccess: ({ id }) => { setNewCertificationOpen(false); setSelectedCertificationId(id); toast.success(t("Certificação LEED criada")); utils.leed.workspace.invalidate(); },
    onError: (error) => toast.error(error.message),
  });
  const importScorecard = trpc.leed.importScorecard.useMutation({
    onSuccess: ({ id, creditCount, summary }) => { setSelectedCertificationId(id); toast.success(t("Scorecard importado: {count} itens").replace("{count}", String(creditCount))); utils.leed.workspace.invalidate(); console.info("LEED scorecard summary", summary); },
    onError: (error) => toast.error(error.message),
  });
  const updateCredit = trpc.leed.updateCredit.useMutation({
    onSuccess: () => utils.leed.workspace.invalidate(),
    onError: (error) => toast.error(error.message),
  });
  const createMaterial = trpc.leed.createMaterial.useMutation({
    onSuccess: () => { setNewMaterialOpen(false); setMaterialDraft({ elementName: "", materialFamily: "", productName: "", manufacturer: "", supplier: "", creditIds: [] }); toast.success(t("Material adicionado ao dossiê")); utils.leed.workspace.invalidate(); },
    onError: (error) => toast.error(error.message),
  });
  const uploadDocument = trpc.leed.uploadMaterialDocument.useMutation({
    onSuccess: () => { toast.success(t("PDF anexado ao dossiê")); utils.leed.workspace.invalidate(); },
    onError: (error) => toast.error(error.message),
  });
  const analyseDocument = trpc.leed.analyseMaterialDocument.useMutation({
    onSuccess: () => { toast.success(t("Leitura técnica concluída — aguarda decisão humana")); utils.leed.workspace.invalidate(); },
    onError: (error) => toast.error(error.message),
  });
  const reviewMaterial = trpc.leed.reviewMaterial.useMutation({
    onSuccess: () => { toast.success(t("Decisão técnica registada")); utils.leed.workspace.invalidate(); },
    onError: (error) => toast.error(error.message),
  });

  const totals = useMemo(() => {
    const selected = credits.filter((credit: any) => credit.selectedForTarget);
    const targetPoints = selected.reduce((total: number, credit: any) => total + points(credit.platinumScenarioPoints || credit.availablePoints), 0);
    const critical = credits.filter((credit: any) => String(credit.deliveryStatus || "").toUpperCase().includes("CRITICAL")).length;
    const prerequisites = credits.filter((credit: any) => credit.creditType === "prerequisite").length;
    const materialConform = materials.filter((material: any) => material.technicalStatus === "conform").length;
    return { targetPoints, critical, prerequisites, materialConform, materialPercent: materials.length ? Math.round((materialConform / materials.length) * 100) : 0 };
  }, [credits, materials]);

  const creditsByCategory = useMemo(() => {
    const result = new Map<string, any[]>();
    for (const credit of credits) result.set(credit.category, [...(result.get(credit.category) || []), credit]);
    return Array.from(result.entries());
  }, [credits]);
  const materialArea = BUILDING_AREAS.find(item => item.id === area) || BUILDING_AREAS[0];
  const filteredMaterials = materials.filter((material: any) => material.buildingArea === area);

  async function handleImport(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    if (!file.name.toLowerCase().endsWith(".csv") || file.size > 2 * 1024 * 1024) { toast.error(t("Selecione um CSV até 2 MB.")); return; }
    try {
      const data = await fileToBase64(file);
      importScorecard.mutate({ projectId: activeProjectId, filename: file.name, data, targetLevel: "platinum" });
    } catch (error) { toast.error(error instanceof Error ? error.message : t("Não foi possível ler o CSV.")); }
  }

  async function handleDocumentUpload(materialId: number, event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    if (!file.name.toLowerCase().endsWith(".pdf") || file.size > 12 * 1024 * 1024) { toast.error(t("Selecione um PDF válido até 12 MB.")); return; }
    try {
      uploadDocument.mutate({ materialId, documentType: "datasheet", filename: file.name, data: await fileToBase64(file) });
    } catch (error) { toast.error(error instanceof Error ? error.message : t("Não foi possível ler o PDF.")); }
  }

  if (!supportedProject) {
    return <AppLayout><div className="mx-auto max-w-3xl py-12"><Card><CardContent className="p-8 text-center"><ShieldCheck className="mx-auto mb-4 h-10 w-10 text-primary" /><h1 className="text-xl font-semibold text-foreground">{t("LEED BD+C — disponível nos projetos SIN02–SIN07")}</h1><p className="mx-auto mt-3 max-w-xl text-sm leading-6 text-muted-foreground">{t("Selecione um projeto de construção para gerir a certificação, os créditos, os materiais e as evidências técnicas. SIN01 mantém o processo de certificações de operação.")}</p></CardContent></Card></div></AppLayout>;
  }

  return (
    <AppLayout>
      <div className="space-y-6 pb-8 stand-page-enter">
        <StandPageHeader eyebrow={`STAND · LEED BD+C · ${activeProject?.code || ""}`} title={t("Certificação LEED e dossiê de materiais")} description={t("Planeie o scorecard, decomponha o edifício por sistema e construa evidência técnica rastreável para cada decisão de material.")} context={activeProject?.name || ""} tone="governance" image={image.url} imagePosition={image.position} imageMode={image.mode} />

        <input ref={importInputRef} type="file" accept=".csv,text/csv" className="sr-only" onChange={handleImport} />
        <section className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border bg-card p-4 shadow-sm">
          <div className="min-w-0"><p className="stand-kicker text-primary">{t("Processo por projeto")}</p><p className="mt-1 text-sm text-muted-foreground">{t("Cada scorecard é isolado por projeto; o CSV de origem, decisões e anexos ficam auditados.")}</p></div>
          <div className="flex flex-wrap items-center gap-2">
            {workspace?.certifications?.length ? <Select value={String(certification?.id || "")} onValueChange={(value) => setSelectedCertificationId(Number(value))}><SelectTrigger className="w-[230px]"><SelectValue placeholder={t("Selecionar certificação")} /></SelectTrigger><SelectContent>{workspace.certifications.map((item: any) => <SelectItem key={item.id} value={String(item.id)}>{item.name}</SelectItem>)}</SelectContent></Select> : null}
            <Button variant="outline" onClick={() => importInputRef.current?.click()} disabled={importScorecard.isPending}><Upload className="mr-2 h-4 w-4" />{t("Importar scorecard CSV")}</Button>
            <Dialog open={newCertificationOpen} onOpenChange={setNewCertificationOpen}><DialogTrigger asChild><Button><Plus className="mr-2 h-4 w-4" />{t("Nova certificação")}</Button></DialogTrigger><DialogContent className="max-w-xl"><DialogHeader><DialogTitle>{t("Iniciar certificação LEED")}</DialogTitle><DialogDescription>{t("Defina a versão, o nível-alvo e, se existir, copie apenas a estrutura de um scorecard deste projeto para escolher os créditos aplicáveis.")}</DialogDescription></DialogHeader><div className="space-y-4 py-2"><div><label className="text-sm font-medium">{t("Nome da certificação")}</label><Input className="mt-1.5" value={certificationDraft.name} onChange={e => setCertificationDraft(value => ({ ...value, name: e.target.value }))} placeholder={t("Ex.: SIN03 · LEED BD+C 2026")} /></div><div className="grid gap-4 sm:grid-cols-2"><div><label className="text-sm font-medium">{t("Sistema / versão LEED")}</label><Input className="mt-1.5" value={certificationDraft.leedSystem} onChange={e => setCertificationDraft(value => ({ ...value, leedSystem: e.target.value }))} /></div><div><label className="text-sm font-medium">{t("Nível-alvo")}</label><Select value={certificationDraft.targetLevel} onValueChange={(value: any) => setCertificationDraft(draft => ({ ...draft, targetLevel: value }))}><SelectTrigger className="mt-1.5"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="certified">Certified</SelectItem><SelectItem value="silver">Silver</SelectItem><SelectItem value="gold">Gold</SelectItem><SelectItem value="platinum">Platinum</SelectItem></SelectContent></Select></div></div>{workspace?.certifications?.length ? <div><label className="text-sm font-medium">{t("Estrutura de scorecard")}</label><Select value={certificationDraft.templateCertificationId || "blank"} onValueChange={value => setCertificationDraft(draft => ({ ...draft, templateCertificationId: value === "blank" ? "" : value }))}><SelectTrigger className="mt-1.5"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="blank">{t("Começar sem créditos")}</SelectItem>{workspace.certifications.map((item: any) => <SelectItem key={item.id} value={String(item.id)}>{t("Copiar estrutura de:")} {item.name}</SelectItem>)}</SelectContent></Select></div> : null}<p className="rounded-xl border border-primary/20 bg-primary/5 p-3 text-xs leading-5 text-muted-foreground">{t("Ao copiar, são copiadas as categorias e requisitos, mas não os estados de entrega, links ACC, responsáveis ou conformidades. Cada projeto começa sem decisão técnica.")}</p><Button className="w-full" disabled={!certificationDraft.name.trim() || createCertification.isPending} onClick={() => createCertification.mutate({ projectId: activeProjectId, name: certificationDraft.name.trim(), leedSystem: certificationDraft.leedSystem.trim(), targetLevel: certificationDraft.targetLevel, templateCertificationId: certificationDraft.templateCertificationId ? Number(certificationDraft.templateCertificationId) : undefined })}>{createCertification.isPending && <LoaderCircle className="mr-2 h-4 w-4 animate-spin" />}{t("Criar certificação")}</Button></div></DialogContent></Dialog>
          </div>
        </section>

        {workspaceQuery.isLoading ? <div className="grid gap-4 md:grid-cols-4"><div className="h-28 animate-pulse rounded-2xl bg-muted" /><div className="h-28 animate-pulse rounded-2xl bg-muted" /><div className="h-28 animate-pulse rounded-2xl bg-muted" /><div className="h-28 animate-pulse rounded-2xl bg-muted" /></div> : !certification ? <Card className="border-dashed"><CardContent className="p-10 text-center"><FolderOpen className="mx-auto mb-4 h-10 w-10 text-primary" /><h2 className="text-lg font-semibold">{t("Ainda não existe um scorecard neste projeto")}</h2><p className="mx-auto mt-2 max-w-xl text-sm leading-6 text-muted-foreground">{t("Importe o scorecard CSV recebido da equipa LEED ou inicie uma certificação para configurar os créditos aplicáveis. O ficheiro de origem não é alterado.")}</p><Button className="mt-5" onClick={() => importInputRef.current?.click()}><Upload className="mr-2 h-4 w-4" />{t("Importar scorecard")}</Button></CardContent></Card> : <>
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <Card className="stand-metric-card"><CardContent className="p-4"><p className="text-xs font-semibold uppercase tracking-[.12em] text-muted-foreground">{t("Meta selecionada")}</p><p className="mt-2 text-3xl font-semibold text-foreground">{totals.targetPoints}</p><p className="mt-1 text-xs text-muted-foreground">{t("pontos no cenário Platinum")}</p></CardContent></Card>
            <Card className="stand-metric-card"><CardContent className="p-4"><p className="text-xs font-semibold uppercase tracking-[.12em] text-muted-foreground">{t("Pontos críticos")}</p><p className="mt-2 text-3xl font-semibold text-red-600 dark:text-red-400">{totals.critical}</p><p className="mt-1 text-xs text-muted-foreground">{t("estado de entrega indicado no CSV")}</p></CardContent></Card>
            <Card className="stand-metric-card"><CardContent className="p-4"><p className="text-xs font-semibold uppercase tracking-[.12em] text-muted-foreground">{t("Pré-requisitos")}</p><p className="mt-2 text-3xl font-semibold text-foreground">{totals.prerequisites}</p><p className="mt-1 text-xs text-muted-foreground">{t("a verificar antes da submissão")}</p></CardContent></Card>
            <Card className="stand-metric-card"><CardContent className="p-4"><p className="text-xs font-semibold uppercase tracking-[.12em] text-muted-foreground">{t("Materiais conformes")}</p><p className="mt-2 text-3xl font-semibold text-foreground">{totals.materialPercent}%</p><Progress value={totals.materialPercent} className="mt-3" /><p className="mt-1 text-xs text-muted-foreground">{totals.materialConform}/{materials.length} {t("com decisão humana")}</p></CardContent></Card>
          </div>

          <Tabs value={tab} onValueChange={setTab} className="space-y-4"><TabsList className="h-auto flex-wrap rounded-xl border border-border bg-muted/40 p-1.5"><TabsTrigger value="scorecard">{t("Scorecard")}</TabsTrigger><TabsTrigger value="building">{t("Edifício e materiais")}</TabsTrigger><TabsTrigger value="evidence">{t("Evidência e revisão")}</TabsTrigger></TabsList>
            <TabsContent value="scorecard" className="space-y-4"><Card><CardHeader className="border-b border-border"><div className="flex flex-wrap items-start justify-between gap-3"><div><CardTitle>{certification.name}</CardTitle><p className="mt-1 text-sm text-muted-foreground">{certification.leedSystem} · {certification.targetLevel} · {certification.sourceFilename ? `${t("importado de")} ${certification.sourceFilename}` : t("configuração manual")}</p></div><Badge variant="outline">{credits.length} {t("itens")}</Badge></div></CardHeader><CardContent className="space-y-5 p-4 md:p-6">{creditsByCategory.map(([category, categoryCredits]) => { const categoryPoints = categoryCredits.filter((credit: any) => credit.selectedForTarget).reduce((total: number, credit: any) => total + points(credit.platinumScenarioPoints || credit.availablePoints), 0); return <section key={category} className="overflow-hidden rounded-2xl border border-border"><div className="flex flex-wrap items-center justify-between gap-3 border-b border-border bg-muted/35 px-4 py-3"><div className="flex items-center gap-2"><ShieldCheck className="h-4 w-4 text-primary" /><h2 className="font-semibold text-foreground">{category}</h2><span className="text-xs text-muted-foreground">{categoryCredits.length} {t("itens")}</span></div><Badge variant="secondary">{categoryPoints} {t("pontos selecionados")}</Badge></div><div className="divide-y divide-border">{categoryCredits.map((credit: any) => <article key={credit.id} className="grid gap-3 p-4 lg:grid-cols-[minmax(0,1fr)_auto] lg:items-center"><div className="min-w-0"><div className="flex flex-wrap items-center gap-2"><span className="stand-mono text-xs text-muted-foreground">{credit.itemCode || "—"}</span><Badge variant="outline" className="text-[10px]">{credit.creditType === "prerequisite" ? t("Pré-requisito") : credit.creditType === "project_information" ? t("Informação de projeto") : t("Crédito")}</Badge>{credit.availablePointsLabel && <span className="text-xs text-muted-foreground">{credit.availablePointsLabel}</span>}<Badge variant="outline" className={String(credit.deliveryStatus || "").toUpperCase().includes("CRITICAL") ? "border-red-500/30 bg-red-500/10 text-red-700 dark:text-red-300" : "text-muted-foreground"}>{credit.deliveryStatus || t("Sem estado de entrega")}</Badge></div><p className="mt-2 font-semibold text-foreground">{credit.title}</p><p className="mt-1 line-clamp-2 text-sm leading-5 text-muted-foreground">{credit.requirements || credit.deliverables || t("Sem requisito descritivo no ficheiro de origem.")}</p><div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground"><span>{t("Responsável:")} {credit.responsibleParty || "—"}</span><span>{t("Evidência ACC:")} {credit.sourceEvidenceUrl ? <a href={credit.sourceEvidenceUrl} target="_blank" rel="noreferrer" className="font-medium text-primary hover:underline">{t("Abrir ligação")} <ArrowUpRight className="inline h-3 w-3" /></a> : t("não indicada")}</span></div></div><label className="flex cursor-pointer items-center justify-self-start gap-2 rounded-xl border border-border bg-card px-3 py-2.5 text-sm font-medium hover:bg-muted/50 lg:justify-self-end"><Checkbox checked={!!credit.selectedForTarget} disabled={updateCredit.isPending} onCheckedChange={(checked) => updateCredit.mutate({ creditId: credit.id, selectedForTarget: checked === true })} />{t("Incluir na meta")}</label></article>)}</div></section>})}</CardContent></Card></TabsContent>
            <TabsContent value="building" className="space-y-4"><LeedBuildingExplorer activeArea={area} onAreaChange={setArea} /><Card><CardHeader className="border-b border-border"><div className="flex flex-wrap items-start justify-between gap-3"><div><div className="flex items-center gap-2"><span className="h-3 w-3 rounded-sm" style={{ backgroundColor: materialArea.color }} /><CardTitle>{materialArea.label}</CardTitle></div><p className="mt-1 text-sm text-muted-foreground">{materialArea.detail} · {t("cada peça cria uma ligação explícita a um ou mais créditos LEED.")}</p></div><Dialog open={newMaterialOpen} onOpenChange={setNewMaterialOpen}><DialogTrigger asChild><Button><Plus className="mr-2 h-4 w-4" />{t("Adicionar material")}</Button></DialogTrigger><DialogContent className="max-w-2xl"><DialogHeader><DialogTitle>{t("Adicionar material ao edifício")}</DialogTitle><DialogDescription>{t("Crie o dossiê do elemento, relacione-o aos créditos e anexe depois os documentos técnicos em PDF.")}</DialogDescription></DialogHeader><div className="space-y-4 py-2"><div className="grid gap-4 sm:grid-cols-2"><div><label className="text-sm font-medium">{t("Elemento")}</label><Input className="mt-1.5" value={materialDraft.elementName} onChange={e => setMaterialDraft(draft => ({ ...draft, elementName: e.target.value }))} placeholder={t("Ex.: Painel de fachada norte")} /></div><div><label className="text-sm font-medium">{t("Família de material")}</label><Input className="mt-1.5" value={materialDraft.materialFamily} onChange={e => setMaterialDraft(draft => ({ ...draft, materialFamily: e.target.value }))} placeholder={t("Ex.: Painel sanduíche")}/></div><div><label className="text-sm font-medium">{t("Produto / referência")}</label><Input className="mt-1.5" value={materialDraft.productName} onChange={e => setMaterialDraft(draft => ({ ...draft, productName: e.target.value }))} /></div><div><label className="text-sm font-medium">{t("Fabricante")}</label><Input className="mt-1.5" value={materialDraft.manufacturer} onChange={e => setMaterialDraft(draft => ({ ...draft, manufacturer: e.target.value }))} /></div></div><div><label className="text-sm font-medium">{t("Créditos relacionados")}</label><ScrollArea className="mt-1.5 h-44 rounded-xl border border-border p-3"><div className="space-y-2">{credits.filter((credit: any) => credit.creditType !== "project_information").map((credit: any) => <label key={credit.id} className="flex cursor-pointer items-start gap-2 rounded-lg p-2 hover:bg-muted/50"><Checkbox className="mt-0.5" checked={materialDraft.creditIds.includes(credit.id)} onCheckedChange={(checked) => setMaterialDraft(draft => ({ ...draft, creditIds: checked === true ? [...draft.creditIds, credit.id] : draft.creditIds.filter(id => id !== credit.id) }))} /><span className="min-w-0 text-sm"><span className="font-medium">{credit.itemCode || credit.title}</span><span className="block truncate text-xs text-muted-foreground">{credit.title}</span></span></label>)}</div></ScrollArea></div><Button className="w-full" disabled={!materialDraft.elementName.trim() || materialDraft.creditIds.length === 0 || createMaterial.isPending} onClick={() => createMaterial.mutate({ certificationId: certification.id, buildingArea: area, elementName: materialDraft.elementName.trim(), materialFamily: materialDraft.materialFamily.trim() || undefined, productName: materialDraft.productName.trim() || undefined, manufacturer: materialDraft.manufacturer.trim() || undefined, supplier: materialDraft.supplier.trim() || undefined, creditIds: materialDraft.creditIds })}>{createMaterial.isPending && <LoaderCircle className="mr-2 h-4 w-4 animate-spin" />}{t("Criar dossiê de material")}</Button></div></DialogContent></Dialog></div></CardHeader><CardContent className="p-4 md:p-6">{filteredMaterials.length === 0 ? <div className="rounded-2xl border border-dashed border-border bg-muted/25 p-10 text-center"><Boxes className="mx-auto mb-3 h-8 w-8 text-primary" /><p className="font-semibold">{t("Ainda não existem materiais nesta área")}</p><p className="mt-1 text-sm text-muted-foreground">{t("Selecione outra peça do edifício ou adicione o primeiro elemento a este sistema.")}</p></div> : <div className="grid gap-4 lg:grid-cols-2">{filteredMaterials.map((material: any) => <MaterialCard key={material.id} material={material} credits={credits} documents={documentsByMaterial[material.id] || []} reviewDraft={reviewDrafts[material.id] || { status: "evidence_pending", conclusion: "" }} onReviewChange={(value) => setReviewDrafts(current => ({ ...current, [material.id]: { ...(current[material.id] || { status: "evidence_pending", conclusion: "" }), ...value } }))} onUpload={handleDocumentUpload} onAnalyse={(documentId) => analyseDocument.mutate({ documentId })} analysingId={analyseDocument.variables?.documentId} analysisPending={analyseDocument.isPending} onReview={() => { const draft = reviewDrafts[material.id] || { status: "evidence_pending" as const, conclusion: "" }; reviewMaterial.mutate({ materialId: material.id, technicalStatus: draft.status, conclusion: draft.conclusion }); }} reviewPending={reviewMaterial.isPending} />)}</div>}</CardContent></Card></TabsContent>
            <TabsContent value="evidence" className="space-y-4"><Card><CardHeader><CardTitle>{t("Método de decisão técnica")}</CardTitle><p className="text-sm leading-6 text-muted-foreground">{t("A aplicação separa rigorosamente o estado de entrega do scorecard da conformidade do produto. A IA extrai afirmações dos PDFs; a decisão final é sempre registada por uma pessoa autorizada.")}</p></CardHeader><CardContent className="grid gap-3 md:grid-cols-3"><div className="rounded-2xl border border-border p-4"><FileUp className="mb-3 h-5 w-5 text-primary" /><p className="font-semibold">1. {t("Anexar evidência")}</p><p className="mt-1 text-sm leading-5 text-muted-foreground">{t("Datasheet, EPD, HPD, declaração ou relatório de ensaio em PDF privado.")}</p></div><div className="rounded-2xl border border-border p-4"><Bot className="mb-3 h-5 w-5 text-primary" /><p className="font-semibold">2. {t("Extrair sem certificar")}</p><p className="mt-1 text-sm leading-5 text-muted-foreground">{t("A análise identifica apenas evidência explícita, lacunas, referências e confiança.")}</p></div><div className="rounded-2xl border border-border p-4"><ShieldCheck className="mb-3 h-5 w-5 text-primary" /><p className="font-semibold">3. {t("Validar e auditar")}</p><p className="mt-1 text-sm leading-5 text-muted-foreground">{t("Administração, Dono de Obra ou PM regista a conclusão e mantém o histórico de auditoria.")}</p></div></CardContent></Card></TabsContent>
          </Tabs>
        </>}
      </div>
    </AppLayout>
  );
}

function MaterialCard({ material, credits, documents, reviewDraft, onReviewChange, onUpload, onAnalyse, analysingId, analysisPending, onReview, reviewPending }: { material: any; credits: any[]; documents: any[]; reviewDraft: { status: ReviewStatus; conclusion: string }; onReviewChange: (value: Partial<{ status: ReviewStatus; conclusion: string }>) => void; onUpload: (materialId: number, event: ChangeEvent<HTMLInputElement>) => void; onAnalyse: (documentId: number) => void; analysingId?: number; analysisPending: boolean; onReview: () => void; reviewPending: boolean }) {
  const { t } = useLanguage();
  const linkedIds = (() => { try { return JSON.parse(material.creditIdsJson || "[]") as number[]; } catch { return []; } })();
  const linkedCredits = credits.filter((credit: any) => linkedIds.includes(credit.id));
  const status = material.technicalStatus as TechnicalStatus;
  return <article className="overflow-hidden rounded-2xl border border-border bg-card"><div className="flex flex-wrap items-start justify-between gap-3 border-b border-border bg-muted/25 p-4"><div className="min-w-0"><p className="text-xs font-semibold uppercase tracking-[.12em] text-muted-foreground">{material.materialFamily || t("Material")}</p><h3 className="mt-1 truncate font-semibold text-foreground">{material.elementName}</h3><p className="mt-1 text-sm text-muted-foreground">{material.productName || t("Produto por identificar")}{material.manufacturer ? ` · ${material.manufacturer}` : ""}</p></div><TechnicalBadge status={status} /></div><div className="space-y-4 p-4"><div><p className="mb-2 text-xs font-semibold uppercase tracking-[.12em] text-muted-foreground">{t("Créditos relacionados")}</p><div className="flex flex-wrap gap-1.5">{linkedCredits.map((credit: any) => <Badge key={credit.id} variant="secondary" className="max-w-full truncate text-xs">{credit.itemCode || credit.title}</Badge>)}</div></div><div><div className="mb-2 flex items-center justify-between"><p className="text-xs font-semibold uppercase tracking-[.12em] text-muted-foreground">{t("Dossiê documental")}</p><label className="cursor-pointer"><input type="file" accept="application/pdf,.pdf" className="sr-only" onChange={(event) => onUpload(material.id, event)} /><span className="inline-flex items-center rounded-lg border border-border px-2.5 py-1.5 text-xs font-semibold text-foreground transition-colors hover:bg-muted"><Upload className="mr-1.5 h-3.5 w-3.5" />{t("Anexar PDF")}</span></label></div>{documents.length ? <div className="space-y-2">{documents.map((document: any) => { const analysis = (() => { try { return document.analysisJson ? JSON.parse(document.analysisJson) : null; } catch { return null; } })(); return <div key={document.id} className="rounded-xl border border-border p-3"><div className="flex flex-wrap items-center justify-between gap-2"><a href={document.url || `/api/storage/object/${document.fileKey}`} target="_blank" rel="noreferrer" className="min-w-0 truncate text-sm font-medium text-primary hover:underline">{document.filename}</a><Badge variant="outline" className="text-[10px]">{document.documentType}</Badge></div><div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">{document.analysisStatus === "completed" && <span>{analysis?.evidenceAssessment === "supports_part_of_requirement" ? t("Evidência parcial identificada") : analysis?.evidenceAssessment === "does_not_support_requirement" ? t("Lacuna identificada") : t("Evidência ambígua")} · {analysis?.confidence ?? 0}% {t("confiança")}</span>}{document.analysisStatus !== "completed" && <Button size="sm" variant="outline" className="h-7 text-xs" disabled={analysisPending} onClick={() => onAnalyse(document.id)}>{analysisPending && analysingId === document.id ? <LoaderCircle className="mr-1.5 h-3.5 w-3.5 animate-spin" /> : <Bot className="mr-1.5 h-3.5 w-3.5" />}{t("Ler evidência")}</Button>}</div>{analysis?.documentSummary && <p className="mt-2 text-xs leading-5 text-muted-foreground">{analysis.documentSummary}</p>}</div> })}</div> : <p className="rounded-xl border border-dashed border-border px-3 py-4 text-center text-xs text-muted-foreground">{t("Nenhum documento anexado.")}</p>}</div><div className="rounded-xl border border-border bg-muted/20 p-3"><p className="mb-2 text-xs font-semibold uppercase tracking-[.12em] text-muted-foreground">{t("Decisão humana")}</p><Select value={reviewDraft.status} onValueChange={(value: ReviewStatus) => onReviewChange({ status: value })}><SelectTrigger className="h-9"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="evidence_pending">{t("Evidência pendente")}</SelectItem><SelectItem value="conform">{t("Conforme")}</SelectItem><SelectItem value="non_conform">{t("Não conforme")}</SelectItem><SelectItem value="not_applicable">{t("Não aplicável")}</SelectItem></SelectContent></Select><Textarea className="mt-2 min-h-20 text-sm" placeholder={t("Conclusão, condição, referência documental e limitações da decisão…")} value={reviewDraft.conclusion} onChange={event => onReviewChange({ conclusion: event.target.value })} /><Button className="mt-2 w-full" size="sm" disabled={reviewDraft.conclusion.trim().length < 15 || reviewPending} onClick={onReview}>{t("Registar decisão")}</Button></div></div></article>;
}
