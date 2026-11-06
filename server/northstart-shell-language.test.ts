import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { uiLiteralTranslations } from "../client/src/lib/ui-literal-translations";

describe("NorthStart visible shell language and contrast", () => {
  it("translates the rack labels and training navigation observed in the browser", () => {
    expect(uiLiteralTranslations["ACESSO POR PERFIL"]).toBe("ROLE-BASED ACCESS");
    expect(uiLiteralTranslations["A sua rack de trabalho"]).toBe("Your work rack");
    expect(uiLiteralTranslations["gavetas autorizadas"]).toBe("authorised drawers");
    expect(uiLiteralTranslations["GAVETA ATIVA"]).toBe("ACTIVE DRAWER");
    expect(uiLiteralTranslations["Formação"]).toBe("Training");
    expect(uiLiteralTranslations["Uma plataforma Start Campus"]).toBe("A Start Campus platform");
  });

  it("keeps the institutional login footer readable on its dark photographic background", () => {
    const css = readFileSync("client/src/components/stand/northstart-shell.css", "utf8");
    expect(css).toMatch(/\.northstart-owner-footer\s*\{[^}]*font-size:\s*\.875rem/s);
    expect(css).toMatch(/\.northstart-login-footer\s*\{[^}]*color:\s*rgb\(255 255 255 \/ \.84\)/s);
  });
});
