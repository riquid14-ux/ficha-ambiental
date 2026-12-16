import React from "react";
import {
  newStudioWidget,
  type PageDocument,
  type StudioWidget,
} from "@shared/page-studio";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { ArrowDown, ArrowUp, Plus, Trash2 } from "lucide-react";
import { manualNumber, moveItem, type StudioLanguage } from "./model";

export function StudioField({
  label,
  children,
  hint,
}: {
  label: string;
  children: React.ReactNode;
  hint?: string;
}) {
  return (
    <label className="grid gap-1.5 text-sm font-medium">
      <span>{label}</span>
      {children}
      {hint && (
        <span className="text-xs font-normal leading-relaxed text-muted-foreground">
          {hint}
        </span>
      )}
    </label>
  );
}
export const widgetLabels = {
  text: { pt: "Texto", en: "Text" },
  metric: { pt: "Indicador", en: "Metric" },
  bar: { pt: "Barras", en: "Bar chart" },
  line: { pt: "Linha", en: "Line chart" },
  table: { pt: "Tabela", en: "Table" },
};
export function StudioDocumentEditor({
  document,
  onChange,
  language,
}: {
  document: PageDocument;
  onChange: (document: PageDocument) => void;
  language: StudioLanguage;
}) {
  const [editLanguage, setEditLanguage] =
    React.useState<StudioLanguage>(language);
  const [expandedId, setExpandedId] = React.useState<string | null>(null);
  const pt = language === "pt";
  const updateWidget = (index: number, patch: Partial<StudioWidget>) =>
    onChange({
      ...document,
      widgets: document.widgets.map((widget, i) =>
        i === index ? { ...widget, ...patch } : widget
      ),
    });
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs text-muted-foreground">
          {pt ? "Idioma do conteúdo a editar" : "Content language to edit"}
        </p>
        <div className="flex gap-1">
          {(["pt", "en"] as const).map(lang => (
            <Button
              key={lang}
              size="sm"
              variant={editLanguage === lang ? "default" : "outline"}
              onClick={() => setEditLanguage(lang)}
              aria-pressed={editLanguage === lang}
            >
              {lang.toUpperCase()}
            </Button>
          ))}
        </div>
      </div>
      <StudioField
        label={pt ? "Título adicional da página" : "Additional page title"}
      >
        <Input
          maxLength={4000}
          value={document.title[editLanguage]}
          onChange={e =>
            onChange({
              ...document,
              title: { ...document.title, [editLanguage]: e.target.value },
            })
          }
        />
      </StudioField>
      <StudioField label={pt ? "Introdução" : "Introduction"}>
        <Textarea
          rows={3}
          maxLength={4000}
          value={document.description[editLanguage]}
          onChange={e =>
            onChange({
              ...document,
              description: {
                ...document.description,
                [editLanguage]: e.target.value,
              },
            })
          }
        />
      </StudioField>
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-semibold">
            {pt ? "Blocos de conteúdo" : "Content blocks"}
          </h3>
          <span className="text-xs text-muted-foreground">
            {document.widgets.length}/12
          </span>
        </div>
        {document.widgets.map((widget, index) => (
          <details
            className="rounded-xl border bg-background"
            key={widget.id}
            open={expandedId === widget.id}
          >
            <summary
              className="cursor-pointer px-4 py-3 text-sm font-medium"
              onClick={event => {
                event.preventDefault();
                setExpandedId(current =>
                  current === widget.id ? null : widget.id
                );
              }}
            >
              {index + 1}.{" "}
              {widget.title[editLanguage] ||
                widgetLabels[widget.type][language]}
            </summary>
            <div className="space-y-4 border-t p-4">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs text-muted-foreground">
                  {widgetLabels[widget.type][language]}
                </span>
                <div className="flex gap-1">
                  <Button
                    size="icon-sm"
                    variant="outline"
                    disabled={index === 0}
                    aria-label={pt ? "Mover bloco para cima" : "Move block up"}
                    onClick={() =>
                      onChange({
                        ...document,
                        widgets: moveItem(document.widgets, index, index - 1),
                      })
                    }
                  >
                    <ArrowUp />
                  </Button>
                  <Button
                    size="icon-sm"
                    variant="outline"
                    disabled={index === document.widgets.length - 1}
                    aria-label={
                      pt ? "Mover bloco para baixo" : "Move block down"
                    }
                    onClick={() =>
                      onChange({
                        ...document,
                        widgets: moveItem(document.widgets, index, index + 1),
                      })
                    }
                  >
                    <ArrowDown />
                  </Button>
                  <Button
                    size="icon-sm"
                    variant="ghost"
                    className="text-destructive"
                    aria-label={pt ? "Remover bloco" : "Remove block"}
                    onClick={() =>
                      onChange({
                        ...document,
                        widgets: document.widgets.filter((_, i) => i !== index),
                      })
                    }
                  >
                    <Trash2 />
                  </Button>
                </div>
              </div>
              <StudioField label={pt ? "Título" : "Title"}>
                <Input
                  maxLength={4000}
                  value={widget.title[editLanguage]}
                  onChange={e =>
                    updateWidget(index, {
                      title: {
                        ...widget.title,
                        [editLanguage]: e.target.value,
                      },
                    })
                  }
                />
              </StudioField>
              <StudioField
                label={pt ? "Texto / descrição" : "Text / description"}
              >
                <Textarea
                  rows={3}
                  maxLength={4000}
                  value={widget.body[editLanguage]}
                  onChange={e =>
                    updateWidget(index, {
                      body: { ...widget.body, [editLanguage]: e.target.value },
                    })
                  }
                />
              </StudioField>
              {widget.type !== "text" && (
                <div className="grid gap-3 sm:grid-cols-2">
                  {widget.type === "metric" && (
                    <StudioField
                      label={pt ? "Valor manual" : "Manual value"}
                      hint={
                        pt
                          ? "Vazio significa sem dados, não zero."
                          : "Empty means missing, not zero."
                      }
                    >
                      <Input
                        type="number"
                        step="any"
                        value={widget.value ?? ""}
                        onChange={e =>
                          updateWidget(index, {
                            value: manualNumber(e.target.value),
                          })
                        }
                      />
                    </StudioField>
                  )}
                  <StudioField label={pt ? "Unidade" : "Unit"}>
                    <Input
                      maxLength={40}
                      value={widget.unit}
                      onChange={e =>
                        updateWidget(index, { unit: e.target.value })
                      }
                    />
                  </StudioField>
                </div>
              )}
              {["bar", "line", "table"].includes(widget.type) && (
                <div className="space-y-3">
                  <div className="flex justify-between text-xs font-medium">
                    <span>
                      {pt ? "Linhas de dados manuais" : "Manual data rows"}
                    </span>
                    <span>{widget.rows.length}/100</span>
                  </div>
                  {widget.rows.map((row, rowIndex) => (
                    <div
                      className="space-y-2 rounded-md border p-2"
                      key={rowIndex}
                    >
                      <div className="grid grid-cols-[1fr_100px] gap-2">
                        <Input
                          aria-label={`${pt ? "Designação" : "Label"} ${rowIndex + 1}`}
                          maxLength={4000}
                          placeholder={pt ? "Designação" : "Label"}
                          value={row.label[editLanguage]}
                          onChange={e =>
                            updateWidget(index, {
                              rows: widget.rows.map((item, i) =>
                                i === rowIndex
                                  ? {
                                      ...item,
                                      label: {
                                        ...item.label,
                                        [editLanguage]: e.target.value,
                                      },
                                    }
                                  : item
                              ),
                            })
                          }
                        />
                        <Input
                          aria-label={`${pt ? "Valor" : "Value"} ${rowIndex + 1}`}
                          type="number"
                          step="any"
                          placeholder="—"
                          aria-invalid={!Number.isFinite(row.value)}
                          value={Number.isFinite(row.value) ? row.value : ""}
                          onChange={e =>
                            updateWidget(index, {
                              rows: widget.rows.map((item, i) =>
                                i === rowIndex
                                  ? {
                                      ...item,
                                      value:
                                        manualNumber(e.target.value) ??
                                        Number.NaN,
                                    }
                                  : item
                              ),
                            })
                          }
                        />
                      </div>
                      <div className="flex justify-end gap-1">
                        <Button
                          size="icon-sm"
                          variant="ghost"
                          disabled={rowIndex === 0}
                          aria-label={
                            pt ? "Mover linha para cima" : "Move row up"
                          }
                          onClick={() =>
                            updateWidget(index, {
                              rows: moveItem(
                                widget.rows,
                                rowIndex,
                                rowIndex - 1
                              ),
                            })
                          }
                        >
                          <ArrowUp />
                        </Button>
                        <Button
                          size="icon-sm"
                          variant="ghost"
                          disabled={rowIndex === widget.rows.length - 1}
                          aria-label={
                            pt ? "Mover linha para baixo" : "Move row down"
                          }
                          onClick={() =>
                            updateWidget(index, {
                              rows: moveItem(
                                widget.rows,
                                rowIndex,
                                rowIndex + 1
                              ),
                            })
                          }
                        >
                          <ArrowDown />
                        </Button>
                        <Button
                          size="icon-sm"
                          variant="ghost"
                          className="text-destructive"
                          aria-label={pt ? "Remover linha" : "Remove row"}
                          onClick={() =>
                            updateWidget(index, {
                              rows: widget.rows.filter(
                                (_, i) => i !== rowIndex
                              ),
                            })
                          }
                        >
                          <Trash2 />
                        </Button>
                      </div>
                    </div>
                  ))}
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={widget.rows.length >= 100}
                    onClick={() =>
                      updateWidget(index, {
                        rows: [
                          ...widget.rows,
                          { label: { pt: "", en: "" }, value: Number.NaN },
                        ],
                      })
                    }
                  >
                    <Plus />
                    {pt ? "Adicionar linha" : "Add row"}
                  </Button>
                  <p className="text-xs text-muted-foreground">
                    {pt
                      ? "Preencha um valor em cada linha ou remova-a. Valores em falta nunca são convertidos em zero."
                      : "Enter a value for each row or remove it. Missing values are never converted to zero."}
                  </p>
                </div>
              )}
              <StudioField
                label={pt ? "Fonte / referência" : "Source / reference"}
                hint={
                  pt
                    ? "Referência manual; sem sincronização automática. Atribuição textual apenas: não abre ligações nem consulta sistemas externos."
                    : "Manual reference; no automatic synchronization. Text attribution only: no links are opened and no external systems are queried."
                }
              >
                <Input
                  maxLength={500}
                  value={widget.sourceReference}
                  onChange={e =>
                    updateWidget(index, { sourceReference: e.target.value })
                  }
                />
              </StudioField>
            </div>
          </details>
        ))}
        <div className="rounded-xl border border-dashed p-3">
          <p className="mb-3 text-xs text-muted-foreground">
            {pt ? "Adicionar bloco" : "Add block"}
          </p>
          <div className="flex flex-wrap gap-2">
            {(Object.keys(widgetLabels) as StudioWidget["type"][]).map(type => (
              <Button
                key={type}
                size="sm"
                variant="outline"
                disabled={document.widgets.length >= 12}
                onClick={() => {
                  const widget = newStudioWidget(type);
                  setExpandedId(widget.id);
                  onChange({
                    ...document,
                    widgets: [...document.widgets, widget],
                  });
                }}
              >
                <Plus />
                {widgetLabels[type][language]}
              </Button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

export function StudioTranslationsEditor({
  document,
  onChange,
  language,
}: {
  document: PageDocument;
  onChange: (document: PageDocument) => void;
  language: StudioLanguage;
}) {
  const pt = language === "pt";
  const update = (
    index: number,
    patch: Partial<PageDocument["translations"][number]>
  ) =>
    onChange({
      ...document,
      translations: document.translations.map((entry, i) =>
        i === index ? { ...entry, ...patch } : entry
      ),
    });
  return (
    <div className="space-y-4">
      <p className="text-sm leading-relaxed text-muted-foreground">
        {pt
          ? "Substituições locais desta página: indique a chave exata usada em t(key). Um campo vazio mantém a tradução original. Não altera texto proveniente de dados, cálculos, código ou outras páginas."
          : "Local overrides for this page: enter the exact key passed to t(key). An empty value keeps the original translation. This does not change data, calculations, code or other pages."}
      </p>
      {document.translations.map((entry, index) => (
        <div className="space-y-3 rounded-xl border p-4" key={index}>
          <StudioField label={pt ? "Chave exata" : "Exact key"}>
            <Input
              maxLength={500}
              value={entry.key}
              onChange={e => update(index, { key: e.target.value })}
              placeholder="Dashboard"
            />
          </StudioField>
          <StudioField label="Português (PT)">
            <Textarea
              rows={2}
              maxLength={2000}
              value={entry.pt}
              onChange={e => update(index, { pt: e.target.value })}
            />
          </StudioField>
          <StudioField label="English (EN)">
            <Textarea
              rows={2}
              maxLength={2000}
              value={entry.en}
              onChange={e => update(index, { en: e.target.value })}
            />
          </StudioField>
          <Button
            size="sm"
            variant="ghost"
            className="text-destructive"
            onClick={() =>
              onChange({
                ...document,
                translations: document.translations.filter(
                  (_, i) => i !== index
                ),
              })
            }
          >
            <Trash2 />
            {pt ? "Remover tradução" : "Remove translation"}
          </Button>
        </div>
      ))}
      <Button
        variant="outline"
        disabled={document.translations.length >= 100}
        onClick={() =>
          onChange({
            ...document,
            translations: [
              ...document.translations,
              { key: "", pt: "", en: "" },
            ],
          })
        }
      >
        <Plus />
        {pt ? "Adicionar tradução" : "Add translation"}
      </Button>
    </div>
  );
}
