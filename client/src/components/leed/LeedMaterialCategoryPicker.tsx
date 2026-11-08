import React, { useEffect, useMemo, useState } from "react";
import { ArrowRight, Box, Search } from "lucide-react";
import "./leed-material-simple.css";
import { Input } from "@/components/ui/input";
import { LEED_MATERIAL_LIBRARY } from "@shared/leed-material-library";
import { materialVisual } from "@shared/leed-material-visuals";
import { templateLabel } from "./leed-material-workbench-text";
import { procurementText } from "./leed-material-procurement-text";
const families = [
  { id: "structure", areas: ["estrutura"], pt: "Estrutura", en: "Structure" },
  {
    id: "envelope",
    areas: ["fachada", "cobertura"],
    pt: "Fachada e cobertura",
    en: "Facade and roof",
  },
  {
    id: "interior",
    areas: ["salas_servidores"],
    pt: "Interiores e acabamentos",
    en: "Interiors and finishes",
  },
  {
    id: "electrical",
    areas: ["eletrico", "conectividade"],
    pt: "Elétrico e automação",
    en: "Electrical and automation",
  },
  {
    id: "mechanical",
    areas: ["arrefecimento", "geradores"],
    pt: "Arrefecimento e reserva",
    en: "Cooling and backup",
  },
  {
    id: "water",
    areas: ["agua"],
    pt: "Água e sanitários",
    en: "Water and sanitary fixtures",
  },
  {
    id: "site",
    areas: ["exterior"],
    pt: "Exterior e mobilidade",
    en: "Site and mobility",
  },
];
const copy = {
  pt: {
    search: "Pesquisar material — betão, LED, torneira…",
    family: "Escolha uma família",
    change: "Trocar material",
    none: "Não encontrámos esse material. Experimente outro nome.",
    chooseFamily: "Escolha primeiro uma família",
    next: "Ver mais resultados",
    previous: "Resultados anteriores",
    help: "Pesquise pelo nome ou escolha uma família. Só aparece o material que vai verificar.",
  },
  en: {
    search: "Search materials — concrete, LED, faucet…",
    family: "Choose a family",
    change: "Change material",
    none: "No matching material. Try another name.",
    chooseFamily: "Choose a family first",
    next: "More results",
    previous: "Previous results",
    help: "Search by name or choose a family. Only the material you are checking will be shown.",
  },
};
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
  const [familyId, setFamilyId] = useState("");
  const [page, setPage] = useState(0);
  const selected = LEED_MATERIAL_LIBRARY.find(item => item.id === value);
  useEffect(() => {
    if (!selected) return;
    setFamilyId(families.find(f => f.areas.includes(selected.area))?.id || "");
    setSearch("");
    setPage(0);
  }, [selected?.id]);
  const family = families.find(f => f.id === familyId);
  const rows = useMemo(
    () =>
      LEED_MATERIAL_LIBRARY.filter(item => {
        const aliases =
          item.id === "interior-lighting"
            ? "LED luz interior"
            : item.id === "lighting"
              ? "LED luz exterior"
              : item.id === "evse"
                ? "carregador charger"
                : "";
        return search.trim()
          ? normalize(
              `${templateLabel(item, language)} ${item.materialFamily} ${item.materialFamilyEn} ${item.id} ${aliases}`
            ).includes(normalize(search.trim()))
          : !!family?.areas.includes(item.area);
      }),
    [familyId, search, language]
  );
  if (selected) {
    const visual = materialVisual(selected.id);
    return (
      <div className="lmw-chosen-material" role="status">
        {visual ? (
          <img src={visual.src} alt={visual.label[language]} decoding="async" />
        ) : (
          <Box size={32} aria-hidden="true" />
        )}
        <div>
          <small>{family?.[language]}</small>
          <strong>{templateLabel(selected, language)}</strong>
        </div>
        <button
          type="button"
          disabled={disabled}
          onClick={() => {
            onChange("");
            setSearch("");
            setPage(0);
          }}
        >
          {t.change}
        </button>
      </div>
    );
  }
  return (
    <div className="lmw-simple-picker">
      <label className="lmw-simple-search">
        <Search size={20} aria-hidden="true" />
        <Input
          type="search"
          value={search}
          disabled={disabled}
          aria-label={t.search}
          placeholder={t.search}
          onChange={e => {
            setSearch(e.target.value);
            setPage(0);
          }}
        />
      </label>
      {!search.trim() ? (
        <>
          <p className="lmw-muted">{t.help}</p>
          <div
            className="lmw-family-buttons"
            role="group"
            aria-label={t.family}
          >
            {families.map(f => (
              <button
                type="button"
                disabled={disabled}
                aria-pressed={f.id === familyId}
                key={f.id}
                onClick={() => {
                  setFamilyId(f.id);
                  setPage(0);
                }}
              >
                {f[language]}
              </button>
            ))}
          </div>
          <label className="lmw-field">
            <span>{procurementText.category[language]}</span>
            <select
              value=""
              disabled={disabled || !family}
              onChange={e => onChange(e.target.value)}
            >
              <option value="">
                {family ? procurementText.choose[language] : t.chooseFamily}
              </option>
              {rows.map(item => (
                <option key={item.id} value={item.id}>
                  {templateLabel(item, language)}
                </option>
              ))}
            </select>
          </label>
        </>
      ) : (
        <>
          <div className="lmw-search-results">
            {rows.slice(page * 6, page * 6 + 6).map(item => (
              <button
                type="button"
                disabled={disabled}
                key={item.id}
                onClick={() => onChange(item.id)}
              >
                <strong>{templateLabel(item, language)}</strong>
                <ArrowRight size={18} aria-hidden="true" />
              </button>
            ))}
          </div>
          {!rows.length && <p role="status">{t.none}</p>}
          {rows.length > 6 && (
            <div className="lmw-result-paging">
              <button
                type="button"
                disabled={disabled || page === 0}
                onClick={() => setPage(v => v - 1)}
              >
                {t.previous}
              </button>
              <span>
                {page + 1} / {Math.ceil(rows.length / 6)}
              </span>
              <button
                type="button"
                disabled={disabled || (page + 1) * 6 >= rows.length}
                onClick={() => setPage(v => v + 1)}
              >
                {t.next}
              </button>
            </div>
          )}
        </>
      )}
    </div>
  );
}
