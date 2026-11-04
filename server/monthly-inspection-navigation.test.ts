import { describe, expect, it } from "vitest";
import { initialInspectionMonth } from "../client/src/lib/monthly-inspection-navigation";
import { readFileSync } from "node:fs";

const now = new Date(2026, 10, 4);
describe("monthly inspection panel navigation", () => {
  it("opens the exact linked month rather than the current one", () => {
    expect(initialInspectionMonth("?year=2026&month=7&id=1", now)).toBe(
      "2026-07"
    );
    expect(initialInspectionMonth("?month=2027-02", now)).toBe("2027-02");
  });
  it("ignores malformed or out-of-range periods", () => {
    for (const query of [
      "",
      "?month=2026-13",
      "?year=1800&month=7",
      "?year=2026&month=99",
      "?year=2026&month=0",
      "?month=invalid",
    ]) {
      expect(initialInspectionMonth(query, now)).toBe("2026-11");
    }
  });
  it("exposes creation failures in the page and a pending/retry action", () => {
    const source = readFileSync(
      new URL("../client/src/pages/MonthlyInspection.tsx", import.meta.url),
      "utf8"
    );
    expect(source).toContain("create.isError");
    expect(source).toContain('className="mi-create-error"');
    expect(source).toContain("aria-busy={create.isPending}");
    expect(source).toContain('tx("retryLoad")');
  });
});
