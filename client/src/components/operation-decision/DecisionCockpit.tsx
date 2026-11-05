import React, { useMemo } from "react";
import { Activity, ArrowUpRight, CalendarDays, CircleDollarSign, Droplets, FileSpreadsheet, Leaf, ReceiptText, Settings2, Zap } from "lucide-react";
import { CartesianGrid, ReferenceLine, ResponsiveContainer, Scatter, ScatterChart, Tooltip, XAxis, YAxis } from "recharts";
import { Button } from "@/components/ui/button";
import { useLanguage } from "@/contexts/LanguageContext";
import { pairOperationReadings } from "@/lib/operation-time-series";
import { buildDecisionSummary, finiteValue, type DecisionReading, type DecisionInvoice } from "./model";

type Props = {
  readings: DecisionReading[]; invoices: DecisionInvoice[]; startDate: string; endDate: string;
  environmental: any; quality: any; settings: any; reconciliations: any[]; scenarios: any[];
  loading: boolean; error?: string; canWrite: boolean; canConfigure: boolean;
  onTab: (tab: string) => void; onWater: () => void; onScenario: () => void; onSettings: () => void; onRetry: () => void;
};
export function DecisionCockpit(props: Props) {
  const { t, language } = useLanguage();
  const { readings, invoices, startDate, endDate, environmental, settings } = props;
  const locale = language === "en" ? "en-GB" : "pt-PT";
  const fmt = (value: unknown, digits = 2) => { const parsed = finiteValue(value); return parsed === null ? "—" : new Intl.NumberFormat(locale, { maximumFractionDigits: digits }).format(parsed); };
  const summary = useMemo(() => buildDecisionSummary(readings, invoices, startDate, endDate), [readings, invoices, startDate, endDate]);
  const pairs = useMemo(() => {
    const input = readings as Parameters<typeof pairOperationReadings>[0];
    const calculated = pairOperationReadings(input, "pue", "wue_calculated_daily", "diario");
    return calculated.length ? calculated : pairOperationReadings(input, "pue", "wue_reportado", "diario");
  }, [readings]);
  const illustrative = environmental?.configurationMode === "illustrative";
  const carbon = summary.siteEnergy === null ? null : finiteValue(environmental?.electricityCarbonKg);
  const deviations = props.reconciliations.filter(row => row.status === "desvio").length;
  const incomplete = props.reconciliations.filter(row => row.status === "incompleta").length;
  const targetPue = finiteValue(settings?.targetPue ?? settings?.maxPue);
  const targetWue = finiteValue(settings?.targetWueLkwh);
  const measuredLabel = summary.demoRows ? t("Inclui demonstração") : t("Medido no período");
  const sourceCards = [
    { title: t("Energia do site"), value: summary.siteEnergy, unit: "kWh", detail: `${summary.siteDays}/${summary.period.days} ${t("dias com energia diária")}`, source: measuredLabel, icon: Zap },
    { title: t("Água consumida"), value: summary.waterM3, unit: "m³", detail: `${summary.waterDays}/${summary.period.days} ${t("dias com água medida")}`, source: summary.waterM3 === null ? t("Sem medição diária") : measuredLabel, icon: Droplets },
    { title: t("Custo documentado"), value: summary.invoiceCost, unit: "EUR", detail: `${summary.pricedInvoiceCount}/${summary.invoiceCount} ${t("faturas com custo")}`, source: t("Faturas · não estimativa"), icon: CircleDollarSign },
    { title: t("Carbono elétrico"), value: carbon, unit: "kg CO₂e", detail: carbon === null ? t("Energia ou fator em falta") : `${t("Fator")}: ${fmt(settings?.electricityCarbonFactorKgKwh, 4)} kg CO₂e/kWh`, source: illustrative || summary.demoRows ? t("Cálculo demonstrativo") : t("Calculado · energia × fator"), icon: Leaf },
  ];
  const actions = [
    { title: t("Validar energia e período"), note: summary.energyPeriodsAligned ? `${summary.pairedEnergyDays} ${t("dias comuns de site e TI; confirme a qualidade das fontes.")}` : t("Site e TI não cobrem os mesmos dias. Não compare totais como se fossem equivalentes."), icon: FileSpreadsheet, label: t("Abrir dados e fontes"), run: () => props.onTab("dados") },
    { title: t("Fechar evidência financeira"), note: summary.invoiceCount ? `${deviations} ${t("desvios")} · ${incomplete} ${t("comparações incompletas")} · ${summary.invoiceCount - summary.pricedInvoiceCount} ${t("faturas sem custo")}` : t("Sem faturas no período. Os custos não podem ser apresentados como zero."), icon: ReceiptText, label: t("Abrir reconciliação"), run: () => props.onTab("gestao") },
    { title: summary.pairedWaterDays ? t("Relacionar água e eficiência") : t("Completar a base do WUE"), note: `${summary.pairedWaterDays} ${t("dias com água e energia TI na mesma data. WUE não é PUE: avalia intensidade hídrica, não energética.")}`, icon: Droplets, label: props.canWrite && !summary.pairedWaterDays ? t("Registar consumo de água") : t("Analisar PUE e WUE"), run: props.canWrite && !summary.pairedWaterDays ? props.onWater : () => props.onTab("desempenho") },
  ];
  return <div className="operation-decision space-y-5">
    {props.error && <div role="alert" className="od-alert"><div><strong>{t("Não foi possível atualizar o cockpit")}</strong><p>{props.error} · {t("Os valores visíveis podem estar desatualizados.")}</p></div><Button variant="outline" onClick={props.onRetry}>{t("Tentar novamente")}</Button></div>}
    {!summary.period.valid && <div role="alert" className="od-alert">{t("Selecione um período válido: a data de início não pode ser posterior ao fim.")}</div>}
    <div className="od-section-heading"><div><p className="od-eyebrow">{t("RESUMO EXECUTIVO")}</p><h2>{t("Recursos, eficiência e decisões")}</h2><p>{t("Totais das fontes disponíveis — sem completar dias em falta nem misturar simulação com operação.")}</p></div><span className="od-pill"><CalendarDays size={16} />{summary.period.days} {t("dias selecionados")}</span></div>
    <section className="od-resource-grid" aria-label={t("Consumos, custos e emissões do período")} aria-busy={props.loading}>
      {sourceCards.map(({ title, value, unit, detail, source, icon: Icon }) => <article className="od-resource-card" key={title}><div className="od-card-top"><span>{title}</span><Icon size={20} /></div><div className="od-number">{props.loading && !readings.length && !invoices.length ? "…" : fmt(value, title === t("Carbono elétrico") ? 0 : 2)}<span>{unit}</span></div><p>{detail}</p><span className={`od-source ${value === null ? "is-missing" : ""}`}>{value === null ? t("Dados insuficientes") : source}</span></article>)}
    </section>
    <section className="od-main-grid">
      <article className="od-panel od-wue-panel"><div className="od-panel-heading"><p className="od-eyebrow">{t("EFICIÊNCIA ENERGÉTICA × HÍDRICA")}</p><h3>WUE versus PUE</h3><p>{t("Cada ponto liga PUE e WUE do mesmo dia. Menos água não demonstra, por si só, maior eficiência energética.")}</p></div>
        {pairs.length ? <><div className="od-chart"><ResponsiveContainer width="100%" height="100%"><ScatterChart margin={{ top: 20, right: 24, bottom: 32, left: 8 }}><CartesianGrid strokeDasharray="3 3" stroke="var(--chart-grid)" /><XAxis type="number" dataKey="x" name="PUE" domain={["auto", "auto"]} tick={{ fontSize: 14 }} label={{ value: "PUE · " + t("rácio"), position: "bottom", offset: 12 }} /><YAxis type="number" dataKey="y" name="WUE" width={65} tick={{ fontSize: 14 }} label={{ value: "WUE · L/kWh TI", angle: -90, position: "insideLeft" }} /><Tooltip cursor={{ strokeDasharray: "3 3" }} content={({ active, payload }) => active && payload?.length ? <div className="od-tooltip"><strong>{payload[0].payload.label}</strong><p>PUE {fmt(payload[0].payload.x, 3)}</p><p>WUE {fmt(payload[0].payload.y, 3)} L/kWh TI</p></div> : null} /><Scatter name={t("Pares diários")} data={pairs} fill="var(--chart-1)" />{targetPue !== null && targetPue > 0 && <ReferenceLine ifOverflow="extendDomain" x={targetPue} stroke="var(--chart-3)" strokeDasharray="5 4" />}{targetWue !== null && <ReferenceLine ifOverflow="extendDomain" y={targetWue} stroke="var(--chart-4)" strokeDasharray="5 4" />}</ScatterChart></ResponsiveContainer></div><div className="od-legend"><span><i />{pairs.length} {t("pares diários")}{summary.demoRows ? ` · ${t("inclui demonstração")}` : ""}</span><span>{targetPue !== null || targetWue !== null ? `${t("Metas tracejadas")}: PUE ${fmt(targetPue, 3)} · WUE ${fmt(targetWue, 3)} L/kWh TI${illustrative ? ` · ${t("ilustrativas")}` : ""}` : t("Sem metas configuradas")}</span></div></> : <div className="od-empty"><Droplets size={32} /><h4>{t("Ainda não há pares PUE/WUE")}</h4><p>{t("Registe água e energia TI na mesma data; uma leitura isolada não cria uma correlação nem uma tendência.")}</p><Button variant="outline" onClick={props.canWrite ? props.onWater : () => props.onTab("desempenho")}>{props.canWrite ? t("Adicionar água medida") : t("Consultar desempenho")}</Button></div>}
        <div className="od-panel-footer"><span>PUE = {t("energia site / energia TI")} · WUE = {t("água em litros / energia TI")}</span><Button variant="ghost" onClick={() => props.onTab("desempenho")}>{t("Análise completa")}<ArrowUpRight size={16} /></Button></div>
      </article>
      <article className="od-panel od-evidence-panel"><div className="od-panel-heading"><p className="od-eyebrow">{t("CONFIANÇA NOS DADOS")}</p><h3>{t("O que o período realmente cobre")}</h3><p>{t("Cobertura temporal e qualidade são indicadores diferentes. Nenhum representa certificação ou conformidade.")}</p></div><div className="od-evidence-body"><div className="od-coverage"><strong>{fmt(summary.energyCoverage, 0)}<small>%</small></strong><div><b>{t("Dias com site + TI")}</b><p>{summary.pairedEnergyDays}/{summary.period.days} {t("dias com ambos os valores")}</p></div></div><div className="od-progress" aria-hidden="true"><span style={{ width: `${summary.energyCoverage ?? 0}%` }} /></div><dl className="od-source-list"><div><dt>{t("Qualidade das linhas")}</dt><dd>{finiteValue(props.quality?.coveragePercent) === null ? t("Sem dados") : `${fmt(props.quality.coveragePercent)}% ${t("válidas")}`}</dd></div><div><dt>{t("Avisos / inválidas")}</dt><dd>{summary.warningRows} / {summary.invalidRows}</dd></div><div><dt>{t("Energia TI disponível")}</dt><dd>{fmt(summary.itEnergy)} kWh</dd></div><div><dt>{t("Última leitura no período")}</dt><dd>{summary.latestAt ? new Date(summary.latestAt).toLocaleString(locale, { dateStyle: "short", timeStyle: "short" }) : t("Sem observação")}</dd></div><div><dt>{t("Origem das leituras")}</dt><dd>{summary.demoRows ? `${summary.realRows} ${t("reais")} / ${summary.demoRows} ${t("demo")}` : `${summary.realRows} ${t("leituras não demonstrativas")}`}</dd></div></dl><p className="od-caveat">{summary.invoicesOutsideWindow ? `${summary.invoicesOutsideWindow} ${t("fatura(s) ultrapassam a janela: o custo é integral, não rateado.")}` : t("Custo documentado = soma dos custos preenchidos das faturas sobrepostas ao período; não significa custo reconciliado.")}</p><Button variant="outline" className="w-full" onClick={() => props.onTab("dados")}><Activity size={16} />{t("Ver fontes e importações")}</Button></div></article>
    </section>
    <section className="od-action-grid" aria-label={t("Próximas decisões")}>{actions.map(({ title, note, icon: Icon, label, run }) => <article className="od-action-card" key={title}><Icon size={22} /><h3>{title}</h3><p>{note}</p><Button variant="outline" onClick={run}>{label}<ArrowUpRight size={16} /></Button></article>)}</section>
    <section className="od-scenario-strip"><div><p className="od-eyebrow">{t("SIMULAÇÃO · NÃO REALIZADO")}</p><h3>{t("Testar decisões antes de intervir")}</h3><p>{props.scenarios.length} {t("cenários guardados")} · {t("Resultados condicionados pelo PUE, WUE, preços e fatores assumidos; não há intervalo estatístico de confiança calculado.")}</p></div><div className="flex flex-wrap gap-2"><Button onClick={props.canWrite ? props.onScenario : () => props.onTab("gestao")}>{props.canWrite ? t("Preparar cenário") : t("Consultar cenários")}<ArrowUpRight size={16} /></Button>{props.canConfigure && <Button variant="outline" onClick={props.onSettings}><Settings2 size={16} />{t("Configurar metas e fatores")}</Button>}</div></section>
  </div>;
}
