import { describe, expect, it } from "vitest";
import {
  findLeedDeliveryTasks, getLeedDeliveryChecklistTemplates, leedDeliveryCompletionGate,
  leedDeliveryDocumentedDone, leedDeliveryEvidenceUrl, leedDeliveryTaskDescription,
  leedDeliveryTaskPrefix, leedDeliveryTaskTitle, suggestLeedDeliveryCredits,
} from "../shared/leed-delivery-checklists";

const templates = getLeedDeliveryChecklistTemplates();
describe("LEED documentary delivery gates", () => {
  it("provides 36 unique, bilingual templates: 12 for each delivery stage", () => {
    expect(templates).toHaveLength(36);
    expect(new Set(templates.map(item => item.id)).size).toBe(36);
    for (const stage of ["design", "construction", "commissioning"]) expect(templates.filter(item => item.stage === stage)).toHaveLength(12);
    for (const item of templates) {
      for (const pair of [item.title, item.evidence, item.responsible]) {
        expect(pair.pt.length).toBeGreaterThan(5); expect(pair.en.length).toBeGreaterThan(5);
      }
      expect(item.creditKeywords.length).toBeGreaterThan(0); expect(typeof item.required).toBe("boolean");
    }
  });
  it("returns isolated values so callers cannot mutate shared templates", () => {
    const copy = getLeedDeliveryChecklistTemplates();
    copy[0].title.pt = "changed"; copy[0].evidence.en = "changed"; copy[0].creditKeywords.push("changed");
    expect(getLeedDeliveryChecklistTemplates()[0]).toEqual(templates[0]);
  });
  it("uses stable prefix IDs and bilingual evidence descriptions for persisted tasks", () => {
    for (const item of templates) {
      expect(leedDeliveryTaskTitle(item)).toBe(`[LEED-CHECK:${item.id}] ${item.title.pt}`);
      expect(leedDeliveryTaskTitle(item).length).toBeLessThan(500);
      expect(leedDeliveryTaskDescription(item)).toContain(`PT: ${item.evidence.pt}`);
      expect(leedDeliveryTaskDescription(item)).toContain(`EN: ${item.evidence.en}`);
    }
  });
  it("matches only exact checklist identity and certification, independently of translated title", () => {
    const item = templates[0]; const prefix = leedDeliveryTaskPrefix(item.id);
    const tasks = [
      { id: 1, certificationId: 7, title: `${prefix} ${item.title.en}` },
      { id: 2, certificationId: 8, title: `${prefix} ${item.title.pt}` },
      { id: 3, certificationId: 7, title: `note ${prefix} test` },
      { id: 4, certificationId: 7, title: `[LEED-CHECK:${item.id}-other] different` },
    ];
    expect(findLeedDeliveryTasks(tasks, item, 7).map(task => task.id)).toEqual([1]);
  });
  it("keeps duplicate matches visible rather than choosing a green result automatically", () => {
    const item = templates[0]; const task = { title: leedDeliveryTaskTitle(item), certificationId: 7 };
    expect(findLeedDeliveryTasks([{ ...task, id: 1 }, { ...task, id: 2 }], item, 7)).toHaveLength(2);
  });
  it("accepts only HTTPS evidence without embedded credentials", () => {
    expect(leedDeliveryEvidenceUrl(" https://example.org/report?page=4 ")).toBe("https://example.org/report?page=4");
    for (const url of ["", "example.org", "http://example.org", "javascript:alert(1)", "data:text/plain,test", "/relative", "https://user:password@example.org/"]) expect(leedDeliveryEvidenceUrl(url)).toBeNull();
  });
  it("requires a documentary URL and at least 15 trimmed characters to complete", () => {
    expect(leedDeliveryCompletionGate({})).toEqual({ valid: false, missingEvidence: true, missingNote: true });
    expect(leedDeliveryCompletionGate({ externalReferenceUrl: "https://example.org/report", completionNote: "short" }).valid).toBe(false);
    expect(leedDeliveryCompletionGate({ externalReferenceUrl: "https://example.org/report", completionNote: "Verified by reviewer, page 4." }).valid).toBe(true);
  });
  it("does not count unsupported done, in-progress or N/A as documented completion", () => {
    const evidence = { externalReferenceUrl: "https://example.org/report", completionNote: "Verified by reviewer, page 4." };
    expect(leedDeliveryDocumentedDone({ status: "done" })).toBe(false);
    expect(leedDeliveryDocumentedDone({ ...evidence, status: "done" })).toBe(true);
    expect(leedDeliveryDocumentedDone({ ...evidence, status: "not_applicable" })).toBe(false);
    expect(leedDeliveryDocumentedDone({ ...evidence, status: "in_progress" })).toBe(false);
  });
  it("suggests imported requirements by accent-insensitive keywords without selecting or mutating them", () => {
    const item = templates.find(item => item.id === "design-water")!;
    const credits = [
      { id: 1, title: "Redução de água interior", requirements: "Confirmar aparelhos", selectedForTarget: false, creditType: "credit" },
      { id: 2, title: "Project", requirements: "water reduction", creditType: "project_information" },
      { id: 3, title: "Energy performance", creditType: "credit" },
    ];
    const before = JSON.stringify(credits);
    expect(suggestLeedDeliveryCredits(item, credits).map(credit => credit.id)).toEqual([1]);
    expect(JSON.stringify(credits)).toBe(before);
    expect(credits[0].selectedForTarget).toBe(false);
  });
  it("covers OPR/BOD, design, acquisition, site records, functional tests, O&M, training and seasonal gates", () => {
    for (const id of ["design-opr", "design-bod", "design-cx-review", "design-energy", "design-water", "design-mobility", "design-procurement", "design-emissions", "design-mr-calculation", "construction-epd", "construction-quantities", "construction-waste", "construction-ev", "construction-water", "cx-cooling", "cx-power", "cx-bms-metering", "cx-water", "cx-issues", "cx-om", "cx-training", "cx-seasonal"]) expect(templates.some(item => item.id === id), id).toBe(true);
    expect(templates.find(item => item.id === "cx-seasonal")?.required).toBe(false);
    expect(templates.find(item => item.id === "cx-final-dossier")?.evidence.en).toMatch(/not GBCI review or certification/);
  });
});
