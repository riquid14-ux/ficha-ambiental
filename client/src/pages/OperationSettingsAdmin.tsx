import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import InfrastructureSettingsSection from "@/components/InfrastructureSettingsSection";
import OperationImportMappingSettings from "@/components/OperationImportMappingSettings";
import { useProject } from "@/contexts/ProjectContext";
import { useLanguage } from "@/contexts/LanguageContext";
import { trpc } from "@/lib/trpc";
import { Activity, BadgeEuro, Calculator, Database, Factory, Gauge, Leaf, MapPin, Save, Settings2, Sparkles, Waves } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { isOperationProject } from "@shared/project-modules";

type NumericKey = "electricityCarbonFactorKgKwh" | "waterPotableCarbonFactorKgM3" | "waterIndustrialCarbonFactorKgM3" | "maxPue" | "maxSeawaterReturnTempC" | "minSeawaterFlowLps" | "maxSeawaterFlowLps" | "maxSeawaterDeltaTK" | "electricityPriceEurKwh" | "waterPriceEurM3" | "annualMaintenanceBudgetEur" | "targetPue" | "targetWueLkwh" | "forecastHorizonDays";
type Draft = Record<NumericKey, string>;

type SettingsSectionDefinition = {
  id: string;
  label: string;
  icon: typeof Leaf;
  title: string;
  description: string;
  fields: Array<{ key: NumericKey; label: string; unit: string; note: string }>;
};

const emptyDraft: Draft = { electricityCarbonFactorKgKwh: "", waterPotableCarbonFactorKgM3: "", waterIndustrialCarbonFactorKgM3: "", maxPue: "", maxSeawaterReturnTempC: "", minSeawaterFlowLps: "", maxSeawaterFlowLps: "", maxSeawaterDeltaTK: "", electricityPriceEurKwh: "", waterPriceEurM3: "", annualMaintenanceBudgetEur: "", targetPue: "", targetWueLkwh: "", forecastHorizonDays: "" };
const illustrativeDraft: Draft = { electricityCarbonFactorKgKwh: "0.25", waterPotableCarbonFactorKgM3: "0.35", waterIndustrialCarbonFactorKgM3: "0.20", maxPue: "1.25", maxSeawaterReturnTempC: "25", minSeawaterFlowLps: "100", maxSeawaterFlowLps: "130", maxSeawaterDeltaTK: "6", electricityPriceEurKwh: "0.18", waterPriceEurM3: "2.5", annualMaintenanceBudgetEur: "250000", targetPue: "1.20", targetWueLkwh: "0.30", forecastHorizonDays: "90" };

const strategyLabels: Record<string, string> = { agua_mar: "Água do mar", chiller: "Chiller", hibrido_adiabatico: "Híbrido adiabático", torres_evaporativas: "Torres evaporativas", outro: "Outro" };
const sections: SettingsSectionDefinition[] = [
  { id: "eficiencia", label: "Eficiência", icon: Gauge, title: "Metas de eficiência e sustentabilidade", description: "Defina a referência que o cockpit usa para comparar o desempenho medido e as previsões.", fields: [
    { key: "targetPue", label: "PUE objetivo", unit: "rácio", note: "Meta operacional para comparar eficiência energética." },
    { key: "targetWueLkwh", label: "WUE objetivo", unit: "L/kWh TI", note: "Meta de uso de água por energia TI." },
    { key: "maxPue", label: "PUE máximo", unit: "rácio", note: "Limite que ativa alerta apenas em modo aprovado." },
    { key: "electricityCarbonFactorKgKwh", label: "Fator de eletricidade", unit: "kg CO₂e/kWh", note: "Converte energia em carbono e CUE." },
    { key: "waterPotableCarbonFactorKgM3", label: "Fator de água potável", unit: "kg CO₂e/m³", note: "Usado em análise de ciclo de vida." },
    { key: "waterIndustrialCarbonFactorKgM3", label: "Fator de água industrial", unit: "kg CO₂e/m³", note: "Usado em análise de ciclo de vida." },
  ] },
  { id: "mar", label: "Água do mar", icon: Waves, title: "Circuito de captação e descarga", description: "Centralize os limites ambientais e de operação do sistema de arrefecimento por água do mar.", fields: [
    { key: "maxSeawaterReturnTempC", label: "Temperatura máxima de descarga", unit: "°C", note: "Limite de licença ou operação aprovado." },
    { key: "minSeawaterFlowLps", label: "Caudal mínimo de captação", unit: "L/s", note: "Protege o desempenho do circuito." },
    { key: "maxSeawaterFlowLps", label: "Caudal máximo de captação", unit: "L/s", note: "Limite de operação ou licença." },
    { key: "maxSeawaterDeltaTK", label: "ΔT máximo", unit: "K", note: "Retorno menos captação." },
  ] },
  { id: "economia", label: "Custos e previsão", icon: BadgeEuro, title: "Economia operacional e horizonte de previsão", description: "Estes parâmetros alimentam cenários comparativos; os dados medidos mantêm-se sempre separados.", fields: [
    { key: "electricityPriceEurKwh", label: "Preço de eletricidade", unit: "EUR/kWh", note: "Referência para custo e cenário energético." },
    { key: "waterPriceEurM3", label: "Preço de água", unit: "EUR/m³", note: "Referência para custos de água e WUE." },
    { key: "annualMaintenanceBudgetEur", label: "Orçamento anual de manutenção", unit: "EUR/ano", note: "Base para avaliar estratégias e manutenção." },
    { key: "forecastHorizonDays", label: "Horizonte de previsão", unit: "dias", note: "Janela usada nas leituras projetadas do cockpit." },
  ] },
];

