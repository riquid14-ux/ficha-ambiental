import { describe, expect, it } from "vitest";
import { buildDecisionSummary, decisionPeriod, finiteValue, scenarioMissingInputs, type DecisionReading } from "../client/src/components/operation-decision/model";
const reading = (metricCode: string, date: string, value: number, extra: Partial<DecisionReading> = {}): DecisionReading => ({ metricCode, value, measuredAt: Date.parse(`${date}T00:00:00Z`), dataQuality: "valid", granularity: "diario", ...extra });
describe("Operação — decisão baseada em fontes existentes", () => {
  it("não transforma ausência de dados ou custos em zeros", () => {
    const result = buildDecisionSummary([], [{ totalCost: null }, { totalCost: "" }], "2026-10-01", "2026-10-03");
    expect(result.siteEnergy).toBeNull(); expect(result.waterM3).toBeNull(); expect(result.invoiceCost).toBeNull();
    expect(result.energyCoverage).toBe(0); expect(result.latestAt).toBeNull();
    expect(finiteValue(null)).toBeNull(); expect(finiteValue(" ")).toBeNull(); expect(finiteValue(0)).toBe(0);
  });
  it("distingue qualidade das linhas de cobertura temporal site/TI", () => {
    const result = buildDecisionSummary([reading("site_energy_kwh_daily", "2026-10-01", 120), reading("it_energy_kwh_daily", "2026-10-01", 100)], [], "2026-10-01", "2026-10-04");
    expect(result.pairedEnergyDays).toBe(1); expect(result.energyCoverage).toBe(25); expect(result.siteEnergy).toBe(120); expect(result.itEnergy).toBe(100);
    expect(result.energyPeriodsAligned).toBe(true);
  });
  it("exclui inválidas e dias fora do período e não soma potência de 15 min como energia", () => {
    const result = buildDecisionSummary([reading("site_energy_kwh_daily", "2026-10-01", 120), reading("site_energy_kwh_daily", "2026-10-02", 900, { dataQuality: "invalid" }), reading("site_energy_kwh_daily", "2026-09-30", 999), reading("site_power_15m_kw", "2026-10-01", 5000, { granularity: "quinze_minutos" })], [], "2026-10-01", "2026-10-03");
    expect(result.siteEnergy).toBe(120); expect(result.siteDays).toBe(1); expect(result.invalidRows).toBe(1); expect(result.energyPeriodsAligned).toBe(false);
  });
  it("aceita água medida zero mas não infere WUE para datas sem energia TI", () => {
    const result = buildDecisionSummary([reading("water_consumption_m3_daily", "2026-10-01", 0), reading("it_energy_kwh_daily", "2026-10-02", 100)], [], "2026-10-01", "2026-10-03");
    expect(result.waterM3).toBe(0); expect(result.waterDays).toBe(1); expect(result.pairedWaterDays).toBe(0);
  });
  it("mostra custo documentado integral, faturas sem custo e sobreposição de períodos", () => {
    const result = buildDecisionSummary([], [{ totalCost: "100.50", periodStart: "2026-09-01", periodEnd: "2026-10-31" }, { totalCost: 0 }, { totalCost: null }], "2026-10-01", "2026-10-04");
    expect(result.invoiceCost).toBe(100.5); expect(result.pricedInvoiceCount).toBe(2); expect(result.invoiceCount).toBe(3); expect(result.invoicesOutsideWindow).toBe(1);
  });
  it("mantém demonstração explícita e não inventa intervalos de confiança", () => {
    const result = buildDecisionSummary([reading("pue", "2026-10-01", 1.2, { isDemo: true }), reading("pue", "2026-10-02", 1.3, { dataQuality: "warning" })], [], "2026-10-01", "2026-10-03");
    expect(result.demoRows).toBe(1); expect(result.realRows).toBe(1); expect(result.warningRows).toBe(1);
    expect(scenarioMissingInputs({ tiEnergyKwh: "", electricityPriceEurKwh: 0 })).toContain("tiEnergyKwh");
    expect(scenarioMissingInputs({ electricityPriceEurKwh: 0 })).not.toContain("electricityPriceEurKwh");
  });
  it("rejeita janela invertida e conta dias inclusivamente", () => {
    expect(decisionPeriod("2026-10-04", "2026-10-01")).toEqual({ days: 0, valid: false });
    expect(decisionPeriod("2026-10-01", "2026-10-01")).toEqual({ days: 1, valid: true });
  });
});
