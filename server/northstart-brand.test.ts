import React from "react";
import { describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { readFileSync } from "node:fs";
import {
  NORTHSTART_ASSET_KEYS,
  NORTHSTART_COLORS,
  NORTHSTART_IMAGES,
  NORTHSTART_NAME,
} from "../shared/northstart-brand";
import { NorthStartBrand } from "../client/src/components/stand/NorthStartBrand";

// Exercise the real public-key guards, but never initialize DB/storage or read
// dotenv through their unrelated private-resource dependencies.
vi.mock("./db", () => ({
  getDb: vi.fn(() => { throw new Error("Unexpected database access in brand test"); }),
}));
vi.mock("./storage", () => ({
  storageFetchObject: vi.fn(() => { throw new Error("Unexpected storage access in brand test"); }),
}));
vi.mock("./standards-training-data", () => ({
  canReadStandardsTrainingObject: vi.fn(() => false),
}));
vi.mock("./sin01-certifications-data", () => ({
  canReadSin01ProjectDocuments: vi.fn(() => false),
}));
vi.mock("dotenv/config", () => ({}));
import { isPublicBrandImageKey } from "./brand-media";

const source = (path: string) =>
  readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
describe("North Start identity and compatibility", () => {
  it("uses the definitive name and the guide palette", () => {
    expect(NORTHSTART_NAME).toBe("North Start");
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
    for (const key of [
      "northstart-private-evidence.png",
      "../northstart-logo-light_d128e7d2.png",
      "monthly-inspection/photo.png",
      "leed/private-evidence.png",
      "/northstart-logo-light_d128e7d2.png",
      "northstart-logo-light_d128e7d2.png?private=1",
      null,
      undefined,
      123,
    ]) expect(isPublicBrandImageKey(key)).toBe(false);
  });
  it("preserves the original technical artwork keys after the public rename", () => {
    expect(NORTHSTART_ASSET_KEYS.logoLight).toBe("northstart-logo-light_d128e7d2.png");
    expect(NORTHSTART_ASSET_KEYS.logoDark).toBe("northstart-logo-dark_11fb87e3.png");
    expect(NORTHSTART_IMAGES.logoLight).toBe("/api/brand/media?key=northstart-logo-light_d128e7d2.png");
    expect(NORTHSTART_IMAGES.logoDark).toBe("/api/brand/media?key=northstart-logo-dark_11fb87e3.png");
  });
  it("uses the original light and dark artwork without tinting filters", () => {
    const html = renderToStaticMarkup(React.createElement(NorthStartBrand));
    expect(html).toContain(NORTHSTART_IMAGES.logoLight.replace(/&/g, "&amp;"));
    expect(html).toContain(NORTHSTART_IMAGES.logoDark.replace(/&/g, "&amp;"));
    expect(html).toContain('alt="North Start"');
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
    expect(html).toContain("<title>North Start — Start Campus</title>");
    expect(html).toContain('name="application-name" content="North Start"');
    expect(html).toContain('name="apple-mobile-web-app-title" content="North Start"');
    expect(html).toContain('property="og:title" content="North Start · Start Campus"');
    expect(html).toContain('name="twitter:title" content="North Start · Start Campus"');
    expect(html).toContain('rel="manifest"');
    expect(html).toContain('rel="apple-touch-icon"');
    expect(html).toContain(NORTHSTART_ASSET_KEYS.og);
    expect(html).not.toContain("STAND");
    expect(html).not.toMatch(/SIN0[1-7]|strictly private/i);
  });
  it("sets mobile installation identity but does not change routes or claim offline availability", () => {
    const manifest = JSON.parse(source("client/public/manifest.json"));
    expect(manifest.name).toBe("North Start");
    expect(manifest.short_name).toBe("North Start");
    expect(manifest.id).toBe("/");
    expect(manifest.start_url).toBe("/");
    expect(manifest.scope).toBe("/");
    expect(manifest.icons.map((i: { sizes: string }) => i.sizes)).toEqual([
      "192x192",
      "512x512",
    ]);
    expect(manifest.icons.map((i: { src: string }) => i.src)).toEqual([
      NORTHSTART_IMAGES.android192,
      NORTHSTART_IMAGES.iconDark,
    ]);
  });
  it("preserves runtime and proxy origin settings used by existing installations", () => {
    expect(source("server/mutation-origin.ts")).toContain("ambientfich.co");
    expect(source("server/_core/env.ts")).toContain("STAND_RUNTIME_MODE");
  });
});
