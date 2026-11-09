// @vitest-environment jsdom
import { readFileSync } from "node:fs";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import React, { createElement } from "react";
import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { StandardWorkspace } from "../shared/standards-types";
import { AMAZON_BUILDING_REFERENCE as reference } from "../shared/building-material-reference";
import { REGISTER_KINDS } from "../shared/standards-register-types";
import { registerText } from "../client/src/lib/standards-register-ui-text";

const state = vi.hoisted(() => ({
  language: "pt",
  role: "admin",
  code: "SIN02",
  active: 1,
  activeId: 2,
  pmAccessModules: null as string | null,
  queryError: false,
  workspaceQuery: vi.fn(),
}));
vi.mock("@/_core/hooks/useAuth", () => ({
  useAuth: () => ({ user: { role: state.role } }),
}));
vi.mock("@/contexts/LanguageContext", () => ({
  useLanguage: () => ({ language: state.language }),
}));
vi.mock("@/contexts/ProjectContext", () => ({
  useProject: () => ({
    activeProject: {
      id: state.activeId,
      code: state.code,
      active: state.active,
      enabledModules: null,
      pmAccessModules: state.pmAccessModules,
    },
    projects: [],
  }),
}));
vi.mock("@/lib/trpc", () => ({
  trpc: {
    standardsRegister: {
      workspace: {
        useQuery: (input: unknown) => {
          state.workspaceQuery(input);
          return {
            data: { records: [], dossiers: [], canWrite: true },
            isLoading: false,
            error: state.queryError
              ? { message: "Regulatory data unavailable" }
              : undefined,
            refetch: vi.fn(),
          };
        },
      },
      save: { useMutation: () => ({ isPending: false, mutate: vi.fn() }) },
    },
  },
}));
import {
  StandardsRegister,
  REGISTER_SECTIONS,
  visibleRegisterSections,
} from "../client/src/components/standards/StandardsRegister";

const workspace: StandardWorkspace = {
  catalog: [],
  projects: [],
  assessments: [],
  evidence: [],
  canWrite: true,
  canRead: true,
  scope: "corporate",
};
function mount(isAllProjects = false, canRead = true, projectId = 2) {
  return render(
    createElement(
      StandardsRegister,
      {
        isAllProjects,
        projectId: isAllProjects ? undefined : projectId,
        workspace: { ...workspace, canRead },
        isoStats: { verified: 997, applicable: 999 },
      },
      createElement(
        "div",
        { "data-testid": "iso-central" },
        "Private ISO editor"
      )
    )
  );
}
async function openReferences() {
  await userEvent.setup().click(
    screen.getByRole("button", {
      name:
        state.language === "en"
          ? "Material references"
          : "Referenciais de materiais",
      exact: true,
    })
  );
  return screen.getByRole("region", {
    name:
      state.language === "en"
        ? "Material references · not an ISO assessment"
        : "Referenciais de materiais · não é uma avaliação ISO",
  });
}
beforeEach(() => {
  vi.stubGlobal("React", React);
  state.language = "pt";
  state.role = "admin";
  state.code = "SIN02";
  state.active = 1;
  state.activeId = 2;
  state.pmAccessModules = null;
  state.queryError = false;
  state.workspaceQuery.mockClear();
});
afterEach(cleanup);

