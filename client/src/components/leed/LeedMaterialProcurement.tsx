import React, { useEffect, useRef, useState } from "react";
import { FileUp } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { trpc } from "@/lib/trpc";
import { LEED_MATERIAL_LIBRARY } from "@shared/leed-material-library";
import {
  resolveLeedProcurement,
  type ProcurementCredit,
} from "@shared/leed-material-procurement";
import type { MaterialGuide } from "@shared/leed-material-guides";
import {
  procurementText as text,
  procurementDocumentLabel,
} from "./leed-material-procurement-text";
import {
  safeHttps,
  templateLabel,
  workbenchText,
  type WorkbenchLanguage,
} from "./leed-material-workbench-text";
import "./leed-material-procurement.css";
import { LeedMaterialCategoryPicker } from "./LeedMaterialCategoryPicker";
import { LeedMaterialScanPreview } from "./LeedMaterialScanPreview";

function ProcurementGuide({
  guide,
  language,
}: {
  guide: MaterialGuide;
  language: WorkbenchLanguage;
}) {
  return (
    <details className="lmw-procurement-guide">
      <summary>{guide.title[language]}</summary>
      <p className="lmw-muted">{guide.scope[language]}</p>
      <ol className="lmw-checks">
        {guide.checks.map(check => (
          <li key={check.id}>
            <details>
              <summary>{check.title[language]}</summary>
              <p>{check.detail[language]}</p>
              <p className="lmw-muted">
                {check.documents
                  .map(label => procurementDocumentLabel(label, language))
                  .join(" · ")}
              </p>
            </details>
          </li>
        ))}
      </ol>
      <p className="lmw-muted">
        {workbenchText.checkedAt[language]}: {guide.checkedAt}
      </p>
      <details>
        <summary>{workbenchText.sources[language]}</summary>
        <ul>
          {guide.sources.map((source, i) => (
            <li key={i}>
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
    </details>
  );
}
export function LeedMaterialProcurementRequirements({
  categoryId,
  certificationId,
  version,
  credits,
  language,
}: {
  categoryId: string;
  certificationId: number;
  version: string;
  credits: ProcurementCredit[];
  language: WorkbenchLanguage;
}) {
  const t = (key: keyof typeof text) => text[key][language];
  const plan = resolveLeedProcurement(
    categoryId,
    version,
    credits,
    certificationId
  );
  function requirement(credit: ProcurementCredit) {
    const url = safeHttps(credit.sourceEvidenceUrl);
    return (
      <details key={credit.id}>
        <summary>
          {credit.itemCode} {credit.title}
          {!credit.requirements?.trim() ? ` · ${t("missingShort")}` : ""}
        </summary>
        <p className="lmw-preserve">
          {credit.requirements?.trim() || t("missing")}
        </p>
        <p className="lmw-muted">
          {t("registeredSource")} #{certificationId} · #{credit.id}
        </p>
        {url ? (
          <a
            className="lmw-link"
            href={url}
            target="_blank"
            rel="noopener noreferrer"
          >
            {t("sourceLink")}
          </a>
        ) : (
          <p className="lmw-muted">{t("noSourceLink")}</p>
        )}
      </details>
    );
  }
  return (
    <section
      className="lmw-procurement-requirements"
      aria-label={t("requirements")}
    >
      <h4>
        {t("requirements")} · {plan.creditIds.length}
      </h4>
      <p className="lmw-muted">
        {version} · #{certificationId}
      </p>
      {!plan.supportedVersion ? (
        <p className="lmw-warning">{t("unsupported")}</p>
      ) : (
        <>
          <p className="lmw-muted">{t("suggested")}</p>
          {!plan.suggestedCredits.length && (
            <p className="lmw-muted">{t("noApplicable")}</p>
          )}
          {!!plan.missingRequirements.length && (
            <p className="lmw-warning">{t("missing")}</p>
          )}
          {!!plan.ambiguousCredits.length && (
            <p className="lmw-warning">
              {t("ambiguous")}{" "}
              {plan.ambiguousCredits.map(credit => `#${credit.id}`).join(" · ")}
            </p>
          )}
          {!!plan.duplicates.length && (
            <p className="lmw-muted">{t("aliases")}</p>
          )}
          {!!plan.suggestedCredits.length && (
            <details
              className="lmw-procurement-registered"
              key={`${categoryId}:requirements`}
            >
              <summary>
                {t("viewRequirements")} · {plan.suggestedCredits.length}
              </summary>
              {plan.suggestedCredits.map(requirement)}
            </details>
          )}
          {!!plan.guides.length && (
            <details key={`${categoryId}:library`}>
              <summary>{t("library")}</summary>
              <p className="lmw-muted">{t("libraryHelp")}</p>
              {plan.guides.map(guide => (
                <ProcurementGuide
                  key={guide.id}
                  guide={guide}
                  language={language}
                />
              ))}
            </details>
          )}
          {(plan.contextualGuides.length > 0 ||
            plan.contextualCredits.length > 0) && (
            <details key={`${categoryId}:context`}>
              <summary>{t("contextual")}</summary>
              <p className="lmw-muted">{t("contextHelp")}</p>
              {plan.contextualCredits.map(requirement)}
              {plan.contextualGuides.map(guide => (
                <ProcurementGuide
                  key={guide.id}
                  guide={guide}
                  language={language}
                />
              ))}
            </details>
          )}
        </>
      )}
    </section>
  );
}
function readPdf(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () =>
      typeof reader.result === "string"
        ? resolve(reader.result.split(",")[1] || "")
        : reject(new Error());
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}
/** Transient form state only; all durable records/PDFs/results use existing APIs. */
export function LeedMaterialProcurement({
  certificationId,
  version,
  credits,
  language,
  onOpen,
  categoryRequest,
}: {
  categoryRequest?: { id: string; sequence: number } | null;
  certificationId: number;
  version: string;
  credits: ProcurementCredit[];
  language: WorkbenchLanguage;
  onOpen: (id: number) => void;
}) {
  const t = (key: keyof typeof text) => text[key][language];
  const [categoryId, setCategoryId] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [consent, setConsent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [savedId, setSavedId] = useState<number | null>(null);
  const lock = useRef(false);
  const mounted = useRef(true);
  const fileInput = useRef<HTMLInputElement>(null);
  const plan = resolveLeedProcurement(
    categoryId,
    version,
    credits,
    certificationId
  );
  const utils = trpc.useUtils();
  const create = trpc.leed.createMaterial.useMutation();
  const upload = trpc.leed.uploadMaterialDocument.useMutation();
  const analyse = trpc.leed.analyseMaterialDocument.useMutation();
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  const consumedRequest = useRef<number | null>(null);
  function chooseCategory(id: string) {
    if (busy || savedId) return;
    setCategoryId(id);
    setFile(null);
    setConsent(false);
    setError("");
    if (fileInput.current) fileInput.current.value = "";
  }
  useEffect(() => {
    if (
      !categoryRequest ||
      consumedRequest.current === categoryRequest.sequence ||
      busy
    )
      return;
    consumedRequest.current = categoryRequest.sequence;
    setSavedId(null);
    setCategoryId(categoryRequest.id);
    setFile(null);
    setConsent(false);
    setError("");
    if (fileInput.current) fileInput.current.value = "";
  }, [categoryRequest, busy]);
  async function submit() {
    if (
      lock.current ||
      savedId ||
      !plan.category ||
      !plan.supportedVersion ||
      !file ||
      !consent
    )
      return;
    lock.current = true;
    setBusy(true);
    setError("");
    let id: number | null = null;
    try {
      const data = await readPdf(file);
      if (!mounted.current) return;
      const result = await create.mutateAsync({
        certificationId,
        buildingArea: plan.category.area,
        elementName: templateLabel(plan.category, language),
        materialFamily:
          language === "en"
            ? (plan.category.materialFamilyEn ?? plan.category.materialFamily)
            : plan.category.materialFamily,
        recordStatus: "to_verify",
        creditIds: plan.creditIds,
        metadata: {
          procurementCategoryId: categoryId,
          identityConfirmed: false,
        },
        productName: null,
        manufacturer: null,
      });
      if (!Number.isInteger(result.id) || result.id <= 0)
        throw new Error(workbenchText.invalidMetadata[language]);
      id = result.id;
      void utils.leed.workspace.invalidate();
      if (!mounted.current) return;
      setSavedId(id);
      const document = await upload.mutateAsync({
        materialId: id,
        filename: file.name,
        documentType: "datasheet",
        data,
      });
      void utils.leed.workspace.invalidate();
      if (!mounted.current) return;
      await analyse.mutateAsync({ documentId: document.id, language });
      if (mounted.current) onOpen(id);
    } catch (cause) {
      if (mounted.current)
        setError(
          cause instanceof Error
            ? cause.message
            : workbenchText.pdfReadError[language]
        );
    } finally {
      void utils.leed.workspace.invalidate();
      if (id) void utils.leed.materialHistory.invalidate({ materialId: id });
      lock.current = false;
      if (mounted.current) setBusy(false);
    }
  }
  const step = savedId ? 3 : file ? 3 : categoryId ? 2 : 1;
  return (
    <section
      className="lmw-panel lmw-procurement"
      aria-labelledby="leed-procurement-title"
      aria-busy={busy}
    >
      <h3 id="leed-procurement-title">{t("title")}</h3>
      <ol className="lmw-procurement-steps" aria-label={t("steps")}>
        {(["stepCategory", "stepPdf", "stepReview"] as const).map((key, i) => (
          <li key={key} aria-current={step === i + 1 ? "step" : undefined}>
            <span>{i + 1}</span>
            {t(key)}
          </li>
        ))}
      </ol>
      <LeedMaterialCategoryPicker
        value={categoryId}
        disabled={busy || !!savedId}
        onChange={chooseCategory}
        language={language}
      />
      {categoryId && (
        <div className="lmw-review-body">
          <div>
            {!plan.supportedVersion && (
              <p className="lmw-sheet-gap">{t("unsupported")}</p>
            )}
            <LeedMaterialScanPreview
              key={categoryId}
              categoryId={categoryId}
              certificationId={certificationId}
              version={version}
              credits={credits}
              language={language}
            />
          </div>
          <aside className="lmw-review-upload">
            <h4>
              {language === "en" ? "Upload and compare" : "Carregar e comparar"}
            </h4>
            <label className="lmw-field">
              <span>{t("file")}</span>
              <Input
                ref={fileInput}
                type="file"
                accept="application/pdf,.pdf"
                disabled={busy || !!savedId}
                onChange={event => {
                  const next = event.target.files?.[0];
                  setFile(null);
                  setConsent(false);
                  setError("");
                  if (!next) return;
                  if (
                    !next.name.toLowerCase().endsWith(".pdf") ||
                    (next.type && next.type !== "application/pdf") ||
                    next.size < 1 ||
                    next.size > 12 * 1024 * 1024
                  ) {
                    setError(workbenchText.pdfInvalid[language]);
                    return;
                  }
                  setFile(next);
                }}
              />
            </label>
            <p className="lmw-muted">
              {language === "en"
                ? "Private PDF · up to 12 MB. Results keep pages and quotes."
                : "PDF privado · até 12 MB. O resultado guarda páginas e citações."}
            </p>
            <label className="lmw-confirm">
              <input
                type="checkbox"
                checked={consent}
                disabled={busy || !!savedId || !file}
                onChange={event => setConsent(event.target.checked)}
              />
              <span>{t("consent")}</span>
            </label>
            <Button
              type="button"
              disabled={
                busy || !!savedId || !file || !consent || !plan.supportedVersion
              }
              onClick={() => void submit()}
            >
              <FileUp size={16} aria-hidden="true" />
              {t(busy ? "busy" : "start")}
            </Button>
            <details className="lmw-procurement-privacy">
              <summary>{t("privacyTitle")}</summary>
              <p className="lmw-muted">{t("privacy")}</p>
            </details>
          </aside>
        </div>
      )}
      {error && (
        <p role="alert" className="lmw-warning">
          {error}
        </p>
      )}
      {savedId && (
        <>
          <p role="status">
            {t("saved")} · #{savedId}
          </p>
          <Button
            type="button"
            variant="outline"
            disabled={busy}
            onClick={() => onOpen(savedId)}
          >
            {t("open")}
          </Button>
        </>
      )}
    </section>
  );
}
