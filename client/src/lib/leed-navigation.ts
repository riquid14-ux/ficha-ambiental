/** Allowlisted deep links; project and role permissions remain enforced by LEED. */
export function initialLeedTab(search: string): "reports" | "overview" | "building" | "evidence" {
  const tab = new URLSearchParams(search).get("tab");
  return tab === "reports" || tab === "building" || tab === "evidence" ? tab : "overview";
}
