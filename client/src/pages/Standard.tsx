import { useEffect, useMemo, useState } from "react";
import AppLayout from "@/components/AppLayout";
import { useProject } from "@/contexts/ProjectContext";
import { useLanguage } from "@/contexts/LanguageContext";
import { StandPageHeader } from "@/components/stand/StandPageHeader";
import { useBrandImage } from "@/hooks/useBrandImage";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { CheckCircle2, ChevronRight, CircleDot, Layers3, ShieldCheck, Sparkles, Wrench } from "lucide-react";

const SUPPORTED_PROJECTS = ["SIN02", "SIN03", "SIN04", "SIN05", "SIN06", "SIN07"];
const levels = [
  { key: "Foundation", tone: "bg-slate-700", description: "Base obrigatória para todas as instalações." },
  { key: "Leadership", tone: "bg-teal-700", description: "Desempenho esperado em novas construções." },
  { key: "Frontier", tone: "bg-emerald-600", description: "Referência pioneira para soluções de futuro." },
] as const;
const pieces = [
  { id: "concrete", name: "Estrutura de betão", share: 19, color: "#ded7c3", role: "Fundações, laje térrea e núcleos.", layers: ["Sub-base granular", "Membrana de polietileno", "Laje C35/45", "Armadura dupla", "Endurecedor e selante"], target: "C30/37 ≤ 200 kgCO₂e/m³ · EPD para ≥90% do volume", leed: "MRc Reduce Embodied Carbon" },
  { id: "steel", name: "Estrutura metálica", share: 14, color: "#52798e", role: "Pilares, vigas, chapas e ligações aparafusadas.", layers: ["Pilares HEB", "Vigas IPE", "Chapas e ligações", "Pintura intumescente", "Primário anticorrosivo"], target: "Perfis longos ≤ 0,9 tCO₂e/t · passaporte de materiais", leed: "MRc Building and Materials Reuse" },
  { id: "facade", name: "Fachada", share: 8, color: "#f4eee0", role: "Painel sandwich, vidro e fachada ventilada.", layers: ["Chapa exterior", "Lã mineral", "Caixilho de alumínio", "Vidro baixo emissivo", "Vedantes"], target: "U opaco ≤ 0,30 W/m²K · sem HFC · retoma em fim de vida", leed: "MRc Product Selection · SSc Heat Island" },
  { id: "roof", name: "Cobertura", share: 5, color: "#27354a", role: "Cobertura preparada para fotovoltaico e retenção de água.", layers: ["Módulos fotovoltaicos", "Membrana TPO", "Isolamento mineral", "Barreira de vapor", "Chapa perfilada"], target: "SRI ≥ 82 ou ≥75% coberto por FV/vegetação", leed: "SSc Heat Island · EAc Renewable Energy" },
  { id: "hall", name: "Data hall", share: 4, color: "#ec7424", role: "Bastidores, contenção, pavimento e tabuleiros.", layers: ["Pavimento técnico", "Contenção de corredores", "Painéis metálicos", "Revestimento epóxi", "Tabuleiros de cabos"], target: "Contenção em 100% das salas · interiores de baixa emissão", leed: "MRc Product Selection · MRc Low-Emitting Materials" },
  { id: "electrical", name: "Salas elétricas", share: 13, color: "#5ab45f", role: "UPS, baterias, transformadores, quadros e barramentos.", layers: ["UPS modular ≥97%", "Transformadores", "Baterias LFP", "Quadros sem SF₆", "Barramentos e cabos"], target: "Medição por hall · baterias com retoma · baixa perda", leed: "EAp Energy Metering · EAc Grid Interactive" },
  { id: "connectivity", name: "Conectividade", share: 1, color: "#25a6c5", role: "Fibra, rede, operadores e caminhos redundantes.", layers: ["Bastidores de rede", "Fibra e cobre", "Esteiras", "Extinção automática", "Epóxi"], target: "Duas entradas de fibra · sem HFC · cabos sem halogéneos", leed: "EAc Enhanced Refrigerant Management" },
  { id: "mechanical", name: "Sala mecânica", share: 6, color: "#3193a5", role: "Chillers, bombas, permutadores e distribuição hidráulica.", layers: ["Chillers", "Bombas", "Tubagem de aço", "Isolamento", "Válvulas e controlo"], target: "COP/IPLV verificados · refrigerante de baixo GWP", leed: "EAc Enhanced Commissioning" },
  { id: "hvac", name: "AVAC", share: 6, color: "#bcc7c3", role: "Condutas e controlo de qualidade do ar.", layers: ["Condutas metálicas", "Isolamento", "Filtros", "Sensores", "Automação"], target: "Comissionamento documentado · eficiência em carga parcial", leed: "EQp Fundamental Air Quality" },
  { id: "office", name: "Escritórios", share: 3, color: "#7c3daf", role: "Zona de trabalho, apoio e instalações de equipa.", layers: ["Fachada envidraçada", "Iluminação eficiente", "Materiais de baixo VOC", "Conforto térmico", "Mobiliário"], target: "Materiais com EPD/HPD · baixo VOC · luz natural", leed: "EQc Enhanced Air Quality" },
  { id: "generators", name: "Geradores", share: 6, color: "#9fdaa2", role: "Backup resiliente e circuito de combustível.", layers: ["Geradores", "Tanques", "Bacias de retenção", "Escape", "Monitorização"], target: "Contenção, deteção de fugas e medição de emissões", leed: "SSp Environmental Site Assessment" },
  { id: "cooling", name: "Dry coolers e torres", share: 8, color: "#77a7bd", role: "Rejeição de calor, água e operação em carga variável.", layers: ["Dry coolers", "Torres de arrefecimento", "Buffer vessels", "Bombas", "Tratamento de água"], target: "WUE medido · ciclos de concentração controlados · baixo ruído", leed: "WEp Water Efficiency · EAc Energy Performance" },
] as const;
const decommissioning = [
  ["01", "Inventário e passaporte de materiais", "Procurement", "Recolher EPD, HPD, quantidades, localização e possibilidade de reutilização."],
  ["02", "Isolamento seguro de energia e fluidos", "Operations", "Aplicar LOTO, drenar circuitos e validar ausência de tensão ou pressão."],
  ["03", "Desmontagem reversível por camadas", "Design & Construction", "Retirar primeiro equipamentos e acabamentos, preservando componentes reutilizáveis."],
  ["04", "Triagem, e-GAR e destino", "Sustainability", "Registar resíduos, LER, quantidades, transporte e destino final auditável."],
  ["05", "Restauro e verificação final", "Governance", "Confirmar recuperação do local, evidência fotográfica e encerramento do ativo."],
];

