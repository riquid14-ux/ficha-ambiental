// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from "vitest";
import React, { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import type { StandardsRegisterRecord } from "../shared/standards-register-types";
import type { StandardWorkspace } from "../shared/standards-types";
import {
  registerUIText,
  registerText,
  registerStatusText,
  regulatoryStatusText,
  regulatoryTopicText,
  registerSnapshotCsv,
} from "../client/src/lib/standards-register-ui-text";
const state = vi.hoisted(() => ({
  language: "pt",
  role: "admin",
  canWrite: true,
}));
vi.mock("@/_core/hooks/useAuth", () => ({
  useAuth: () => ({ user: { role: state.role } }),
}));
vi.mock("@/contexts/LanguageContext", () => ({
  useLanguage: () => ({ language: state.language }),
}));
vi.mock("@/contexts/ProjectContext", () => ({
  useProject: () => ({
    activeProject: { id: 1, code: "SIN01", enabledModules: null },
  }),
}));
vi.mock("@/lib/trpc", () => ({
  trpc: {
    standardsRegister: {
      workspace: {
        useQuery: () => ({
          data: { records: [], dossiers: [], canWrite: state.canWrite },
          isLoading: false,
          refetch: vi.fn(),
        }),
      },
      save: { useMutation: () => ({ isPending: false, mutate: vi.fn() }) },
    },
  },
}));
import {
  StandardsRegister,
  REGISTER_SECTIONS,
  registerDraft,
  draftFromRecord,
  scopedRegisterRecords,
  validRegisterDraft,
} from "../client/src/components/standards/StandardsRegister";
const record: StandardsRegisterRecord = {
  ...registerDraft(1, "planning"),
  id: 1,
  title: '=HYPERLINK("https://example.org")',
  linkedIsoIdsJson: '["iso-9001"]',
  createdBy: 1,
  reviewedBy: null,
  reviewedAt: null,
  updatedAt: new Date("2026-11-03"),
};
const projects = [
  { id: 1, code: "A", name: "Alpha" },
  { id: 2, code: "B", name: "Beta" },
];
const workspace: StandardWorkspace = {
  catalog: [],
  projects,
  assessments: [],
  evidence: [],
  canWrite: true,
};
beforeEach(() => {
  vi.stubGlobal("React", React);
  state.language = "pt";
  state.role = "admin";
  state.canWrite = true;
});
describe("Standards register UI", () => {
  it("has complete local bilingual vocabulary and distinct proposals", () => {
    for (const vocabulary of [
      registerUIText,
      registerStatusText,
      regulatoryStatusText,
      regulatoryTopicText,
    ])
      for (const entry of Object.values(vocabulary)) {
        expect(entry.pt.trim()).not.toBe("");
        expect(entry.en.trim()).not.toBe("");
      }
    expect(REGISTER_SECTIONS).toEqual([
      "overview",
      "iso",
      "planning",
      "permit",
      "obligation",
      "grid",
      "radar",
    ]);
    expect(registerText("pt")("manual")).toContain("03/11/2026");
    expect(regulatoryStatusText.proposal.en).toContain("not in force");
  });
  it("renders all explicit section labels in both languages without replacing the ISO area", () => {
    for (const language of ["pt", "en"]) {
      state.language = language;
      const html = renderToStaticMarkup(
        createElement(
          StandardsRegister,
          {
            projectId: 1,
            isAllProjects: false,
            workspace,
            isoStats: { verified: 0, applicable: 221 },
          },
          "ISO original"
        )
      );
      for (const section of REGISTER_SECTIONS)
        expect(html).toContain(registerText(language)(section));
      expect(html).toContain(registerText(language)("openIso"));
      expect(html).toContain("221");
    }
  });
  it("renders readonly guidance for RAA and portfolio, never a create CTA", () => {
    state.role = "raa";
    let html = renderToStaticMarkup(
      createElement(
        StandardsRegister,
        {
          projectId: 1,
          isAllProjects: false,
          workspace,
          isoStats: { verified: 0, applicable: 221 },
        },
        "ISO"
      )
    );
    expect(html).toContain(registerText("pt")("permission"));
    expect(html).not.toContain(registerText("pt")("new"));
    state.role = "admin";
    html = renderToStaticMarkup(
      createElement(
        StandardsRegister,
        {
          isAllProjects: true,
          workspace,
          isoStats: { verified: 0, applicable: 442 },
        },
        "ISO"
      )
    );
    expect(html).toContain(registerText("pt")("selectProject"));
  });
  it("isolates project scope in records and CSV and escapes formulas", () => {
    const records = [
      record,
      { ...record, id: 2, projectId: 2, title: "Beta-only" },
    ];
    expect(scopedRegisterRecords(records, 1)).toHaveLength(1);
    const csv = registerSnapshotCsv(records, projects, 1, "en");
    expect(csv).toContain('"\'=HYPERLINK(""https://example.org"")"');
    expect(csv).toContain("A — Alpha");
    expect(csv).not.toContain("Beta-only");
    expect(csv.startsWith("\uFEFF")).toBe(true);
    expect(csv.endsWith("\r\n")).toBe(true);
  });
  it("requires an HTTPS source and a fresh manual confirmation for confirmed decisions", () => {
    const draft = {
      ...registerDraft(1, "permit"),
      title: "Actual permit",
      status: "confirmed" as const,
      decision: "Source and scope checked by reviewer",
      sourceUrl: "https://example.org/evidence",
    };
    expect(validRegisterDraft(draft, false)).toBe(false);
    expect(validRegisterDraft(draft, true)).toBe(true);
    expect(
      validRegisterDraft({ ...draft, sourceUrl: "http://example.org" }, true)
    ).toBe(false);
    expect(validRegisterDraft({ ...draft, decision: "short" }, true)).toBe(
      false
    );
    expect(
      validRegisterDraft(
        {
          ...draft,
          status: "not_applicable",
          sourceUrl: null,
          decision: "Reasoned exclusion for this project",
        },
        false
      )
    ).toBe(true);
    expect(
      validRegisterDraft(
        { ...draft, status: "not_applicable", decision: "short" },
        false
      )
    ).toBe(false);
  });
  it("restores only editable fields and treats ISO associations as references", () => {
    const draft = draftFromRecord(record);
    expect(draft.linkedIsoIds).toEqual(["iso-9001"]);
    expect(draft).not.toHaveProperty("reviewedBy");
    expect(
      draftFromRecord({ ...record, linkedIsoIdsJson: "broken" }).linkedIsoIds
    ).toEqual([]);
  });
});
