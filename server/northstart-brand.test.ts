import React from "react";
import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { readFileSync } from "node:fs";
import {
  NORTHSTART_ASSET_KEYS,
  NORTHSTART_COLORS,
  NORTHSTART_IMAGES,
  NORTHSTART_NAME,
} from "../shared/northstart-brand";
import { NorthStartBrand } from "../client/src/components/stand/NorthStartBrand";
import { isPublicBrandImageKey } from "./brand-media";

const source = (path: string) =>
  readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
describe("NorthStart identity and compatibility", () => {
  it("uses the definitive name and the guide palette", () => {
    expect(NORTHSTART_NAME).toBe("NorthStart");
    expect(NORTHSTART_COLORS).toEqual({
      dark: "#0A3638",
      start: "#00C159",
      light: "#5BF0A0",
      base: "#009447",
      white: "#FFFFFF",
    });
  });
  it("allows only the identified brand files, not similarly named evidence", () => {
    for (const key of Object.values(NORTHSTART_ASSET_KEYS))
      expect(isPublicBrandImageKey(key)).toBe(true);
    expect(isPublicBrandImageKey("northstart-private-evidence.png")).toBe(
      false
    );
    expect(isPublicBrandImageKey("../northstart-logo-light_d128e7d2.png")).toBe(
      false
    );
    expect(isPublicBrandImageKey("monthly-inspection/photo.png")).toBe(false);
  });
  it("uses the original light and dark artwork without tinting filters", () => {
    const html = renderToStaticMarkup(React.createElement(NorthStartBrand));
    expect(html).toContain(NORTHSTART_IMAGES.logoLight.replace(/&/g, "&amp;"));
    expect(html).toContain(NORTHSTART_IMAGES.logoDark.replace(/&/g, "&amp;"));
    expect(html).toContain('alt="NorthStart"');
    expect(
      source("client/src/components/stand/northstart-brand.css")
    ).not.toMatch(/filter\s*:/);
  });
  it("uses the small original icon for compact navigation", () => {
    const html = renderToStaticMarkup(
      React.createElement(NorthStartBrand, { variant: "icon" })
    );
    expect(html).toContain(NORTHSTART_ASSET_KEYS.small48);
  });
  it("keeps a correct white wordmark on dark photographs independently of user theme", () => {
    const html = renderToStaticMarkup(
      React.createElement(NorthStartBrand, { onDark: true })
    );
    expect(html).toContain(NORTHSTART_ASSET_KEYS.logoDark);
    expect(html).not.toContain(NORTHSTART_ASSET_KEYS.logoLight);
  });
  it("updates tab, mobile and sharing metadata without publishing private information", () => {
    const html = source("client/index.html");
    expect(html).toContain("<title>NorthStart — Start Campus</title>");
    expect(html).toContain('rel="manifest"');
    expect(html).toContain('rel="apple-touch-icon"');
    expect(html).toContain(NORTHSTART_ASSET_KEYS.og);
    expect(html).not.toContain("STAND");
    expect(html).not.toMatch(/SIN0[1-7]|strictly private/i);
  });
  it("sets mobile installation identity but does not change routes or claim offline availability", () => {
    const manifest = JSON.parse(source("client/public/manifest.json"));
    expect(manifest.name).toBe("NorthStart");
    expect(manifest.short_name).toBe("NorthStart");
    expect(manifest.start_url).toBe("/");
    expect(manifest.icons.map((i: { sizes: string }) => i.sizes)).toEqual([
      "192x192",
      "512x512",
    ]);
  });
  it("preserves runtime and proxy origin settings used by existing installations", () => {
    expect(source("server/mutation-origin.ts")).toContain("ambientfich.co");
    expect(source("server/_core/env.ts")).toContain("STAND_RUNTIME_MODE");
  });
});
