import { useMemo, useState } from "react";
import { Boxes, ChevronRight, Cuboid, Eye, Layers3, ListPlus, RotateCcw, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { useLanguage } from "@/contexts/LanguageContext";
import { materialTemplatesForArea, type LeedBuildingArea, type LeedMaterialTemplate } from "@shared/leed-material-library";

export const BUILDING_AREAS = [
  { id: "estrutura", label: "Estrutura", detail: "Fundações, betão, aço e lajes", short: "ST" },
  { id: "fachada", label: "Fachada e envolvente", detail: "Painéis, vidro, portas, isolamento e estanquidade", short: "FA" },
  { id: "cobertura", label: "Cobertura", detail: "Membrana, isolamento, PV e drenagem", short: "RO" },
  { id: "salas_servidores", label: "Salas de servidores", detail: "Data halls, racks, contenção e pavimento técnico", short: "DH" },
  { id: "eletrico", label: "Sistema elétrico", detail: "Subestação, UPS, baterias, busways e distribuição", short: "EL" },
  { id: "arrefecimento", label: "Arrefecimento", detail: "Dry coolers, chillers, CRAH, válvulas e tubagens", short: "CL" },
  { id: "geradores", label: "Geradores", detail: "Grupos, depósitos, escape e tratamento de combustível", short: "GE" },
  { id: "agua", label: "Água e drenagem", detail: "Águas pluviais, tratamento, rede e monitorização", short: "WA" },
  { id: "conectividade", label: "Conectividade", detail: "Entradas, fibra, condutas, bandejas e rede", short: "CO" },
  { id: "exterior", label: "Exterior e implantação", detail: "Pavimentos, paisagem, iluminação e mobilidade", short: "EX" },
] as const;

type AreaId = (typeof BUILDING_AREAS)[number]["id"];
type MaterialStats = Partial<Record<AreaId, { total: number; pending: number; documented: number }>>;

const ASSEMBLED_BUILDING = "/api/storage/object/branding/leed-building-assembled-clean.png";
const EXPLODED_BUILDING = "/api/storage/object/branding/leed-building-exploded-clean.png";

const HOTSPOTS: Array<{ area: AreaId; x: number; y: number }> = [
  { area: "cobertura", x: 78, y: 20 },
  { area: "arrefecimento", x: 33, y: 37 },
  { area: "estrutura", x: 76, y: 49 },
  { area: "conectividade", x: 69, y: 40 },
  { area: "salas_servidores", x: 48, y: 49 },
  { area: "eletrico", x: 63, y: 56 },
  { area: "fachada", x: 67, y: 64 },
  { area: "geradores", x: 75, y: 76 },
  { area: "agua", x: 19, y: 60 },
  { area: "exterior", x: 15, y: 73 },
];

export function LeedBuildingExplorer({ activeArea, onAreaChange, materialStats = {}, onSeedMaterial }: { activeArea: string; onAreaChange: (area: string) => void; materialStats?: MaterialStats; onSeedMaterial: (template: LeedMaterialTemplate) => void }) {
  const { t } = useLanguage();
  const [explosion, setExplosion] = useState(65);
  const active = BUILDING_AREAS.find((item) => item.id === activeArea) || BUILDING_AREAS[0];
  const stats = materialStats[active.id] || { total: 0, pending: 0, documented: 0 };
  const templates = useMemo(() => materialTemplatesForArea(active.id as LeedBuildingArea), [active.id]);

  return <section className="overflow-hidden rounded-[1.75rem] border border-border bg-card shadow-[0_24px_65px_-48px_rgba(8,51,54,0.72)]">
    <header className="flex flex-wrap items-start justify-between gap-4 border-b border-border px-5 py-5 sm:px-6">
      <div className="flex gap-3"><div className="rounded-xl bg-primary/10 p-2.5 text-primary"><Cuboid className="h-5 w-5" /></div><div><p className="stand-kicker text-primary">{t("Edifício e materiais")}</p><h2 className="mt-1 text-lg font-semibold text-foreground">{t("Explorador desmontável")}</h2><p className="mt-1 max-w-2xl text-sm leading-6 text-muted-foreground">{t("Desmonte o edifício para selecionar um sistema e iniciar o respetivo dossiê de materiais. A vista orienta o trabalho; não substitui os desenhos aprovados ou BIM.")}</p></div></div>
      <div className="flex items-center gap-2 rounded-xl border border-border bg-muted/25 px-3 py-2.5"><Eye className="h-4 w-4 text-primary" /><span className="text-xs font-medium text-foreground">{explosion < 35 ? t("Vista montada") : explosion > 70 ? t("Vista desmontada") : t("Vista em transição")}</span></div>
    </header>

    <div className="grid gap-5 p-5 xl:grid-cols-[minmax(0,1.38fr)_20rem] sm:p-6">
      <div className="min-w-0">
        <div className="relative overflow-hidden rounded-[1.35rem] border border-border bg-slate-950 shadow-inner">
          <img src={ASSEMBLED_BUILDING} alt={t("Edifício de data center montado")} className="block h-auto w-full select-none" draggable="false" />
          <img src={EXPLODED_BUILDING} alt="" aria-hidden="true" className="pointer-events-none absolute inset-0 h-full w-full select-none transition-opacity duration-300" style={{ opacity: explosion / 100 }} draggable="false" />
          <div className="pointer-events-none absolute inset-x-0 top-0 h-20 bg-gradient-to-b from-slate-950/25 to-transparent" />
          {HOTSPOTS.map(({ area, x, y }) => {
            const item = BUILDING_AREAS.find((entry) => entry.id === area)!;
            const selected = area === active.id;
            return <button key={area} type="button" aria-label={t(item.label)} onClick={() => onAreaChange(area)} className={`absolute z-10 hidden -translate-x-1/2 -translate-y-1/2 items-center gap-1 rounded-full border px-2.5 py-1 text-[10px] font-bold shadow-lg transition-all duration-200 md:inline-flex ${selected ? "border-primary bg-primary text-primary-foreground ring-4 ring-primary/20" : "border-white/70 bg-white/90 text-slate-800 hover:-translate-y-[55%] hover:bg-white"}`} style={{ left: `${x}%`, top: `${y}%`, opacity: 0.2 + (explosion / 100) * 0.8 }}><span className="h-1.5 w-1.5 rounded-full bg-current opacity-65" />{item.short}</button>;
          })}
          <div className="absolute left-3 top-3 rounded-lg border border-white/20 bg-slate-950/75 px-2.5 py-1.5 text-[10px] font-semibold tracking-[.1em] text-white backdrop-blur-sm">LEED · SIN02 · SYSTEM MAP</div>
        </div>
        <div className="mt-3 rounded-xl border border-border bg-muted/20 p-3.5"><div className="flex flex-wrap items-center justify-between gap-3"><div><p className="text-sm font-semibold text-foreground">{t("Montagem do edifício")}</p><p className="mt-0.5 text-xs text-muted-foreground">{t("Arraste para revelar peças; selecione os marcadores para abrir o respetivo sistema.")}</p></div><div className="flex gap-1"><Button type="button" variant="ghost" size="sm" className="h-8 text-xs" onClick={() => setExplosion(0)}><RotateCcw className="mr-1.5 h-3.5 w-3.5" />{t("Montar")}</Button><Button type="button" variant="outline" size="sm" className="h-8 text-xs" onClick={() => setExplosion(100)}><Layers3 className="mr-1.5 h-3.5 w-3.5" />{t("Desmontar")}</Button></div></div><div className="mt-3 flex items-center gap-3"><span className="text-[10px] font-semibold uppercase tracking-[.1em] text-muted-foreground">{t("Montado")}</span><input aria-label={t("Nível de desmonte do edifício")} className="leed-explode-range h-2 min-w-0 flex-1 cursor-pointer appearance-none rounded-full bg-muted accent-primary" type="range" min="0" max="100" value={explosion} onChange={(event) => setExplosion(Number(event.target.value))} /><span className="text-[10px] font-semibold uppercase tracking-[.1em] text-muted-foreground">{t("Desmontado")}</span></div></div>
      </div>

      <aside className="rounded-[1.35rem] border border-border bg-muted/20 p-3.5"><div className="flex items-start justify-between gap-3 border-b border-border pb-3"><div><p className="text-[10px] font-semibold uppercase tracking-[.14em] text-primary">{t("Sistema selecionado")}</p><h3 className="mt-1 text-base font-semibold text-foreground">{t(active.label)}</h3><p className="mt-1 text-xs leading-5 text-muted-foreground">{t(active.detail)}</p></div><span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-xs font-bold text-primary">{active.short}</span></div>
        <div className="mt-3 grid grid-cols-3 gap-2"><ExplorerMetric value={String(stats.total)} label={t("Dossiês")} /><ExplorerMetric value={String(stats.documented)} label={t("Com PDF")} /><ExplorerMetric value={String(stats.pending)} label={t("Pendentes")} tone={stats.pending ? "amber" : "default"} /></div>
        <div className="mt-4"><div className="flex items-center justify-between gap-2"><p className="text-xs font-semibold text-foreground">{t("Componentes a registar")}</p><Badge variant="outline" className="text-[10px]">{templates.length}</Badge></div><p className="mt-1 text-xs leading-5 text-muted-foreground">{t("Biblioteca inicial por sistema. Escolha um elemento para abrir o dossiê já pré-preenchido como “A verificar”.")}</p><div className="mt-3 space-y-2">{templates.map((template) => <button type="button" key={template.id} onClick={() => onSeedMaterial(template)} className="group block w-full rounded-xl border border-border bg-card p-3 text-left transition-colors hover:border-primary/35 hover:bg-primary/5"><div className="flex items-start justify-between gap-2"><span className="text-xs font-semibold text-foreground">{t(template.elementName)}</span><ChevronRight className="mt-0.5 h-3.5 w-3.5 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5 group-hover:text-primary" /></div><p className="mt-1 line-clamp-2 text-[11px] leading-4 text-muted-foreground">{t(template.description)}</p></button>)}</div></div>
        <div className="mt-3 rounded-xl border border-primary/15 bg-primary/5 p-3 text-xs leading-5 text-muted-foreground"><ListPlus className="mr-1.5 inline h-3.5 w-3.5 text-primary" />{t("Criar um dossiê não declara o componente instalado, conforme ou elegível para LEED.")}</div>
      </aside>
    </div>

    <div className="border-t border-border bg-muted/15 px-5 py-4 sm:px-6"><div className="flex flex-wrap gap-2">{BUILDING_AREAS.map((item) => { const itemStats = materialStats[item.id] || { total: 0, pending: 0, documented: 0 }; const selected = item.id === active.id; return <button type="button" key={item.id} onClick={() => onAreaChange(item.id)} className={`inline-flex items-center gap-2 rounded-lg border px-2.5 py-1.5 text-xs transition-colors ${selected ? "border-primary/35 bg-primary/10 text-primary" : "border-border bg-card text-muted-foreground hover:text-foreground"}`}><span className="font-bold">{item.short}</span><span>{t(item.label)}</span><span className="rounded-full bg-muted px-1.5 py-0.5 text-[10px] text-foreground">{itemStats.total}</span></button>; })}</div></div>
  </section>;
}

function ExplorerMetric({ value, label, tone = "default" }: { value: string; label: string; tone?: "default" | "amber" }) { return <div className={`rounded-xl border p-2.5 ${tone === "amber" ? "border-amber-500/25 bg-amber-500/8" : "border-border bg-card/70"}`}><p className={`text-lg font-semibold ${tone === "amber" ? "text-amber-700 dark:text-amber-300" : "text-foreground"}`}>{value}</p><p className="mt-0.5 text-[10px] text-muted-foreground">{label}</p></div>; }
