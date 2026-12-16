import React from "react";
import { afterEach, describe, expect, it } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import {
  emptyPageDocument,
  newStudioWidget,
  pageDocumentSchema,
} from "@shared/page-studio";
import { StudioWidgetView, formatStudioNumber } from "./StudioContent";
import {
  canUseOperationStudio,
  manualNumber,
  moveItem,
  pageTranslator,
  isRevisionConflict,
} from "./model";

afterEach(cleanup);
describe("Page Studio safe editorial content", () => {
  it("keeps missing manual values distinct from zero", () => {
    expect(manualNumber("")).toBeNull();
    expect(manualNumber("  ")).toBeNull();
    expect(manualNumber("invalid")).toBeNull();
    expect(manualNumber("0")).toBe(0);
    expect(manualNumber("1,25")).toBe(1.25);
    expect(formatStudioNumber(null, "pt")).toBe("—");
    expect(formatStudioNumber(0, "pt")).toBe("0");
    const widget = newStudioWidget("metric");
    const { rerender } = render(
      React.createElement(StudioWidgetView, { widget, language: "en" })
    );
    expect(screen.getByText("No values provided")).toBeTruthy();
    rerender(
      React.createElement(StudioWidgetView, {
        widget: { ...widget, value: 0 },
        language: "en",
      })
    );
    expect(screen.getByText("0")).toBeTruthy();
    expect(screen.queryByText("No values provided")).toBeNull();
  });
  it("renders attribution and HTML-looking content as plain text, never links or executable markup", () => {
    const widget = {
      ...newStudioWidget("text"),
      body: { pt: "<script>alert(1)</script>", en: "<b>not HTML</b>" },
      sourceReference: "https://example.org/data; SELECT * FROM readings",
    };
    const result = render(
      React.createElement(StudioWidgetView, { widget, language: "en" })
    );
    expect(screen.getByText("<b>not HTML</b>")).toBeTruthy();
    expect(result.container.querySelector("script, a, b")).toBeNull();
    expect(result.container.textContent).toContain(widget.sourceReference);
  });
  it.each(["bar", "line", "table"] as const)(
    "shows an explicit empty state for %s",
    type => {
      render(
        React.createElement(StudioWidgetView, {
          widget: newStudioWidget(type),
          language: "pt",
        })
      );
      expect(screen.getByText("Sem valores definidos")).toBeTruthy();
    }
  );
  it("shows bilingual table labels and zero without inventing missing values", () => {
    const widget = {
      ...newStudioWidget("table"),
      rows: [
        { label: { pt: "Energia", en: "Energy" }, value: 0 },
        { label: { pt: "Água", en: "Water" }, value: Number.NaN },
      ],
    };
    render(React.createElement(StudioWidgetView, { widget, language: "en" }));
    expect(screen.getByRole("table").textContent).toContain("Energy0Water—");
  });
  it("uses exact page keys and keeps original translations for blank overrides", () => {
    const document = emptyPageDocument();
    document.translations = [
      { key: "Dashboard", pt: "Painel local", en: "Local panel" },
      { key: "Other", pt: "", en: "" },
    ];
    const t = pageTranslator(document, "en", key => `original:${key}`);
    expect(t("Dashboard")).toBe("Local panel");
    expect(t("dashboard")).toBe("original:dashboard");
    expect(t("Other")).toBe("original:Other");
  });
  it("reorders without mutating source arrays and validates limits / incomplete rows", () => {
    const source = ["a", "b", "c"];
    expect(moveItem(source, 2, 0)).toEqual(["c", "a", "b"]);
    expect(source).toEqual(["a", "b", "c"]);
    const document = emptyPageDocument();
    document.widgets = Array.from({ length: 13 }, () =>
      newStudioWidget("text")
    );
    expect(pageDocumentSchema.safeParse(document).success).toBe(false);
    document.widgets = [
      {
        ...newStudioWidget("table"),
        rows: [{ label: { pt: "", en: "" }, value: Number.NaN }],
      },
    ];
    expect(pageDocumentSchema.safeParse(document).success).toBe(false);
  });
  it("closes operation reads when role, module or PM ACL is unavailable", () => {
    const project = { code: "SIN01", enabledModules: '["operacao"]' };
    expect(canUseOperationStudio("admin", project)).toBe(true);
    expect(canUseOperationStudio("op", project)).toBe(true);
    expect(canUseOperationStudio("ee", project)).toBe(false);
    expect(
      canUseOperationStudio("admin", { ...project, enabledModules: "[]" })
    ).toBe(false);
    expect(
      canUseOperationStudio("pm", { ...project, pmAccessModules: "[]" })
    ).toBe(false);
    expect(canUseOperationStudio("op", null)).toBe(false);
    expect(isRevisionConflict({ data: { code: "CONFLICT" } })).toBe(true);
  });
});
