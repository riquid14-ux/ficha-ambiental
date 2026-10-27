import { Boxes, ChevronRight, FolderKanban, Layers3 } from "lucide-react";
import { useLanguage } from "@/contexts/LanguageContext";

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

export function LeedBuildingExplorer({ activeArea, onAreaChange, materialStats = {} }: { activeArea: string; onAreaChange: (area: string) => void; materialStats?: MaterialStats }) {
  const { t } = useLanguage();
  const active = BUILDING_AREAS.find((item) => item.id === activeArea) || BUILDING_AREAS[0];
  const stats = materialStats[active.id] || { total: 0, pending: 0, documented: 0 };

  return <section className="overflow-hidden rounded-[1.75rem] border border-border bg-card shadow-[0_24px_65px_-48px_rgba(8,51,54,0.72)]">
    <header className="flex flex-wrap items-start justify-between gap-4 border-b border-border px-5 py-5 sm:px-6">
      <div className="flex gap-3"><div className="rounded-xl bg-primary/10 p-2.5 text-primary"><Layers3 className="h-5 w-5" /></div><div><p className="stand-kicker text-primary">{t("Inventário factual")}</p><h2 className="mt-1 text-lg font-semibold text-foreground">{t("Materiais e sistemas")}</h2><p className="mt-1 max-w-2xl text-sm leading-6 text-muted-foreground">{t("Navegue por sistema para consultar produtos, fontes documentais e decisões técnicas. Não representa BIM nem confirma a instalação ou a conformidade por si só.")}</p></div></div>
      <div className="flex items-center gap-3 rounded-xl border border-border bg-muted/25 px-3 py-2.5"><span className="flex h-9 w-9 items-center justify-center rounded-lg bg-primary/10 text-xs font-bold text-primary">{active.short}</span><div><p className="text-sm font-semibold text-foreground">{t(active.label)}</p><p className="mt-0.5 text-xs text-muted-foreground">{stats.total} {t("registos")}</p></div></div>
    </header>
    <div className="grid gap-5 p-5 xl:grid-cols-[19rem_minmax(0,1fr)] sm:p-6">
      <nav aria-label={t("Sistemas do edifício")} className="rounded-[1.35rem] border border-border bg-muted/20 p-2.5">
        <p className="px-2 pb-2 pt-1 text-[10px] font-semibold uppercase tracking-[.14em] text-muted-foreground">{t("Sistemas")}</p>
        <div className="grid gap-1 sm:grid-cols-2 xl:grid-cols-1">{BUILDING_AREAS.map((area) => { const item = materialStats[area.id] || { total: 0, pending: 0, documented: 0 }; const selected = activeArea === area.id; return <button key={area.id} type="button" onClick={() => onAreaChange(area.id)} className={`group flex items-center gap-3 rounded-xl border px-3 py-2.5 text-left transition-all duration-200 ${selected ? "border-primary/35 bg-card shadow-sm" : "border-transparent hover:border-border hover:bg-card/70"}`}>
          <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-[10px] font-bold ${selected ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground"}`}>{area.short}</span>
          <span className="min-w-0 flex-1"><span className="block text-xs font-semibold text-foreground">{t(area.label)}</span><span className="mt-0.5 block truncate text-[11px] text-muted-foreground">{t(area.detail)}</span></span>
          <span className="text-right"><span className="block text-xs font-bold text-foreground">{item.total}</span>{item.pending > 0 && <span className="block text-[10px] font-medium text-amber-700 dark:text-amber-300">{item.pending} {t("pendentes")}</span>}</span><ChevronRight className={`h-3.5 w-3.5 shrink-0 text-muted-foreground transition-transform ${selected ? "translate-x-0.5 text-primary" : ""}`} />
        </button>; })}</div>
      </nav>
      <div className="rounded-[1.35rem] border border-border bg-background p-5 sm:p-6"><div className="flex flex-wrap items-start justify-between gap-4"><div><p className="stand-kicker text-primary">{t("Sistema selecionado")}</p><h3 className="mt-1 text-xl font-semibold text-foreground">{t(active.label)}</h3><p className="mt-2 max-w-xl text-sm leading-6 text-muted-foreground">{t(active.detail)}</p></div><FolderKanban className="h-6 w-6 text-primary" /></div><div className="mt-6 grid gap-3 sm:grid-cols-3"><SystemMetric value={String(stats.total)} label={t("Registos de material")} /><SystemMetric value={String(stats.documented)} label={t("Com documento")}/><SystemMetric value={String(stats.pending)} label={t("A aguardar decisão")} tone={stats.pending > 0 ? "amber" : "default"}/></div><div className="mt-6 rounded-xl border border-dashed border-border bg-muted/20 p-4 text-sm leading-6 text-muted-foreground"><Boxes className="mr-2 inline h-4 w-4 text-primary" />{t("O dossiê abaixo reúne apenas factos registados: estado físico, origem, documento e decisão humana. O crédito LEED relacionado é uma ligação de trabalho, não uma confirmação de elegibilidade.")}</div></div>
    </div>
  </section>;
}

function SystemMetric({ value, label, tone = "default" }: { value: string; label: string; tone?: "default" | "amber" }) {
  return <div className={`rounded-xl border p-3.5 ${tone === "amber" ? "border-amber-500/25 bg-amber-500/8" : "border-border bg-muted/20"}`}><p className={`text-2xl font-semibold ${tone === "amber" ? "text-amber-700 dark:text-amber-300" : "text-foreground"}`}>{value}</p><p className="mt-1 text-xs text-muted-foreground">{label}</p></div>;
}
