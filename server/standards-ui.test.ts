import { describe, expect, it } from "vitest";
import type {
  StandardAssessment,
  StandardDefinition,
  StandardEvidence,
  StandardWorkspace,
} from "../shared/standards-types";
import {
  STANDARD_FAMILIES,
  STANDARD_STATUSES,
} from "../shared/standards-types";
import {
  standardFamilyText,
  standardKindText,
  standardPhaseText,
  standardStatusText,
  standardsText,
  standardsUIText,
} from "../client/src/lib/standards-ui-text";
import { standardsSnapshotCsv } from "../client/src/components/standards/StandardsSnapshot";
import {
  dateInput,
  dateTimestamp,
  evidenceIsCurrent,
  isSafeHttps,
} from "../client/src/components/standards/StandardsPrimitives";

const standard: StandardDefinition = {
  id: "iso-example",
  code: "ISO Example",
  edition: "2026",
  kind: "guidance",
  title: { pt: "Título", en: "Title" },
  domain: { pt: "Domínio", en: "Domain" },
  summary: { pt: "Resumo", en: "Summary" },
  scopeNote: { pt: "Guia original", en: "Original guide" },
  sources: [],
  requirements: [
    {
      id: "scope",
      clause: "4",
      familyKey: "context",
      title: { pt: "Definir âmbito", en: "Define scope" },
      overview: { pt: "Rever o âmbito", en: "Review scope" },
      guideline: { pt: "Criar registo", en: "Create record" },
      evidence: [{ pt: "Mapa", en: "Map" }],
      priority: "high",
      phase: "strategy",
    },
  ],
};
const now = Date.UTC(2026, 10, 3);
const evidence: StandardEvidence = {
  id: 10,
  projectId: 1,
  title: "Scope map",
  familyKey: "context",
  sourceUrl: "https://example.org/map",
  sourceSystem: "SharePoint",
  version: "1",
  owner: "Reviewer",
  validUntil: null,
  createdBy: 1,
};
const assessment: StandardAssessment = {
  projectId: 1,
  standardId: standard.id,
  requirementId: "scope",
  status: "verified",
  checkedEvidenceJson: "[0]",
  evidenceIdsJson: "[10]",
  notes: "Reviewed source scope and confirmed evidence.",
  gap: null,
  responsible: '=HYPERLINK("https://example.org")',
  dueAt: null,
  justification: null,
  reviewedBy: 1,
  reviewedAt: now - 1000,
};
const workspace: StandardWorkspace = {
  catalog: [standard],
  projects: [
    { id: 1, code: "A", name: "Project A" },
    { id: 2, code: "B", name: "Project B" },
  ],
  assessments: [assessment, { ...assessment, projectId: 2 }],
  evidence: [evidence],
  canWrite: true,
};

describe("Standards feature vocabulary", () => {
  it("provides both languages for every UI and enum label", () => {
    for (const vocabulary of [
      standardsUIText,
      standardStatusText,
      standardKindText,
      standardPhaseText,
      standardFamilyText,
    ])
      for (const entry of Object.values(vocabulary)) {
        expect(entry.pt.trim()).not.toBe("");
        expect(entry.en.trim()).not.toBe("");
      }
    expect(Object.keys(standardFamilyText)).toEqual([...STANDARD_FAMILIES]);
    expect(Object.keys(standardStatusText)).toEqual([...STANDARD_STATUSES]);
    expect(standardsText("en")("title")).toBe("Standards");
  });
  it("interpolates counts and communicates the certification boundary", () => {
    expect(standardsText("en")("potentialReuse", { count: 7 })).toBe(
      "Potential reuse across 7 checkpoints"
    );
    expect(standardsText("en")("boundary")).toContain("not certification");
    expect(standardsText("pt")("boundary")).toContain("Não é uma certificação");
  });
});

describe("Standards snapshot", () => {
  it("escapes formulas and quotes in human-authored fields", () => {
    const csv = standardsSnapshotCsv(workspace, 1, "en", now);
    expect(csv).toContain('"\'=HYPERLINK(""https://example.org"")"');
    expect(csv.startsWith("\uFEFF")).toBe(true);
    expect(csv.endsWith("\r\n")).toBe(true);
  });
  it("never uses one project's evidence to verify another", () => {
    const csv = standardsSnapshotCsv(workspace, undefined, "en", now);
    const rows = csv.split("\r\n");
    expect(rows[1]).toContain('"A — Project A"');
    expect(rows[1]).toContain('"Verified","Yes"');
    expect(rows[2]).toContain('"Verified","No"');
    expect(rows[2]).toContain('"1","1","0","0","0","1","1","0"');
  });
  it("filters the snapshot to the current project and translated checkpoint title", () => {
    const csv = standardsSnapshotCsv(workspace, 1, "pt", now);
    expect(csv).toContain("Definir âmbito");
    expect(csv).not.toContain("Project B");
  });
});

describe("Standards reference and date controls", () => {
  it("accepts only HTTPS sources without embedded credentials", () => {
    expect(isSafeHttps("https://example.org/document")).toBe(true);
    expect(isSafeHttps("javascript:alert(1)")).toBe(false);
    expect(isSafeHttps("https://user:password@example.org")).toBe(false);
    expect(isSafeHttps("http://example.org")).toBe(false);
  });
  it("invalidates expired evidence without changing the saved status", () => {
    expect(evidenceIsCurrent(evidence, now)).toBe(true);
    expect(evidenceIsCurrent({ ...evidence, validUntil: now }, now)).toBe(
      false
    );
    expect(evidenceIsCurrent({ ...evidence, validUntil: now + 1 }, now)).toBe(
      true
    );
  });
  it("round-trips a local due-date control as an epoch timestamp", () => {
    expect(dateInput(dateTimestamp("2026-11-03"))).toBe("2026-11-03");
    expect(dateTimestamp("")).toBeNull();
  });
});
