import { monthKey } from "@shared/monthly-inspection";

/** Panel links may supply month=YYYY-MM or separate year/month. Never accept invalid periods. */
export function initialInspectionMonth(
  search: string,
  now = new Date()
): string {
  const params = new URLSearchParams(search);
  const value = params.get("month") ?? "";
  if (/^(20\d{2}|2100)-(0[1-9]|1[0-2])$/.test(value)) return value;
  const year = params.get("year") ?? "";
  if (/^(20\d{2}|2100)$/.test(year) && /^(?:[1-9]|1[0-2])$/.test(value)) {
    return monthKey(Number(year), Number(value));
  }
  return monthKey(now.getFullYear(), now.getMonth() + 1);
}
