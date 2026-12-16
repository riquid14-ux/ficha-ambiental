import React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from "@testing-library/react";
import {
  emptyPageDocument,
  pageDocumentSchema,
  type PageDocument,
} from "@shared/page-studio";
import {
  StudioPageTextsEditor,
  type StudioPageText,
} from "./StudioPageTextsEditor";

const texts: StudioPageText[] = [
  { key: "technical-dashboard", pt: "Painel principal", en: "Main dashboard" },
  { key: "technical-documents", pt: "Documentação", en: "Documentation" },
];
function setup(
  initial = emptyPageDocument(),
  availableTexts = texts,
  language: "pt" | "en" = "pt"
) {
  let document = initial;
  const onChange = vi.fn((next: PageDocument) => {
    document = next;
    view.rerender(editor());
  });
  const editor = () =>
    React.createElement(StudioPageTextsEditor, {
      document,
      onChange,
      language,
      texts: availableTexts,
    });
  const view = render(editor());
  return { ...view, onChange, getDocument: () => document };
}
const field = (language = "pt") =>
  screen.getByLabelText(
    language === "pt" ? "Português (PT)" : "English (EN)"
  ) as HTMLTextAreaElement;
const choose = (name: RegExp) =>
  fireEvent.click(screen.getByRole("button", { name }));

afterEach(cleanup);

