import { describe, expect, it } from "vitest";
import { initialLeedTab } from "../client/src/lib/leed-navigation";

describe("LEED control-room entry", () => {
  it("opens Reports only for the explicit reports link", () => {
    expect(initialLeedTab("?tab=reports")).toBe("reports");
    expect(initialLeedTab("?year=2026&tab=reports")).toBe("reports");
  });
  it("opens the allowlisted material workbench and review queue", () => {
    expect(initialLeedTab("?tab=building")).toBe("building");
    expect(initialLeedTab("?tab=evidence")).toBe("evidence");
    expect(initialLeedTab("?tab=evidence%2Fadmin")).toBe("overview");
  });
  it("keeps the certification overview for absent or unknown targets", () => {
    for (const search of [
      "",
      "?tab=overview",
      "?tab=admin",
      "?tab=REPORTS",
      "?tab=reports%2Fadmin",
      "?tab=invalid&tab=reports",
    ]) {
      expect(initialLeedTab(search)).toBe("overview");
    }
  });
});
