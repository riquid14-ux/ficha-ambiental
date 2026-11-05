/** Only the reports deep link is accepted; permissions remain enforced by LEED. */
export function initialLeedTab(search: string): "reports" | "overview" {
  return new URLSearchParams(search).get("tab") === "reports"
    ? "reports"
    : "overview";
}
