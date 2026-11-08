import React, { useId, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { LEED_MATERIAL_LIBRARY } from "@shared/leed-material-library";
import {
  LEED_MATERIAL_ASSEMBLY_MAX_LAYERS,
  LEED_MATERIAL_ASSEMBLY_ROLES,
  moveLeedMaterialAssemblyLayer,
  type LeedMaterialAssembly,
  type LeedMaterialAssemblyLayer,
} from "@shared/leed-material-assembly";
import type { WorkbenchLanguage } from "./leed-material-workbench-text";
import { assemblyText } from "./leed-material-assembly-text";

function AssemblyField({
  label,
  children,
}: {
  label: string;
  children: ReactNode;
}) {
  return (
    <label className="lmw-field">
      <span>{label}</span>
      {children}
    </label>
  );
}

export function LeedMaterialAssemblyEditor({
  value,
  onChange,
  language,
  disabled = false,
}: {
  value?: LeedMaterialAssembly;
  onChange: (value: LeedMaterialAssembly | undefined) => void;
  language: WorkbenchLanguage;
  disabled?: boolean;
}) {
  const headingId = useId();
  const t = (key: keyof typeof assemblyText) => assemblyText[key][language];
  const layers = value?.layers ?? [];
  const changeLayers = (next: LeedMaterialAssemblyLayer[]) =>
    onChange(next.length ? { ...value, layers: next } : undefined);
  const update = (index: number, patch: Partial<LeedMaterialAssemblyLayer>) =>
    changeLayers(
      layers.map((layer, i) => (i === index ? { ...layer, ...patch } : layer))
    );
  const textFields = [
    "productName",
    "manufacturer",
    "productReference",
    "finish",
    "location",
  ] as const;

  return (
    <section className="lmw-panel" aria-labelledby={headingId}>
      <div className="lmw-actions">
        <h3 id={headingId}>{t("title")}</h3>
        <Button
          type="button"
          variant="outline"
          disabled={
            disabled || layers.length >= LEED_MATERIAL_ASSEMBLY_MAX_LAYERS
          }
          onClick={() =>
            changeLayers([
              ...layers,
              { id: crypto.randomUUID(), role: "other", categoryId: "" },
            ])
          }
        >
          {t("add")}
        </Button>
      </div>
      <p className="lmw-muted">{t("help")}</p>
      <p className="lmw-muted">{t("disclaimer")}</p>
      <p className="lmw-muted">{t("limit")}</p>
      {!layers.length ? (
        <p className="lmw-muted">{t("empty")}</p>
      ) : (
        <>
          <p className="font-medium">{t("order")}</p>
          <ol className="space-y-4" aria-label={t("order")}>
            {layers.map((layer, index) => (
              <li key={layer.id}>
                <fieldset
                  disabled={disabled}
                  className="rounded-lg border border-border p-3 space-y-3"
                >
                  <legend className="px-1 font-medium">
                    {t("layer")} {index + 1}
                  </legend>
                  <div className="lmw-form-grid">
                    <AssemblyField label={t("role")}>
                      <select
                        value={layer.role}
                        onChange={event =>
                          update(index, {
                            role: event.target
                              .value as LeedMaterialAssemblyLayer["role"],
                          })
                        }
                      >
                        {LEED_MATERIAL_ASSEMBLY_ROLES.map(role => (
                          <option key={role} value={role}>
                            {t(role)}
                          </option>
                        ))}
                      </select>
                    </AssemblyField>
                    <AssemblyField label={t("category")}>
                      <select
                        required
                        value={layer.categoryId}
                        onChange={event =>
                          update(index, { categoryId: event.target.value })
                        }
                      >
                        <option value="" disabled>
                          {t("choose")}
                        </option>
                        {LEED_MATERIAL_LIBRARY.map(category => (
                          <option key={category.id} value={category.id}>
                            {language === "en"
                              ? (category.elementNameEn ?? category.elementName)
                              : category.elementName}
                          </option>
                        ))}
                      </select>
                    </AssemblyField>
                    {(["thicknessMM", "weightKgM2"] as const).map(key => (
                      <AssemblyField key={key} label={t(key)}>
                        <Input
                          type="number"
                          min={0}
                          step="any"
                          value={layer[key] ?? ""}
                          onChange={event =>
                            update(index, {
                              [key]:
                                event.target.value === ""
                                  ? undefined
                                  : Number(event.target.value),
                            })
                          }
                        />
                      </AssemblyField>
                    ))}
                    {textFields.map(key => (
                      <AssemblyField key={key} label={t(key)}>
                        <Input
                          value={layer[key] ?? ""}
                          maxLength={key === "productName" ? 500 : 255}
                          onChange={event =>
                            update(index, {
                              [key]: event.target.value || undefined,
                            })
                          }
                        />
                      </AssemblyField>
                    ))}
                  </div>
                  <p className="lmw-muted">{t("categoryHelp")}</p>
                  <AssemblyField label={t("evidenceReference")}>
                    <Input
                      value={layer.evidenceReference ?? ""}
                      maxLength={1000}
                      onChange={event =>
                        update(index, {
                          evidenceReference: event.target.value || undefined,
                        })
                      }
                    />
                  </AssemblyField>
                  <p className="lmw-muted">{t("evidenceHelp")}</p>
                  <AssemblyField label={t("notes")}>
                    <Textarea
                      value={layer.notes ?? ""}
                      maxLength={2000}
                      onChange={event =>
                        update(index, {
                          notes: event.target.value || undefined,
                        })
                      }
                    />
                  </AssemblyField>
                  <div className="lmw-actions">
                    <Button
                      type="button"
                      variant="outline"
                      disabled={index === 0}
                      aria-label={`${t("outward")} · ${t("layer")} ${index + 1}`}
                      onClick={() =>
                        changeLayers(
                          moveLeedMaterialAssemblyLayer(layers, index, -1)
                        )
                      }
                    >
                      {t("outward")}
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      disabled={index === layers.length - 1}
                      aria-label={`${t("inward")} · ${t("layer")} ${index + 1}`}
                      onClick={() =>
                        changeLayers(
                          moveLeedMaterialAssemblyLayer(layers, index, 1)
                        )
                      }
                    >
                      {t("inward")}
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      aria-label={`${t("remove")} · ${t("layer")} ${index + 1}`}
                      onClick={() =>
                        changeLayers(layers.filter((_, i) => i !== index))
                      }
                    >
                      {t("remove")}
                    </Button>
                  </div>
                </fieldset>
              </li>
            ))}
          </ol>
          <AssemblyField label={t("assemblyNotes")}>
            <Textarea
              disabled={disabled}
              value={value?.notes ?? ""}
              maxLength={2000}
              onChange={event =>
                onChange({
                  ...value,
                  layers,
                  notes: event.target.value || undefined,
                })
              }
            />
          </AssemblyField>
        </>
      )}
    </section>
  );
}
