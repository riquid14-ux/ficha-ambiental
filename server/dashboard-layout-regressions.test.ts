import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { StandPageHeader } from "../client/src/components/stand/StandPageHeader";

describe("decision dashboards layout regressions", () => {
  it("allows long action toolbars to wrap without compressing the title and preserves the photograph", () => {
    const html = renderToStaticMarkup(
      React.createElement(StandPageHeader, {
        title: "Gestão de Resíduos",
        image: "/api/brand/media?key=existing.jpg",
        actions: React.createElement("button", null, "Exportar Excel MIRR"),
      })
    );
    expect(html).toContain("lg:flex-wrap");
    expect(html).toContain("lg:basis-[22rem]");
    expect(html).toContain("stand-page-header-actions");
    expect(html).toContain("existing.jpg");
    expect(html).toContain("Gestão de Resíduos");
  });
  it("exposes axes, grid and tooltip as direct Recharts children, not a Fragment", () => {
    const source = readFileSync(
      new URL(
        "../client/src/components/kpi-decision/KpiDecisionDashboard.tsx",
        import.meta.url
      ),
      "utf8"
    );
    const axes = source.slice(
      source.indexOf("const axes ="),
      source.indexOf("return (", source.indexOf("const axes ="))
    );
    expect(axes).toContain("const axes = [");
    expect(axes).not.toContain("<>");
    for (const type of ["CartesianGrid", "XAxis", "YAxis", "Tooltip"])
      expect(axes).toContain(`<${type}`);
  });
  it("gives summary titles room at laptop and narrow-mobile sizes", () => {
    const css = readFileSync(
      new URL("../client/src/pages/reporting-control.css", import.meta.url),
      "utf8"
    );
    expect(css).toContain("max-width: 1400px");
    expect(css).toContain("max-width: 480px");
    expect(css).toContain("overflow-wrap: normal");
  });
});
