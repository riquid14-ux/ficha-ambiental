import React, { useEffect, useRef, useState } from "react";
import { FileUp } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { trpc } from "@/lib/trpc";
import { LEED_MATERIAL_LIBRARY } from "@shared/leed-material-library";
import { resolveLeedProcurement } from "@shared/leed-material-procurement";
import { procurementText as text } from "./leed-material-procurement-text";
import { safeHttps, templateLabel, workbenchText, type WorkbenchLanguage } from "./leed-material-workbench-text";
import { procurementDocumentLabel } from "./leed-material-procurement-text";
import "./leed-material-procurement.css";

export function LeedMaterialProcurementRequirements({ categoryId, certificationId, version, credits, language }: { categoryId: string; certificationId: number; version: string; credits: any[]; language: WorkbenchLanguage }) {
  const t = (key: keyof typeof text) => text[key][language];
  const plan = resolveLeedProcurement(categoryId, version, credits, certificationId);
  return <section className="lmw-procurement-requirements" aria-label={t("requirements")}><h4>{t("requirements")} · {version} · #{certificationId}</h4>
    {!plan.supportedVersion ? <p className="lmw-warning">{t("unsupported")}</p> : <><p className="lmw-muted">{t("suggested")}</p>
      {(!plan.suggestedCredits.length || plan.missingRequirements.length > 0) && <p className="lmw-warning">{t("missing")}</p>}
      {plan.suggestedCredits.map(credit => <details key={credit.id}><summary>{credit.itemCode} {credit.title}</summary><p className="lmw-preserve">{credit.requirements || t("missing")}</p></details>)}
      <details open><summary>{t("library")}</summary>{plan.guides.map(guide => <section key={guide.id}><h4>{guide.title[language]}</h4><p className="lmw-muted">{guide.scope[language]}</p><ol className="lmw-checks">{guide.checks.map(check => <li key={check.id}><details><summary>{check.title[language]}</summary><p>{check.detail[language]}</p><p className="lmw-muted">{check.documents.map(label => procurementDocumentLabel(label, language)).join(" · ")}</p></details></li>)}</ol><p className="lmw-muted">{workbenchText.checkedAt[language]}: {guide.checkedAt}</p><details><summary>{workbenchText.sources[language]}</summary><ul>{guide.sources.map((source, i) => <li key={i}>{safeHttps(source.url) ? <a className="lmw-link" href={safeHttps(source.url)} target="_blank" rel="noopener noreferrer">{source.title}</a> : source.title}</li>)}</ul></details></section>)}</details>
    </>}
  </section>;
}
function readPdf(file: File): Promise<string> {
  return new Promise((resolve, reject) => { const reader = new FileReader(); reader.onload = () => typeof reader.result === "string" ? resolve(reader.result.split(",")[1] || "") : reject(new Error()); reader.onerror = reject; reader.readAsDataURL(file); });
}
/** Transient form state only; all durable records/PDFs/results use existing APIs. */
export function LeedMaterialProcurement({ certificationId, version, credits, language, onOpen }: { certificationId: number; version: string; credits: any[]; language: WorkbenchLanguage; onOpen: (id: number) => void }) {
  const t = (key: keyof typeof text) => text[key][language];
  const [categoryId, setCategoryId] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [consent, setConsent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [savedId, setSavedId] = useState<number | null>(null);
  const lock = useRef(false);
  const mounted = useRef(true);
  const utils = trpc.useUtils();
  const create = trpc.leed.createMaterial.useMutation();
  const upload = trpc.leed.uploadMaterialDocument.useMutation();
  const analyse = trpc.leed.analyseMaterialDocument.useMutation();
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  async function submit() {
    const plan = resolveLeedProcurement(categoryId, version, credits, certificationId);
    if (lock.current || savedId || !plan.category || !plan.supportedVersion || !file || !consent) return;
    lock.current = true; setBusy(true); setError("");
    let id: number | null = null;
    try {
      const data = await readPdf(file);
      if (!mounted.current) return;
      const result = await create.mutateAsync({ certificationId, buildingArea: plan.category.area, elementName: templateLabel(plan.category, language), materialFamily: language === "en" ? plan.category.materialFamilyEn ?? plan.category.materialFamily : plan.category.materialFamily, recordStatus: "to_verify", creditIds: plan.creditIds, metadata: { procurementCategoryId: categoryId, identityConfirmed: false }, productName: null, manufacturer: null });
      if (!Number.isInteger(result.id) || result.id <= 0) throw new Error(workbenchText.invalidMetadata[language]);
      id = result.id;
      void utils.leed.workspace.invalidate();
      if (!mounted.current) return;
      setSavedId(id);
      const document = await upload.mutateAsync({ materialId: id, filename: file.name, documentType: "datasheet", data });
      void utils.leed.workspace.invalidate();
      if (!mounted.current) return;
      await analyse.mutateAsync({ documentId: document.id, language });
      if (mounted.current) onOpen(id);
    } catch (cause) {
      if (mounted.current) setError(cause instanceof Error ? cause.message : workbenchText.pdfReadError[language]);
    } finally {
      void utils.leed.workspace.invalidate();
      if (id) void utils.leed.materialHistory.invalidate({ materialId: id });
      lock.current = false; if (mounted.current) setBusy(false);
    }
  }
  return <section className="lmw-panel lmw-procurement" aria-labelledby="leed-procurement-title" aria-busy={busy}><p className="lmw-eyebrow">NorthStart · LEED · #{certificationId}</p><h3 id="leed-procurement-title">{t("title")}</h3><p className="lmw-muted">{t("intro")}</p>
    <div className="lmw-form-grid"><label className="lmw-field"><span>{t("category")}</span><select value={categoryId} disabled={busy || !!savedId} onChange={event => { setCategoryId(event.target.value); setConsent(false); }}><option value="">{t("choose")}</option>{LEED_MATERIAL_LIBRARY.map(category => <option key={category.id} value={category.id}>{templateLabel(category, language)}</option>)}</select></label>
      <label className="lmw-field"><span>{t("file")}</span><Input type="file" accept="application/pdf,.pdf" disabled={busy || !!savedId} onChange={event => { const next = event.target.files?.[0]; setFile(null); setConsent(false); setError(""); if (!next) return; if (!next.name.toLowerCase().endsWith(".pdf") || (next.type && next.type !== "application/pdf") || next.size < 1 || next.size > 12 * 1024 * 1024) { setError(workbenchText.pdfInvalid[language]); return; } setFile(next); }} /></label></div>
    {categoryId && <LeedMaterialProcurementRequirements categoryId={categoryId} certificationId={certificationId} version={version} credits={credits} language={language} />}
    <p className="lmw-muted">{t("privacy")}</p><label className="lmw-confirm"><input type="checkbox" checked={consent} disabled={busy || !!savedId} onChange={event => setConsent(event.target.checked)} /><span>{t("consent")}</span></label>
    {error && <p role="alert" className="lmw-warning">{error}</p>}{savedId && <p role="status">{t("saved")} · #{savedId}</p>}
    <div className="lmw-actions"><Button type="button" disabled={busy || !!savedId || !categoryId || !file || !consent || !resolveLeedProcurement(categoryId, version, credits, certificationId).supportedVersion} onClick={() => void submit()}><FileUp size={16} aria-hidden="true" />{t(busy ? "busy" : "start")}</Button>{savedId && <Button type="button" variant="outline" disabled={busy} onClick={() => onOpen(savedId)}>{t("open")}</Button>}</div>
  </section>;
}
