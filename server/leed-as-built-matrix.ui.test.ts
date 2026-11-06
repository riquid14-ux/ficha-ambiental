// @vitest-environment jsdom
import React, { createElement } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { LeedMaterialAnalysisMatrix } from "../client/src/components/leed/LeedMaterialAnalysisMatrix";
import { materialAnalysisContext } from "../shared/leed-as-built";
import type { MaterialGuide } from "../shared/leed-material-guides";

const version = "LEED v4.1 BD+C";
const specification = { id: "flow", requirement: "Confirm the recorded maximum fixture flow", source: "Plumbing specification P-04", revision: "C · 2026-10-02", operator: "max" as const, value: 6, unit: "L/min" };
const credits = [{ id: 7, itemCode: "WEc2", title: "Indoor water use", requirements: "Provide the exact fixture model and applicable flow evidence.", deliverables: "Fixture schedule and datasheet" }];
const material = { id: 12, certificationId: 2, buildingArea: "agua", elementName: "Washbasin tap", productName: "Tap F1", manufacturer: "Acme", recordStatus: "installed", creditIdsJson: "[7]", metadataJson: JSON.stringify({ asBuiltRequirements: [specification], epdNumber: "EPD-2026", vocContentGL: 0, emissionsTestReference: "Certificate E4" }) };
const cited = { page: 4, quote: "Acme Tap F1 flow 5 L/min." };
const registeredCheck = { checkId: "credit:7:1", creditId: 7, requirement: credits[0].requirements, status: "supports", rationale: "The manufacturer identifies the exact fixture.", citations: [cited], gaps: [] };
const numericCheck = { checkId: "asbuilt:flow", creditId: null, requirement: specification.requirement, status: "supports", rationale: "The declared flow is quoted.", citations: [cited], gaps: [], source: "Plumbing specification P-04 · revision C", extractedValue: 5, extractedUnit: "L/min", comparison: "5 L/min ≤ 6 L/min; verify the specified application." };
const guide: MaterialGuide = { id: "fixture-guide", title: { pt: "Guia de aparelhos", en: "Fixture guide" }, scope: { pt: "Referência", en: "Reference" }, why: { pt: "Confirmar", en: "Verify" }, checks: [{ id: "fixture-guide:scope", title: { pt: "Confirmar âmbito indicativo", en: "Verify indicative scope" }, detail: { pt: "Verificar", en: "Verify" }, documents: ["Datasheet"] }], typicalCredits: [], pitfalls: [], carbonFields: [], sources: [], checkedAt: "2026-11-06" };
const guideCheck = { checkId: guide.checks[0].id, creditId: null, requirement: guide.checks[0].title.en, status: "supports", rationale: "Preparatory source claim.", citations: [cited], gaps: [] };
function review(overrides: Record<string, any> = {}, subject = material, linked = credits) {
  return { version, context: materialAnalysisContext(subject, version, linked), checks: [registeredCheck, numericCheck], gaps: [], missingData: [], epdSnapshot: { productName: "Tap F1", manufacturer: "Acme", epdNumber: "EPD-2026", citations: [cited] }, ...overrides };
}
function document(result: any = review(), overrides: Record<string, any> = {}) {
  return { id: 33, filename: "fixture.pdf", fileKey: "leed/materials/2/12/fixture.pdf", analysisStatus: "completed", analysisJson: result == null ? null : JSON.stringify(result), ...overrides };
}
function show(options: Record<string, any> = {}) {
  return render(createElement(LeedMaterialAnalysisMatrix, { document: document(), material, guides: [], language: "en", leedSystem: version, credits, ...options }));
}
function summary() { return screen.getByRole("region", { name: "Documentary summary" }); }
function matrix() { return screen.getByRole("region", { name: "Requirement → evidence → gap matrix" }); }
function count(label: string, value: number) {
  const item = within(summary()).getByText(label).parentElement!;
  expect(within(item).getByText(String(value)).tagName).toBe("STRONG");
}

beforeEach(() => vi.stubGlobal("React", React));
afterEach(cleanup);

