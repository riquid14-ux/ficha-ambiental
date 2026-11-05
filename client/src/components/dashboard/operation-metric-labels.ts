const LABELS: Record<string, readonly [string, string]> = {
  site_energy_kwh_daily: ["Energia diária do site", "Daily site energy"],
  it_energy_kwh_daily: ["Energia diária de TI", "Daily IT energy"],
  esw_energy_kwh_daily: [
    "Energia diária do sistema de água do mar",
    "Daily seawater system energy",
  ],
  it_power_avg_kw: ["Potência média de TI", "Average IT power"],
  site_power_avg_kw: ["Potência média do site", "Average site power"],
  esw_power_avg_kw: [
    "Potência do sistema de água do mar",
    "Seawater system power",
  ],
  pue: ["PUE", "PUE"],
  wue_reportado: ["WUE reportado", "Reported WUE"],
  seawater_intake_temp_c: [
    "Temperatura de captação de água do mar",
    "Seawater intake temperature",
  ],
  seawater_return_temp_c: [
    "Temperatura de retorno de água do mar",
    "Seawater return temperature",
  ],
  seawater_delta_t_k: [
    "Diferença de temperatura da água do mar",
    "Seawater temperature difference",
  ],
  seawater_flow_lps: ["Caudal de água do mar", "Seawater flow"],
  seawater_pumping_cop: [
    "COP de bombagem de água do mar",
    "Seawater pumping COP",
  ],
  heat_exchanger_approach_k: [
    "Aproximação térmica do permutador",
    "Heat exchanger approach",
  ],
  outdoor_temp_avg_c: [
    "Temperatura exterior média",
    "Average outdoor temperature",
  ],
  pcw_supply_temp_c: [
    "Temperatura de ida do circuito PCW",
    "PCW supply temperature",
  ],
  pcw_return_temp_c: [
    "Temperatura de retorno do circuito PCW",
    "PCW return temperature",
  ],
  pcw_delta_t_k: [
    "Diferença de temperatura do circuito PCW",
    "PCW temperature difference",
  ],
  seawater_thermal_load_kw: [
    "Carga térmica do sistema de água do mar",
    "Seawater thermal load",
  ],
};

/** Display aliases only: the original code, units and readings remain authoritative. */
export function operationMetricLabel(code: string, language: string): string {
  const labels = LABELS[code.toLowerCase()];
  return labels ? labels[language === "en" ? 1 : 0] : code;
}
