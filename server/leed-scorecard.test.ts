import { describe, expect, it } from "vitest";
import { parseLeedScorecardCsv } from "./routers";

describe("parseLeedScorecardCsv", () => {
  it("preserva categoria, estado e cenário Platinum sem marcar conformidade", () => {
    const csv = [
      "Type,CREDIT AND/OR PREREQUISITE,Stage,Credit Manager,Responsible Party,Aim,Available Points,Base Scenario,Gold Scenario,Platinum Scenario,Requirements,Delivery Status,Strategy,Item Code,Deliverables,Link to supporting document,Status of Evidence,Date of delivery,Responsible for Delivery,Comments",
      "ENERGY AND ATMOSPHERE",
      "Pre-Req,Minimum Energy Performance,Design,LEED AP,Target,Energy savings,Mandatory,,,,Baseline modelling,WIP,Model,EA.2.1.1,Energy model,,PENDING,,",
      "Credit,Optimize Energy Performance,Design,LEED AP,Target,Energy savings,18 points,,12,18,Energy simulation,CRITICAL,Model,EA.2.1.2,Report,https://acc.example/report,UNDER REVIEW,,",
    ].join("\n");
    const result = parseLeedScorecardCsv(csv);
    expect(result.credits).toHaveLength(2);
    expect(result.credits[0]).toMatchObject({ category: "Energy and Atmosphere", creditType: "prerequisite", availablePoints: 0, deliveryStatus: "WIP", technicalStatus: "not_assessed" });
    expect(result.credits[1]).toMatchObject({ title: "Optimize Energy Performance", availablePoints: 18, platinumScenarioPoints: "18", selectedForTarget: true, deliveryStatus: "CRITICAL", technicalStatus: "evidence_pending" });
    expect(result.summary).toMatchObject({ totalItems: 2, prerequisites: 1, credits: 1, platinumScenarioPoints: 18 });
  });
});
