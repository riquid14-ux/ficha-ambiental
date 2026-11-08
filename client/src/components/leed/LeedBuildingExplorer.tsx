import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowUpRight,
  Box,
  ChevronRight,
  Cuboid,
  Eye,
  EyeOff,
  FileText,
  Focus,
  Layers3,
  LoaderCircle,
  Maximize2,
  MousePointer2,
  RotateCcw,
  Search,
  ShieldCheck,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useLanguage } from "@/contexts/LanguageContext";
import {
  LEED_MATERIAL_LIBRARY,
  type LeedBuildingArea,
  type LeedMaterialTemplate,
} from "@shared/leed-material-library";
import { BUILDING_PIECES } from "@shared/leed-building-model";
import { materialVisual } from "@shared/leed-material-visuals";
import { buildingExplorerText } from "./leed-building-nov8-text";
import {
  buildingMaterialCategoryId,
  buildingMaterialMetadata,
  buildingRecordsInScope,
  type BuildingMaterialRecord,
} from "./leed-building-nov8-data";
import type { SceneController, SceneOptions } from "./building-scene";
import "./leed-building-explorer.css";

export const BUILDING_AREAS = [
  {
    id: "estrutura",
    label: "Estrutura",
    detail: "Fundações, betão, aço e lajes",
    short: "ST",
    color: "#83978d",
  },
  {
    id: "fachada",
    label: "Fachada e envolvente",
    detail: "Painéis, vidro, portas, isolamento e estanquidade",
    short: "FA",
    color: "#b0ad9b",
  },
  {
    id: "cobertura",
    label: "Cobertura",
    detail: "Membrana, isolamento, PV e drenagem",
    short: "RO",
    color: "#60768c",
  },
  {
    id: "salas_servidores",
    label: "Salas de servidores",
    detail: "Data halls, racks, contenção e pavimento técnico",
    short: "DH",
    color: "#c68952",
  },
  {
    id: "eletrico",
    label: "Sistema elétrico",
    detail: "Subestação, UPS, baterias, busways e distribuição",
    short: "EL",
    color: "#52a489",
  },
  {
    id: "arrefecimento",
    label: "Arrefecimento",
    detail: "Dry coolers, chillers, CRAH, válvulas e tubagens",
    short: "CL",
    color: "#5e9ab4",
  },
  {
    id: "geradores",
    label: "Geradores",
    detail: "Grupos, depósitos, escape e tratamento de combustível",
    short: "GE",
    color: "#839665",
  },
  {
    id: "agua",
    label: "Água e drenagem",
    detail: "Águas pluviais, tratamento, rede e monitorização",
    short: "WA",
    color: "#61aab4",
  },
  {
    id: "conectividade",
    label: "Conectividade",
    detail: "Entradas, fibra, condutas, bandejas e rede",
    short: "CO",
    color: "#858ab1",
  },
  {
    id: "exterior",
    label: "Exterior e implantação",
    detail: "Pavimentos, paisagem, iluminação e mobilidade",
    short: "EX",
    color: "#8f9e7c",
  },
] as const;
type MaterialStats = Partial<
  Record<
    LeedBuildingArea,
    { total: number; pending: number; documented: number }
  >
>;
type Material = BuildingMaterialRecord;
type Credit = {
  id: number;
  certificationId?: number;
  title: string;
  itemCode?: string | null;
  requirements?: string | null;
  deliverables?: string | null;
  buildingAreasJson?: string | null;
  selectedForTarget?: number | boolean;
  creditType?: string;
};
type Props = {
  activeArea: string;
  onAreaChange: (area: string) => void;
  materialStats?: MaterialStats;
  onSeedMaterial: (template: LeedMaterialTemplate) => void;
  certificationId?: number;
  projectCode?: string;
  credits?: Credit[];
  materials?: Material[];
  onOpenCredit?: (credit: Credit) => void;
  onOpenMaterial?: (material: Material) => void;
};
const parseIds = (json: string | null | undefined): unknown[] => {
  try {
    const v = JSON.parse(json || "[]");
    return Array.isArray(v) ? v : [];
  } catch {
    return [];
  }
};

