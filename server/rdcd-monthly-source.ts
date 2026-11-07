import { TRPCError } from "@trpc/server";
import { sql } from "drizzle-orm";
import { z } from "zod";

export const rdcdMonthInput = z.string().regex(/^(20\d{2})-(0[1-9]|1[0-2])$/);
export const rdcdSourceInput = z.enum(["legacy_weekly", "monthly_inspection"]);
/** Store in rdcd_reports.contentJson; not a new source or monthly mutation. */
export const rdcdMonthlyPresentationInput = z.enum([
  "compiled_by_measure",
  "individual_reports",
]);

export function validateRdcdMonthPeriod(
  startMonth?: string,
  endMonth?: string
) {
  if (
    !startMonth ||
    !endMonth ||
    !rdcdMonthInput.safeParse(startMonth).success ||
    !rdcdMonthInput.safeParse(endMonth).success
  ) {
    return "Defina o primeiro e o último mês dos relatórios da fiscalização.";
  }
  const [startYear, startNumber] = startMonth.split("-").map(Number);
  const [endYear, endNumber] = endMonth.split("-").map(Number);
  const count = (endYear - startYear) * 12 + endNumber - startNumber + 1;
  if (count < 1 || count > 6)
    return "A compilação deve abranger entre um e seis meses consecutivos.";
  return null;
}

export function validateRdcdMonthlySources(
  rows: Array<{
    id: number;
    projectId: number;
    year: number;
    month: number;
    status: string;
  }>,
  input: {
    projectId: number;
    startMonth?: string;
    endMonth?: string;
    monthlyReportIds?: number[];
  }
) {
  const periodError = validateRdcdMonthPeriod(input.startMonth, input.endMonth);
  if (periodError)
    throw new TRPCError({ code: "BAD_REQUEST", message: periodError });
  const requestedIds = Array.from(new Set(input.monthlyReportIds || []));
  if (
    rows.length !== requestedIds.length ||
    requestedIds.some(id => !rows.some(row => Number(row.id) === id))
  ) {
    throw new TRPCError({
      code: "BAD_REQUEST",
      message:
        "Os relatórios mensais selecionados não são fontes válidas deste RDCD.",
    });
  }
  const months = new Set<string>();
  for (const row of rows) {
    const month = `${row.year}-${String(row.month).padStart(2, "0")}`;
    if (
      Number(row.projectId) !== input.projectId ||
      row.status !== "finalized" ||
      month < input.startMonth! ||
      month > input.endMonth! ||
      months.has(month)
    ) {
      throw new TRPCError({
        code: "BAD_REQUEST",
        message:
          "Selecione apenas relatórios finalizados, um por mês, do projeto e período definidos.",
      });
    }
    months.add(month);
  }
  // Um rascunho pode aguardar meses ainda não finalizados; a emissão verifica
  // a completude de todo o período no endpoint de compilação mensal.
  return requestedIds;
}

export async function readRdcdMonthlySources(database: any, ids: number[]) {
  if (ids.length === 0) return [];
  const result = await database.execute(sql`
    SELECT id, projectId, year, month, status
      FROM monthly_inspection_reports
      WHERE id IN (${sql.join(
        ids.map(id => sql`${id}`),
        sql`, `
      )})
  `);
  return ((result as any)[0] || []) as Array<{
    id: number;
    projectId: number;
    year: number;
    month: number;
    status: string;
  }>;
}
