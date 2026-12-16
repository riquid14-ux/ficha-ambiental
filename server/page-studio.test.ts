import { describe, expect, it } from "vitest";
import { emptyPageDocument, newStudioWidget, normalizeStudioRoute, operationPagesSchema, pageDocumentSchema } from "../shared/page-studio";
import { canReadAppSetting } from "./app-settings-policy";
import { assertGenericSettingAllowed } from "./standards-settings-policy";

describe("Editor de páginas — contrato seguro", () => {
  it("aceita documentos vazios, cinco tipos de blocos e números nulos", () => {
    const doc = emptyPageDocument();
    for (const type of ["text", "metric", "bar", "line", "table"] as const) doc.widgets.push(newStudioWidget(type));
    expect(pageDocumentSchema.parse(doc).widgets.map(w => w.type)).toEqual(["text", "metric", "bar", "line", "table"]);
    expect(doc.widgets[1].value).toBeNull();
  });
  it.each(["/operacao/p/agua", "/operacao/ghg", "/admin", "/perfil", "/leed"])("normaliza apenas rotas conhecidas: %s", route => expect(normalizeStudioRoute(route)).toBe(route));
  it("normaliza ficha por ID sem criar configuração por submissão", () => expect(normalizeStudioRoute("/ficha/123")).toBe("/ficha"));
  it.each(["//evil", "/operacao/p/../admin", "/operacao/p/a/b", "/operacao/p/%2fadmin", "/admin2", "/operacao-malicioso", "/ficha/a", "/login", "/operacao/p/<script>"])("fecha rota inválida: %s", route => expect(normalizeStudioRoute(route)).toBeNull());
  it("recusa funções arbitrárias, NaN e chaves adicionais", () => {
    const doc = emptyPageDocument(); doc.widgets.push(newStudioWidget("metric"));
    expect(pageDocumentSchema.safeParse({ ...doc, script: "alert(1)" }).success).toBe(false);
    expect(pageDocumentSchema.safeParse({ ...doc, widgets: [{ ...doc.widgets[0], value: Infinity }] }).success).toBe(false);
    expect(pageDocumentSchema.safeParse({ ...doc, widgets: [{ ...doc.widgets[0], sql: "SELECT *" }] }).success).toBe(false);
  });
  it("recusa duplicados e payloads acima do limite UTF8", () => {
    const doc = emptyPageDocument(); const widget = newStudioWidget("text"); doc.widgets = [widget, widget];
    expect(pageDocumentSchema.safeParse(doc).success).toBe(false);
    doc.widgets = Array.from({ length: 12 }, (_, i) => ({ ...newStudioWidget("text"), id: `a${i}`, body: { pt: "á".repeat(4000), en: "a".repeat(4000) } }));
    expect(pageDocumentSchema.safeParse(doc).success).toBe(false);
  });
  it("abas limitam slug, quantidade e duplicados sem URLs ou código", () => {
    const page = { slug: "agua", title: { pt: "Água", en: "Water" }, enabled: true };
    expect(operationPagesSchema.parse([page])).toEqual([page]);
    expect(operationPagesSchema.safeParse([page, page]).success).toBe(false);
    expect(operationPagesSchema.safeParse([{ ...page, slug: "https://evil" }]).success).toBe(false);
  });
  it.each(["studio_page:1:/dashboard", "studio_pages:1", "ghg_project:1", "ghg:1:data", "STUDIO_PAGE:1:/dashboard", "stúdío_page:1:/dashboard", "GHG:1:data"])("nenhum papel contorna a API dedicada: %s", key => {
    for (const role of ["admin", "dono_obra", "pm", "ee", "op"]) expect(canReadAppSetting(role, key)).toBe(false);
    expect(() => assertGenericSettingAllowed(key)).toThrow();
  });
});
