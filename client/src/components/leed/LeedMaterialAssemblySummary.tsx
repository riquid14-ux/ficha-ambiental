import React, { useId } from "react";
import { LEED_MATERIAL_LIBRARY } from "@shared/leed-material-library";
import type { LeedMaterialAssembly } from "@shared/leed-material-assembly";
import type { WorkbenchLanguage } from "./leed-material-workbench-text";
import { assemblyText } from "./leed-material-assembly-text";

/** Display validated metadata. This component has no evidence or compliance state. */
export function LeedMaterialAssemblySummary({
  value,
  language,
}: {
  value?: LeedMaterialAssembly | null;
  language: WorkbenchLanguage;
}) {
  const headingId = useId();
  const t = (key: keyof typeof assemblyText) => assemblyText[key][language];
  if (!value?.layers.length) return null;
  const fields = [
    "productName",
    "manufacturer",
    "productReference",
    "finish",
    "location",
    "evidenceReference",
    "notes",
  ] as const;
  return (
    <section className="lmw-panel" aria-labelledby={headingId}>
      <h3 id={headingId}>{t("title")}</h3>
      <p className="lmw-muted">{t("order")}</p>
      <p className="lmw-muted">{t("disclaimer")}</p>
      <ol className="space-y-3" aria-label={t("order")}>
        {value.layers.map((layer, index) => {
          const category = LEED_MATERIAL_LIBRARY.find(
            item => item.id === layer.categoryId
          );
          const categoryLabel = category
            ? language === "en"
              ? (category.elementNameEn ?? category.elementName)
              : category.elementName
            : layer.categoryId;
          return (
            <li key={layer.id} className="rounded-lg border border-border p-3">
              <h4 className="font-medium">
                {index + 1} · {t(layer.role)} · {categoryLabel}
              </h4>
              <dl className="mt-2 grid gap-2 sm:grid-cols-2">
                <div>
                  <dt className="lmw-muted">{t("thicknessMM")}</dt>
                  <dd>
                    {layer.thicknessMM === undefined
                      ? t("notDeclared")
                      : `${layer.thicknessMM} mm`}
                  </dd>
                </div>
                <div>
                  <dt className="lmw-muted">{t("weightKgM2")}</dt>
                  <dd>
                    {layer.weightKgM2 === undefined
                      ? t("notDeclared")
                      : `${layer.weightKgM2} kg/m²`}
                  </dd>
                </div>
                {fields.map(key =>
                  layer[key] ? (
                    <div key={key}>
                      <dt className="lmw-muted">{t(key)}</dt>
                      <dd className="whitespace-pre-wrap break-words">
                        {layer[key]}
                      </dd>
                    </div>
                  ) : null
                )}
              </dl>
            </li>
          );
        })}
      </ol>
      {value.notes && (
        <div className="mt-3">
          <h4 className="font-medium">{t("assemblyNotes")}</h4>
          <p className="whitespace-pre-wrap break-words">{value.notes}</p>
        </div>
      )}
    </section>
  );
}
