import React, { useEffect, useRef, useState } from "react";
import { ArrowRight, FileSearch, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  LEED_MATERIAL_LIBRARY,
  materialTemplatesForArea,
  type LeedBuildingArea,
  type LeedMaterialTemplate,
} from "@shared/leed-material-library";
import { readLeedMaterialMetadata } from "@shared/leed-material-record";
import { materialVisual } from "@shared/leed-material-visuals";
import {
  workbenchAreas,
  templateLabel,
  type WorkbenchLanguage,
} from "./leed-material-workbench-text";
import { LeedElementRequirements } from "./LeedElementRequirements";
import { LeedMaterialQuickUpload } from "./LeedMaterialQuickUpload";
import "./leed-material-journey.css";

export function LeedMaterialJourney({
  certificationId,
  version,
  language,
  credits,
  materials,
  activeArea,
  categoryRequest,
  onAreaChange,
  onCreate,
  onOpen,
}: {
  certificationId: number;
  version: string;
  language: WorkbenchLanguage;
  credits: any[];
  materials: any[];
  activeArea: string;
  categoryRequest?: { id: string; sequence: number } | null;
  onAreaChange: (area: string) => void;
  onCreate: (template: LeedMaterialTemplate) => void;
  onOpen: (id: number) => void;
}) {
  const tx = (pt: string, en: string) => (language === "en" ? en : pt);
  const [area, setArea] = useState(activeArea !== "all" ? activeArea : "");
  const [elementId, setElementId] = useState("");
  const consumed = useRef<number | null>(null);
  useEffect(() => {
    if (activeArea !== "all" && activeArea !== area) {
      setArea(activeArea);
      setElementId("");
    }
  }, [activeArea]);
  useEffect(() => {
    if (!categoryRequest || consumed.current === categoryRequest.sequence)
      return;
    consumed.current = categoryRequest.sequence;
    const template = LEED_MATERIAL_LIBRARY.find(
      t => t.id === categoryRequest.id
    );
    setArea(template?.area ?? "");
    setElementId(template?.id ?? "");
  }, [categoryRequest]);
  const elements = area
    ? materialTemplatesForArea(area as LeedBuildingArea)
    : [];
  const selected = elements.find(t => t.id === elementId);
  const visual = selected ? materialVisual(selected.id) : null;
  const products = selected
    ? materials.filter(
        m =>
          m.certificationId === certificationId &&
          m.buildingArea === selected.area &&
          readLeedMaterialMetadata(m.metadataJson)?.procurementCategoryId ===
            selected.id
      )
    : [];
  return (
    <section
      className="leed-journey"
      aria-label={tx(
        "Da maquete à ficha técnica",
        "From model to technical sheet"
      )}
    >
      <ol className="leed-journey-steps">
        {[
          ["Área e elemento", "Area and component"],
          ["Produto real", "Actual product"],
          ["Ficha e comparação", "Document and comparison"],
          ["Revisão humana", "Human review"],
        ].map(([pt, en], i) => (
          <li
            key={i}
            aria-current={i === (selected ? 1 : 0) ? "step" : undefined}
          >
            <span>{i + 1}</span>
            {tx(pt, en)}
          </li>
        ))}
      </ol>
      <div className="leed-journey-pickers">
        <label className="lmw-field">
          <span>{tx("1 · Área do edifício", "1 · Building area")}</span>
          <select
            value={area}
            onChange={e => {
              const next = e.target.value;
              setArea(next);
              setElementId("");
              if (next) onAreaChange(next);
            }}
          >
            <option value="">
              {tx(
                "Selecione na maquete ou nesta lista",
                "Select in the model or this list"
              )}
            </option>
            {Object.entries(workbenchAreas).map(([id, label]) => (
              <option key={id} value={id}>
                {label[language]}
              </option>
            ))}
          </select>
        </label>
        <label className="lmw-field">
          <span>
            {tx("2 · Elemento a verificar", "2 · Component to check")}
          </span>
          <select
            value={elementId}
            disabled={!area}
            onChange={e => setElementId(e.target.value)}
          >
            <option value="">
              {tx(
                "Escolha um elemento desta área",
                "Choose a component in this area"
              )}
            </option>
            {elements.map(t => (
              <option key={t.id} value={t.id}>
                {templateLabel(t, language)}
              </option>
            ))}
          </select>
        </label>
      </div>
      {!selected ? (
        <p className="lmw-muted">
          {tx(
            "Clique numa peça da maquete e escolha o elemento. O produto, a ficha e a decisão ficam no mesmo dossiê.",
            "Click a model component and choose the element. Product, document and decision stay in the same dossier."
          )}
        </p>
      ) : (
        <>
          <div className="leed-journey-element">
            {visual && (
              <img
                src={visual.src}
                alt={visual.label[language]}
                loading="lazy"
                onError={e => {
                  e.currentTarget.style.display = "none";
                }}
              />
            )}
            <div>
              <p className="lmw-eyebrow">
                {workbenchAreas[selected.area]?.[language]}
              </p>
              <h3>{templateLabel(selected, language)}</h3>
              <p className="lmw-muted">
                {tx(
                  "Categoria de referência — não é um produto instalado nem prova LEED.",
                  "Reference category — not an installed product or LEED evidence."
                )}
              </p>
            </div>
          </div>
          <div className="leed-journey-review-panel">
            <LeedElementRequirements
              key={`${certificationId}:${selected.id}`}
              certificationId={certificationId}
              version={version}
              area={selected.area}
              elementId={selected.id}
              language={language}
              credits={credits}
            />
            <LeedMaterialQuickUpload
              key={`upload:${certificationId}:${selected.id}`}
              template={selected}
              certificationId={certificationId}
              language={language}
              onOpen={onOpen}
            />
          </div>
          <section className="leed-journey-product">
            <div>
              <h3>{tx("3 · Qual é o produto?", "3 · Which product?")}</h3>
              <p className="lmw-muted">
                {tx(
                  "Pode começar apenas pela ficha acima ou registar manualmente um produto/conjunto. Uma fachada pode ter várias camadas e espessuras; registe-as no dossiê.",
                  "Start with just the datasheet above or manually register a product/assembly. A façade may contain several layers and thicknesses; record them in the dossier."
                )}
              </p>
            </div>
            <Button onClick={() => onCreate(selected)}>
              <Plus size={16} />
              {tx(
                "Criar produto e anexar ficha",
                "Create product and attach document"
              )}
              <ArrowRight size={16} />
            </Button>
            {products.map(product => (
              <button
                type="button"
                className="leed-journey-existing"
                key={product.id}
                onClick={() => onOpen(product.id)}
              >
                <FileSearch size={18} />
                <span>
                  <strong>
                    {product.productName ||
                      tx("Identidade pendente", "Identity pending")}
                  </strong>
                  <small>
                    {product.manufacturer ||
                      tx(
                        "Fabricante por confirmar",
                        "Manufacturer to confirm"
                      )}{" "}
                    · #{product.id}
                  </small>
                </span>
                <ArrowRight size={16} />
              </button>
            ))}
          </section>
        </>
      )}
    </section>
  );
}