export default function Standard() {
  const { t } = useLanguage();
  const { activeProject, projects, setActiveProjectId } = useProject();
  const image = useBrandImage("certificacoes");
  const initial = activeProject?.code && SUPPORTED_PROJECTS.includes(activeProject.code) ? activeProject.code : "SIN02";
  const [projectCode, setProjectCode] = useState(initial);
  const [selectedId, setSelectedId] = useState("hall");
  const [level, setLevel] = useState("Foundation");
  const [exploded, setExploded] = useState(false);
  const selectedProject = useMemo(() => projects.find(project => project.code === projectCode), [projects, projectCode]);
  const selected = pieces.find(piece => piece.id === selectedId) ?? pieces[0];

  useEffect(() => {
    if (selectedProject && activeProject?.id !== selectedProject.id) setActiveProjectId(selectedProject.id);
  }, [selectedProject, activeProject?.id, setActiveProjectId]);

  return (
    <AppLayout>
      <div className="space-y-5 stand-page-enter">
        <StandPageHeader eyebrow={`North Start · STANDARD · ${projectCode}`} title={t("Start Campus Standard")} description={t("Uma referência viva para decidir materiais, sistemas, desempenho e fim de vida do campus.")} context={projectCode} tone="operations" image={image.url} imagePosition={image.position} imageMode={image.mode} />

        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border bg-card p-4 shadow-sm">
          <div className="flex items-center gap-3"><div className="flex size-10 items-center justify-center rounded-xl bg-primary/10 text-primary"><Layers3 className="size-5" /></div><div><p className="font-semibold">{t("Standard por projeto")}</p><p className="text-xs text-muted-foreground">{t("Selecione uma peça no modelo para abrir os materiais, camadas, metas e critérios LEED.")}</p></div></div>
          <div className="flex items-center gap-2"><Badge variant="outline"><ShieldCheck className="mr-1 size-3" />{t("Admin · DO · PM")}</Badge><Select value={projectCode} onValueChange={setProjectCode}><SelectTrigger className="w-[150px]"><SelectValue /></SelectTrigger><SelectContent>{SUPPORTED_PROJECTS.map(code => <SelectItem key={code} value={code}>{code}</SelectItem>)}</SelectContent></Select></div>
        </div>

        <Tabs defaultValue="explore" className="space-y-4">
          <TabsList className="grid h-auto w-full grid-cols-3 rounded-2xl bg-muted/60 p-1"><TabsTrigger value="explore" className="rounded-xl py-3"><Sparkles className="mr-2 size-4" />{t("Explorar edifício")}</TabsTrigger><TabsTrigger value="standard" className="rounded-xl py-3"><ShieldCheck className="mr-2 size-4" />{t("Níveis Standard")}</TabsTrigger><TabsTrigger value="decommission" className="rounded-xl py-3"><Wrench className="mr-2 size-4" />{t("Desmantelamento")}</TabsTrigger></TabsList>

          <TabsContent value="explore" className="mt-0">
            <div className="grid gap-4 xl:grid-cols-[minmax(0,1.35fr)_minmax(360px,.65fr)]">
              <Card className="overflow-hidden border-[#0A3638] bg-[#061f20] shadow-xl"><CardContent className="relative min-h-[620px] p-0"><div className="absolute left-5 top-5 z-10 flex items-center gap-2"><Badge className="bg-[#00C159] text-[#04210F] hover:bg-[#00C159]">{exploded ? t("Desmontado") : t("Montado")}</Badge><span className="rounded-full bg-black/30 px-3 py-1 text-xs text-white/80">{t("Clique numa área para explorar")}</span></div><img src={exploded ? "/standard-model-exploded.png" : "/standard-model-assembled.png"} alt={t("Modelo visual do edifício Start Campus")} className="h-full min-h-[620px] w-full object-cover object-center transition-all duration-500" /><div className="absolute inset-x-0 bottom-0 flex flex-wrap items-center justify-between gap-3 bg-gradient-to-t from-black/80 to-transparent px-6 pb-5 pt-16 text-white"><div><p className="text-xs uppercase tracking-[.18em] text-emerald-300">{t("Exploração de sistemas")}</p><p className="text-sm text-white/75">{t("Estrutura, energia, arrefecimento, conectividade e espaços de apoio.")}</p></div><Button onClick={() => setExploded(value => !value)} className="bg-[#00C159] text-[#04210F] hover:bg-[#39d987]">{exploded ? t("Montar edifício") : t("Desmontar edifício")}</Button></div></CardContent></Card>
              <Card className="overflow-hidden"><CardHeader className="border-b bg-muted/20 pb-4"><CardTitle className="text-lg">{t("Toque numa peça do edifício")}</CardTitle><p className="text-sm text-muted-foreground">{t("Escolha uma área para consultar o que é, o que deve cumprir e como pode ser demonstrado.")}</p></CardHeader><CardContent className="max-h-[620px] space-y-2 overflow-y-auto p-3">{pieces.map(piece => <button key={piece.id} onClick={() => setSelectedId(piece.id)} className={`flex w-full items-center gap-3 rounded-xl border p-3 text-left transition ${selected.id === piece.id ? "border-primary bg-primary/10 shadow-sm" : "border-border hover:bg-muted/50"}`}><span className="size-3 rounded-full" style={{ background: piece.color }} /><span className="min-w-0 flex-1"><span className="block text-sm font-semibold">{t(piece.name)}</span><span className="block truncate text-xs text-muted-foreground">{t(piece.role)}</span></span><span className="font-mono text-xs text-muted-foreground">{piece.share}%</span><ChevronRight className="size-4 text-muted-foreground" /></button>)}</CardContent></Card>
            </div>
            <Card className="mt-4"><CardHeader className="flex-row items-start justify-between gap-4 space-y-0"><div><CardTitle>{t(selected.name)}</CardTitle><p className="mt-1 text-sm text-muted-foreground">{t(selected.role)}</p></div><Badge variant="outline">{selected.share}% {t("carbono indicativo")}</Badge></CardHeader><CardContent className="grid gap-5 lg:grid-cols-[1fr_1fr_1fr]"><div><p className="mb-2 text-xs font-bold uppercase tracking-wider text-muted-foreground">{t("Camadas")}</p><div className="space-y-2">{selected.layers.map((layer, index) => <div key={layer} className="flex items-center gap-2 text-sm"><span className="flex size-5 items-center justify-center rounded-full bg-muted text-[10px] font-bold">{index + 1}</span>{t(layer)}</div>)}</div></div><div><p className="mb-2 text-xs font-bold uppercase tracking-wider text-muted-foreground">{t("Meta técnica")}</p><div className="rounded-xl bg-emerald-50 p-4 text-sm text-emerald-900 dark:bg-emerald-950/30 dark:text-emerald-100">{t(selected.target)}</div></div><div><p className="mb-2 text-xs font-bold uppercase tracking-wider text-muted-foreground">{t("Ligação LEED v5")}</p><div className="rounded-xl bg-sky-50 p-4 text-sm text-sky-900 dark:bg-sky-950/30 dark:text-sky-100">{t(selected.leed)}</div></div></CardContent></Card>
          </TabsContent>

          <TabsContent value="standard" className="mt-0 space-y-4"><div className="grid gap-3 md:grid-cols-3">{levels.map(item => <button key={item.key} onClick={() => setLevel(item.key)} className={`rounded-2xl border p-5 text-left transition ${level === item.key ? "border-primary ring-2 ring-primary/15" : "border-border hover:bg-muted/40"}`}><div className={`mb-4 inline-flex rounded-full px-3 py-1 text-xs font-bold text-white ${item.tone}`}>{t(item.key)}</div><p className="text-2xl font-black">{level === item.key ? "24/24" : item.key === "Foundation" ? "18/24" : item.key === "Leadership" ? "11/24" : "4/24"}</p><p className="mt-1 text-sm text-muted-foreground">{t(item.description)}</p></button>)}</div><Card><CardHeader><CardTitle>{t("Scorecard do projeto")} · {projectCode}</CardTitle><p className="text-sm text-muted-foreground">{t("A classificação do campus é determinada pela área mais fraca; os requisitos podem ser ligados a evidências na aplicação.")}</p></CardHeader><CardContent className="space-y-5">{pieces.slice(0, 8).map((piece, index) => <div key={piece.id} className="space-y-2"><div className="flex items-center justify-between gap-3 text-sm"><span className="font-medium">{t(piece.name)}</span><span className="text-xs text-muted-foreground">{index < 5 ? t("Em avaliação") : t("Por iniciar")}</span></div><Progress value={index < 5 ? 72 - index * 7 : 28} className="h-2" /></div>)}</CardContent></Card></TabsContent>

          <TabsContent value="decommission" className="mt-0"><Card><CardHeader><CardTitle>{t("Desmontar sem perder valor")}</CardTitle><p className="max-w-3xl text-sm text-muted-foreground">{t("O edifício é pensado como um conjunto de camadas, componentes e materiais rastreáveis. Esta sequência transforma o fim de vida num processo auditável e reutilizável.")}</p></CardHeader><CardContent><div className="relative space-y-3 before:absolute before:bottom-4 before:left-[22px] before:top-4 before:w-px before:bg-border">{decommissioning.map(([number, title, owner, description], index) => <div key={number} className="relative flex gap-4 rounded-2xl border border-border bg-card p-4 pl-3"><div className="z-10 flex size-10 shrink-0 items-center justify-center rounded-full bg-emerald-100 text-sm font-black text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200">{index === 0 ? <CircleDot className="size-4" /> : number}</div><div className="min-w-0 flex-1"><div className="flex flex-wrap items-center gap-2"><h3 className="font-semibold">{t(title)}</h3><Badge variant="outline">{t(owner)}</Badge></div><p className="mt-1 text-sm text-muted-foreground">{t(description)}</p></div><CheckCircle2 className="mt-1 size-4 text-muted-foreground" /></div>)}</div></CardContent></Card></TabsContent>
        </Tabs>
        <div className="flex items-center gap-2 rounded-xl border border-border bg-muted/25 p-3 text-xs text-muted-foreground"><ShieldCheck className="size-4 shrink-0 text-primary" />{t("Os requisitos Standard são uma base técnica e devem ser validados pela equipa responsável antes de aprovação ou contratação.")}</div>
      </div>
    </AppLayout>
  );
}
