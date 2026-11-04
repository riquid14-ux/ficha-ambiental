import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { resolve } from "node:path";
import postcss, { type Rule } from "postcss";
import { describe, expect, it } from "vitest";

const cssPath = resolve(import.meta.dirname, "../client/src/readability.css");
const css = readFileSync(cssPath, "utf8");
const root = postcss.parse(css, { from: cssPath });
const require = createRequire(import.meta.url);
// JSDOM is used solely as a selector engine, not a browser/computed-layout test.
const { JSDOM } = require("jsdom");

function declarations(rule: Rule) {
  return Object.fromEntries(
    (rule.nodes ?? [])
      .filter(node => node.type === "decl")
      .map(node => [node.prop, node.value])
  );
}

const typographyRules: Rule[] = [];
root.walkRules(rule => {
  if (rule.selector.startsWith("body :is(")) typographyRules.push(rule);
});

const document = new JSDOM(`<!doctype html><html><body>
  <p id="tiny-px" class="text-[9px]">Session label</p>
  <p id="tiny-rem" class="text-[0.6875rem]">Help</p>
  <p id="body-copy">Body</p>
  <h1 id="hero" class="text-5xl">Hero title</h1>
  <input id="control" class="text-xs" />
  <input id="large-control" class="text-lg" />
  <label id="label">Label</label>
  <table><tbody><tr><th id="table-header">Heading</th>
    <td id="table-cell">Data</td></tr></tbody></table>
  <div class="rdcd-document-sheet"><p id="paper" class="text-[9px]">Document</p>
    <label id="paper-label">Document label</label></div>
  <div data-readability="preserve"><p id="opt-out" class="text-[0.6875rem]">Preview</p></div>
  <div class="stand-surface"><div style="aspect-ratio: 3 / 1; min-height: 0">
    <img src="/api/operacao/media/nest-drone?projectId=1" />
    <span id="map-label" class="text-[10px]">Future buildings</span>
    <button id="map-marker" style="left: 41%; top: 37%">Marker</button>
  </div></div>
  <div class="leed-explorer-scene"><canvas id="canvas"></canvas>
    <p id="scene-text" class="text-[10px]">Scene label</p></div>
  <div class="leed-explorer-inspector"><p id="inspector" class="text-[10px]">Inspector</p></div>
  <svg><text id="svg-text" class="text-[10px]">Axis</text></svg>
</body></html>`).window.document;

function matchingRules(id: string) {
  const element = document.getElementById(id);
  return typographyRules.filter(rule => element.matches(rule.selector));
}

describe("global readability CSS contract", () => {
  it("imports the reading layer exactly once after the existing theme", () => {
    const main = readFileSync(resolve(import.meta.dirname, "../client/src/main.tsx"), "utf8");
    expect(main.match(/import "\.\/readability\.css";/g)).toHaveLength(1);
    expect(main.indexOf('import "./readability.css";')).toBeGreaterThan(main.indexOf('import "./index.css";'));
  });

  it("uses a 16px mobile body, 18px desktop body, and 14/15px captions without changing html size", () => {
    const screen = root.nodes.find(node => node.type === "atrule" && node.params === "screen");
    expect(screen?.type).toBe("atrule");
    const tokens = screen?.type === "atrule" ? screen.nodes?.find(node => node.type === "rule" && node.selector === ":root") : undefined;
    expect(tokens?.type).toBe("rule");
    if (tokens?.type === "rule") {
      expect(declarations(tokens)).toMatchObject({
        "--readability-body": "1rem",
        "--readability-caption": "0.875rem",
        "--readability-control": "1rem",
        "--text-xs": "var(--readability-caption)",
        "--text-sm": "1rem",
        "--text-base": "var(--readability-body)",
      });
    }
    expect(css).toContain("@media screen and (min-width: 1024px)");
    expect(css).toContain("--readability-body: 1.125rem");
    expect(css).toContain("--readability-caption: 0.9375rem");
    root.walkRules(rule => expect(rule.selector).not.toMatch(/(^|[\s,])html([\s,{]|$)/));
  });

  it("raises tiny px/rem text, labels, controls and table data without flattening large utilities", () => {
    for (const id of ["tiny-px", "tiny-rem", "label", "control", "table-header", "table-cell", "inspector"]) {
      expect(matchingRules(id).length, id).toBeGreaterThan(0);
    }
    expect(matchingRules("body-copy")).toHaveLength(0);
    expect(matchingRules("hero")).toHaveLength(0);
    expect(matchingRules("large-control")).toHaveLength(0);
    expect(matchingRules("control").map(declarations).at(-1)?.["font-size"]).toBe("var(--readability-control)");
  });

  it("excludes paper previews, the coordinate-based map surface, scene and SVG text", () => {
    for (const id of ["paper", "paper-label", "opt-out", "map-label", "map-marker", "scene-text", "canvas", "svg-text"]) {
      expect(matchingRules(id), id).toHaveLength(0);
    }
    expect(document.getElementById("map-marker").getAttribute("style")).toBe("left: 41%; top: 37%");
  });

  it("contains only screen typography, no zoom, layout scaling, blanket priority or print changes", () => {
    root.walkDecls(decl => {
      expect(decl.prop).toMatch(/^(--[a-z0-9-]+|font-size|line-height)$/);
      if (decl.important) {
        expect(decl.parent?.type).toBe("rule");
        if (decl.parent?.type === "rule") expect(decl.parent.selector).toBe("body .recharts-default-tooltip");
      }
    });
    root.walkRules(rule => {
      let ancestor: postcss.Node | undefined = rule.parent;
      let screenOnly = false;
      while (ancestor) {
        if (ancestor.type === "atrule") {
          const atRule = ancestor as postcss.AtRule;
          if (atRule.name === "media" && atRule.params.startsWith("screen")) screenOnly = true;
        }
        ancestor = ancestor.parent;
      }
      expect(screenOnly, rule.selector).toBe(true);
    });
    expect(css).not.toMatch(/@media\s+print|zoom\s*:|transform\s*:|MutationObserver/);
  });
});