function parseDraft(draft: Draft) {
  const parsed = {} as Record<NumericKey, number | null>;
  for (const [key, value] of Object.entries(draft) as Array<[NumericKey, string]>) {
    if (!value.trim()) { parsed[key] = null; continue; }
    const numeric = Number(value.replace(",", "."));
    if (!Number.isFinite(numeric)) return null;
    parsed[key] = numeric;
  }
  return parsed;
}

export default function OperationSettingsAdmin() {
  const { activeProject } = useProject();
  const { t } = useLanguage();
  const projectId = activeProject?.id || 0;
  const isOperation = !!activeProject && isOperationProject(activeProject);
  const [draft, setDraft] = useState<Draft>(emptyDraft);
  const [configurationMode, setConfigurationMode] = useState<"illustrative" | "approved">("approved");
  const [coolingStrategyBaseline, setCoolingStrategyBaseline] = useState("agua_mar");
  const [activeTab, setActiveTab] = useState(() => new URLSearchParams(window.location.search).get("section") === "fontes" ? "fontes" : new URLSearchParams(window.location.search).get("section") === "infraestrutura" ? "infraestrutura" : "eficiencia");
  const settingsQuery = trpc.operation.settings.useQuery({ projectId }, { enabled: isOperation && projectId > 0 });
  const updateMutation = trpc.operation.updateSettings.useMutation({ onSuccess: () => { toast.success(t("Definições de Operação guardadas e auditadas.")); settingsQuery.refetch(); }, onError: error => toast.error(error.message) });

  useEffect(() => {
    const settings = settingsQuery.data;
    if (!settings) { setDraft(emptyDraft); setConfigurationMode("approved"); setCoolingStrategyBaseline("agua_mar"); return; }
    setDraft(Object.fromEntries(Object.keys(emptyDraft).map(key => [key, settings[key as keyof typeof settings] === null || settings[key as keyof typeof settings] === undefined ? "" : String(settings[key as keyof typeof settings])])) as Draft);
    setConfigurationMode(settings.configurationMode === "illustrative" ? "illustrative" : "approved");
    setCoolingStrategyBaseline(settings.coolingStrategyBaseline || "agua_mar");
  }, [settingsQuery.data]);

  if (!isOperation) return <p className="text-sm text-muted-foreground">{t("Selecione o SIN01 — NEST para configurar parâmetros de Operação.")}</p>;
  const save = () => {
    const parsed = parseDraft(draft);
    if (!parsed) { toast.error(t("Use apenas números válidos; deixe em branco um parâmetro ainda não definido.")); return; }
    updateMutation.mutate({ projectId, configurationMode, coolingStrategyBaseline: coolingStrategyBaseline as any, ...parsed });
  };
  const useIllustrative = () => { setDraft(illustrativeDraft); setConfigurationMode("illustrative"); setCoolingStrategyBaseline("agua_mar"); toast.info(t("Valores ilustrativos carregados. Reveja-os antes de guardar.")); };
  const isIllustrative = configurationMode === "illustrative";

  return <div className="space-y-5">
    <section className="ops-surface"><div className="relative flex flex-col gap-5 p-6 lg:flex-row lg:items-center lg:justify-between"><div className="max-w-2xl"><div className="mb-3 flex flex-wrap items-center gap-2"><span className="ops-chip rounded-full p-2"><Settings2 className="size-4 text-primary" /></span><Badge className="border-white/20 bg-white/10 text-white">SIN01 · NEST</Badge><Badge className="border-white/20 bg-white/10 text-white">{t("Roldana de fontes e cálculos")}</Badge></div><h2 className="text-2xl font-semibold tracking-tight text-white">{t("Centro de controlo da Operação")}</h2><p className="mt-2 text-sm leading-6 text-white/72">{t("A roldana abre a governação do cockpit: fontes recebidas, fórmulas, fatores, custos, limites, métricas, gráficos e base de previsão. Todas as alterações são auditadas e as estimativas nunca substituem leituras medidas.")}</p></div><div className="grid grid-cols-2 gap-3 text-sm"><StatusReadout label={t("Modo ativo")} value={isIllustrative ? t("Demonstração") : t("Aprovado")} /><StatusReadout label={t("Sistema-base")} value={t(strategyLabels[coolingStrategyBaseline])} /></div></div></section>

    <section className="grid gap-3 md:grid-cols-2"><ModeCard active={isIllustrative} icon={Sparkles} title={t("Demonstração ilustrativa")} description={t("Permite testar o cockpit com referências configuráveis, sem conformidade ou alertas reais.")} onClick={() => setConfigurationMode("illustrative")} /><ModeCard active={!isIllustrative} icon={Activity} title={t("Valores aprovados")} description={t("Usa parâmetros formalmente validados para avaliações reais de carbono, limites e alertas.")} onClick={() => setConfigurationMode("approved")} primary /></section>

    <Card className="border-border bg-card shadow-sm"><CardContent className="flex flex-wrap items-center justify-between gap-3 p-4"><div><p className="font-medium text-foreground">{t("Atalhos de configuração")}</p><p className="text-xs text-muted-foreground">{t("Comece com referências ilustrativas ou ajuste todos os módulos manualmente.")}</p></div><Button type="button" variant="outline" onClick={useIllustrative}><Sparkles className="mr-2 size-4 text-primary" />{t("Carregar demonstração")}</Button></CardContent></Card>

    <Tabs value={activeTab} onValueChange={setActiveTab} className="space-y-4"><TabsList className="ops-tabs flex h-auto w-full flex-wrap justify-start gap-1 p-1"><TabsTrigger value="fontes" className="gap-2 rounded-lg px-4"><Database className="size-4" />{t("Fontes e cálculos")}</TabsTrigger>{sections.map(section => { const Icon = section.icon; return <TabsTrigger key={section.id} value={section.id} className="gap-2 rounded-lg px-4"><Icon className="size-4" />{t(section.label)}</TabsTrigger>; })}<TabsTrigger value="sistema" className="gap-2 rounded-lg px-4"><Factory className="size-4" />{t("Sistema-base")}</TabsTrigger><TabsTrigger value="infraestrutura" className="gap-2 rounded-lg px-4"><MapPin className="size-4" />{t("Infraestrutura")}</TabsTrigger></TabsList><TabsContent value="fontes" className="space-y-4"><SourcesAndCalculations /><OperationImportMappingSettings projectId={projectId} mappingJson={settingsQuery.data?.operationImportMappingJson} onSaved={() => settingsQuery.refetch()} /></TabsContent>{sections.map(section => <TabsContent key={section.id} value={section.id}><SettingsSection title={t(section.title)} description={t(section.description)} icon={section.icon}>{section.fields.map(field => <SettingField key={field.key} field={field} value={draft[field.key]} onChange={value => setDraft(current => ({ ...current, [field.key]: value }))} />)}</SettingsSection></TabsContent>)}<TabsContent value="sistema"><SettingsSection title={t("Estratégia operacional de referência")} description={t("Define o sistema dominante usado para enquadrar cenários e comparações de desempenho.")} icon={Factory}><div className="rounded-xl border border-border bg-muted/40 p-4 md:col-span-2"><Label>{t("Estratégia-base de arrefecimento")}</Label><Select value={coolingStrategyBaseline} onValueChange={setCoolingStrategyBaseline}><SelectTrigger className="mt-2 max-w-md bg-card"><SelectValue /></SelectTrigger><SelectContent>{Object.entries(strategyLabels).map(([key, label]) => <SelectItem key={key} value={key}>{t(label)}</SelectItem>)}</SelectContent></Select><p className="mt-2 text-xs text-muted-foreground">{t("Esta escolha não altera dados medidos. É usada apenas como contexto e pressuposto de cenários.")}</p></div></SettingsSection></TabsContent><TabsContent value="infraestrutura"><InfrastructureSettingsSection projectId={projectId} /></TabsContent></Tabs>

    <section className={`flex flex-col gap-3 rounded-2xl border p-4 md:flex-row md:items-center md:justify-between ${isIllustrative ? "border-secondary bg-secondary/70" : "border-primary/35 bg-primary/10"}`}><div><p className="font-semibold text-foreground">{isIllustrative ? t("Proteção de demonstração ativa") : t("Modo aprovado ativo")}</p><p className="mt-1 text-xs leading-5 text-muted-foreground">{isIllustrative ? t("Os cartões podem mostrar estimativas, mas nenhum limite produz alerta, desvio ou conclusão de conformidade.") : t("Confirme que todos os parâmetros foram formalmente aprovados antes de guardar; o histórico de alterações fica auditado.")}</p></div><Button onClick={save} disabled={updateMutation.isPending} className="shrink-0"><Save className="mr-2 size-4" />{updateMutation.isPending ? t("A guardar...") : t("Guardar definições")}</Button></section>
  </div>;
}