export function LeedBuildingExplorer({
  activeArea,
  onAreaChange,
  materialStats = {},
  onSeedMaterial,
  certificationId,
  projectCode = "",
  credits = [],
  materials = [],
  onOpenCredit,
  onOpenMaterial,
}: Props) {
  const { t, language } = useLanguage();
  const tx = (key: keyof typeof buildingExplorerText) =>
    buildingExplorerText[key][language];
  const container = useRef<HTMLElement>(null);
  const inspectorPanel = useRef<HTMLDivElement>(null);
  const [selectedId, setSelectedId] = useState(
    BUILDING_PIECES.find(p => p.area === activeArea)?.id ||
      BUILDING_PIECES[0].id
  );
  const [explosion, setExplosion] = useState(0);
  const [hiddenIds, setHiddenIds] = useState<string[]>([]);
  const [isolate, setIsolate] = useState(false);
  const [inspector, setInspector] = useState<
    "pieces" | "materials" | "credits"
  >("materials");
  const [query, setQuery] = useState("");
  const [controller, setController] = useState<SceneController | null>(null);
  const [mode, setMode] = useState<"webgl" | "canvas" | null>(null);
  const selected =
    BUILDING_PIECES.find(p => p.id === selectedId) || BUILDING_PIECES[0];
  const selectionRef = useRef(selected);
  selectionRef.current = selected;
  const area = BUILDING_AREAS.find(a => a.id === selected.area)!;
  const scopedMaterials = buildingRecordsInScope(materials, certificationId);
  const scopedCredits = buildingRecordsInScope(credits, certificationId);
  const registered = scopedMaterials.filter(
    m => m.buildingArea === selected.area
  );
  const stats =
    certificationId !== undefined
      ? { total: registered.length }
      : materialStats[selected.area] || {
          total: 0,
          pending: 0,
          documented: 0,
        };
  const name = (piece: typeof selected) =>
    language === "en" ? piece.labelEn : piece.label;
  const templates = LEED_MATERIAL_LIBRARY.filter(m =>
    selected.templateIds.includes(m.id)
  );
  const otherRecords = registered.filter(
    m => !selected.templateIds.includes(buildingMaterialCategoryId(m) || "")
  );
  const linkedIds = registered.flatMap(m => parseIds(m.creditIdsJson));
  const linkedCredits = scopedCredits.filter(
    c =>
      parseIds(c.buildingAreasJson).includes(selected.area) ||
      linkedIds.includes(c.id)
  );
  const options = useMemo<SceneOptions>(
    () => ({
      explosion,
      selectedId,
      hiddenIds,
      isolatedId: isolate ? selectedId : null,
    }),
    [explosion, selectedId, hiddenIds, isolate]
  );
  const pieceGroups = BUILDING_AREAS.map(a => ({
    ...a,
    pieces: BUILDING_PIECES.filter(
      p =>
        p.area === a.id &&
        (!query ||
          [name(p), t(a.label)].some(n =>
            n.toLowerCase().includes(query.toLowerCase())
          ))
    ),
  })).filter(a => a.pieces.length);

  useEffect(() => {
    if (inspectorPanel.current) inspectorPanel.current.scrollTop = 0;
  }, [selectedId, inspector, certificationId]);
  useEffect(() => {
    // Only external area changes synchronize selection. An echoed area after a
    // scene pick must not replace a specific piece with the area's first piece.
    if (selectionRef.current.area !== activeArea) {
      const p = BUILDING_PIECES.find(p => p.area === activeArea);
      if (p) {
        setSelectedId(p.id);
        setHiddenIds(ids => ids.filter(id => id !== p.id));
        setInspector("materials");
      }
    }
  }, [activeArea]);
  useEffect(() => {
    setHiddenIds([]);
    setIsolate(false);
    setQuery("");
    setInspector("materials");
  }, [certificationId]);
  const pick = useCallback(
    (id: string) => {
      const p = BUILDING_PIECES.find(p => p.id === id);
      if (!p) return;
      setSelectedId(id);
      setInspector("materials");
      setHiddenIds(ids => ids.filter(i => i !== id));
      if (p.area !== activeArea) onAreaChange(p.area);
    },
    [activeArea, onAreaChange]
  );
  const toggleVisible = (id: string) => {
    setIsolate(false);
    setHiddenIds(ids =>
      ids.includes(id) ? ids.filter(i => i !== id) : [...ids, id]
    );
  };
  const restore = () => {
    setHiddenIds([]);
    setIsolate(false);
    controller?.view("iso");
  };
  const count = isolate
    ? Number(!hiddenIds.includes(selectedId))
    : BUILDING_PIECES.length - hiddenIds.length;
  const recordLabel = (material: Material) => {
    if (!material.productName?.trim()) return tx("pendingCategory");
    return material.recordStatus === "installed" &&
      buildingMaterialMetadata(material).usedConfirmed === true
      ? tx("declaredUsed")
      : tx("pendingProduct");
  };
  const renderRecord = (material: Material) => (
    <button
      type="button"
      key={material.id}
      disabled={!onOpenMaterial}
      className="leed-explorer-record"
      onClick={() => onOpenMaterial?.(material)}
      aria-label={`${tx("openRecord")}: ${material.productName || material.elementName}`}
    >
      <span>
        <span className="block font-medium">
          {material.productName || material.elementName}
        </span>
        <span className="mt-1 block text-[10px] leading-4 text-muted-foreground">
          {recordLabel(material)}
        </span>
      </span>
      <ChevronRight className="h-3.5 w-3.5 shrink-0" />
    </button>
  );

  return (
    <section
      ref={container}
      className="leed-explorer rounded-2xl border border-border bg-card text-card-foreground"
      data-testid="leed-building-explorer"
    >
      <header className="flex flex-wrap items-center justify-between gap-4 border-b border-border px-5 py-4">
        <div className="flex items-center gap-3">
          <span className="rounded-xl bg-primary/10 p-2.5 text-primary">
            <Cuboid className="h-5 w-5" />
          </span>
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-[.18em] text-primary">
              LEED · {projectCode}
            </p>
            <h2 className="mt-1 text-lg font-semibold tracking-tight">
              {t("Edifício e materiais")}
            </h2>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <span className="rounded-full border border-border px-3 py-1.5 text-xs text-muted-foreground">
            {BUILDING_PIECES.length} {t("peças independentes")}
          </span>
          <Button
            variant="ghost"
            size="icon"
            title={t("Ecrã inteiro")}
            aria-label={t("Ecrã inteiro")}
            onClick={() => {
              if (document.fullscreenElement) document.exitFullscreen?.();
              else container.current?.requestFullscreen?.().catch(() => {});
            }}
          >
            <Maximize2 className="h-4 w-4" />
          </Button>
        </div>
      </header>
      <div className="leed-explorer-workspace">
        <div className="min-w-0 bg-[#edf3f4] text-slate-800">
          <div className="relative">
            <div className="absolute left-4 right-4 top-4 z-10 flex flex-wrap items-start justify-between gap-2">
              <div className="rounded-xl border border-white/80 bg-white/90 p-1 shadow-sm backdrop-blur-sm flex gap-1">
                {(
                  [
                    ["iso", "Isométrica"],
                    ["front", "Frontal"],
                    ["top", "Planta"],
                  ] as const
                ).map(([view, label]) => (
                  <button
                    key={view}
                    type="button"
                    className="rounded-lg px-2.5 py-2 text-[11px] font-semibold text-slate-600 transition-colors hover:bg-emerald-50 hover:text-emerald-800"
                    onClick={() => controller?.view(view)}
                  >
                    {t(label)}
                  </button>
                ))}
              </div>
              <div className="rounded-lg border border-white/80 bg-white/85 px-2.5 py-2 text-[10px] font-semibold tracking-wide text-slate-500">
                {t("MODELO DE REFERÊNCIA")}
              </div>
            </div>
            <SceneCanvas
              options={options}
              onPick={pick}
              onReady={setController}
              onMode={setMode}
            />
            <div className="pointer-events-none absolute bottom-4 left-4 right-4 z-10 flex items-end justify-between gap-2">
              <div className="rounded-xl border border-white/80 bg-white/90 px-3 py-2.5 shadow-sm backdrop-blur-sm">
                <div className="flex items-center gap-2 text-[11px] font-semibold">
                  <MousePointer2 className="h-3.5 w-3.5 text-emerald-700" />
                  {t("Clique numa peça para a analisar")}
                </div>
                <p className="mt-1 text-[10px] text-slate-500">
                  {t("Arrastar: rodar · Roda: zoom · Dois dedos: aproximar")}
                </p>
                <p className="mt-1 text-[10px] text-slate-500">
                  {tx("navigation")}
                </p>
              </div>
              <div className="pointer-events-auto flex flex-col gap-1 rounded-xl border border-white/80 bg-white/90 p-1 shadow-sm">
                <button
                  className="rounded-lg p-2 hover:bg-slate-100"
                  aria-label={t("Aproximar")}
                  onClick={() => controller?.zoom(0.85)}
                >
                  <ZoomIn className="h-4 w-4" />
                </button>
                <button
                  className="rounded-lg p-2 hover:bg-slate-100"
                  aria-label={t("Afastar")}
                  onClick={() => controller?.zoom(1.15)}
                >
                  <ZoomOut className="h-4 w-4" />
                </button>
                <button
                  className="rounded-lg p-2 hover:bg-slate-100"
                  aria-label={t("Repor vista")}
                  onClick={() => controller?.view("iso")}
                >
                  <RotateCcw className="h-4 w-4" />
                </button>
              </div>
            </div>
          </div>
          <div className="border-t border-slate-200 bg-white/90 px-4 py-4 sm:px-5">
            <label className="leed-explorer-piece-select">
              <span>{tx("selectPiece")}</span>
              <select
                value={selectedId}
                onChange={event => pick(event.target.value)}
              >
                {BUILDING_AREAS.map(group => (
                  <optgroup key={group.id} label={t(group.label)}>
                    {BUILDING_PIECES.filter(
                      piece => piece.area === group.id
                    ).map(piece => (
                      <option key={piece.id} value={piece.id}>
                        {name(piece)}
                      </option>
                    ))}
                  </optgroup>
                ))}
              </select>
            </label>
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs">
                <Layers3 className="h-4 w-4 text-emerald-700" />
                <span className="font-semibold">
                  {t("Separação por peças")}
                </span>
                <span className="font-mono text-slate-400">{explosion}%</span>
              </div>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  className="rounded-lg border border-slate-200 px-3 py-1.5 text-[11px] font-semibold hover:bg-slate-50"
                  onClick={() => setExplosion(0)}
                >
                  {t("Montar")}
                </button>
                <button
                  type="button"
                  className="rounded-lg bg-[#073b3b] px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-[#095151]"
                  onClick={() => setExplosion(100)}
                >
                  {t("Desmontar")}
                </button>
              </div>
            </div>
            <input
              aria-label={t("Nível de desmonte do edifício")}
              type="range"
              min="0"
              max="100"
              value={explosion}
              onChange={e => setExplosion(Number(e.target.value))}
              className="leed-explorer-slider w-full"
            />
            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-[10px] text-slate-500">
              <span>
                {count}/{BUILDING_PIECES.length} {t("peças visíveis")} ·{" "}
                {mode === "canvas"
                  ? t("Renderização compatível")
                  : t("Renderização 3D local")}
              </span>
              <button
                type="button"
                className="font-semibold text-emerald-800 hover:underline"
                onClick={restore}
              >
                {t("Mostrar todas e repor vista")}
              </button>
            </div>
          </div>
        </div>
        <aside className="leed-explorer-inspector border-border bg-card text-card-foreground">
          <div
            className="leed-explorer-selection border-b border-border p-4"
            role="status"
            aria-live="polite"
            aria-atomic="true"
          >
            <p className="text-[10px] font-semibold uppercase tracking-[.14em] text-muted-foreground">
              {t("Peça selecionada")}
            </p>
            <div className="mt-2 flex items-start justify-between gap-3">
              <div className="flex min-w-0 items-start gap-2.5">
                <span
                  className="mt-1 h-3 w-3 shrink-0 rounded-sm"
                  style={{ background: selected.color }}
                />
                <div>
                  <h3 className="text-sm font-semibold leading-5">
                    {name(selected)}
                  </h3>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {t(area.label)}
                  </p>
                </div>
              </div>
              <button
                type="button"
                aria-pressed={isolate}
                aria-label={t("Isolar peça selecionada")}
                title={t("Isolar peça selecionada")}
                className={`rounded-lg border p-2 ${isolate ? "border-primary bg-primary/10 text-primary" : "border-border text-muted-foreground hover:text-foreground"}`}
                onClick={() => {
                  setHiddenIds(ids => ids.filter(id => id !== selectedId));
                  setIsolate(i => !i);
                }}
              >
                <Focus className="h-4 w-4" />
              </button>
            </div>
            {hiddenIds.includes(selectedId) && (
              <div className="mt-3 rounded-lg border border-border bg-muted/40 p-2 text-[11px]">
                <p>{tx("hidden")}</p>
                <button
                  type="button"
                  className="mt-1 font-semibold text-primary hover:underline"
                  onClick={() =>
                    setHiddenIds(ids => ids.filter(id => id !== selectedId))
                  }
                >
                  {tx("showSelected")}
                </button>
              </div>
            )}
            <div className="mt-3 grid grid-cols-3 gap-2">
              <MiniMetric
                value={templates.length}
                label={t("Materiais da peça")}
              />
              <MiniMetric value={stats.total} label={t("Dossiês do sistema")} />
              <MiniMetric
                value={linkedCredits.length}
                label={t("Créditos ligados")}
              />
            </div>
          </div>
          <div
            className="grid grid-cols-3 gap-1 border-b border-border px-3 py-2"
            role="tablist"
            aria-label={t("Análise da peça")}
          >
            {(
              [
                ["pieces", "Peças"],
                ["materials", "Materiais"],
                ["credits", "Requisitos LEED"],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                role="tab"
                id={`leed-inspector-tab-${id}`}
                aria-selected={inspector === id}
                aria-controls={`leed-inspector-${id}`}
                className={`rounded-lg px-1 py-2 text-[11px] font-semibold transition-colors ${inspector === id ? "bg-primary/10 text-primary" : "text-muted-foreground hover:bg-muted"}`}
                onClick={() => setInspector(id)}
              >
                {t(label)}
              </button>
            ))}
          </div>
          <div
            ref={inspectorPanel}
            className="leed-explorer-inspector-body"
            role="tabpanel"
            tabIndex={0}
            aria-labelledby={`leed-inspector-tab-${inspector}`}
            id={`leed-inspector-${inspector}`}
          >
            {inspector === "pieces" && (
              <>
                <div className="relative mb-3">
                  <Search className="absolute left-3 top-3 h-3.5 w-3.5 text-muted-foreground" />
                  <Input
                    value={query}
                    onChange={e => setQuery(e.target.value)}
                    className="h-9 pl-8 text-xs"
                    aria-label={t("Pesquisar peça ou sistema")}
                    placeholder={t("Pesquisar peça ou sistema")}
                  />
                </div>
                <div className="space-y-4">
                  {pieceGroups.map(a => (
                    <div key={a.id}>
                      <h4 className="mb-1.5 px-2 text-[9px] font-semibold uppercase tracking-[.12em] text-muted-foreground">
                        {t(a.label)}
                      </h4>
                      {a.pieces.map(piece => (
                        <div
                          key={piece.id}
                          className={`mb-1 flex items-center gap-1 rounded-lg border ${piece.id === selectedId ? "border-primary/30 bg-primary/8" : "border-transparent hover:bg-muted/50"}`}
                        >
                          <button
                            type="button"
                            className="flex min-w-0 flex-1 items-center gap-2 px-2.5 py-2.5 text-left text-xs"
                            aria-pressed={piece.id === selectedId}
                            data-piece-id={piece.id}
                            onClick={() => pick(piece.id)}
                          >
                            <span
                              className="h-2 w-2 shrink-0 rounded-sm"
                              style={{
                                background: piece.color,
                                opacity: hiddenIds.includes(piece.id)
                                  ? 0.35
                                  : 1,
                              }}
                            />
                            <span
                              className={`truncate ${hiddenIds.includes(piece.id) ? "text-muted-foreground line-through" : piece.id === selectedId ? "font-semibold text-primary" : "text-foreground"}`}
                            >
                              {name(piece)}
                            </span>
                          </button>
                          <button
                            type="button"
                            onClick={() => toggleVisible(piece.id)}
                            aria-label={`${hiddenIds.includes(piece.id) ? t("Mostrar peça") : t("Ocultar peça")}: ${name(piece)}`}
                            className="mr-1 rounded-md p-2 text-muted-foreground hover:bg-muted hover:text-foreground"
                          >
                            {hiddenIds.includes(piece.id) ? (
                              <EyeOff className="h-3.5 w-3.5" />
                            ) : (
                              <Eye className="h-3.5 w-3.5" />
                            )}
                          </button>
                        </div>
                      ))}
                    </div>
                  ))}
                </div>
                {!pieceGroups.length && (
                  <p className="py-5 text-center text-xs text-muted-foreground">
                    {t("Nenhuma peça encontrada")}
                  </p>
                )}
              </>
            )}
            {inspector === "materials" && (
              <div className="space-y-4">
                <p className="text-xs leading-5 text-muted-foreground">
                  {tx("intro")}
                </p>
                {templates.map(template => {
                  const categoryRecords = registered.filter(
                    m => buildingMaterialCategoryId(m) === template.id
                  );
                  const visual = materialVisual(template.id);
                  const templateText = (
                    field:
                      | "elementName"
                      | "description"
                      | "evidence"
                      | "leedFocus"
                  ) =>
                    language === "en"
                      ? template[`${field}En`] || t(template[field])
                      : template[field];
                  return (
                    <article
                      key={template.id}
                      data-category-id={template.id}
                      className="leed-explorer-material rounded-xl border border-border p-3"
                    >
                      {visual && (
                        <MaterialThumbnail
                          src={visual.src}
                          label={visual.label[language]}
                          caption={tx("illustration")}
                        />
                      )}
                      <p className="mb-1 text-[9px] font-semibold uppercase tracking-[.1em] text-muted-foreground">
                        {tx("reference")}
                      </p>
                      <h4 className="text-xs font-semibold">
                        {templateText("elementName")}
                      </h4>
                      <p className="mt-1 text-[11px] leading-5 text-muted-foreground">
                        {templateText("description")}
                      </p>
                      <button
                        type="button"
                        className="leed-explorer-verify"
                        onClick={() => onSeedMaterial(template)}
                      >
                        {tx("verify")}
                        <ArrowUpRight className="h-3.5 w-3.5" />
                      </button>
                      <details className="mt-3 rounded-lg bg-muted/40 p-2 text-[10px] leading-4 text-muted-foreground">
                        <summary className="cursor-pointer font-medium">
                          <FileText className="mr-1 inline h-3 w-3 text-primary" />
                          {tx("referenceLibrary")}
                        </summary>
                        <p className="mt-2">{templateText("evidence")}</p>
                        <p className="mt-2 font-medium text-primary">
                          {templateText("leedFocus")}
                        </p>
                      </details>
                      {categoryRecords.length > 0 && (
                        <details className="leed-explorer-category-records mt-3 border-t border-border pt-2">
                          <summary className="cursor-pointer text-[10px] font-semibold">
                            {tx("categoryRecords")} · {categoryRecords.length}
                          </summary>
                          <p className="my-2 text-[10px] leading-4 text-muted-foreground">
                            {tx("categoryNote")}
                          </p>
                          {categoryRecords.map(renderRecord)}
                        </details>
                      )}
                    </article>
                  );
                })}
                {!templates.length && (
                  <p className="rounded-xl border border-dashed border-border p-3 text-xs leading-5 text-muted-foreground">
                    {tx("noTemplates")}
                  </p>
                )}
                {otherRecords.length > 0 && (
                  <details className="rounded-xl border border-border p-3">
                    <summary className="cursor-pointer text-[10px] font-semibold">
                      {tx("otherRecords")} · {otherRecords.length}
                    </summary>
                    <div className="mt-2">{otherRecords.map(renderRecord)}</div>
                  </details>
                )}
              </div>
            )}
            {inspector === "credits" && (
              <div className="space-y-3">
                <p className="text-xs leading-5 text-muted-foreground">
                  {t(
                    "Requisitos do scorecard mapeados ao sistema ou aos seus materiais. Não são atribuídos pontos automaticamente."
                  )}
                </p>
                {linkedCredits.length ? (
                  linkedCredits.map(c => (
                    <button
                      key={c.id}
                      type="button"
                      className="block w-full rounded-xl border border-border p-3 text-left hover:border-primary/40 hover:bg-primary/5"
                      onClick={() => onOpenCredit?.(c)}
                    >
                      <p className="font-mono text-[10px] text-primary">
                        {c.itemCode || c.creditType}
                      </p>
                      <h4 className="mt-1 text-xs font-semibold leading-5">
                        {c.title}
                      </h4>
                      <p className="mt-1 line-clamp-3 text-[11px] leading-5 text-muted-foreground">
                        {c.requirements ||
                          c.deliverables ||
                          t("Sem requisito descritivo no ficheiro de origem.")}
                      </p>
                      <span className="mt-2 inline-flex items-center gap-1 text-[10px] font-semibold text-primary">
                        {t("Abrir requisito")}
                        <ArrowUpRight className="h-3 w-3" />
                      </span>
                    </button>
                  ))
                ) : (
                  <div className="rounded-xl border border-dashed border-border p-4">
                    <ShieldCheck className="mb-2 h-5 w-5 text-primary" />
                    <p className="text-xs font-semibold">
                      {t("Este sistema ainda não tem créditos mapeados")}
                    </p>
                    <p className="mt-1 text-[11px] leading-5 text-muted-foreground">
                      {t(
                        "No scorecard, use Mapear sistemas para associar os requisitos aplicáveis. O mapeamento deve ser validado pela equipa LEED."
                      )}
                    </p>
                  </div>
                )}
              </div>
            )}
          </div>
          <div className="border-t border-border bg-muted/15 px-4 py-3 text-[10px] leading-5 text-muted-foreground">
            <ShieldCheck className="mr-1 inline h-3 w-3 text-primary" />
            {t(
              "Modelo esquemático, não BIM. Biblioteca de referência — não confirma materiais instalados nem conformidade LEED."
            )}
          </div>
        </aside>
      </div>
    </section>
  );
}

