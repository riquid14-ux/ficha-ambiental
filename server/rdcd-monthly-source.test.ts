import { describe, expect, it } from "vitest";
import { rdcdMonthInput, validateRdcdMonthPeriod, validateRdcdMonthlySources } from "./rdcd-monthly-source";

const input = { projectId: 2, startMonth: "2026-10", endMonth: "2027-03", monthlyReportIds: [10, 11] };
const sources = [
  { id: 10, projectId: 2, year: 2026, month: 10, status: "finalized" },
  { id: 11, projectId: 2, year: 2027, month: 3, status: "finalized" },
];

describe("RDCD — origem nos relatórios mensais", () => {
  it("aceita seis meses que atravessam o ano", () => {
    expect(validateRdcdMonthPeriod("2026-10", "2027-03")).toBeNull();
    expect(validateRdcdMonthlySources(sources, input)).toEqual([10, 11]);
  });
  it("recusa meses impossíveis, períodos invertidos e mais de seis meses", () => {
    expect(rdcdMonthInput.safeParse("2026-00").success).toBe(false);
    expect(rdcdMonthInput.safeParse("2026-13").success).toBe(false);
    expect(validateRdcdMonthPeriod("2026-10", "2026-09")).not.toBeNull();
    expect(validateRdcdMonthPeriod("2026-10", "2027-04")).not.toBeNull();
  });
  it("permite guardar um rascunho enquanto faltam relatórios, sem os inventar", () => {
    expect(validateRdcdMonthlySources([], { ...input, monthlyReportIds: [] })).toEqual([]);
  });
  it("não aceita um relatório de outro projeto", () => {
    expect(() => validateRdcdMonthlySources([{ ...sources[0], projectId: 3 }, sources[1]], input)).toThrow();
  });
  it("não aceita rascunhos ou fontes fora do período", () => {
    expect(() => validateRdcdMonthlySources([{ ...sources[0], status: "draft" }, sources[1]], input)).toThrow();
    expect(() => validateRdcdMonthlySources([{ ...sources[0], month: 9 }, sources[1]], input)).toThrow();
  });
  it("não aceita identificadores inexistentes nem dois relatórios para o mesmo mês", () => {
    expect(() => validateRdcdMonthlySources(sources.slice(0, 1), input)).toThrow();
    expect(() => validateRdcdMonthlySources([sources[0], { ...sources[0], id: 11 }], input)).toThrow();
  });
  it("guarda uma referência única para cada relatório", () => {
    expect(validateRdcdMonthlySources(sources, { ...input, monthlyReportIds: [10, 10, 11] })).toEqual([10, 11]);
  });
});
