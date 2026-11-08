// @vitest-environment jsdom
import React, { createElement, useState } from "react";
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type {
  SceneController,
  SceneOptions,
} from "../client/src/components/leed/building-scene";

const mocks = vi.hoisted(() => ({
  language: "pt" as "pt" | "en",
  create: vi.fn(),
  update: vi.fn(),
  view: vi.fn(),
  zoom: vi.fn(),
  dispose: vi.fn(),
  pick: null as null | ((id: string) => void),
  options: null as SceneOptions | null,
}));
vi.mock("@/contexts/LanguageContext", () => ({
  useLanguage: () => ({ language: mocks.language, t: (text: string) => text }),
}));
vi.mock("../client/src/components/leed/building-scene", () => ({
  createBuildingScene: (
    host: HTMLElement,
    options: SceneOptions,
    pick: (id: string) => void,
    snapshot: (value: { renderer: string }) => void
  ) => {
    mocks.create(host, options);
    mocks.pick = pick;
    mocks.options = options;
    host.append(document.createElement("canvas"));
    snapshot({ renderer: "canvas" });
    return {
      update: (next: SceneOptions) => {
        mocks.options = next;
        mocks.update(next);
      },
      view: mocks.view,
      zoom: mocks.zoom,
      dispose: mocks.dispose,
    } satisfies SceneController;
  },
}));
import { LeedBuildingExplorer } from "../client/src/components/leed/LeedBuildingExplorer";
import { LEED_MATERIAL_LIBRARY } from "../shared/leed-material-library";
import { BUILDING_PIECES } from "../shared/leed-building-model";
import { buildingExplorerText } from "../client/src/components/leed/leed-building-nov8-text";

const category = (id: string) =>
  LEED_MATERIAL_LIBRARY.find(item => item.id === id)!;
const piece = (id: string) => BUILDING_PIECES.find(item => item.id === id)!;
const currentMaterial = {
  id: 11,
  certificationId: 2,
  buildingArea: "estrutura",
  elementName: "Categoria de betão",
  productName: null,
  technicalStatus: "pending",
  recordStatus: "to_verify",
  metadataJson: '{"procurementCategoryId":"concrete"}',
  creditIdsJson: "[3]",
};
const currentCredit = {
  id: 3,
  certificationId: 2,
  title: "Requisito atual",
  requirements: "Texto da certificação atual",
  buildingAreasJson: '["estrutura"]',
};
const defaultProps = () => ({
  activeArea: "estrutura",
  certificationId: 2,
  onAreaChange: vi.fn(),
  onSeedMaterial: vi.fn(),
  onOpenMaterial: vi.fn(),
});
const verify = () =>
  screen.getAllByRole("button", {
    name: buildingExplorerText.verify[mocks.language],
  })[0];
const materialArticle = (id: string) =>
  document.querySelector(`[data-category-id="${id}"]`) as HTMLElement;