describe("material references separated from corporate ISO", () => {
  it("keeps material references separate and preserves the four compact ISO tab values and controlled state", () => {
    const source = readFileSync(
      `${process.cwd()}/client/src/pages/Standards.tsx`,
      "utf8"
    );
    expect(source).not.toContain("BuildingMaterialReference");
    expect(source).not.toMatch(/<Tabs(?:Trigger|Content) value="references"/);
    for (const value of [
      "roadmap",
      "standards",
      "documents",
      "training",
    ])
      expect(source).toContain(`<TabsTrigger value="${value}">`);
    expect(source).not.toMatch(/<TabsTrigger value="(?:closure|connections)"/);
    expect(source).toContain('const [tab, setTab] = useState("standards")');
    expect(source).toContain("onValueChange={setTab}");
  });
  it("adds an internal library section in global and project views, not a regulatory record kind", () => {
    expect(REGISTER_SECTIONS).toEqual(["overview", "iso", ...REGISTER_KINDS]);
    for (const isAllProjects of [true, false]) {
      for (const canRead of [true, false]) {
        expect(visibleRegisterSections(isAllProjects, canRead)).toContain(
          "material-references"
        );
        for (const section of ["overview", ...REGISTER_KINDS])
          expect(visibleRegisterSections(isAllProjects, canRead)).toContain(
            section
          );
      }
    }
    expect(REGISTER_KINDS).not.toContain("material-references");
  });
  it.each(["pt", "en"])(
    "preserves all Amazon guidance in %s outside the ISO children",
    async language => {
      state.language = language;
      mount(true);
      expect(screen.getByTestId("iso-central")).toBeTruthy();
      const panel = await openReferences();
      const lang = language as "pt" | "en";
      expect(screen.queryByTestId("iso-central")).toBeNull();
      expect(
        within(panel).getByText(reference.publisher, { exact: true })
      ).toBeTruthy();
      expect(
        within(panel).getByText(reference.boundary[lang], { exact: true })
      ).toBeTruthy();
      for (const check of reference.checks) {
        expect(
          within(panel).getByText(check.title[lang], { exact: true })
        ).toBeTruthy();
        expect(
          within(panel).getByText(check.intent[lang], { exact: true })
        ).toBeTruthy();
        expect(
          within(panel).getByText(check.boundary[lang], { exact: true })
        ).toBeTruthy();
        for (const evidence of check.evidence)
          expect(
            within(panel).getByText(evidence[lang], { exact: true })
          ).toBeTruthy();
      }
      expect(panel.textContent).not.toContain("997");
      expect(panel.textContent).not.toContain("999");
      expect(within(panel).queryByRole("progressbar")).toBeNull();
      expect(
        within(panel).queryByRole("button", {
          name: /Snapshot|Novo registo|New record/,
        })
      ).toBeNull();
      expect(panel.querySelector("iframe, img, a[download]")).toBeNull();
      expect(
        state.workspaceQuery.mock.calls.every(
          ([input]) => JSON.stringify(input) === "{}"
        )
      ).toBe(true);
    }
  );
  it("keeps reference guidance readable without corporate ISO permission or regulatory data", async () => {
    state.queryError = true;
    mount(true, false);
    const panel = await openReferences();
    expect(within(panel).getByText(reference.publisher)).toBeTruthy();
    expect(screen.queryByText("Private ISO editor")).toBeNull();
    expect(within(panel).queryByRole("alert")).toBeNull();
  });
  it("preserves the overview and all regulatory panels and can return to corporate ISO", async () => {
    mount(true);
    await openReferences();
    const user = userEvent.setup();
    for (const section of ["overview", ...REGISTER_KINDS] as const) {
      await user.click(
        screen.getByRole("button", {
          name: new RegExp(registerText("pt")(section)),
        })
      );
      expect(
        screen.getByRole("heading", {
          level: 2,
          name: new RegExp(registerText("pt")(section)),
        })
      ).toBeTruthy();
      expect(screen.queryByText(reference.publisher)).toBeNull();
    }
    await user.click(
      screen.getByRole("button", { name: "Normas ISO corporativas", exact: true })
    );
    expect(screen.getByTestId("iso-central")).toBeTruthy();
  });
});

describe("material reference roles and LEED navigation", () => {
  it.each(["admin", "dono_obra", "pm", "raa"])(
    "allows project Standards readers (%s) to consult references",
    async role => {
      state.role = role;
      mount(false, false);
      const panel = await openReferences();
      expect(within(panel).getByText(reference.publisher)).toBeTruthy();
      expect(
        state.workspaceQuery.mock.calls.every(
          ([input]) => JSON.stringify(input) === '{"projectId":2}'
        )
      ).toBe(true);
    }
  );
  it.each(["admin", "dono_obra", "pm"])(
    "shows LEED only for permitted construction managers (%s)",
    async role => {
      state.role = role;
      if (role === "pm") state.pmAccessModules = '["documentacao"]';
      mount();
      const panel = await openReferences();
      expect(
        within(panel)
          .getByRole("link", { name: "Ir ao LEED deste projeto" })
          .getAttribute("href")
      ).toBe("/leed");
    }
  );
  it.each([
    { code: "SIN01", role: "admin", global: false, active: 1, activeId: 2 },
    { code: "SIN02", role: "admin", global: true, active: 1, activeId: 2 },
    { code: "SIN02", role: "raa", global: false, active: 1, activeId: 2 },
    { code: "SIN02", role: "admin", global: false, active: 0, activeId: 2 },
    { code: "SIN02", role: "admin", global: false, active: 1, activeId: 3 },
    { code: "SIN08", role: "admin", global: false, active: 1, activeId: 2 },
  ])(
    "provides instructions rather than an unauthorized LEED link: $code/$role/global=$global/active=$active/id=$activeId",
    async scenario => {
      state.code = scenario.code;
      state.role = scenario.role;
      state.active = scenario.active;
      state.activeId = scenario.activeId;
      mount(scenario.global);
      const panel = await openReferences();
      expect(panel.querySelector('a[href="/leed"]')).toBeNull();
      expect(
        within(panel).getByText(
          /selecione um projeto de construção \(SIN02–SIN07\)/
        )
      ).toBeTruthy();
    }
  );
  it.each(["SIN02", "SIN07"])(
    "allows the construction range endpoint %s when navigation permits it",
    async code => {
      state.code = code;
      mount();
      const panel = await openReferences();
      expect(panel.querySelector('a[href="/leed"]')).not.toBeNull();
    }
  );
  it.each(["ee", "user", "observador", "rap", "ee_partner", "unknown"])(
    "does not extend Standards reference access to %s",
    role => {
      state.role = role;
      mount(false, false);
      expect(
        screen.queryByRole("button", { name: "Referenciais de materiais" })
      ).toBeNull();
      expect(screen.queryByText(reference.publisher)).toBeNull();
    }
  );
  it.each(['["dashboard"]', '[]', '{broken', '["invented"]'])(
    "respects PM documentary/Standards restrictions and hides LEED (%s)",
    pmAccessModules => {
    state.role = "pm";
    state.pmAccessModules = pmAccessModules;
    mount(false, false);
    expect(
      screen.queryByRole("button", { name: "Referenciais de materiais" })
    ).toBeNull();
    expect(screen.queryByRole("link", { name: "Ir ao LEED deste projeto" })).toBeNull();
  });
});
