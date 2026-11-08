import { useEffect, useRef, useState, type ChangeEvent } from "react";
import { LeedManualDocumentReview } from "./LeedManualDocumentReview";
import { FileSearch, Loader2, Download } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { trpc } from "@/lib/trpc";
import { toast } from "sonner";
import type { MaterialGuide } from "@shared/leed-material-guides";
import { WorkbenchField } from "./LeedMaterialRecordForm";
import { LeedMaterialAnalysisMatrix } from "./LeedMaterialAnalysisMatrix";
import { privateDocumentUrl, procurementReviewScope } from "./leed-material-analysis-view";
import { submissionText } from "./leed-material-submission-text";
import { csvRows, parseRecordJson, workbenchText as text, type WorkbenchLanguage } from "./leed-material-workbench-text";
import { MaterialIdentityCard, MaterialSubmissionSteps } from "./LeedMaterialSubmission";
import { LeedAsBuiltReviewHeader } from "./LeedAsBuiltReviewHeader";
import { asBuiltText } from "./leed-as-built-text";
import { currentReviewDocuments, installationTraceabilityComplete } from "./leed-as-built-view";
import { readLeedMaterialMetadata } from "@shared/leed-material-record";
import { LeedMaterialExtractionConfirmation } from "./LeedMaterialExtractionConfirmation";
import { LeedMaterialProcurementRequirements } from "./LeedMaterialProcurement";
export { validatedAnalysisChecks } from "./leed-material-analysis-view";

