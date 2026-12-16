import React, { useMemo, useState } from "react";
import type { PageDocument } from "@shared/page-studio";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import type { StudioLanguage } from "./model";
import { translateOriginal } from "@/contexts/LanguageContext";

/** Original, static UI copy collected from calls made by this page. */
export type StudioPageText = { key: string; pt: string; en: string };
export type StudioPageTextsEditorProps = {
  document: PageDocument;
  onChange: (document: PageDocument) => void;
  language: StudioLanguage;
  texts: StudioPageText[];
};

const fold = (text: string) =>
  text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();

export function StudioPageTextsEditor({
  document,
  onChange,
  language,
  texts,
}: StudioPageTextsEditorProps) {
  const pt = language === "pt";
  const [search, setSearch] = useState("");
  const [selectedKey, setSelectedKey] = useState<string | null>(null);
  const originals = useMemo(() => {
    const catalogue = new Map(texts.map(text => [text.key, text]));
    for (const entry of document.translations) {
      if (!catalogue.has(entry.key))
        catalogue.set(entry.key, {
          key: entry.key,
          pt: translateOriginal(entry.key, "pt"),
          en: translateOriginal(entry.key, "en"),
        });
    }
    return Array.from(catalogue.values());
  }, [texts, document.translations]);
  const overrides = new Map(
    document.translations.map(entry => [entry.key, entry])
  );
  const filtered = originals.filter(text => {
    const override = overrides.get(text.key);
    return fold(
      [text.pt, text.en, override?.pt, override?.en].filter(Boolean).join(" ")
    ).includes(fold(search.trim()));
  });
  const selected =
    filtered.find(text => text.key === selectedKey) ?? filtered[0];
  const override = selected ? overrides.get(selected.key) : undefined;
  const edited = (text: StudioPageText) => {
    const entry = overrides.get(text.key);
    return !!entry && (!!entry.pt || !!entry.en);
  };
  const limitReached = document.translations.length >= 100;
  const cannotAdd = limitReached && !override;
  const keyTooLong = !!selected && selected.key.length > 500;
  const update = (contentLanguage: StudioLanguage, value: string) => {
    if (!selected || cannotAdd || keyTooLong) return;
    // Store only actual changes. Displaying/selecting/searching never seeds the
    // document, and editing PT does not freeze the untouched original EN copy.
    const next = {
      key: selected.key,
      pt: override?.pt ?? "",
      en: override?.en ?? "",
      [contentLanguage]:
        value === selected[contentLanguage] ? "" : value.slice(0, 2000),
    };
    const translations = document.translations.filter(
      entry => entry.key !== selected.key
    );
    if (next.pt || next.en) {
      const index = document.translations.findIndex(
        entry => entry.key === selected.key
      );
      translations.splice(index < 0 ? translations.length : index, 0, next);
    }
    onChange({ ...document, translations });
  };
  const reset = () => {
    if (!selected || !override) return;
    onChange({
      ...document,
      translations: document.translations.filter(
        entry => entry.key !== selected.key
      ),
    });
  };
  return (
    <section
      className="space-y-4"
      aria-label={pt ? "Textos da página" : "Page texts"}
    >
      <p className="text-sm leading-relaxed text-muted-foreground">
        {pt
          ? "Selecione um texto da página e edite a versão portuguesa ou inglesa. Os campos mostram o texto atual; repor recupera o original. Não altera dados, cálculos ou outras páginas."
          : "Select a page text and edit its Portuguese or English version. Fields show the current text; resetting restores the original. This does not change data, calculations or other pages."}
      </p>
      <label className="grid gap-1.5 text-sm font-medium">
        <span>{pt ? "Pesquisar textos" : "Search texts"}</span>
        <Input
          type="search"
          value={search}
          onChange={event => setSearch(event.target.value)}
          placeholder={
            pt
              ? "Pesquisar em português ou inglês…"
              : "Search in Portuguese or English…"
          }
        />
      </label>
      <p className="text-xs text-muted-foreground" role="status">
        {pt
          ? `${filtered.length} textos · ${document.translations.length}/100 substituições`
          : `${filtered.length} texts · ${document.translations.length}/100 overrides`}
      </p>
      {filtered.length === 0 ? (
        <p className="rounded-lg border border-dashed p-4 text-sm text-muted-foreground">
          {search.trim()
            ? pt
              ? "Nenhum texto corresponde à pesquisa."
              : "No texts match your search."
            : pt
              ? "Não foram encontrados textos editáveis nesta página."
              : "No editable texts were found on this page."}
        </p>
      ) : (
        <div className="grid gap-4">
          <ul
            className="max-h-40 space-y-1 overflow-y-auto rounded-xl border p-2"
            aria-label={pt ? "Textos disponíveis" : "Available texts"}
          >
            {filtered.map(text => (
              <li key={text.key}>
                <button
                  type="button"
                  className={`w-full rounded-lg border p-3 text-left text-sm transition-colors ${selected?.key === text.key ? "border-primary bg-primary/5" : "border-transparent hover:bg-muted"}`}
                  aria-pressed={selected?.key === text.key}
                  aria-label={[
                    overrides.get(text.key)?.[language] || text[language],
                    overrides.get(text.key)?.[pt ? "en" : "pt"] ||
                      text[pt ? "en" : "pt"],
                    edited(text) ? (pt ? "Editado" : "Edited") : "Original",
                  ].join(" ")}
                  onClick={() => setSelectedKey(text.key)}
                >
                  <span className="block break-words font-medium">
                    {overrides.get(text.key)?.[language] || text[language]}
                  </span>
                  <span className="mt-1 block break-words text-xs text-muted-foreground">
                    {overrides.get(text.key)?.[pt ? "en" : "pt"] ||
                      text[pt ? "en" : "pt"]}
                  </span>
                  <span className="mt-2 block text-xs text-muted-foreground">
                    {edited(text) ? (pt ? "Editado" : "Edited") : "Original"}
                  </span>
                </button>
              </li>
            ))}
          </ul>
          {selected && (
            <div className="min-w-0 space-y-4 rounded-xl border p-4">
              <h3 className="break-words text-sm font-semibold">
                {selected[language]}
              </h3>
              {(["pt", "en"] as const).map(contentLanguage => {
                const changed = !!override?.[contentLanguage];
                return (
                  <div className="space-y-1.5" key={contentLanguage}>
                    <label className="grid gap-1.5 text-sm font-medium">
                      <span>
                        {contentLanguage === "pt"
                          ? "Português (PT)"
                          : "English (EN)"}
                      </span>
                      <Textarea
                        aria-label={contentLanguage === "pt" ? "Português (PT)" : "English (EN)"}
                        rows={3}
                        maxLength={2000}
                        disabled={cannotAdd || keyTooLong}
                        value={
                          override?.[contentLanguage] ||
                          selected[contentLanguage]
                        }
                        onChange={event =>
                          update(contentLanguage, event.target.value)
                        }
                      />
                    </label>
                    <p className="break-words text-xs text-muted-foreground">
                      {changed
                        ? `${pt ? "Editado · Original" : "Edited · Original"}: ${selected[contentLanguage]}`
                        : "Original"}
                    </p>
                  </div>
                );
              })}
              {cannotAdd && (
                <p className="text-sm text-muted-foreground">
                  {pt
                    ? "Limite de 100 substituições atingido. Reponha um texto antes de editar outro."
                    : "The 100-override limit has been reached. Reset a text before editing another."}
                </p>
              )}
              {keyTooLong && (
                <p className="text-sm text-muted-foreground">
                  {pt
                    ? "Este texto excede o limite técnico de 500 caracteres da chave."
                    : "This text exceeds the technical key limit of 500 characters."}
                </p>
              )}
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={!override}
                onClick={reset}
              >
                {pt ? "Repor original" : "Reset to original"}
              </Button>
              <details className="text-xs text-muted-foreground">
                <summary className="cursor-pointer">
                  {pt ? "Detalhes técnicos" : "Technical details"}
                </summary>
                <code className="mt-2 block break-all">{selected.key}</code>
              </details>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
