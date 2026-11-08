import { LeedMaterialAssemblySummary } from "./LeedMaterialAssemblySummary";
import { useEffect, useMemo, useRef, useState } from "react";
import { BookOpen, Boxes, Download, FileSearch, Plus } from "lucide-react";
import { useLanguage } from "@/contexts/LanguageContext";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  LEED_MATERIAL_LIBRARY,
  type LeedMaterialTemplate,
} from "@shared/leed-material-library";
import {
  getMaterialGuides,
  LEED_MATERIAL_GUIDES,
  type MaterialGuide,
} from "@shared/leed-material-guides";
import { readLeedMaterialMetadata } from "@shared/leed-material-record";
import { LeedMaterialRecordForm } from "./LeedMaterialRecordForm";
import {
  LeedMaterialEvidence,
  downloadMaterialCsv,
} from "./LeedMaterialEvidence";
import { LeedMaterialSubmission } from "./LeedMaterialSubmission";
import { submissionText } from "./leed-material-submission-text";
import { trpc } from "@/lib/trpc";
import {
  filterMaterialInventory,
  materialCreditIds,
  safeHttps,
  templateLabel,
  workbenchAreas,
  workbenchText as text,
  type WorkbenchLanguage,
} from "./leed-material-workbench-text";
import { asBuiltText } from "./leed-as-built-text";
import { materialReviewSummary } from "./leed-as-built-view";
import "./leed-material-workbench.css";
import "./leed-material-submission.css";
import { LeedMaterialJourney } from "./LeedMaterialJourney";
import {
  procurementDocumentLabel,
  procurementText,
} from "./leed-material-procurement-text";
import { resolveLeedProcurement } from "@shared/leed-material-procurement";
import { procurementReviewScope } from "./leed-material-analysis-view";