function MaterialThumbnail({
  src,
  label,
  caption,
}: {
  src: string;
  label: string;
  caption: string;
}) {
  const [failed, setFailed] = useState(false);
  if (failed) return null;
  return (
    <figure className="leed-explorer-material-visual">
      <img
        src={src}
        alt={label}
        loading="lazy"
        decoding="async"
        onError={() => setFailed(true)}
      />
      <figcaption>{caption}</figcaption>
    </figure>
  );
}

function MiniMetric({ value, label }: { value: number; label: string }) {
  return (
    <div className="rounded-lg bg-muted/40 p-2">
      <p className="text-lg font-semibold tabular-nums">{value}</p>
      <p className="mt-0.5 text-[9px] leading-3 text-muted-foreground">
        {label}
      </p>
    </div>
  );
}

function SceneCanvas({
  options,
  onPick,
  onReady,
  onMode,
}: {
  options: SceneOptions;
  onPick: (id: string) => void;
  onReady: (controller: SceneController | null) => void;
  onMode: (mode: "webgl" | "canvas") => void;
}) {
  const { t, language } = useLanguage();
  const host = useRef<HTMLDivElement>(null),
    controller = useRef<SceneController | null>(null),
    latest = useRef(options),
    pickRef = useRef(onPick),
    readyRef = useRef(onReady),
    modeRef = useRef(onMode);
  latest.current = options;
  pickRef.current = onPick;
  readyRef.current = onReady;
  modeRef.current = onMode;
  const [loading, setLoading] = useState(true),
    [failed, setFailed] = useState(false),
    [retry, setRetry] = useState(0);
  const label = `${t(
    "Edifício 3D interativo. Use as setas para rodar e mais ou menos para zoom."
  )} ${buildingExplorerText.navigation[language]}`;
  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setFailed(false);
    import("./building-scene")
      .then(({ createBuildingScene }) => {
        if (cancelled || !host.current) return;
        controller.current = createBuildingScene(
          host.current,
          latest.current,
          id => pickRef.current(id),
          snapshot => modeRef.current(snapshot.renderer),
          label
        );
        readyRef.current(controller.current);
        setLoading(false);
      })
      .catch(() => {
        if (!cancelled) {
          setFailed(true);
          setLoading(false);
        }
      });
    return () => {
      cancelled = true;
      controller.current?.dispose();
      controller.current = null;
      readyRef.current(null);
    };
  }, [retry]);
  useEffect(() => controller.current?.update(options), [options]);
  useEffect(() => {
    host.current?.querySelector("canvas")?.setAttribute("aria-label", label);
  }, [label]);
  return (
    <div className="leed-explorer-scene">
      <div ref={host} className="h-full w-full" />
      {loading && (
        <div className="absolute inset-0 flex items-center justify-center gap-2 text-sm text-slate-500">
          <LoaderCircle className="h-5 w-5 animate-spin" />
          {t("A preparar o edifício 3D")}
        </div>
      )}
      {failed && (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 px-10 text-center text-slate-600">
          <Box className="h-8 w-8" />
          <p className="text-sm">
            {t(
              "Não foi possível iniciar o visualizador. Os materiais continuam disponíveis no painel."
            )}
          </p>
          <Button variant="outline" onClick={() => setRetry(n => n + 1)}>
            {t("Tentar novamente")}
          </Button>
        </div>
      )}
    </div>
  );
}
