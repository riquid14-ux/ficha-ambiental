// @vitest-environment jsdom
import React from "react";
import {
  cleanup,
  render,
  screen,
  fireEvent,
  within,
} from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { LeedMaterialCategoryPicker } from "../client/src/components/leed/LeedMaterialCategoryPicker";
import { LeedMaterialScanPreview } from "../client/src/components/leed/LeedMaterialScanPreview";
afterEach(cleanup);
describe("visual material selection", () => {
  it.each(["pt", "en"] as const)(
    "selects a visual concrete category without API calls in %s",
    language => {
      const onChange = vi.fn();
      render(
        React.createElement(LeedMaterialCategoryPicker, {
          language,
          value: "",
          onChange,
        })
      );
      fireEvent.click(
        screen.getByRole("button", {
          name:
            language === "pt"
              ? /Betão estrutural por classe/
              : /Structural concrete by grade/,
        })
      );
      expect(onChange).toHaveBeenCalledWith("concrete");
      expect(screen.getAllByRole("img")[0].getAttribute("alt")).toMatch(
        /não do produto|not the installed/
      );
    }
  );
  it("filters categories without offering unrelated hits and preserves the complete accessible selector", () => {
    const onChange = vi.fn();
    render(
      React.createElement(LeedMaterialCategoryPicker, {
        language: "pt",
        value: "",
        onChange,
      })
    );
    fireEvent.change(screen.getByRole("searchbox"), {
      target: { value: "torneira" },
    });
    expect(
      screen.queryByRole("button", { name: /Betão estrutural/ })
    ).toBeNull();
    expect(
      screen.getByRole("button", { name: /Torneiras de lavatório/ })
    ).toBeTruthy();
    expect(
      screen.getByLabelText("Categoria do material").querySelectorAll("option")
        .length
    ).toBeGreaterThan(50);
  });
  it("shows readable supplier data, missing actual project criteria and closed explanations", () => {
    render(
      React.createElement(LeedMaterialScanPreview, {
        categoryId: "concrete",
        version: "LEED v4 BD+C: Data Centers",
        certificationId: 1,
        credits: [],
        language: "pt",
      })
    );
    const preview = screen.getByRole("region", {
      name: "O que vamos procurar na ficha",
    });
    expect(
      within(preview).getByText("Produto, fabricante, classe e revisão")
    ).toBeTruthy();
    expect(within(preview).getByText(/Ainda não há um critério/)).toBeTruthy();
    expect(preview.querySelectorAll("[data-check-id]").length).toBe(4);
    for (const details of preview.querySelectorAll("details"))
      expect(details.open).toBe(false);
    fireEvent.click(
      within(preview).getByRole("button", { name: /Ver todas as verificações/ })
    );
    expect(preview.querySelectorAll("[data-check-id]").length).toBeGreaterThan(
      4
    );
  });
});