function StatusReadout({ label, value }: { label: string; value: string }) { return <div className="ops-chip min-w-32 p-3"><p className="text-xs text-white/60">{label}</p><p className="mt-1 font-semibold text-white">{value}</p></div>; }
function ModeCard({ active, icon: Icon, title, description, onClick, primary = false }: { active: boolean; icon: typeof Sparkles; title: string; description: string; onClick: () => void; primary?: boolean }) { return <button type="button" onClick={onClick} className={`rounded-2xl border p-5 text-left transition ${active ? (primary ? "border-primary bg-primary/10 shadow-sm" : "border-secondary bg-secondary/70 shadow-sm") : "border-border bg-card hover:border-primary/55"}`}><div className="flex items-center gap-3"><span className={`rounded-xl p-2 ${primary ? "bg-primary/15 text-primary" : "bg-muted text-foreground"}`}><Icon className="size-5" /></span><div><p className="font-semibold text-foreground">{title}</p><p className="mt-1 text-xs leading-5 text-muted-foreground">{description}</p></div></div></button>; }
function SettingsSection({ title, description, icon: Icon, children }: { title: string; description: string; icon: typeof Leaf; children: React.ReactNode }) { return <Card className="border-border bg-card shadow-sm"><CardContent className="p-5"><div className="mb-5 flex gap-3"><span className="rounded-xl bg-muted p-2 text-foreground"><Icon className="size-5" /></span><div><h3 className="font-semibold text-foreground">{title}</h3><p className="mt-1 max-w-2xl text-sm text-muted-foreground">{description}</p></div></div><div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">{children}</div></CardContent></Card>; }
function SettingField({ field, value, onChange }: { field: { key: NumericKey; label: string; unit: string; note: string }; value: string; onChange: (value: string) => void }) { const { t } = useLanguage(); return <div className="rounded-xl border border-border bg-card p-4"><Label htmlFor={field.key} className="text-sm font-medium text-foreground">{t(field.label)}</Label><div className="mt-2 flex items-center rounded-lg border bg-muted/40 focus-within:ring-2 focus-within:ring-primary/45"><Input id={field.key} className="border-0 bg-transparent shadow-none focus-visible:ring-0" inputMode="decimal" value={value} onChange={event => onChange(event.target.value)} placeholder={t("Por configurar")} /><span className="pr-3 text-xs font-medium text-muted-foreground">{field.unit}</span></div><p className="mt-2 text-xs leading-5 text-muted-foreground">{t(field.note)}</p></div>; }
function SourcesAndCalculations() {
  const { t } = useLanguage();
  const sources = [{ title: "Relatórios operacionais e BMS", text: "Leituras importadas na aba Dados: energia, potência, PUE recebido, água do mar, caudal, temperaturas e qualidade do dado." }, { title: "Água medida", text: "Registo diário auditável de consumo de água; só é usado para WUE quando coincide com energia TI válida no mesmo dia." }, { title: "Faturas e custos", text: "Fontes financeiras registadas ou importadas, reconciliadas contra leituras no período antes de suportarem análise de custo." }, { title: "Parâmetros aprovados", text: "Fatores de carbono, preços, metas e limites definidos neste centro. Em demonstração não produzem alertas ou conformidade." }];
  const calculations = [{ name: "WUE calculado", formula: "(água medida em m³ × 1 000) ÷ energia TI em kWh", rule: "Apenas com água e energia TI válidas no mesmo dia." }, { name: "CUE", formula: "(energia do site em kWh × fator de eletricidade) ÷ energia TI em kWh", rule: "Só se o fator existir; em demonstração fica marcado como estimativa." }, { name: "Previsões", formula: "Tendência linear sobre médias diárias", rule: "Exige pelo menos sete dias válidos; custo requer também o preço de eletricidade." }, { name: "Limites", formula: "Comparação da leitura com limite mínimo ou máximo", rule: "Avaliação real apenas no modo Valores aprovados." }];
  const path = [{ step: "1", title: "Importar", text: "Aba Dados: relatório BMS, água medida e faturas." }, { step: "2", title: "Normalizar", text: "Cada valor é guardado com métrica, unidade, data, fonte e qualidade." }, { step: "3", title: "Calcular", text: "Fórmulas e parâmetros desta roldana combinam apenas dados válidos." }, { step: "4", title: "Decidir", text: "Cockpit, reconciliação, cartões e cenários mostram o resultado." }];
  return <div className="space-y-4"><section className="ops-surface"><div className="relative flex gap-3 p-5"><span className="ops-chip h-fit rounded-xl p-2"><Settings2 className="size-5 text-primary" /></span><div><h3 className="font-semibold text-white">{t("O que a roldana controla")}</h3><p className="mt-1 text-sm leading-6 text-white/72">{t("Esta área mostra, ponto a ponto, como um valor importado chega aos resultados do cockpit. Pode ajustar fatores, metas, limites, preços, estratégia e horizonte nas abas seguintes. As leituras medidas nunca são substituídas por parâmetros administrativos.")}</p></div></div></section><Card className="border-border bg-card shadow-sm"><CardContent className="p-5"><div className="flex items-center gap-2"><Database className="size-5 text-primary" /><h3 className="font-semibold text-foreground">{t("Percurso do dado até ao resultado")}</h3></div><div className="mt-4 grid gap-3 md:grid-cols-4">{path.map((item, index) => <div key={item.step} className="relative rounded-xl border border-border bg-muted/40 p-4"><span className="inline-flex size-6 items-center justify-center rounded-full bg-surface-contrast text-xs font-semibold text-white">{item.step}</span>{index < path.length - 1 && <span className="absolute -right-2 top-7 hidden h-px w-4 bg-border md:block" />}<p className="mt-3 text-sm font-semibold text-foreground">{t(item.title)}</p><p className="mt-1 text-xs leading-5 text-muted-foreground">{t(item.text)}</p></div>)}</div><div className="mt-4 rounded-xl border border-secondary bg-secondary/70 p-3 text-xs leading-5 text-muted-foreground"><strong className="text-foreground">{t("Quando o formato de um relatório mudar:")}</strong> {t("confirme primeiro as unidades e a métrica apresentada na aba Dados. Depois ajuste nesta roldana apenas o parâmetro ou a regra que deve mudar. O histórico importado mantém sempre a fonte e a qualidade originais.")}</div></CardContent></Card><div className="grid gap-4 lg:grid-cols-2"><Card className="border-border bg-card shadow-sm"><CardContent className="p-5"><div className="flex items-center gap-2"><Database className="size-5 text-primary" /><h3 className="font-semibold text-foreground">{t("Como o cockpit é alimentado")}</h3></div><div className="mt-4 space-y-3">{sources.map(source => <div key={source.title} className="rounded-xl border border-border bg-muted/40 p-3"><p className="text-sm font-semibold text-foreground">{t(source.title)}</p><p className="mt-1 text-xs leading-5 text-muted-foreground">{t(source.text)}</p></div>)}</div></CardContent></Card><Card className="border-border bg-card shadow-sm"><CardContent className="p-5"><div className="flex items-center gap-2"><Calculator className="size-5 text-primary" /><h3 className="font-semibold text-foreground">{t("Fórmulas e regras aplicadas")}</h3></div><div className="mt-4 space-y-3">{calculations.map(calculation => <div key={calculation.name} className="rounded-xl border border-border bg-muted/40 p-3"><p className="text-sm font-semibold text-foreground">{t(calculation.name)}</p><p className="mt-1 font-mono text-xs text-foreground">{calculation.formula}</p><p className="mt-1 text-xs leading-5 text-muted-foreground">{t(calculation.rule)}</p></div>)}</div></CardContent></Card></div></div>;
}