type DocType = "datasheet" | "epd" | "hpd" | "sds" | "declaration" | "test_report" | "other";
type HumanStatus = "conform" | "non_conform" | "evidence_pending" | "not_applicable";
const documentTypes: DocType[] = ["datasheet", "epd", "hpd", "sds", "declaration", "test_report", "other"];
const humanStatuses: HumanStatus[] = ["evidence_pending", "conform", "non_conform", "not_applicable"];
export function downloadMaterialCsv(filename: string, rows: unknown[][]) {
  const url = URL.createObjectURL(new Blob([csvRows(rows)], { type: "text/csv;charset=utf-8;" }));
  const anchor = window.document.createElement("a"); anchor.href = url; anchor.download = filename; anchor.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
function pdfBase64(file: File) {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => typeof reader.result === "string" ? resolve(reader.result.split(",")[1] || "") : reject(new Error());
    reader.onerror = () => reject(new Error()); reader.readAsDataURL(file);
  });
}
export function LeedMaterialEvidence({ material, documents, guides, language, leedSystem, certificationId, onEditIdentity, credits, certification }: { material: any; documents: any[]; guides: MaterialGuide[]; language: WorkbenchLanguage; leedSystem?: string; certificationId?: number; onEditIdentity?: () => void; credits?: any[]; certification?: any }) {
  const t = (key: keyof typeof text) => text[key][language];
  const s = (key: keyof typeof submissionText) => submissionText[key][language];
  const a = (key: keyof typeof asBuiltText) => asBuiltText[key][language];
  const [documentType, setDocumentType] = useState<DocType>("datasheet");
  const destinationId = certificationId ?? material.certificationId;
  const identityComplete = typeof material.productName === "string" && !!material.productName.trim() && typeof material.manufacturer === "string" && !!material.manufacturer.trim();
  const savedDestination = Number.isInteger(material.id) && material.id > 0 && Number.isInteger(destinationId) && destinationId > 0 && (material.certificationId == null || material.certificationId === destinationId);
  const categoryId = readLeedMaterialMetadata(material.metadataJson)?.procurementCategoryId;
  // A procurement category is not product identity or installation evidence.
  const canAttach = (identityComplete || !!categoryId) && savedDestination;
  const scope = JSON.stringify([material.id, destinationId, material.productName, material.manufacturer, material.sourceReferenceUrl, material.metadataJson, material.creditIdsJson, leedSystem, credits?.map(c => [c.id, c.requirements])]);
  const currentScope = useRef(scope);
  const selectionRevision = useRef(0);
  if (currentScope.current !== scope) { currentScope.current = scope; selectionRevision.current += 1; }
  const mounted = useRef(true);
  const fileInput = useRef<HTMLInputElement>(null);
  const [pendingFile, setPendingFile] = useState<{ file: File; materialId: number; scope: string } | null>(null);
  const pending = pendingFile?.scope === scope ? pendingFile : null;
  const [readingFile, setReadingFile] = useState(false);
  const [operationError, setOperationError] = useState("");
  const [analysisBusyId, setAnalysisBusyId] = useState<number | null>(null);
  const [localDocuments, setLocalDocuments] = useState<Record<number, any>>({});
  const [uploaded, setUploaded] = useState(false);
  const uploadLock = useRef(false);
  const analysisLock = useRef(false);
  const [decision, setDecision] = useState<HumanStatus | "">("");
  const [conclusion, setConclusion] = useState("");
  const [reference, setReference] = useState("");
  const [confirmed, setConfirmed] = useState(false);
  const [decisionDocumentIds, setDecisionDocumentIds] = useState<number[]>([]);
  const utils = trpc.useUtils();
  const refresh = (materialId = material.id) => { void utils.leed.workspace.invalidate(); void utils.leed.materialHistory.invalidate({ materialId }); };
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  useEffect(() => {
    setPendingFile(null); setDocumentType("datasheet"); setReadingFile(false); setOperationError(""); setUploaded(false); setLocalDocuments({});
    setAnalysisBusyId(null); uploadLock.current = false; analysisLock.current = false;
    setDecision(""); setConclusion(""); setReference(""); setConfirmed(false);
    setDecisionDocumentIds([]);
    if (fileInput.current) fileInput.current.value = "";
  }, [scope]);
  useEffect(() => {
    setLocalDocuments(current => {
      const synced = Object.keys(current).filter(id => {
        const remote = documents.find(document => String(document.id) === id);
        return remote && remote.analysisStatus === current[Number(id)].analysisStatus && (remote.analysisJson ?? null) === (current[Number(id)].analysisJson ?? null);
      });
      if (!synced.length) return current;
      const next = { ...current }; synced.forEach(id => delete next[Number(id)]); return next;
    });
  }, [documents]);
  const upload = trpc.leed.uploadMaterialDocument.useMutation({ onSuccess: (result, input) => {
    // The authorized API returns the ID of the saved document, never a generated inventory item.
    const fileKey = result.url.startsWith("/api/storage/object/") ? result.url.slice("/api/storage/object/".length) : undefined;
    refresh(input.materialId);
    if (!mounted.current || currentScope.current !== scope || input.materialId !== material.id) return;
    setLocalDocuments(current => ({ ...current, [result.id]: { id: result.id, materialId: input.materialId, filename: result.filename, fileKey, documentType: input.documentType, analysisStatus: "not_requested", analysisJson: null } }));
    setDecision(""); setConclusion(""); setReference(""); setConfirmed(false); setDecisionDocumentIds([]); setPendingFile(null); setUploaded(true); setReadingFile(false); uploadLock.current = false; toast.success(t("uploaded"));
  }, onError: error => { if (!mounted.current || currentScope.current !== scope) return; uploadLock.current = false; setReadingFile(false); setOperationError(error.message); toast.error(error.message); } });
  const analyse = trpc.leed.analyseMaterialDocument.useMutation({ onSuccess: (result, input) => {
    // The backend stores review and an analysis_completed history record before responding.
    if (!mounted.current || currentScope.current !== scope) return;
    setLocalDocuments(current => ({ ...current, [input.documentId]: { ...(documents.find(document => document.id === input.documentId) ?? {}), ...current[input.documentId], id: input.documentId, analysisStatus: "completed", analysisJson: JSON.stringify(result.review), analysedAt: undefined } }));
    analysisLock.current = false; setAnalysisBusyId(null); toast.success(t("analysisDone")); refresh();
  }, onError: (error, input) => {
    if (!mounted.current || currentScope.current !== scope) return;
    const inactive = error.data?.code === "PRECONDITION_FAILED";
    const message = inactive
      ? language === "en"
        ? "AI analysis is not enabled. You can continue manual review and record pending evidence, non-conformity or justified non-applicability. Conformity requires eligible current analysis."
        : "A análise por IA não está ativa. Pode continuar a revisão manual e registar pendência, não conformidade ou não aplicabilidade fundamentada. A conformidade exige análise atual elegível."
      : error.message;
    if (!inactive) setLocalDocuments(current => ({ ...current, [input.documentId]: { ...(documents.find(document => document.id === input.documentId) ?? {}), ...current[input.documentId], id: input.documentId, analysisStatus: "failed" } }));
    analysisLock.current = false; setAnalysisBusyId(null); setOperationError(message); toast.error(message); refresh();
  } });
  const review = trpc.leed.reviewMaterial.useMutation({ onSuccess: () => { toast.success(t("reviewed")); setDecision(""); setConclusion(""); setReference(""); setConfirmed(false); refresh(); }, onError: error => toast.error(error.message) });
  function choosePdf(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]; event.target.value = ""; if (!file || uploadLock.current || upload.isPending) return;
    setPendingFile(null);
    if (!canAttach) { setOperationError(s(identityComplete ? "destinationMissing" : "identityMissing")); return; }
    setOperationError(""); setUploaded(false);
    if (!file.name.toLowerCase().endsWith(".pdf") || (file.type && file.type !== "application/pdf") || file.size < 1 || file.size > 12 * 1024 * 1024) { setOperationError(t("pdfInvalid")); toast.error(t("pdfInvalid")); return; }
    setPendingFile({ file, materialId: material.id, scope });
  }
  async function uploadPdf() {
    if (!pending || !canAttach || uploadLock.current || upload.isPending || pending.materialId !== material.id) return;
    const chosen = pending;
    const chosenType = documentType;
    const chosenRevision = selectionRevision.current;
    setOperationError(""); setUploaded(false);
    uploadLock.current = true; setReadingFile(true);
    try {
      const data = await pdfBase64(chosen.file);
      // Selection changes and unmounts invalidate the chosen file before any API call.
      if (!mounted.current || currentScope.current !== chosen.scope || selectionRevision.current !== chosenRevision) return;
      upload.mutate({ materialId: chosen.materialId, documentType: chosenType, filename: chosen.file.name, data });
    } catch {
      if (!mounted.current || currentScope.current !== chosen.scope || selectionRevision.current !== chosenRevision) return;
      uploadLock.current = false; setReadingFile(false); setOperationError(t("pdfReadError")); toast.error(t("pdfReadError"));
    }
  }
  function analyseDocument(documentId: number) {
    if (analysisLock.current || analyse.isPending) return;
    analysisLock.current = true; setAnalysisBusyId(documentId); setOperationError("");
    analyse.mutate({ documentId, language });
  }
  const merged = new Map(documents.filter(document => document.materialId == null || document.materialId === material.id).map(document => [document.id, document]));
  Object.values(localDocuments).forEach(document => {
    if (document.materialId != null && document.materialId !== material.id) return;
    const remote = merged.get(document.id);
    // Once workspace contains this persisted result, prefer its server timestamp and metadata.
    if (!remote || remote.analysisStatus !== document.analysisStatus || remote.analysisJson !== document.analysisJson) merged.set(document.id, { ...remote, ...document });
  });
  const visibleDocuments = Array.from(merged.values());
  const conclusionWithEvidence = `${conclusion.trim()}\n\n${t("evidenceRef")}: ${reference.trim()}`;
  const applicability = procurementReviewScope(material, leedSystem ?? "", credits);
  const currentDocuments = applicability.excludedIds.length ? [] : currentReviewDocuments(material, visibleDocuments, leedSystem ?? "", credits, certification);
  const selectedCurrentIds = decisionDocumentIds.filter(id => currentDocuments.some(d => d.id === id));
  const canConform = installationTraceabilityComplete(material) && selectedCurrentIds.length > 0 && analysisBusyId === null && !visibleDocuments.some(d => d.analysisStatus === "queued");
  const canReview = !!decision && conclusion.trim().length >= 15 && !!reference.trim() && confirmed && (decision !== "conform" || canConform);
  return <div className="lmw lmw-detail-stack"><LeedAsBuiltReviewHeader material={material} documents={visibleDocuments} version={leedSystem ?? ""} credits={credits} certification={certification} language={language} onEdit={onEditIdentity} /><section className="lmw-panel lmw-documents-panel" aria-busy={readingFile || upload.isPending || analysisBusyId !== null}><h3>{t("documents")}</h3>
    {categoryId && <LeedMaterialProcurementRequirements categoryId={categoryId} certificationId={destinationId} version={leedSystem ?? ""} credits={credits ?? []} language={language} />}
    <div className="lmw-upload-context"><MaterialSubmissionSteps language={language} current={canAttach ? 3 : 2} /><MaterialIdentityCard material={material} certificationId={destinationId} leedSystem={leedSystem} language={language} association />
    {!canAttach && <div className="lmw-identity-required"><p>{s(identityComplete ? "destinationMissing" : "identityMissing")}</p>{onEditIdentity && <Button type="button" variant="outline" onClick={onEditIdentity}>{s("editIdentity")}</Button>}</div>}
    <div className="lmw-upload"><WorkbenchField label={t("docType")}><select value={documentType} onChange={event => setDocumentType(event.target.value as DocType)} disabled={!canAttach || upload.isPending || readingFile}>{documentTypes.map(type => <option key={type} value={type}>{t(type)}</option>)}</select></WorkbenchField>
      <WorkbenchField label={t("upload")}><Input ref={fileInput} key={scope} type="file" accept="application/pdf,.pdf" onChange={choosePdf} disabled={!canAttach || upload.isPending || readingFile} /></WorkbenchField>
    </div>
    {pending && <div className="lmw-pending-file" role="status"><p><strong>{s("pendingFile")}: {pending.file.name}</strong></p><p>{s("savedMaterialId")}: #{pending.materialId} · {s("documentRole")}: {t(documentType)} · {s("destination")} #{destinationId}</p>
      <div className="lmw-actions"><Button type="button" variant="outline" disabled={readingFile || upload.isPending} onClick={() => setPendingFile(null)}>{s("removePending")}</Button><Button type="button" disabled={!canAttach || readingFile || upload.isPending} onClick={() => void uploadPdf()}>{s("confirmUpload")}</Button></div></div>}
    </div><p className="lmw-muted">{asBuiltText.scanPolicy[language]}</p><details className="lmw-pdf-help"><summary>{s("pdfRequirements")}</summary><p className="lmw-muted">{s("pdfOnly")}</p><p className="lmw-muted">{t("pdfHelp")}</p></details>
    {(readingFile || upload.isPending) && <p role="status" className="lmw-operation"><Loader2 size={16} className="animate-spin" aria-hidden="true" />{s("uploading")}</p>}
    {uploaded && <p role="status">{s("uploadReady")}</p>}
    {operationError && <p role="alert" className="lmw-warning">{operationError}</p>}
    {visibleDocuments.length === 0 && <p className="lmw-empty">{s("noDocumentMatch")}</p>}
    {visibleDocuments.map(document => { const url = privateDocumentUrl(document.fileKey); const busy = analysisBusyId === document.id || document.analysisStatus === "queued";
      const analysis = parseRecordJson(document.analysisJson); const extractedIdentity = parseRecordJson(analysis?.epdSnapshot);
      return <article className="lmw-document" key={document.id}><div className="lmw-actions"><div><strong>{document.filename}</strong>
        <p className="lmw-muted">{s("sourceFile")}: {document.filename} · PDF #{document.id} · {s("documentRole")}: {documentTypes.includes(document.documentType) ? t(document.documentType as DocType) : document.documentType}</p>
        <p className="lmw-document-identity">{s("registeredIdentity")}: {material.elementName} · {material.productName || t("unset")} · {material.manufacturer || t("unset")} / {s("dossier")} #{material.id}</p>
        <p className="lmw-muted">{s("destination")} #{destinationId || t("unset")} · {s("currentVersion")}: {leedSystem || t("unset")} · {t("analysisVersion")}: {analysis?.version || t("unset")}</p>
        {extractedIdentity && <p className="lmw-muted">{s("sourceIdentity")}: {extractedIdentity.productName || t("unset")} · {extractedIdentity.manufacturer || t("unset")}</p>}
      </div><Button type="button" variant="outline" size="sm" disabled={analyse.isPending || analysisBusyId !== null || document.analysisStatus === "queued"} onClick={() => analyseDocument(document.id)}>
        {busy ? <Loader2 size={16} className="animate-spin" aria-hidden="true" /> : <FileSearch size={16} aria-hidden="true" />}{t(busy ? "analysing" : "analyse")}
      </Button></div>
        <p className="lmw-muted">{s("privateSaved")}</p><details><summary>{s("privatePath")}</summary><code className="lmw-private-path">{document.fileKey || t("unset")}</code></details>
        {url && <a href={url} target="_blank" rel="noopener noreferrer" className="lmw-link lmw-download"><Download size={14} aria-hidden="true" />{s("download")}</a>}
        {busy && <p role="status">{s("processing")}</p>}
        {categoryId && analysis && <details key={`${document.id}:${scope}:identity`}><summary>{language === "en" ? "Review and confirm extracted identity" : "Rever e confirmar identidade extraída"}</summary><LeedMaterialExtractionConfirmation key={`${document.id}:${document.analysisJson}:${scope}`} document={busy ? { ...document, analysisStatus: "queued" } : document} material={material} version={leedSystem ?? ""} credits={credits} certification={certification} language={language} /></details>}
        <LeedManualDocumentReview key={`${scope}:${document.id}`} document={document} material={material} certification={certification} credits={credits ?? []} language={language} />
        <details><summary>4 · {s("stepVerify")} — {t("matrix")}</summary><LeedMaterialAnalysisMatrix document={busy ? { ...document, analysisStatus: "queued" } : document} material={material} guides={guides} language={language} leedSystem={leedSystem} credits={credits} certification={certification} /></details>
      </article>;
    })}
    {!visibleDocuments.length && <details><summary>{t("matrix")}</summary><LeedMaterialAnalysisMatrix document={{ analysisStatus: "not_requested", filename: "" }} material={material} guides={guides} language={language} leedSystem={leedSystem} credits={credits} certification={certification} /></details>}
    <p className="lmw-muted lmw-advisory-footnote">{s("advisory")}</p>
  </section><details className="lmw-panel lmw-human-decision"><summary>{a("decision")}</summary><p className="lmw-muted">{t("humanHelp")}</p><p className="lmw-muted">{a("decisionHelp")}</p><fieldset><legend>{a("decisionDocument")}</legend>{!currentDocuments.length && <p className="lmw-muted">{a("noCurrent")}</p>}{currentDocuments.map(d => <label className="lmw-confirm" key={d.id}><input type="checkbox" checked={selectedCurrentIds.includes(d.id)} onChange={e => setDecisionDocumentIds(current => e.target.checked ? [...current, d.id] : current.filter(id => id !== d.id))} /><span>{d.filename} · {a("fresh")}</span></label>)}</fieldset>
    {material.assessorConclusion && <div className="lmw-prior-note"><strong>{t("humanNote")}</strong><p>{material.assessorConclusion}</p></div>}
    <WorkbenchField label={t("technicalStatus")}><select value={decision} onChange={event => setDecision(event.target.value as HumanStatus | "")}><option value="">{t("chooseDecision")}</option>{humanStatuses.map(status => <option key={status} value={status}>{t(status)}</option>)}</select></WorkbenchField>
    <WorkbenchField label={t("conclusion")}><Textarea maxLength={8500} value={conclusion} onChange={event => setConclusion(event.target.value)} /></WorkbenchField>
    <WorkbenchField label={t("evidenceRef")}><Input maxLength={1000} value={reference} onChange={event => setReference(event.target.value)} /></WorkbenchField>
    <label className="lmw-confirm"><input type="checkbox" checked={confirmed} onChange={event => setConfirmed(event.target.checked)} /><span>{t("evidenceConfirm")}</span></label>
    {decision === "conform" && !canConform && <p role="status" className="lmw-warning">{a("blocked")}</p>}
    <Button type="button" disabled={!canReview || review.isPending} onClick={() => decision && review.mutate({ materialId: material.id, technicalStatus: decision, conclusion: conclusionWithEvidence, documentIds: selectedCurrentIds, evidenceReference: reference.trim(), confirmed })}>{t("recordDecision")}</Button>
  </details><MaterialHistory materialId={material.id} language={language} /></div>;
}
function MaterialHistory({ materialId, language }: { materialId: number; language: WorkbenchLanguage }) {
  const t = (key: keyof typeof text) => text[key][language];
  const history = trpc.leed.materialHistory.useQuery({ materialId });
  // Only this mounted selected-record component loads history.
  const events: any[] = Array.isArray(history.data) ? history.data : [];
  const eventActor = (event: any) => event.actorName ?? (typeof event.actor === "object" ? event.actor?.name ?? event.actor?.id : event.actor) ?? event.actorId ?? t("unset");
  const eventTime = (event: any) => event.occurredAt ?? event.time;
  const formatTime = (value: unknown) => {
    const date = new Date(value as string | number); return Number.isFinite(date.getTime()) ? date.toLocaleString(language === "en" ? "en-GB" : "pt-PT") : t("unset");
  };
  return <section className="lmw-panel"><div className="lmw-actions"><h3>{t("history")}</h3><Button variant="outline" size="sm" disabled={!events.length} onClick={() => downloadMaterialCsv(`leed-material-${materialId}-history.csv`, [
    ["materialId", "eventType", "actor", "time", "snapshotJson"], ...events.map(event => [materialId, event.eventType, eventActor(event), eventTime(event), typeof event.snapshotJson === "string" ? event.snapshotJson : JSON.stringify(event.snapshotJson ?? {})]),
  ])}>{t("exportHistory")}</Button></div><p className="lmw-muted">{t("historyHelp")}</p>
    {history.isLoading ? <p role="status">{t("loading")}</p> : history.error ? <div role="alert"><p>{history.error.message}</p><Button variant="outline" size="sm" onClick={() => void history.refetch()}>{t("retry")}</Button></div> : !events.length ? <p>{t("noHistory")}</p> : <ol className="lmw-history">
      {events.map((event, index) => <li key={event.id ?? index}><div className="lmw-actions"><strong>{event.eventType in text ? t(event.eventType as keyof typeof text) : event.eventType}</strong><time>{formatTime(eventTime(event))}</time></div><p className="lmw-muted">{eventActor(event)}</p>
        <details><summary>{t("historySnapshot")}</summary><pre>{JSON.stringify(parseRecordJson(event.snapshotJson) ?? {}, null, 2)}</pre></details>
      </li>)}
    </ol>}
  </section>;
}