async function ready() {
  await waitFor(() => expect(mocks.create).toHaveBeenCalledOnce());
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubGlobal("React", React);
  mocks.language = "pt";
  mocks.pick = null;
  mocks.options = null;
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("November 8 building explorer selection and material flow", () => {
  it.each(["pt", "en"] as const)(
    "scene onPick immediately reveals materials and the exact verify category in %s",
    async language => {
      mocks.language = language;
      const user = userEvent.setup();
      const props = defaultProps();
      render(createElement(LeedBuildingExplorer, props));
      await ready();
      expect(mocks.options?.explosion).toBe(0);
      await user.click(screen.getByRole("tab", { name: "Peças" }));
      act(() => mocks.pick!("facade-west"));
      expect(
        screen
          .getByRole("tab", { name: "Materiais" })
          .getAttribute("aria-selected")
      ).toBe("true");
      const selected = screen.getByRole("status");
      expect(
        within(selected).getByText(
          language === "en"
            ? piece("facade-west").labelEn
            : piece("facade-west").label
        )
      ).toBeTruthy();
      expect(within(selected).getByText("Fachada e envolvente")).toBeTruthy();
      expect(props.onAreaChange).toHaveBeenCalledOnce();
      expect(props.onAreaChange).toHaveBeenCalledWith("fachada");
      await user.click(
        within(materialArticle("glazing")).getByRole("button", {
          name: buildingExplorerText.verify[language],
        })
      );
      expect(props.onSeedMaterial).toHaveBeenCalledOnce();
      expect(props.onSeedMaterial).toHaveBeenCalledWith(category("glazing"));
      expect(props.onOpenMaterial).not.toHaveBeenCalled();
    }
  );

  it("side piece pick reveals materials and keeps the exact same-area piece after activeArea echoes", async () => {
    const user = userEvent.setup();
    const onAreaChange = vi.fn();
    function Controlled() {
      const [area, setArea] = useState("estrutura");
      return createElement(LeedBuildingExplorer, {
        ...defaultProps(),
        activeArea: area,
        onAreaChange: next => {
          onAreaChange(next);
          setArea(next);
        },
      });
    }
    render(createElement(Controlled));
    await ready();
    await user.click(screen.getByRole("tab", { name: "Peças" }));
    await user.click(
      screen.getByRole("button", { name: piece("facade-west").label })
    );
    expect(
      screen
        .getByRole("tab", { name: "Materiais" })
        .getAttribute("aria-selected")
    ).toBe("true");
    expect(mocks.options?.selectedId).toBe("facade-west");
    expect(onAreaChange).toHaveBeenCalledOnce();
    expect(onAreaChange).toHaveBeenCalledWith("fachada");
    await user.selectOptions(
      screen.getByLabelText(buildingExplorerText.selectPiece.pt),
      "facade-south"
    );
    expect(mocks.options?.selectedId).toBe("facade-south");
    expect(onAreaChange).toHaveBeenCalledOnce();
    act(() => mocks.pick!("facade-east"));
    expect(mocks.options?.selectedId).toBe("facade-east");
    expect(onAreaChange).toHaveBeenCalledOnce();
  });

  it("external activeArea changes select materials without calling the parent back or resetting an echoed pick", async () => {
    const props = defaultProps();
    const view = render(createElement(LeedBuildingExplorer, props));
    await ready();
    view.rerender(
      createElement(LeedBuildingExplorer, { ...props, activeArea: "agua" })
    );
    expect(mocks.options?.selectedId).toBe("water-plant");
    expect(
      screen
        .getByRole("tab", { name: "Materiais" })
        .getAttribute("aria-selected")
    ).toBe("true");
    expect(props.onAreaChange).not.toHaveBeenCalled();
    act(() => mocks.pick!("sanitary-fitout"));
    view.rerender(
      createElement(LeedBuildingExplorer, { ...props, activeArea: "agua" })
    );
    expect(mocks.options?.selectedId).toBe("sanitary-fitout");
    expect(props.onAreaChange).not.toHaveBeenCalled();
  });

  it("hidden selection remains explicit and can be restored, picked again or isolated before restoring all", async () => {
    const user = userEvent.setup();
    render(createElement(LeedBuildingExplorer, defaultProps()));
    await ready();
    await user.click(screen.getByRole("tab", { name: "Peças" }));
    await user.click(
      screen.getByRole("button", {
        name: `Ocultar peça: ${piece("concrete-foundation").label}`,
      })
    );
    expect(mocks.options?.hiddenIds).toContain("concrete-foundation");
    expect(screen.getByText(buildingExplorerText.hidden.pt)).toBeTruthy();
    await user.click(
      screen.getByRole("button", { name: buildingExplorerText.showSelected.pt })
    );
    expect(mocks.options?.hiddenIds).not.toContain("concrete-foundation");
    await user.click(
      screen.getByRole("button", {
        name: `Ocultar peça: ${piece("steel-frame").label}`,
      })
    );
    await user.selectOptions(
      screen.getByLabelText(buildingExplorerText.selectPiece.pt),
      "steel-frame"
    );
    expect(mocks.options?.hiddenIds).not.toContain("steel-frame");
    expect(
      screen
        .getByRole("tab", { name: "Materiais" })
        .getAttribute("aria-selected")
    ).toBe("true");
    await user.click(
      screen.getByRole("button", { name: "Isolar peça selecionada" })
    );
    expect(mocks.options?.isolatedId).toBe("steel-frame");
    await user.click(
      screen.getByRole("button", { name: "Mostrar todas e repor vista" })
    );
    expect(mocks.options?.isolatedId).toBeNull();
    expect(mocks.options?.hiddenIds).toEqual([]);
    expect(mocks.view).toHaveBeenLastCalledWith("iso");
  });

  it("category metadata wins over elementName, preserves multiple records and never hijacks Verify", async () => {
    const user = userEvent.setup();
    const props = defaultProps();
    const matched = {
      ...currentMaterial,
      id: 12,
      elementName: "Outro nome",
      productName: "Betão C35",
    };
    const wrongCategory = {
      ...currentMaterial,
      id: 13,
      elementName: category("concrete").elementName,
      productName: "Aço B500",
      metadataJson: '{"procurementCategoryId":"rebar"}',
    };
    const legacy = {
      ...currentMaterial,
      id: 14,
      elementName: category("concrete").elementName,
      productName: "Registo antigo",
      metadataJson: null,
    };
    render(
      createElement(LeedBuildingExplorer, {
        ...props,
        materials: [currentMaterial, matched, wrongCategory, legacy],
      })
    );
    await ready();
    const concrete = within(materialArticle("concrete"));
    expect(concrete.queryByText("Aço B500")).toBeNull();
    expect(concrete.queryByText("Registo antigo")).toBeNull();
    expect(
      concrete.getByText(/Dossiês desta categoria no sistema/).textContent
    ).toContain("2");
    await user.click(
      concrete.getByRole("button", { name: buildingExplorerText.verify.pt })
    );
    expect(props.onSeedMaterial).toHaveBeenCalledOnce();
    expect(props.onSeedMaterial).toHaveBeenCalledWith(category("concrete"));
    expect(props.onOpenMaterial).not.toHaveBeenCalled();
    await user.click(concrete.getByText(/Dossiês desta categoria no sistema/));
    expect(
      concrete.getByText(buildingExplorerText.pendingCategory.pt)
    ).toBeTruthy();
    await user.click(
      concrete.getByRole("button", {
        name: "Abrir dossiê registado: Betão C35",
      })
    );
    expect(props.onOpenMaterial).toHaveBeenCalledOnce();
    expect(props.onOpenMaterial).toHaveBeenCalledWith(matched);
    expect(within(materialArticle("rebar")).getByText("Aço B500")).toBeTruthy();
    expect(screen.getByText(/Outros dossiês do sistema/).textContent).toContain(
      "1"
    );
    expect(
      concrete.getByText(buildingExplorerText.categoryNote.pt)
    ).toBeTruthy();
  });

  it("certification switches fail closed for stale, foreign and unscoped materials and credits, including stats", async () => {
    const user = userEvent.setup();
    const props = defaultProps();
    const foreign = {
      ...currentMaterial,
      id: 99,
      certificationId: 9,
      productName: "Produto privado de outra certificação",
      creditIdsJson: "[99]",
    };
    const unscoped = {
      ...currentMaterial,
      id: 88,
      certificationId: undefined,
      productName: "Produto sem âmbito",
    };
    const foreignCredit = {
      ...currentCredit,
      id: 99,
      certificationId: 9,
      title: "Crédito de outra certificação",
    };
    const unscopedCredit = {
      ...currentCredit,
      id: 88,
      certificationId: undefined,
      title: "Crédito sem âmbito",
    };
    const data = {
      materials: [currentMaterial, foreign, unscoped],
      credits: [currentCredit, foreignCredit, unscopedCredit],
      materialStats: { estrutura: { total: 999, pending: 999, documented: 0 } },
    };
    const view = render(
      createElement(LeedBuildingExplorer, { ...props, ...data })
    );
    await ready();
    expect(screen.queryByText(foreign.productName)).toBeNull();
    expect(screen.queryByText(unscoped.productName)).toBeNull();
    expect(
      screen.getByText("Dossiês do sistema").previousElementSibling?.textContent
    ).toBe("1");
    await user.click(screen.getByRole("tab", { name: "Requisitos LEED" }));
    expect(screen.getByText(currentCredit.title)).toBeTruthy();
    expect(screen.queryByText(foreignCredit.title)).toBeNull();
    expect(screen.queryByText(unscopedCredit.title)).toBeNull();
    view.rerender(
      createElement(LeedBuildingExplorer, {
        ...props,
        ...data,
        certificationId: 5,
      })
    );
    expect(
      screen
        .getByRole("tab", { name: "Materiais" })
        .getAttribute("aria-selected")
    ).toBe("true");
    expect(screen.queryByText(/Dossiês desta categoria no sistema/)).toBeNull();
    expect(
      screen.getByText("Dossiês do sistema").previousElementSibling?.textContent
    ).toBe("0");
    await user.click(screen.getByRole("tab", { name: "Requisitos LEED" }));
    for (const credit of data.credits)
      expect(screen.queryByText(credit.title)).toBeNull();
    expect(props.onSeedMaterial).not.toHaveBeenCalled();
    expect(props.onOpenMaterial).not.toHaveBeenCalled();
  });

  it("illustrative thumbnails have a disclaimer and gracefully disappear on image load failure", async () => {
    render(createElement(LeedBuildingExplorer, defaultProps()));
    await ready();
    const concrete = within(materialArticle("concrete"));
    const image = concrete.getByRole("img");
    expect(image.getAttribute("src")).toContain("/api/brand/media?key=");
    expect(
      concrete.getByText(buildingExplorerText.illustration.pt)
    ).toBeTruthy();
    fireEvent.error(image);
    expect(concrete.queryByRole("img")).toBeNull();
    expect(verify()).toBeTruthy();
  });
});
