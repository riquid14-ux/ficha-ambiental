import React, { useState } from "react";
import { ChevronDown, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useLanguage } from "@/contexts/LanguageContext";
import { finiteValue, scenarioMissingInputs } from "./model";

export function ScenarioDecisionCard({ scenario, canWrite, onDelete }: { scenario: any; canWrite: boolean; onDelete: () => void }) {
  const { t, language } = useLanguage();
  const [expanded, setExpanded] = useState(false);
  const fmt = (value: unknown) => { const number = finiteValue(value); return number === null ? "—" : new Intl.NumberFormat(language === "en" ? "en-GB" : "pt-PT", { maximumFractionDigits: 3 }).format(number); };
  const assumptions = scenario.assumptions || {};
  const results = scenario.results || {};
  const missing = scenarioMissingInputs(assumptions);
  const fields = [
    ["tiEnergyKwh", t("Energia TI"), "kWh"], ["baselinePue", t("PUE de base"), ""], ["targetPue", t("PUE simulado"), ""],
    ["baselineWaterM3", t("Água de base"), "m³"], ["targetWueLkwh", t("WUE simulado"), "L/kWh TI"],
    ["electricityPriceEurKwh", t("Preço eletricidade"), "EUR/kWh"], ["waterPriceEurM3", t("Preço água"), "EUR/m³"],
    ["carbonFactorKgKwh", t("Fator de carbono"), "kg CO₂e/kWh"], ["baselineMaintenanceEur", t("Manutenção de base"), "EUR"], ["maintenanceEur", t("Manutenção simulada"), "EUR"],
  ];
  return <article className="od-panel"><div className="od-panel-heading"><div className="flex flex-wrap items-start justify-between gap-3"><div><p className="od-eyebrow">{t("CENÁRIO · NÃO REALIZADO")}</p><h3>{scenario.name}</h3><p>{scenario.baselineStart || "—"} — {scenario.baselineEnd || "—"} · {results.formulaVersion || t("Versão não indicada")}</p></div>{canWrite && <Button variant="ghost" size="sm" aria-label={`${t("Remover cenário")} ${scenario.name}`} onClick={onDelete}><Trash2 size={18} /></Button>}</div></div><div className="p-5 pt-0"><div className="od-scenario-results">{[
    [t("Δ energia"), results.energyDeltaKwh, "kWh"], [t("Δ água"), results.waterDeltaM3, "m³"], [t("Δ carbono"), results.carbonDeltaKg, "kg CO₂e"], [t("Δ custo"), results.costDeltaEur, "EUR"],
  ].map(([label, value, unit]) => <div key={String(label)} className="rounded-xl border border-border bg-muted/25 p-3"><p className="text-xs text-muted-foreground">{label}</p><strong className="block mt-1">{finiteValue(value) !== null && Number(value) > 0 ? "+" : ""}{fmt(value)} <small>{unit}</small></strong><p className="text-xs text-muted-foreground mt-2">{finiteValue(value) === null ? t("Sem resultado") : Number(value) < 0 ? t("Redução face à base assumida") : Number(value) > 0 ? t("Aumento face à base assumida") : t("Sem variação no modelo")}</p></div>)}</div><p className="od-caveat mt-4">{t("Incerteza não quantificada. A fórmula usa PUE, WUE, preços, carbono e manutenção assumidos; a mistura de sistemas é descritiva e não recalcula a física do arrefecimento.")}{missing.length ? ` ${t("Pressupostos não disponíveis")}: ${missing.length}.` : ""}{["electricityPriceEurKwh", "waterPriceEurM3", "carbonFactorKgKwh"].some(key => finiteValue(assumptions[key]) === 0) ? ` ${t("Existem preços ou fatores assumidos como zero; confirme-os antes de interpretar poupanças.")}` : ""}</p><Button variant="outline" className="w-full justify-between" aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>{t("Ver pressupostos guardados")}<ChevronDown size={16} /></Button>{expanded && <dl className="od-assumptions">{fields.map(([key, label, unit]) => <div key={key}><dt>{label}</dt><dd>{fmt(assumptions[key])} {unit}</dd></div>)}</dl>}</div></article>;
}
