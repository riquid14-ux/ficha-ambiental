import { useEffect, useRef, useState, type ChangeEvent } from "react";
import { FileSearch, Loader2, Download } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { trpc } from "@/lib/trpc";
import { toast } from "sonner";
import type { MaterialGuide } from "@shared/leed-material-guides";
import { WorkbenchField } from "./LeedMaterialRecordForm";
import { LeedMaterialAnalysisMatrix } from "./LeedMaterialAnalysisMatrix";
import { privateDocumentUrl } from "./leed-material-analysis-view";
import { submissionText } from "./leed-material-submission-text";
import { csvRows, parseRecordJson, workbenchText as text, type WorkbenchLanguage } from "./leed-material-workbench-text";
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
export function LeedMaterialEvidence({ material, documents, guides, language, leedSystem }: { material: any; documents: any[]; guides: MaterialGuide[]; language: WorkbenchLanguage; leedSystem?: string }) {
  const t = (key: keyof typeof text) => text[key][language];
  const s = (key: keyof typeof submissionText) => submissionText[key][language];
  const [documentType, setDocumentType] = useState<DocType>("datasheet");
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
  const utils = trpc.useUtils();
  const refresh = () => { void utils.leed.workspace.invalidate(); void utils.leed.materialHistory.invalidate({ materialId: material.id }); };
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
    setLocalDocuments(current => ({ ...current, [result.id]: { id: result.id, materialId: material.id, filename: result.filename, fileKey, documentType: input.documentType, analysisStatus: "not_requested", analysisJson: null } }));
    setUploaded(true); setReadingFile(false); uploadLock.current = false; toast.success(t("uploaded")); refresh();
  }, onError: error => { uploadLock.current = false; setReadingFile(false); setOperationError(error.message); toast.error(error.message); } });
  const analyse = trpc.leed.analyseMaterialDocument.useMutation({ onSuccess: (result, input) => {
    // The backend stores review and an analysis_completed history record before responding.
    setLocalDocuments(current => ({ ...current, [input.documentId]: { ...(documents.find(document => document.id === input.documentId) ?? {}), ...current[input.documentId], id: input.documentId, analysisStatus: "completed", analysisJson: JSON.stringify(result.review), analysedAt: undefined } }));
    analysisLock.current = false; setAnalysisBusyId(null); toast.success(t("analysisDone")); refresh();
  }, onError: (error, input) => {
    setLocalDocuments(current => ({ ...current, [input.documentId]: { ...(documents.find(document => document.id === input.documentId) ?? {}), ...current[input.documentId], id: input.documentId, analysisStatus: "failed" } }));
    analysisLock.current = false; setAnalysisBusyId(null); setOperationError(error.message); toast.error(error.message); refresh();
  } });
  const review = trpc.leed.reviewMaterial.useMutation({ onSuccess: () => { toast.success(t("reviewed")); setDecision(""); setConclusion(""); setReference(""); setConfirmed(false); refresh(); }, onError: error => toast.error(error.message) });
  async function uploadPdf(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]; event.target.value = ""; if (!file || uploadLock.current || upload.isPending) return;
    setOperationError(""); setUploaded(false);
    if (!file.name.toLowerCase().endsWith(".pdf") || (file.type && file.type !== "application/pdf") || file.size < 1 || file.size > 12 * 1024 * 1024) { setOperationError(t("pdfInvalid")); toast.error(t("pdfInvalid")); return; }
    uploadLock.current = true; setReadingFile(true);
    try { upload.mutate({ materialId: material.id, documentType, filename: file.name, data: await pdfBase64(file) }); }
    catch { uploadLock.current = false; setReadingFile(false); setOperationError(t("pdfReadError")); toast.error(t("pdfReadError")); }
  }
  function analyseDocument(documentId: number) {
    if (analysisLock.current || analyse.isPending) return;
    analysisLock.current = true; setAnalysisBusyId(documentId); setOperationError("");
    analyse.mutate({ documentId, language });
  }
  const merged = new Map(documents.map(document => [document.id, document]));
  Object.values(localDocuments).forEach(document => {
    const remote = merged.get(document.id);
    // Once workspace contains this persisted result, prefer its server timestamp and metadata.
    if (!remote || remote.analysisStatus !== document.analysisStatus || remote.analysisJson !== document.analysisJson) merged.set(document.id, { ...remote, ...document });
  });
  const visibleDocuments = Array.from(merged.values());
  const conclusionWithEvidence = `${conclusion.trim()}\n\n${t("evidenceRef")}: ${reference.trim()}`;
  const canReview = !!decision && conclusion.trim().length >= 15 && !!reference.trim() && confirmed && (decision !== "conform" || visibleDocuments.length > 0);
  return <div className="lmw-detail-stack"><section className="lmw-panel" aria-busy={readingFile || upload.isPending || analysisBusyId !== null}><h3>{t("documents")}</h3>
    {(!material.productName?.trim() || !material.manufacturer?.trim()) && <p className="lmw-warning">{s("identityMissing")}</p>}
    <div className="lmw-upload"><WorkbenchField label={t("docType")}><select value={documentType} onChange={event => setDocumentType(event.target.value as DocType)} disabled={upload.isPending || readingFile}>{documentTypes.map(type => <option key={type} value={type}>{t(type)}</option>)}</select></WorkbenchField>
      <WorkbenchField label={t("upload")}><Input type="file" accept="application/pdf,.pdf" onChange={uploadPdf} disabled={upload.isPending || readingFile} /></WorkbenchField>
    </div><p className="lmw-muted">{s("pdfOnly")}</p><p className="lmw-muted">{t("pdfHelp")}</p>
    {(readingFile || upload.isPending) && <p role="status" className="lmw-operation"><Loader2 size={16} className="animate-spin" aria-hidden="true" />{s("uploading")}</p>}
    {uploaded && <p role="status">{s("uploadReady")}</p>}
    {operationError && <p role="alert" className="lmw-warning">{operationError}</p>}
    {visibleDocuments.length === 0 && <p className="lmw-empty">{s("noDocumentMatch")}</p>}
    {visibleDocuments.map(document => { const url = privateDocumentUrl(document.fileKey); const busy = analysisBusyId === document.id || document.analysisStatus === "queued";
      return <article className="lmw-document" key={document.id}><div className="lmw-actions"><div><strong>{document.filename}</strong>
        <p className="lmw-muted">{documentTypes.includes(document.documentType) ? t(document.documentType as DocType) : document.documentType} · PDF · #{document.id}</p>
      </div><Button type="button" variant="outline" size="sm" disabled={analyse.isPending || analysisBusyId !== null || document.analysisStatus === "queued"} onClick={() => analyseDocument(document.id)}>
        {busy ? <Loader2 size={16} className="animate-spin" aria-hidden="true" /> : <FileSearch size={16} aria-hidden="true" />}{t(busy ? "analysing" : "analyse")}
      </Button></div>
        <p className="lmw-muted">{s("privateSaved")}</p><details><summary>{s("privatePath")}</summary><code className="lmw-private-path">{document.fileKey || t("unset")}</code></details>
        {url && <a href={url} target="_blank" rel="noopener noreferrer" className="lmw-link lmw-download"><Download size={14} aria-hidden="true" />{s("download")}</a>}
        {busy && <p role="status">{s("processing")}</p>}
        <details open={document.analysisStatus === "completed" || document.analysisStatus === "failed"}><summary>{t("matrix")}</summary><LeedMaterialAnalysisMatrix document={busy ? { ...document, analysisStatus: "queued" } : document} material={material} guides={guides} language={language} leedSystem={leedSystem} /></details>
      </article>;
    })}
  </section><section className="lmw-panel"><h3>{t("human")}</h3><p className="lmw-muted">{t("humanHelp")}</p>
    {material.assessorConclusion && <div className="lmw-prior-note"><strong>{t("humanNote")}</strong><p>{material.assessorConclusion}</p></div>}
    <WorkbenchField label={t("technicalStatus")}><select value={decision} onChange={event => setDecision(event.target.value as HumanStatus | "")}><option value="">{t("chooseDecision")}</option>{humanStatuses.map(status => <option key={status} value={status}>{t(status)}</option>)}</select></WorkbenchField>
    <WorkbenchField label={t("conclusion")}><Textarea maxLength={8500} value={conclusion} onChange={event => setConclusion(event.target.value)} /></WorkbenchField>
    <WorkbenchField label={t("evidenceRef")}><Input maxLength={1000} value={reference} onChange={event => setReference(event.target.value)} /></WorkbenchField>
    <label className="lmw-confirm"><input type="checkbox" checked={confirmed} onChange={event => setConfirmed(event.target.checked)} /><span>{t("evidenceConfirm")}</span></label>
    <Button type="button" disabled={!canReview || review.isPending} onClick={() => decision && review.mutate({ materialId: material.id, technicalStatus: decision, conclusion: conclusionWithEvidence })}>{t("recordDecision")}</Button>
  </section><MaterialHistory materialId={material.id} language={language} /></div>;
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