describe("as-built documentary comparison matrix", () => {
  it("counts only current registered and as-built evidence, separates guide checks and makes the non-approval warning explicit", () => {
    show({ guides: [guide], document: document(review({ checks: [registeredCheck, numericCheck, guideCheck] })) });
    count("supported", 2); count("gaps", 0); count("conflicts", 0);
    expect(summary().getAttribute("data-current")).toBe("true");
    expect(within(summary()).getByText("Documentary evidence, not approval/points.")).toBeTruthy();
    expect(within(matrix()).getAllByRole("article")).toHaveLength(2);
    const guideDetails = screen.getByText("Reference guide · separate from the verdict · 1").closest("details")!;
    expect(guideDetails.hasAttribute("open")).toBe(false);
    expect(within(guideDetails).getByRole("article", { name: "Verify indicative scope" })).toBeTruthy();
    expect(screen.getAllByText("AI: supporting evidence — verify").length).toBeGreaterThan(0);
  });

  it("renders exact required and extracted values, source, revision and literal PDF quotation on separate sides", () => {
    show();
    const card = within(matrix()).getByRole("article", { name: specification.requirement });
    expect(within(card).getByRole("heading", { name: "Required" })).toBeTruthy();
    expect(within(card).getByRole("heading", { name: "Found in the PDF" })).toBeTruthy();
    expect(within(card).getByText("≤ 6 L/min")).toBeTruthy();
    expect(within(card).getByText("5 L/min")).toBeTruthy();
    expect(within(card).getByText(specification.source)).toBeTruthy();
    expect(within(card).getByText(specification.revision)).toBeTruthy();
    expect(within(card).getByText(`“${cited.quote}”`)).toBeTruthy();
    expect(within(card).getByText(numericCheck.comparison, { exact: false })).toBeTruthy();
  });

  it("filters Todos/Lacunas/Conflitos/Com evidência with visible counts and actionable gap navigation", async () => {
    const user = userEvent.setup();
    const missing = { ...specification, id: "delivery", requirement: "Provide the installed batch delivery record", operator: "documentary", value: null, unit: "" };
    const subject = { ...material, metadataJson: JSON.stringify({ asBuiltRequirements: [specification, missing] }) };
    const conflict = { ...numericCheck, status: "does_not_support", extractedValue: 8, citations: [{ page: 6, quote: "Flow 8 L/min." }], gaps: ["Clarify the supplied fixture model"] };
    show({ material: subject, document: document(review({ checks: [registeredCheck, conflict] }, subject)) });
    count("supported", 1); count("gaps", 1); count("conflicts", 1);
    await user.click(screen.getByRole("button", { name: "Gaps 1" }));
    expect(within(matrix()).getAllByRole("article")).toHaveLength(1);
    expect(within(matrix()).getByRole("article", { name: missing.requirement })).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Conflicts 1" }));
    expect(within(matrix()).getAllByRole("article")).toHaveLength(1);
    expect(within(matrix()).getByRole("article", { name: specification.requirement }).getAttribute("data-status")).toBe("does_not_support");
    expect(screen.getByRole("button", { name: "Conflicts 1" }).getAttribute("aria-pressed")).toBe("true");
    await user.click(screen.getByRole("button", { name: "With evidence 2" }));
    expect(within(matrix()).getAllByRole("article")).toHaveLength(2);
    await user.click(within(screen.getByRole("region", { name: "Next actions · close gaps" })).getByRole("link", { name: missing.requirement }));
    expect(screen.getByRole("button", { name: "All 3" }).getAttribute("aria-pressed")).toBe("true");
    expect(within(matrix()).getAllByRole("article")).toHaveLength(3);
    expect(screen.getAllByText("Clarify the supplied fixture model").length).toBeGreaterThan(0);
  });

  it("links each PDF citation only to authorized private storage with its page anchor and preserves strong filename labels", () => {
    show();
    const links = screen.getAllByRole("link", { name: "fixture.pdf · p. 4" });
    expect(links.length).toBeGreaterThan(1);
    for (const link of links) {
      expect(link.getAttribute("href")).toBe("/api/storage/object/leed/materials/2/12/fixture.pdf#page=4");
      expect(link.querySelector("strong")?.textContent).toBe("fixture.pdf · p. 4");
      expect(link.getAttribute("rel")).toContain("noopener");
    }
  });

  it.each(["https://untrusted.example/fixture.pdf", "leed/../fixture.pdf", "../fixture.pdf", null])("never uses an external or unsafe file key for a citation: %s", fileKey => {
    show({ document: document(review(), { fileKey, url: "https://untrusted.example/fixture.pdf" }) });
    expect(screen.queryByRole("link", { name: "fixture.pdf · p. 4" })).toBeNull();
    expect(screen.getAllByText("fixture.pdf · p. 4")[0].tagName).toBe("STRONG");
  });

  it.each([
    ["legacy context", (result: any) => ({ ...result, context: undefined })],
    ["version", (result: any) => ({ ...result, version: "LEED v5" })],
    ["material identity", (result: any) => ({ ...result, context: { ...result.context, materialKey: "old identity" } })],
    ["requirements", (result: any) => ({ ...result, context: { ...result.context, requirementsKey: "old requirement" } })],
  ])("keeps %s stale evidence visible without any green current support", async (_name, stale) => {
    const user = userEvent.setup();
    show({ document: document(stale(review())) });
    count("supported", 0); count("gaps", 2); count("conflicts", 0);
    expect(summary().getAttribute("data-current")).toBe("false");
    expect(summary().querySelector('[data-tone="supported"]')).toBeNull();
    expect(screen.getByText(/Outdated analysis —/)).toBeTruthy();
    expect(screen.getAllByText("fixture.pdf · p. 4").length).toBeGreaterThan(0);
    await user.click(screen.getByRole("button", { name: "With evidence 2" }));
    expect(within(matrix()).getAllByRole("article")).toHaveLength(2);
    for (const card of within(matrix()).getAllByRole("article")) expect(card.getAttribute("data-status")).toBe("insufficient");
  });

  it.each(["queued", "failed"])("does not count preserved supports as current while %s", analysisStatus => {
    show({ document: document(review(), { analysisStatus }) });
    count("supported", 0); count("gaps", 2);
    expect(summary().getAttribute("data-current")).toBe("false");
    expect(screen.getByText(/Previous result preserved/)).toBeTruthy();
    expect(screen.getAllByText("fixture.pdf · p. 4").length).toBeGreaterThan(0);
  });

  it("shows both registered and as-built requirements and the supplier action checklist before any scan", () => {
    show({ document: document(null, { analysisStatus: "not_requested" }) });
    count("supported", 0); count("gaps", 2);
    expect(within(matrix()).getByRole("article", { name: credits[0].requirements })).toBeTruthy();
    expect(within(matrix()).getByRole("article", { name: specification.requirement })).toBeTruthy();
    expect(screen.getByText("This document has not yet been technically read.")).toBeTruthy();
    expect(screen.getAllByText(/Not yet analyzed in this PDF/)).toHaveLength(2);
    const actions = screen.getByRole("region", { name: "Next actions · close gaps" });
    expect(within(actions).getAllByText(/Request evidence and a verifiable quotation for/)).toHaveLength(2);
  });

  it("adds unanalyzed metadata and current linked-credit requirements even when old checks omit them", () => {
    const nextCredits = [...credits, { id: 8, itemCode: "MRc2", title: "Product disclosure", requirements: "Provide the product-specific declaration", deliverables: "Declaration PDF" }, { id: 9, itemCode: "EQc2", title: "Emissions", requirements: "", deliverables: "Certificate" }];
    const subject = { ...material, creditIdsJson: "[7,8,9,10]" };
    show({ material: subject, credits: nextCredits, document: document(review({ checks: [registeredCheck] }, subject, nextCredits)) });
    count("supported", 1); count("gaps", 4); count("conflicts", 0);
    expect(within(matrix()).getAllByRole("article")).toHaveLength(5);
    expect(within(matrix()).getByRole("article", { name: "Provide the product-specific declaration" })).toBeTruthy();
    expect(within(matrix()).getByRole("article", { name: "Linked credit #10" })).toBeTruthy();
    expect(within(matrix()).getAllByText(/Registered requirement text is missing/)).toHaveLength(2);
    expect(screen.getByRole("button", { name: "With evidence 1" })).toBeTruthy();
  });

  it("does not replace changed live credit requirements with historical saved text", () => {
    const nextCredits = [{ ...credits[0], requirements: "Use the current registered requirements and addenda." }];
    show({ credits: nextCredits });
    count("supported", 0); count("gaps", 2);
    expect(within(matrix()).getByRole("article", { name: nextCredits[0].requirements })).toBeTruthy();
    expect(screen.getByText(/Outdated analysis —/)).toBeTruthy();
  });

  it("keeps absent citations and incomparable numeric units as gaps rather than inventing conversions", () => {
    show({ document: document(review({ checks: [{ ...registeredCheck, citations: [] }, { ...numericCheck, extractedValue: 5, extractedUnit: "m3/h", citations: [{ page: 4, quote: "Flow 5 m3/h." }] }] })) });
    count("supported", 0); count("gaps", 2); count("conflicts", 0);
    expect(within(matrix()).getAllByRole("article").every(card => card.getAttribute("data-status") === "insufficient")).toBe(true);
    expect(screen.getByText("5 m3/h")).toBeTruthy();
  });

  it("preserves an extracted zero and never counts a number absent from the literal quotation", () => {
    const zero = { ...specification, value: 0, unit: "g/L" };
    const subject = { ...material, metadataJson: JSON.stringify({ asBuiltRequirements: [zero] }) };
    const zeroCheck = { ...numericCheck, extractedValue: 0, extractedUnit: "g/L", citations: [{ page: 2, quote: "VOC content 0 g/L." }] };
    const view = show({ material: subject, document: document(review({ checks: [registeredCheck, zeroCheck] }, subject)) });
    count("supported", 2); expect(screen.getByText("0 g/L")).toBeTruthy();
    view.rerender(createElement(LeedMaterialAnalysisMatrix, { material: subject, credits, guides: [], language: "en", leedSystem: version, document: document(review({ checks: [registeredCheck, { ...zeroCheck, citations: [{ page: 2, quote: "Low VOC content." }] }] }, subject)) }));
    count("supported", 1); count("gaps", 1);
  });

  it("does not treat not-applicable as supporting evidence and has an empty conflict filter", async () => {
    const user = userEvent.setup();
    show({ document: document(review({ checks: [{ ...registeredCheck, status: "not_applicable", citations: [] }, numericCheck] })) });
    count("supported", 1); count("gaps", 0); count("conflicts", 0);
    expect(within(summary()).getByText("1 suggested out of scope — verify")).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Conflicts 0" }));
    expect(screen.getByText("No requirements in this filter.")).toBeTruthy();
  });

  it("keeps identity, EPD and VOC in collapsed details, preserves declared zero and omits fictitious EPD editions", async () => {
    const user = userEvent.setup();
    show();
    const details = screen.getByText("Identity, EPD and VOC — separate checks").closest("details")!;
    expect(details.hasAttribute("open")).toBe(false);
    await user.click(screen.getByText("Identity, EPD and VOC — separate checks"));
    expect(details.hasAttribute("open")).toBe(true);
    expect(within(details).getByText("Certificate E4")).toBeTruthy();
    expect(within(details).getByText("0")).toBeTruthy();
    expect(within(details).getAllByText("EPD-2026").length).toBeGreaterThan(0);
    expect(screen.queryByText("EPD edition / version")).toBeNull();
    expect(within(details).getByText(/Recorded values are user declarations, not AI results/)).toBeTruthy();
  });

  it("renders Portuguese comparison labels and filters without replacing useful existing AI wording", async () => {
    const user = userEvent.setup();
    show({ language: "pt" });
    const ptSummary = screen.getByRole("region", { name: "Resumo documental" });
    expect(within(ptSummary).getByText("Evidência documental, não aprovação/pontos.")).toBeTruthy();
    expect(screen.getAllByText("Exigido")).toHaveLength(2);
    expect(screen.getAllByText("Encontrado no PDF")).toHaveLength(2);
    expect(screen.getAllByText("IA: evidência de apoio — confirmar").length).toBeGreaterThan(0);
    await user.click(screen.getByRole("button", { name: "Lacunas 0" }));
    expect(screen.getByText("Nenhum requisito neste filtro.")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Todos 2" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Conflitos 0" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Com evidência 2" })).toBeTruthy();
  });
});
