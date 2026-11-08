// @vitest-environment jsdom
import React, { useState } from "react";
import { cleanup, render, screen, fireEvent } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { LeedMaterialCategoryPicker } from "../client/src/components/leed/LeedMaterialCategoryPicker";
afterEach(cleanup);
function Picker({ language = "pt" as "pt" | "en", disabled = false }) {
  const [value, setValue] = useState("");
  return React.createElement(LeedMaterialCategoryPicker, {
    value,
    language,
    disabled,
    onChange: setValue,
  });
}
describe("progressive material selection", () => {
  it.each(["pt", "en"] as const)(
    "starts without a material catalog or automatic selection in %s",
    language => {
      render(React.createElement(Picker, { language }));
      expect(screen.queryAllByRole("img")).toHaveLength(0);
      expect(screen.getAllByRole("button")).toHaveLength(7);
      const select = screen.getByLabelText(
        language === "pt" ? "Categoria do material" : "Material category"
      ) as HTMLSelectElement;
      expect(select.disabled).toBe(true);
      expect(select.options).toHaveLength(1);
      fireEvent.click(
        screen.getByRole("button", {
          name: language === "pt" ? "Estrutura" : "Structure",
          exact: true,
        })
      );
      expect(select.disabled).toBe(false);
      expect(select.options.length).toBeLessThan(15);
      fireEvent.change(select, { target: { value: "concrete" } });
      expect(screen.getByRole("status").textContent).toContain(
        language === "pt" ? "Betão estrutural" : "Structural concrete"
      );
      expect(screen.queryByRole("combobox")).toBeNull();
      expect(screen.getByRole("img").getAttribute("alt")).toMatch(
        /não do produto|not the installed/
      );
      fireEvent.click(
        screen.getByRole("button", {
          name: language === "pt" ? "Trocar material" : "Change material",
        })
      );
      expect(screen.getByRole("combobox")).toBeTruthy();
    }
  );
  it("searches all categories directly but only shows matching results", () => {
    render(React.createElement(Picker));
    fireEvent.change(screen.getByRole("searchbox"), {
      target: { value: "torneira" },
    });
    expect(screen.queryByRole("combobox")).toBeNull();
    expect(screen.queryByRole("button", { name: /Betão/ })).toBeNull();
    fireEvent.click(
      screen.getByRole("button", { name: /Torneiras de lavatório/ })
    );
    expect(screen.getByRole("status").textContent).toContain(
      "Torneiras de lavatório"
    );
  });
  it("supports an LED alias and no-results feedback", () => {
    render(React.createElement(Picker));
    fireEvent.change(screen.getByRole("searchbox"), {
      target: { value: "LED" },
    });
    expect(
      screen.getByRole("button", { name: /Iluminação interior/ })
    ).toBeTruthy();
    fireEvent.change(screen.getByRole("searchbox"), {
      target: { value: "nonexistentxyz" },
    });
    expect(screen.getByRole("status").textContent).toContain("Não encontrámos");
  });
  it("a model-requested category is clear and cannot be switched while a scan is active", () => {
    const onChange = vi.fn();
    render(
      React.createElement(LeedMaterialCategoryPicker, {
        value: "evse",
        language: "pt",
        disabled: true,
        onChange,
      })
    );
    expect(screen.queryByRole("searchbox")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Trocar material" }));
    expect(onChange).not.toHaveBeenCalled();
  });
});
