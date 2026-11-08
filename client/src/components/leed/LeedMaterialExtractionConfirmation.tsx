import React, { useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { trpc } from "@/lib/trpc";
import { isMaterialAnalysisCurrent } from "@shared/leed-as-built";
import { leedMaterialExtractionSchema } from "@shared/leed-material-procurement";
import { readLeedMaterialMetadata } from "@shared/leed-material-record";
import { parseRecordJson, workbenchText, type WorkbenchLanguage } from "./leed-material-workbench-text";
import { procurementText as text } from "./leed-material-procurement-text";
import { privateDocumentUrl } from "./leed-material-analysis-view";
import { asBuiltText } from "./leed-as-built-text";

export function LeedMaterialExtractionConfirmation({ document, material, version, credits, language, certification }: { document: any; material: any; version: string; credits?: any[]; certification?: any; language: WorkbenchLanguage }) {
  const t = (key: keyof typeof text) => text[key][language];
  const analysis = parseRecordJson(document.analysisJson);
  const result = leedMaterialExtractionSchema.safeParse(analysis?.materialExtraction);
  const extraction = result.success ? result.data : null;
  const current = document.analysisStatus === "completed" && isMaterialAnalysisCurrent(analysis, material, version, credits, certification);
  const [productName, setProductName] = useState(extraction?.productName.value ?? material.productName ?? "");
  const [manufacturer, setManufacturer] = useState(extraction?.manufacturer.value ?? material.manufacturer ?? "");
  const [confirmed, setConfirmed] = useState(false);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);
  const lock = useRef(false);
  const utils = trpc.useUtils();
  const update = trpc.leed.updateMaterial.useMutation({ onSuccess: () => { setSaved(true); void utils.leed.workspace.invalidate(); void utils.leed.materialHistory.invalidate({ materialId: material.id }); }, onError: cause => { lock.current = false; setError(cause.message); } });
  const url = privateDocumentUrl(document.fileKey);
  function save() {
    if (!current || saved || lock.current || !confirmed || !productName.trim() || !manufacturer.trim()) return;
    const metadata = { ...(readLeedMaterialMetadata(material.metadataJson) ?? {}), identityConfirmed: true };
    if (extraction?.productGrade.value && extraction.productGrade.value.length <= 255) metadata.productGrade = extraction.productGrade.value;
    if (extraction?.reference.value) metadata.reference = extraction.reference.value;
    if (extraction?.documentRevision.value && extraction.documentRevision.value.length <= 120) metadata.documentRevision = extraction.documentRevision.value;
    lock.current = true; setError(""); update.mutate({ materialId: material.id, productName: productName.trim(), manufacturer: manufacturer.trim(), metadata });
  }
  return <section className="lmw-panel"><h4>{t("confirmTitle")}</h4><p className="lmw-muted">{t("confirmHelp")}</p>
    {extraction ? <div className="lmw-procurement-literal">{Object.entries(extraction).map(([key, field]) => <article key={key}><strong>{key === "documentRevision" ? asBuiltText.documentRevision[language] : key === "reference" ? workbenchText.sourceReferenceUrl[language] : workbenchText[key as "productName" | "manufacturer" | "productGrade"][language]}</strong><p>{field.value || workbenchText.unset[language]}</p>{field.citations.map((citation, index) => <blockquote key={index}>{url ? <a href={`${url}#page=${citation.page}`} target="_blank" rel="noopener noreferrer" className="lmw-link">{document.filename} · p. {citation.page}</a> : <strong>{document.filename} · p. {citation.page}</strong>}<p>“{citation.quote}”</p></blockquote>)}</article>)}</div> : <p className="lmw-muted">{t("extractionEmpty")}</p>}
    {current && <><div className="lmw-form-grid"><label className="lmw-field"><span>{workbenchText.productName[language]}</span><Input maxLength={500} value={productName} disabled={saved || update.isPending} onChange={event => { setProductName(event.target.value); setConfirmed(false); }} /></label><label className="lmw-field"><span>{workbenchText.manufacturer[language]}</span><Input maxLength={255} value={manufacturer} disabled={saved || update.isPending} onChange={event => { setManufacturer(event.target.value); setConfirmed(false); }} /></label></div><label className="lmw-confirm"><input type="checkbox" checked={confirmed} disabled={saved || update.isPending} onChange={event => setConfirmed(event.target.checked)} /><span>{t("extractedConfirm")}</span></label><Button type="button" disabled={saved || update.isPending || !confirmed || !productName.trim() || !manufacturer.trim()} onClick={save}>{t("confirmSave")}</Button></>}
    {saved && <p role="status">{workbenchText.saved[language]} · {t("confirmHelp")}</p>}{error && <p role="alert" className="lmw-warning">{error}</p>}
    </section>;
}
