import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const page = readFileSync(
  new URL("../client/src/pages/Leed.tsx", import.meta.url),
  "utf8"
);
const workbench = readFileSync(
  new URL(
    "../client/src/components/leed/LeedMaterialWorkbench.tsx",
    import.meta.url
  ),
  "utf8"
);
const review = readFileSync(
  new URL(
    "../client/src/components/leed/LeedCreditReview.tsx",
    import.meta.url
  ),
  "utf8"
);

describe("LEED strategy and material workflow integration", () => {
  it("mantém o edifício desmontável e liga a seleção ao novo dossiê", () => {
    expect(page).toContain("<LeedBuildingExplorer");
    expect(page).toContain("<LeedMaterialWorkbench");
    expect(page).toContain("focusMaterialId={focusMaterialId}");
    expect(page).toContain("setFocusMaterialId(material.id)");
    expect(page).toContain("seedTemplate={seedTemplate}");
  });
  it("mostra a estratégia separada do inventário e usa o estado técnico real", () => {
    expect(page).toContain("<LeedStrategyPanel");
    expect(review).toContain('credit.technicalStatus || "not_assessed"');
    expect(page).not.toContain('critical ? "non_conform" : "under_review"');
  });
  it("exige evidência e conclusão na revisão humana do crédito", () => {
    expect(review).toContain(
      'status === "conform" && !credit.sourceEvidenceUrl'
    );
    expect(review).toContain("note.trim().length < 15");
    expect(review).toContain("technicalStatus: status");
    expect(page).toContain("<LeedCreditReview credit={credit}");
  });
});