describe("StudioPageTextsEditor rendered copy editing", () => {
  it("prefills current PT/EN and selects copy without requiring a technical key or modifying the document", () => {
    const initial = emptyPageDocument();
    initial.translations = [
      { key: texts[1].key, pt: "Arquivo", en: "Archive" },
    ];
    const view = setup(initial);
    expect(field().value).toBe("Painel principal");
    expect(field("en").value).toBe("Main dashboard");
    expect(
      screen
        .getByRole("button", {
          name: /Painel principal Main dashboard Original/,
        })
        .getAttribute("aria-pressed")
    ).toBe("true");
    choose(/Arquivo Archive Editado/);
    expect(field().value).toBe("Arquivo");
    expect(field("en").value).toBe("Archive");
    expect(screen.queryByLabelText("Chave exata")).toBeNull();
    const details = view.container.querySelector("details")!;
    expect(details.open).toBe(false);
    expect(details.querySelector("code")!.textContent).toBe(texts[1].key);
    expect(view.onChange).not.toHaveBeenCalled();
    expect(view.getDocument()).toBe(initial);
  });

  it("searches original and current copy in either language, ignoring accents, not technical keys", () => {
    const initial = emptyPageDocument();
    initial.translations = [
      { key: texts[1].key, pt: "Arquivo guardado", en: "Saved archive" },
    ];
    const view = setup(initial);
    const search = screen.getByRole("searchbox", { name: "Pesquisar textos" });
    fireEvent.change(search, { target: { value: "documentacao" } });
    expect(field().value).toBe("Arquivo guardado");
    expect(
      screen.queryByRole("button", { name: /Painel principal Main dashboard/ })
    ).toBeNull();
    fireEvent.change(search, { target: { value: "SAVED ARCHIVE" } });
    expect(field("en").value).toBe("Saved archive");
    fireEvent.change(search, { target: { value: "technical-documents" } });
    expect(
      screen.getByText("Nenhum texto corresponde à pesquisa.")
    ).toBeTruthy();
    fireEvent.change(search, { target: { value: "Main dashboard" } });
    expect(field().value).toBe("Painel principal");
    expect(view.onChange).not.toHaveBeenCalled();
  });

  it("creates one sparse override only on edit, preserves other document content and unseen saved overrides", () => {
    const initial = emptyPageDocument();
    initial.title = { pt: "Título existente", en: "Existing title" };
    initial.translations = [
      { key: "not-on-this-page", pt: "Guardado", en: "Saved" },
    ];
    const view = setup(initial, [...texts, texts[0]]);
    expect(
      within(screen.getByRole("list")).getAllByRole("button")
    ).toHaveLength(3);
    fireEvent.change(field(), { target: { value: "O meu painel" } });
    expect(field().value).toBe("O meu painel");
    expect(field("en").value).toBe("Main dashboard");
    expect(view.getDocument().translations).toEqual([
      initial.translations[0],
      { key: texts[0].key, pt: "O meu painel", en: "" },
    ]);
    fireEvent.change(field("en"), { target: { value: "My dashboard" } });
    fireEvent.change(field(), { target: { value: "Painel personalizado" } });
    const result = view.getDocument();
    expect(result.translations).toHaveLength(2);
    expect(new Set(result.translations.map(text => text.key)).size).toBe(2);
    expect(result.translations[1]).toEqual({
      key: texts[0].key,
      pt: "Painel personalizado",
      en: "My dashboard",
    });
    expect(result.title).toBe(initial.title);
    expect(initial.translations).toHaveLength(1);
    expect(pageDocumentSchema.safeParse(result).success).toBe(true);
    expect(
      screen.getByRole("button", {
        name: /Painel personalizado My dashboard Editado/,
      })
    ).toBeTruthy();
  });

  it("resets both languages by deleting only that key and displays the original copy again", () => {
    const initial = emptyPageDocument();
    initial.translations = [
      { key: texts[0].key, pt: "Painel alterado", en: "Changed dashboard" },
      { key: "not-visible", pt: "Manter", en: "Keep" },
    ];
    const view = setup(initial);
    fireEvent.click(screen.getByRole("button", { name: "Repor original" }));
    expect(view.getDocument().translations).toEqual([initial.translations[1]]);
    expect(field().value).toBe(texts[0].pt);
    expect(field("en").value).toBe(texts[0].en);
    expect(
      (
        screen.getByRole("button", {
          name: "Repor original",
        }) as HTMLButtonElement
      ).disabled
    ).toBe(true);
    expect(
      screen.getByRole("button", {
        name: /Painel principal Main dashboard Original/,
      })
    ).toBeTruthy();
  });

  it("removes an override when its last field is restored to original rather than saving redundant copy", () => {
    const view = setup();
    fireEvent.change(field(), { target: { value: "Rascunho" } });
    fireEvent.change(field(), { target: { value: texts[0].pt } });
    expect(view.getDocument().translations).toEqual([]);
    fireEvent.change(field("en"), { target: { value: "Draft" } });
    fireEvent.change(field("en"), { target: { value: "" } });
    expect(view.getDocument().translations).toEqual([]);
    expect(field("en").value).toBe(texts[0].en);
  });

  it("blocks a 101st key but still edits/resets existing overrides and permits adding after reset", () => {
    const initial = emptyPageDocument();
    initial.translations = Array.from({ length: 99 }, (_, index) => ({
      key: `saved-${index}`,
      pt: "PT",
      en: "EN",
    }));
    initial.translations.push({
      key: texts[1].key,
      pt: "Arquivo",
      en: "Archive",
    });
    const view = setup(initial);
    expect(field().disabled).toBe(true);
    expect(
      screen.getByText(/Limite de 100 substituições atingido/)
    ).toBeTruthy();
    choose(/Arquivo Archive Editado/);
    expect(field().disabled).toBe(false);
    fireEvent.change(field(), { target: { value: "Arquivo revisto" } });
    expect(view.getDocument().translations).toHaveLength(100);
    expect(view.getDocument().translations.at(-1)!.pt).toBe("Arquivo revisto");
    fireEvent.click(screen.getByRole("button", { name: "Repor original" }));
    choose(/Painel principal Main dashboard Original/);
    expect(field().disabled).toBe(false);
    fireEvent.change(field(), { target: { value: "Painel novo" } });
    expect(view.getDocument().translations).toHaveLength(100);
    expect(pageDocumentSchema.safeParse(view.getDocument()).success).toBe(true);
  });

  it("keeps earlier overrides visible and resettable even outside the current catalogue", () => {
    const initial = emptyPageDocument();
    initial.translations = [{ key: "retained", pt: "Manter", en: "Keep" }];
    const view = setup(initial, [], "en");
    expect(field("en").value).toBe("Keep");
    expect(field().value).toBe("Manter");
    expect(view.getDocument()).toBe(initial);
    expect(view.onChange).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Reset to original" }));
    expect(view.getDocument().translations).toEqual([]);
    expect(
      screen.getByText("No editable texts were found on this page.")
    ).toBeTruthy();
  });

  it("renders HTML-looking content as plain text and rejects keys longer than the schema limit", () => {
    const view = setup(emptyPageDocument(), [
      {
        key: "x".repeat(501),
        pt: "<script>not executable</script>",
        en: "<b>plain copy</b>",
      },
    ]);
    expect(field().value).toBe("<script>not executable</script>");
    expect(field().disabled).toBe(true);
    expect(view.container.querySelector("script, b")).toBeNull();
    expect(screen.getByText(/limite técnico de 500 caracteres/)).toBeTruthy();
    expect(view.onChange).not.toHaveBeenCalled();
  });
});