export type LeedMaterialWorkbenchProps = {
  certificationId: number;
  leedSystem: string;
  certification?: any;
  credits: any[];
  materials: any[];
  documentsByMaterial: Record<number, any[]>;
  activeArea: string;
  onAreaChange: (area: string) => void;
  seedTemplate?: LeedMaterialTemplate | null;
  onSeedConsumed?: () => void;
  focusMaterialId?: number | null;
  onFocusConsumed?: () => void;
};
const recordStatuses = ["installed", "proposed", "to_verify"] as const;
type TextKey = keyof typeof text;
function statusLabel(status: string, language: WorkbenchLanguage): string {
  return status in text
    ? text[status as TextKey][language]
    : text.not_assessed[language];
}
function GuideCard({
  guide,
  language,
}: {
  guide: MaterialGuide;
  language: WorkbenchLanguage;
}) {
  const t = (key: TextKey) => text[key][language];
  return (
    <article className="lmw-guide-card">
      <div className="lmw-guide-heading">
        <BookOpen aria-hidden="true" size={20} />
        <div>
          <h3>{guide.title[language]}</h3>
          <p className="lmw-muted">{guide.scope[language]}</p>
        </div>
      </div>
      <p>
        <strong>{t("why")}: </strong>
        {guide.why[language]}
      </p>
      <ol className="lmw-checks">
        {guide.checks.map(check => (
          <li key={check.id}>
            <details>
              <summary>
                <strong>{check.title[language]}</strong>
              </summary>
              <p>{check.detail[language]}</p>
              <p className="lmw-muted">
                {t("documents")}:{" "}
                {check.documents
                  .map(label => procurementDocumentLabel(label, language))
                  .join(" · ")}
              </p>
            </details>
          </li>
        ))}
      </ol>
      <details>
        <summary>{t("pitfalls")}</summary>
        <ul>
          {guide.pitfalls.map((pitfall, index) => (
            <li key={index}>{pitfall[language]}</li>
          ))}
        </ul>
      </details>
      <p className="lmw-muted">
        <strong>{t("typicalCredits")}: </strong>
        {guide.typicalCredits.join(" · ")}
      </p>
      <details>
        <summary>{t("carbon")}</summary>
        <p className="lmw-muted">{t("carbonHelp")}</p>
        <p>
          {guide.carbonFields
            .map(field => (field in text ? t(field as TextKey) : field))
            .join(" · ")}
        </p>
      </details>
      {guide.profiles?.length ? (
        <details>
          <summary>{t("profiles")}</summary>
          <p className="lmw-warning">{t("profilesHelp")}</p>
          <ul>
            {guide.profiles.map(profile => (
              <li key={profile.id}>
                <strong>
                  {profile.title[language]}: {profile.value} {profile.unit}
                </strong>
                <p>{profile.scope[language]}</p>
                {safeHttps(profile.sourceUrl) && (
                  <a
                    className="lmw-link"
                    href={safeHttps(profile.sourceUrl)}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    {t("sources")}
                  </a>
                )}
              </li>
            ))}
          </ul>
        </details>
      ) : null}
      <footer>
        <details>
          <summary>{t("sources")}</summary>
          <ul>
            {guide.sources.map((source, index) => (
              <li key={index}>
                {safeHttps(source.url) ? (
                  <a
                    className="lmw-link"
                    href={safeHttps(source.url)}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    {source.title}
                  </a>
                ) : (
                  source.title
                )}
              </li>
            ))}
          </ul>
        </details>
        <p className="lmw-muted">
          {t("checkedAt")}: {guide.checkedAt}
        </p>
      </footer>
    </article>
  );
}
function RequirementPanel({
  material,
  credits,
  language,
  version,
}: {
  material: any;
  credits: any[];
  language: WorkbenchLanguage;
  version: string;
}) {
  const t = (key: TextKey) => text[key][language];
  const scope = procurementReviewScope(material, version, credits);
  const linked = credits.filter(credit => scope.linkedIds.includes(credit.id));
  return (
    <section className="lmw-panel">
      <h3>{t("requirements")}</h3>
      {!linked.length && (
        <p className="lmw-muted">{t("requirementsMissing")}</p>
      )}
      {linked.map(credit => (
        <details key={credit.id}>
          <summary>
            {credit.itemCode} {credit.title}
          </summary>
          <p className="lmw-preserve">
            {credit.requirements || t("requirementsMissing")}
          </p>
        </details>
      ))}
      {!!scope.excludedIds.length && (
        <details>
          <summary>{procurementText.outsideLinks[language]}</summary>
          <p className="lmw-warning">
            {procurementText.outsideLinksHelp[language]}
          </p>
          <p>{scope.excludedIds.map(id => `#${id}`).join(" · ")}</p>
        </details>
      )}
      {material.requirementsSnapshot && (
        <details>
          <summary>{t("snapshot")}</summary>
          <p className="lmw-preserve">{material.requirementsSnapshot}</p>
        </details>
      )}
    </section>
  );
}
export function LeedMaterialWorkbench({
  certificationId,
  leedSystem,
  certification,
  credits,
  materials,
  documentsByMaterial,
  activeArea,
  onAreaChange,
  seedTemplate,
  onSeedConsumed,
  focusMaterialId,
  onFocusConsumed,
}: LeedMaterialWorkbenchProps) {
  const { language } = useLanguage();
  const lang: WorkbenchLanguage = language === "en" ? "en" : "pt";
  const t = (key: TextKey) => text[key][lang];
  const [tab, setTab] = useState<"guide" | "inventory">("inventory");
  const [task, setTask] = useState<"verify" | "inventory" | "guide">("verify");
  const [categoryRequest, setCategoryRequest] = useState<{
    id: string;
    sequence: number;
  } | null>(null);
  const requestSequence = useRef(0);
  const [areaFilter, setAreaFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");
  const [query, setQuery] = useState("");
  const [libraryQuery, setLibraryQuery] = useState("");
  const [guideId, setGuideId] = useState("epd-carbon");
  const [guideTemplate, setGuideTemplate] =
    useState<LeedMaterialTemplate | null>(null);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [form, setForm] = useState<{
    material?: any;
    seed?: LeedMaterialTemplate | null;
    area?: string;
    submission?: boolean;
    saveUsed?: boolean;
  } | null>(null);
  const utils = trpc.useUtils();
  const priorArea = useRef(activeArea);
  const priorCertification = useRef(certificationId);
  const consumedSeed = useRef<LeedMaterialTemplate | null>(null);
  const consumedFocus = useRef<number | null>(null);
  useEffect(() => {
    if (priorArea.current !== activeArea) {
      priorArea.current = activeArea;
      setAreaFilter(activeArea);
    }
  }, [activeArea]);
  useEffect(() => {
    if (priorCertification.current !== certificationId) {
      priorCertification.current = certificationId;
      setTask("verify");
      setCategoryRequest(null);
      setSelectedId(null);
      setForm(null);
      setAreaFilter("all");
      setStatusFilter("all");
      setQuery("");
      consumedSeed.current = null;
      consumedFocus.current = null;
    }
  }, [certificationId]);
  useEffect(() => {
    if (!seedTemplate) {
      consumedSeed.current = null;
      return;
    }
    if (consumedSeed.current === seedTemplate) return;
    consumedSeed.current = seedTemplate;
    setSelectedId(null);
    setForm(null);
    setTask("verify");
    setCategoryRequest({
      id: seedTemplate.id,
      sequence: ++requestSequence.current,
    });
    onSeedConsumed?.();
  }, [seedTemplate, onSeedConsumed]);
  useEffect(() => {
    if (!focusMaterialId) {
      consumedFocus.current = null;
      return;
    }
    if (
      consumedFocus.current === focusMaterialId ||
      !materials.some(material => material.id === focusMaterialId)
    )
      return;
    consumedFocus.current = focusMaterialId;
    setSelectedId(focusMaterialId);
    setForm(null);
    setTask("inventory");
    setTab("inventory");
    onFocusConsumed?.();
  }, [focusMaterialId, materials, onFocusConsumed]);
  const rows = useMemo(
    () => filterMaterialInventory(materials, areaFilter, statusFilter, query),
    [materials, areaFilter, statusFilter, query]
  );
  const selected = materials.find(material => material.id === selectedId);
  const selectedCategory = readLeedMaterialMetadata(
    selected?.metadataJson
  )?.procurementCategoryId;
  const selectedGuides = selectedCategory
    ? resolveLeedProcurement(selectedCategory, leedSystem, [], certificationId)
        .guides
    : selected
      ? getMaterialGuides(selected)
      : [];
  const guides = guideTemplate
    ? resolveLeedProcurement(guideTemplate.id, leedSystem, [], certificationId)
        .guides
    : LEED_MATERIAL_GUIDES.filter(guide => guide.id === guideId);
  const areas = Array.from(
    new Set([
      ...Object.keys(workbenchAreas),
      ...materials.map(material => String(material.buildingArea)),
    ])
  );
  const library = LEED_MATERIAL_LIBRARY.filter(
    template =>
      !libraryQuery.trim() ||
      [
        templateLabel(template, lang),
        template.elementName,
        template.elementNameEn,
        template.materialFamily,
        template.materialFamilyEn,
        template.descriptionEn,
      ]
        .join(" ")
        .toLocaleLowerCase()
        .includes(libraryQuery.trim().toLocaleLowerCase())
  );
  const areaLabel = (area: string) => workbenchAreas[area]?.[lang] ?? area;
  const count = (status: string) =>
    materials.filter(material => material.recordStatus === status).length;
  function exportInstalled() {
    const metadataKeys = [
      "procurementCategoryId",
      "usedQuantities",
      "usedConfirmed",
      "installationReference",
      "installationResponsible",
      "documentRevision",
      "identityConfirmed",
      "asBuiltRequirements",
      "installationDate",
      "location",
      "batchReference",
      "productGrade",
      "epdNumber",
      "epdValidUntil",
      "declaredUnit",
      "gwpA1A3",
      "gwpIndicator",
      "epdSourceUrl",
      "serviceLifeYears",
      "verificationNote",
      "vocContentGL",
      "vocCategory",
      "vocStandard",
      "emissionsTestReference",
      "reference",
      "module",
      "source",
    ];
    downloadMaterialCsv(`leed-${certificationId}-installed.csv`, [
      [
        "materialId",
        "certificationId",
        "leedSystem",
        "buildingArea",
        "elementName",
        "materialFamily",
        "productName",
        "manufacturer",
        "supplier",
        "recordStatus",
        "quantity",
        "quantityUnit",
        "technicalStatus",
        "sourceSystem",
        "sourceReferenceUrl",
        "creditIds",
        ...metadataKeys,
        "updatedAt",
      ],
      ...materials
        .filter(material => material.recordStatus === "installed")
        .map(material => {
          const metadata =
            readLeedMaterialMetadata(material.metadataJson) ??
            material.metadata ??
            {};
          return [
            material.id,
            certificationId,
            leedSystem,
  certification,
            material.buildingArea,
            material.elementName,
            material.materialFamily,
            material.productName,
            material.manufacturer,
            material.supplier,
            material.recordStatus,
            material.quantity,
            material.quantityUnit,
            material.technicalStatus,
            material.sourceSystem,
            material.sourceReferenceUrl,
            materialCreditIds(material).join(";"),
            ...metadataKeys.map(key => {
              const value = (metadata as Record<string, unknown>)[key];
              return typeof value === "object" ? JSON.stringify(value) : value;
            }),
            material.updatedAt,
          ];
        }),
    ]);
  }
  return (
    <section className="lmw" aria-labelledby="leed-workbench-title">
      <header className="lmw-header">
        <div>
          <p className="lmw-eyebrow">
            {leedSystem} · {submissionText.destination[lang]} #{certificationId}
          </p>
          <h2 id="leed-workbench-title">
            {lang === "en" ? "Check a material" : "Verificar um material"}
          </h2>
          <p className="lmw-muted">
            {lang === "en"
              ? "Select an area in the model, then a component and its actual product."
              : "Selecione a área na maquete, depois o elemento e o seu produto real."}
          </p>
        </div>
        {task !== "verify" && (
          <Button
            type="button"
            disabled={!!selectedId && !selected}
            onClick={() => {
              setTask("verify");
              setSelectedId(null);
              setForm(null);
              setCategoryRequest({
                id: "",
                sequence: ++requestSequence.current,
              });
            }}
          >
            <Plus aria-hidden="true" size={16} />
            {t("new")}
          </Button>
        )}
      </header>
      <nav
        className="lmw-task-nav"
        aria-label={
          lang === "en" ? "Material workflow" : "Percurso dos materiais"
        }
      >
        {(
          [
            [
              "verify",
              lang === "en" ? "Verify a material" : "Verificar material",
            ],
            [
              "inventory",
              lang === "en"
                ? "Dossiers and used materials"
                : "Dossiês e materiais utilizados",
            ],
            [
              "guide",
              lang === "en" ? "Reference library" : "Biblioteca de consulta",
            ],
          ] as const
        ).map(([id, label]) => (
          <Button
            type="button"
            key={id}
            variant={task === id ? "default" : "outline"}
            aria-pressed={task === id}
            onClick={() => {
              setTask(id);
              if (id !== "verify") setTab(id);
            }}
          >
            {label}
          </Button>
        ))}
      </nav>
      {task === "verify" && (
        <>
          <LeedMaterialJourney
            categoryRequest={categoryRequest}
            key={`${certificationId}:${leedSystem}`}
            certificationId={certificationId} version={leedSystem}
            language={lang} credits={credits} materials={materials} activeArea={activeArea}
            onAreaChange={onAreaChange}
            onCreate={template => { setSelectedId(null); setForm({ seed: template, area: template.area, submission: true }); }}
            onOpen={id => { setSelectedId(id); setForm(null); setTask("inventory"); setTab("inventory"); }}
          />
          <details className="lmw-manual-entry">
            <summary>
              {lang === "en"
                ? "Already have the product? Manual entry / existing dossier"
                : "Já tem o produto identificado? Registo manual / dossiê existente"}
            </summary>
            <LeedMaterialSubmission
              key={certificationId}
              certificationId={certificationId}
              leedSystem={leedSystem}
              materials={materials}
              activeArea={activeArea}
              language={lang}
              onAreaChange={onAreaChange}
              onOpen={id => {
                setSelectedId(id);
                setForm(null);
                setTask("inventory");
                setTab("inventory");
              }}
              onCreate={area => {
                setSelectedId(null);
                setTab("inventory");
                setForm({ area, submission: true });
              }}
            />
          </details>
        </>
      )}
      {!!selectedId && !selected && (
        <div role="status" className="lmw-warning">
          <p>{submissionText.loadingRecord[lang]}</p>
          <p>{submissionText.waitingRecord[lang]}</p>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => void utils.leed.workspace.invalidate()}
          >
            {t("retry")}
          </Button>
        </div>
      )}
      {task !== "verify" && (
        <>
          <nav className="lmw-tabs" aria-label={t("title")}>
            <Button
              type="button"
              variant={tab === "guide" ? "default" : "ghost"}
              aria-pressed={tab === "guide"}
              onClick={() => setTab("guide")}
            >
              <BookOpen aria-hidden="true" size={16} />
              {t("guide")}
            </Button>
            <Button
              type="button"
              variant={tab === "inventory" ? "default" : "ghost"}
              aria-pressed={tab === "inventory"}
              onClick={() => setTab("inventory")}
            >
              <Boxes aria-hidden="true" size={16} />
              {t("inventory")} <span>{materials.length}</span>
            </Button>
          </nav>
          {tab === "guide" ? (
            <div className="lmw-guide-layout">
              <aside className="lmw-guide-nav">
                <div className="lmw-guide-buttons">
                  {LEED_MATERIAL_GUIDES.map(guide => (
                    <button
                      type="button"
                      key={guide.id}
                      aria-pressed={!guideTemplate && guide.id === guideId}
                      onClick={() => {
                        setGuideId(guide.id);
                        setGuideTemplate(null);
                      }}
                    >
                      {guide.title[lang]}
                    </button>
                  ))}
                </div>
                <h3>{t("library")}</h3>
                <p className="lmw-muted">{t("libraryHint")}</p>
                <Input
                  type="search"
                  aria-label={t("guideSearch")}
                  placeholder={t("guideSearch")}
                  value={libraryQuery}
                  onChange={event => setLibraryQuery(event.target.value)}
                />
                <div className="lmw-library">
                  {library.map(template => (
                    <button
                      type="button"
                      key={template.id}
                      aria-pressed={guideTemplate?.id === template.id}
                      onClick={() => {
                        setGuideTemplate(template);
                        onAreaChange(template.area);
                      }}
                    >
                      <strong>{templateLabel(template, lang)}</strong>
                      <span>{areaLabel(template.area)}</span>
                    </button>
                  ))}
                </div>
              </aside>
              <div className="lmw-detail-stack">
                {guideTemplate && (
                  <div className="lmw-panel">
                    <div className="lmw-actions">
                      <h3>{templateLabel(guideTemplate, lang)}</h3>
                      <Button
                        variant="outline"
                        onClick={() => {
                          setTask("verify");
                          setCategoryRequest({
                            id: guideTemplate.id,
                            sequence: ++requestSequence.current,
                          });
                        }}
                      >
                        {t("createFromGuide")}
                      </Button>
                    </div>
                    <p className="lmw-muted">
                      {lang === "en"
                        ? (guideTemplate.descriptionEn ??
                          guideTemplate.description)
                        : guideTemplate.description}
                    </p>
                    <p>
                      <strong>{t("documents")}: </strong>
                      {lang === "en"
                        ? (guideTemplate.evidenceEn ?? guideTemplate.evidence)
                        : guideTemplate.evidence}
                    </p>
                    <p className="lmw-muted">{t("libraryHint")}</p>
                  </div>
                )}
                {guides.map(guide => (
                  <GuideCard key={guide.id} guide={guide} language={lang} />
                ))}
              </div>
            </div>
          ) : (
            <div className="lmw-inventory">
              <div className="lmw-stats">
                {recordStatuses.map(status => (
                  <button
                    type="button"
                    key={status}
                    aria-pressed={statusFilter === status}
                    onClick={() =>
                      setStatusFilter(statusFilter === status ? "all" : status)
                    }
                  >
                    <span>{t(status)}</span>
                    <strong>{count(status)}</strong>
                  </button>
                ))}
              </div>
              <p className="lmw-muted">{t("statusHelp")}</p>
              <div className="lmw-filters">
                <Input
                  type="search"
                  aria-label={t("search")}
                  placeholder={t("search")}
                  value={query}
                  onChange={event => setQuery(event.target.value)}
                />
                <label className="lmw-field">
                  <span>{t("area")}</span>
                  <select
                    value={areaFilter}
                    onChange={event => {
                      setAreaFilter(event.target.value);
                      if (event.target.value !== "all")
                        onAreaChange(event.target.value);
                    }}
                  >
                    <option value="all">{t("allAreas")}</option>
                    {areas.map(area => (
                      <option key={area} value={area}>
                        {areaLabel(area)}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="lmw-field">
                  <span>{t("recordStatus")}</span>
                  <select
                    value={statusFilter}
                    onChange={event => setStatusFilter(event.target.value)}
                  >
                    <option value="all">{t("all")}</option>
                    {recordStatuses.map(status => (
                      <option key={status} value={status}>
                        {t(status)}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
              <div className="lmw-actions">
                <p className="lmw-muted">
                  {rows.length} / {materials.length}
                </p>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={!count("installed")}
                  onClick={exportInstalled}
                >
                  <Download aria-hidden="true" size={16} />
                  {t("exportInstalled")}
                </Button>
              </div>
              <p className="lmw-muted">{t("exportHelp")}</p>
              {!rows.length ? (
                <div className="lmw-empty">
                  <Boxes aria-hidden="true" size={26} />
                  <p>{t(materials.length ? "noMatches" : "empty")}</p>
                </div>
              ) : (
                <div className="lmw-inventory-list">
                  {rows.map(material => (
                    <article
                      key={material.id}
                      id={`leed-material-${material.id}`}
                      className="lmw-inventory-row"
                    >
                      <div className="lmw-row-main">
                        <p className="lmw-eyebrow">
                          {areaLabel(material.buildingArea)} ·{" "}
                          {submissionText.dossier[lang]} #{material.id}
                        </p>
                        <h3>{material.elementName}</h3>
                        <p className="lmw-muted">
                          {material.materialFamily || t("unset")} ·{" "}
                          {material.productName || t("unset")} ·{" "}
                          {material.manufacturer || t("unset")}
                        </p>
                        <p className="lmw-muted">
                          {submissionText.reference[lang]}:{" "}
                          {(
                            readLeedMaterialMetadata(material.metadataJson) ??
                            material.metadata
                          )?.reference ||
                            material.sourceReferenceUrl ||
                            t("unset")}
                        </p>
                        <p className="lmw-muted">
                          {material.quantity != null && material.quantity !== ""
                            ? `${material.quantity} ${material.quantityUnit || ""} · `
                            : ""}
                          {(documentsByMaterial[material.id] || []).length}{" "}
                          {t("docsCount")}
                        </p>
                      </div>
                      <div className="lmw-row-state">
                        <Badge variant="outline">
                          {statusLabel(material.recordStatus, lang)}
                        </Badge>
                        <Badge variant="secondary">
                          {statusLabel(material.technicalStatus, lang)}
                        </Badge>
                        <span
                          className="lmw-route-state"
                          data-stage={
                            materialReviewSummary(
                              material,
                              documentsByMaterial[material.id] || [],
                              leedSystem, credits, certification
                            ).stage
                          }
                        >
                          {
                            asBuiltText[
                              materialReviewSummary(
                                material,
                                documentsByMaterial[material.id] || [],
                                leedSystem, credits, certification
                              ).stage
                            ][lang]
                          }
                        </span>
                      </div>
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => setSelectedId(material.id)}
                      >
                        <FileSearch aria-hidden="true" size={16} />
                        {t("details")}
                      </Button>
                    </article>
                  ))}
                </div>
              )}
            </div>
          )}
        </>
      )}
      <Dialog
        open={!!selected && !form}
        onOpenChange={open => {
          if (!open) setSelectedId(null);
        }}
      >
        <DialogContent className="lmw lmw-detail-dialog max-h-[92vh] overflow-y-auto sm:max-w-6xl">
          <DialogHeader>
            <DialogTitle>{selected?.elementName}</DialogTitle>
            <DialogDescription>
              {selected?.productName || t("unset")} · {leedSystem} ·{" "}
              {submissionText.dossier[lang]} #{selected?.id} ·{" "}
              {submissionText.destination[lang]} #{certificationId}
            </DialogDescription>
          </DialogHeader>
          {selected && (
            <div className="lmw">
              <div className="lmw-actions">
                <div className="lmw-row-state">
                  <Badge variant="outline">
                    {statusLabel(selected.recordStatus, lang)}
                  </Badge>
                  <Badge variant="secondary">
                    {statusLabel(selected.technicalStatus, lang)}
                  </Badge>
                </div>
                <Button
                  variant="outline"
                  onClick={() =>
                    setForm({ material: selected, submission: true })
                  }
                >
                  {t("edit")}
                </Button>
              </div>
              <div className="lmw-record-facts">
                <p>
                  <strong>{t("manufacturer")}: </strong>
                  {selected.manufacturer || t("unset")}
                </p>
                <p>
                  <strong>{t("supplier")}: </strong>
                  {selected.supplier || t("unset")}
                </p>
                <p>
                  <strong>{t("quantity")}: </strong>
                  {selected.quantity ?? t("unset")}{" "}
                  {selected.quantityUnit || ""}
                </p>
                {safeHttps(selected.sourceReferenceUrl) && (
                  <a
                    className="lmw-link"
                    href={safeHttps(selected.sourceReferenceUrl)}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    {t("sourceReferenceUrl")}
                  </a>
                )}
              </div>
              <div className="lmw-used-action">
                <p>{procurementText.usedHelp[lang]}</p>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() =>
                    setForm({
                      material: selected,
                      submission: true,
                      saveUsed: true,
                    })
                  }
                >
                  {procurementText.saveUsed[lang]}
                </Button>
              </div>
              <div className="lmw-dossier-layout">
                <LeedMaterialAssemblySummary value={readLeedMaterialMetadata(selected.metadataJson)?.assembly} language={lang} />
                <LeedMaterialEvidence
                  key={`${certificationId}:${selected.id}`}
                  material={selected}
                  certificationId={certificationId}
                  onEditIdentity={() =>
                    setForm({ material: selected, submission: true })
                  }
                  documents={documentsByMaterial[selected.id] || []}
                  credits={credits}
                  guides={selectedGuides}
                  language={lang}
                  leedSystem={leedSystem}
          certification={certification}
                />
                <aside className="lmw-detail-stack">
                  <RequirementPanel
                    material={selected}
                    credits={credits}
                    language={lang}
                    version={leedSystem}
                  />
                  {selectedGuides.map(guide => (
                    <details key={guide.id}>
                      <summary>{guide.title[lang]}</summary>
                      <GuideCard guide={guide} language={lang} />
                    </details>
                  ))}
                </aside>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
      {form && (
        <LeedMaterialRecordForm
          key={`${certificationId}:${form.material?.id ?? form.seed?.id ?? "new"}`}
          certificationId={certificationId}
          leedSystem={leedSystem}
          saveUsed={form.saveUsed}
          activeArea={form.area ?? activeArea}
          material={form.material}
          seed={form.seed}
          requireProductIdentity={form.submission}
          credits={credits}
          language={lang}
          onClose={() => setForm(null)}
          onSaved={id => {
            setForm(null);
            setSelectedId(id);
            setTab("inventory");
          }}
        />
      )}
      {!selected && (
        <p className="lmw-muted lmw-advisory-footnote">
          {submissionText.advisory[lang]}
        </p>
      )}
    </section>
  );
}
export default LeedMaterialWorkbench;
