import { describe, expect, it } from "vitest";
import {
  aggregateOperationReadings,
  pairOperationReadings,
  type OperationReading,
} from "../client/src/lib/operation-time-series";
import {
  buildOperationTemporalSeries,
  buildPueWuePairs,
  operationSettingsHref,
} from "../client/src/lib/operation-performance";
import {
  operationPerformanceText,
  performanceCopy,
} from "../client/src/lib/operation-performance-copy";
const row = (
  metricCode: string,
  day: string,
  value: unknown,
  extra: Partial<OperationReading> = {}
): OperationReading => ({
  metricCode,
  measuredAt: Date.parse(day.length === 10 ? `${day}T00:00:00Z` : day),
  value,
  granularity: "diario",
  dataQuality: "valid",
  ...extra,
});

describe("Operations — recuperação dos gráficos", () => {
  it("mostra um par diário isolado e mantém WUE zero medido", () => {
    const pairs = buildPueWuePairs(
      [
        row("pue", "2026-01-01", 1.2),
        row("wue_calculated_daily", "2026-01-01", 0),
      ],
      "diario"
    );
    expect(pairs).toEqual([
      expect.objectContaining({ x: 1.2, y: 0, wueSource: "calculated" }),
    ]);
  });
  it("usa WUE calculado por dia e reportado nos restantes dias, sem apagar pares válidos", () => {
    const pairs = buildPueWuePairs(
      [
        row("pue", "2026-01-01", 1.2),
        row("wue_calculated_daily", "2026-01-01", 0.3),
        row("wue_reportado", "2026-01-01", 0.9),
        row("pue", "2026-01-02", 1.3),
        row("wue_reportado", "2026-01-02", 0.4),
        row("pue", "2026-01-03", 1.4),
        row("wue_reportado", "2026-01-04", 0.5),
      ],
      "diario"
    );
    expect(pairs.map(pair => [pair.x, pair.y, pair.wueSource])).toEqual([
      [1.2, 0.3, "calculated"],
      [1.3, 0.4, "reported"],
    ]);
  });
  it("emparelha no mesmo dia UTC mas não mistura granularidades ou dados demo/reais", () => {
    const input = [
      row("pue", "2026-01-01T00:00:00Z", 1.2),
      row("wue_reportado", "2026-01-01T12:00:00Z", 0.2),
      row("pue", "2026-01-02", 1.3),
      row("wue_reportado", "2026-01-02", 0.3, { isDemo: true }),
      row("pue_15m", "2026-01-01", 1.1, { granularity: "quinze_minutos" }),
      row("wue_15m", "2026-01-01", 0.1, { granularity: "quinze_minutos" }),
    ];
    expect(buildPueWuePairs(input, "diario")).toHaveLength(1);
    expect(buildPueWuePairs(input, "quinze_minutos")).toHaveLength(1);
  });
  it("não inventa pares quando há apenas PUE ou dados inválidos, vazios e não finitos", () => {
    const input = [
      row("pue", "2026-01-01", 1.2),
      row("wue_reportado", "2026-01-01", null),
      row("wue_reportado", "2026-01-01", " "),
      row("wue_reportado", "2026-01-01", Infinity),
      row("wue_reportado", "2026-01-01", 0.2, { dataQuality: "invalid" }),
    ];
    expect(buildPueWuePairs(input, "diario")).toEqual([]);
    expect(
      pairOperationReadings(input, "pue", "wue_reportado", "diario")
    ).toEqual([]);
  });
  it("não funde dias ou semanas com o mesmo rótulo em anos diferentes", () => {
    const readings = [
      row("site_energy_kwh_daily", "2025-01-01", 10),
      row("site_energy_kwh_daily", "2026-01-01", 20),
    ];
    expect(aggregateOperationReadings(readings, "dia")).toHaveLength(2);
    expect(aggregateOperationReadings(readings, "semana")).toHaveLength(2);
  });
  it("inclui água sem somar água potável/industrial nem converter caudal em volume", () => {
    const series = buildOperationTemporalSeries(
      [
        row("water_consumption_m3_daily", "2026-01-01", 0),
        row("water_potable_m3_daily", "2026-01-01", 2),
        row("water_industrial_m3_daily", "2026-01-01", 3),
        row("seawater_flow_lps", "2026-01-01", 100),
      ],
      "dia",
      undefined
    );
    expect(series.points[0]).toMatchObject({
      waterM3: 0,
      potableWaterM3: 2,
      industrialWaterM3: 3,
      siteEnergy: null,
      carbonKg: null,
    });
  });
  it("expõe períodos em falta como null, preserva zeros reais e calcula carbono sem fator predefinido", () => {
    const readings = [
      row("site_energy_kwh_daily", "2026-01-01", 100),
      row("site_energy_kwh_daily", "2026-01-03", 0),
    ];
    const series = buildOperationTemporalSeries(readings, "dia", {
      electricityCarbonFactorKgKwh: 0.25,
    });
    expect(series.points.map(point => point.siteEnergy)).toEqual([
      100,
      null,
      0,
    ]);
    expect(series.points.map(point => point.carbonKg)).toEqual([25, null, 0]);
    expect(
      buildOperationTemporalSeries(readings, "dia", undefined).points.every(
        point => point.carbonKg === null
      )
    ).toBe(true);
    expect(
      buildOperationTemporalSeries([], "dia", {
        electricityCarbonFactorKgKwh: 0.25,
      }).points
    ).toEqual([]);
  });
  it("aceita fator zero explicitamente, mas não fator negativo, vazio ou booleano", () => {
    const input = [row("site_energy_kwh_daily", "2026-01-01", 100)];
    expect(
      buildOperationTemporalSeries(input, "dia", {
        electricityCarbonFactorKgKwh: 0,
      }).points[0].carbonKg
    ).toBe(0);
    for (const factor of [-1, "", null, false])
      expect(
        buildOperationTemporalSeries(input, "dia", {
          electricityCarbonFactorKgKwh: factor,
        }).points[0].carbonKg
      ).toBeNull();
  });
  it("agrega totais mensais sem misturar potência e identifica fator ilustrativo", () => {
    const input = [
      row("site_energy_kwh_daily", "2026-01-01", 100),
      row("site_energy_kwh_daily", "2026-01-02", 50),
      row("site_power_15m_kw", "2026-01-01", 900, {
        granularity: "quinze_minutos",
      }),
    ];
    const series = buildOperationTemporalSeries(input, "mes", {
      electricityCarbonFactorKgKwh: 0.2,
      configurationMode: "illustrative",
    });
    expect(series.points[0]).toMatchObject({
      siteEnergy: 150,
      carbonKg: 30,
      sitePower: null,
    });
    expect(series.illustrative).toBe(true);
  });
  it("não interpola água ou carbono diário para horas", () => {
    const input = [
      row("water_consumption_m3_daily", "2026-01-01", 10),
      row("site_power_15m_kw", "2026-01-01T10:00:00Z", 10, {
        granularity: "quinze_minutos",
      }),
      row("site_power_15m_kw", "2026-01-01T10:15:00Z", 20, {
        granularity: "quinze_minutos",
      }),
    ];
    expect(
      buildOperationTemporalSeries(input, "hora", {
        electricityCarbonFactorKgKwh: 0.25,
      }).points[0]
    ).toMatchObject({ sitePower: 15, waterM3: null, carbonKg: null });
  });
  it("exclui dados inválidos e métricas não conhecidas da agregação", () => {
    expect(
      aggregateOperationReadings(
        [
          row("site_energy_kwh_daily", "2026-01-01", ""),
          row("site_energy_kwh_daily", "2026-01-01", NaN),
          row("site_energy_kwh_daily", "2026-01-01", 10, { measuredAt: NaN }),
          row("unknown", "2026-01-01", 10),
        ],
        "dia"
      )
    ).toEqual([]);
  });
  it("usa rótulos PT/EN e links para as secções administrativas existentes", () => {
    expect(
      buildOperationTemporalSeries(
        [row("site_energy_kwh_daily", "2026-01-01", 10)],
        "semana",
        undefined,
        "en-GB"
      ).points[0].date
    ).toMatch(/^Week of /);
    expect(operationSettingsHref("eficiencia")).toBe(
      "/admin?tab=operacao&section=eficiencia"
    );
    expect(operationSettingsHref("fontes")).toBe(
      "/admin?tab=operacao&section=fontes"
    );
    for (const key of Object.keys(performanceCopy) as Array<
      keyof typeof performanceCopy
    >) {
      expect(operationPerformanceText(key, "pt").length).toBeGreaterThan(0);
      expect(operationPerformanceText(key, "en").length).toBeGreaterThan(0);
    }
  });
});
