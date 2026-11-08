import React, { useMemo, useState } from "react";
import { ArrowRight, Box, Check, Search } from "lucide-react";
import { Input } from "@/components/ui/input";
import { LEED_MATERIAL_LIBRARY } from "@shared/leed-material-library";
import { materialVisual } from "@shared/leed-material-visuals";
import { templateLabel, workbenchAreas } from "./leed-material-workbench-text";
import { procurementText } from "./leed-material-procurement-text";
const copy = {
  pt: {
    search: "Pesquisar material — betão, LED, torneira…",
    all: "Todos os sistemas",
    browse: "Escolher por imagem ou pesquisar",
    choose: "Escolher",
    illustration:
      "Imagens ilustrativas da categoria, não do produto fornecido.",
    none: "Não encontrámos essa categoria. Experimente outra palavra ou o seletor completo.",
    full: "Catálogo completo",
    more: "Mostrar mais categorias",
    less: "Mostrar menos",
  },
  en: {
    search: "Search materials — concrete, LED, faucet…",
    all: "All systems",
    browse: "Choose visually or search",
    choose: "Choose",
    illustration: "Illustrative category images, not the supplied product.",
    none: "No matching category. Try another word or the full selector.",
    full: "Full catalog",
    more: "Show more categories",
    less: "Show less",
  },
};
const popular = [
  "concrete",
  "rebar",
  "facade-panels",
  "interior-lighting",
  "handwash-faucet",
  "evse",
];
const normalize = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
export function LeedMaterialCategoryPicker({
  value,
  onChange,
  language,
  disabled = false,
}: {
  value: string;
  onChange: (id: string) => void;
  language: "pt" | "en";
  disabled?: boolean;
}) {
  const t = copy[language];
  const [search, setSearch] = useState("");
  const [area, setArea] = useState("all");
  const [expanded, setExpanded] = useState(false);
  const rows = useMemo(
    () =>
      LEED_MATERIAL_LIBRARY.filter(
        item =>
          (area === "all" || item.area === area) &&
          (!search.trim() ||
            normalize(
              `${templateLabel(item, language)} ${item.materialFamily} ${item.materialFamilyEn} ${item.id}`
            ).includes(normalize(search.trim())))
      ),
    [area, search, language]
  );
  const shown =
    !expanded && area === "all" && !search.trim()
      ? popular
          .map(id => LEED_MATERIAL_LIBRARY.find(t => t.id === id)!)
          .filter(Boolean)
      : rows.slice(0, expanded ? 120 : 12);
  const selected = LEED_MATERIAL_LIBRARY.find(item => item.id === value);
  return (
    <div className="lmw-category-picker">
      <div className="lmw-category-search">
        <label>
          <Search size={18} aria-hidden="true" />
          <Input
            type="search"
            disabled={disabled}
            value={search}
            onChange={e => setSearch(e.target.value)}
            aria-label={t.search}
            placeholder={t.search}
          />
        </label>
        <select
          aria-label={t.all}
          value={area}
          disabled={disabled}
          onChange={e => setArea(e.target.value)}
        >
          <option value="all">{t.all}</option>
          {Object.entries(workbenchAreas).map(([id, label]) => (
            <option key={id} value={id}>
              {label[language]}
            </option>
          ))}
        </select>
      </div>
      {!value && <p className="lmw-muted">{t.browse}</p>}
      <div className="lmw-category-grid">
        {shown.map(item => {
          const visual = materialVisual(item.id);
          return (
            <button
              type="button"
              key={item.id}
              aria-pressed={value === item.id}
              disabled={disabled}
              className="lmw-category-card"
              onClick={() => onChange(item.id)}
            >
              <span className="lmw-category-art">
                {visual ? (
                  <img
                    src={visual.src}
                    alt={visual.label[language]}
                    loading="lazy"
                    decoding="async"
                  />
                ) : (
                  <Box size={32} aria-hidden="true" />
                )}
                {value === item.id && (
                  <Check
                    className="lmw-category-check"
                    size={18}
                    aria-hidden="true"
                  />
                )}
              </span>
              <span>
                <strong>{templateLabel(item, language)}</strong>
                <small>{workbenchAreas[item.area]?.[language]}</small>
              </span>
              <ArrowRight size={16} aria-hidden="true" />
            </button>
          );
        })}
      </div>
      {!shown.length && (
        <p role="status" className="lmw-muted">
          {t.none}
        </p>
      )}
      <div className="lmw-category-footer">
        <small className="lmw-muted">{t.illustration}</small>
        <button
          type="button"
          disabled={disabled}
          onClick={() => setExpanded(e => !e)}
        >
          {expanded ? t.less : t.more}
        </button>
      </div>
      <label className="lmw-field lmw-category-full">
        <span>{procurementText.category[language]}</span>
        <select
          value={value}
          disabled={disabled}
          onChange={e => onChange(e.target.value)}
        >
          <option value="">{procurementText.choose[language]}</option>
          {LEED_MATERIAL_LIBRARY.map(item => (
            <option key={item.id} value={item.id}>
              {templateLabel(item, language)}
            </option>
          ))}
        </select>
      </label>
      {selected && (
        <div className="lmw-category-selected" role="status">
          <Check size={18} aria-hidden="true" />
          <div>
            <strong>{templateLabel(selected, language)}</strong>
            <p>
              {language === "en"
                ? selected.descriptionEn
                : selected.description}
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
