import { useState, type ChangeEvent } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { trpc } from "@/lib/trpc";
import { toast } from "sonner";
import { leedMaterialCheckSchema, type LeedMaterialCheck } from "@shared/leed-material-record";
import type { MaterialGuide } from "@shared/leed-material-guides";
import { WorkbenchField } from "./LeedMaterialRecordForm";
import { csvRows, parseRecordJson, workbenchText as text, type WorkbenchLanguage } from "./leed-material-workbench-text";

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
export function validatedAnalysisChecks(analysis: Record<string, any> | null): LeedMaterialCheck[] {
  if (!Array.isArray(analysis?.checks)) return [];
  return analysis.checks.flatMap((value: unknown) => { const result = leedMaterialCheckSchema.safeParse(value); return result.success ? [result.data] : []; });
}
function AnalysisMatrix({ document, guides, language }: { document: any; guides: MaterialGuide[]; language: WorkbenchLanguage }) {
  const t = (key: keyof typeof text) => text[key][language];
  const analysis = parseRecordJson(document.analysisJson);
  const checks = validatedAnalysisChecks(analysis);
  const guideChecks = guides.flatMap(guide => guide.checks);
  const missingChecks = guideChecks.filter(check => !checks.some(result => result.checkId === check.id));
  const legacy = !checks.length && Array.isArray(analysis?.findings) ? analysis.findings.filter((value: any) => typeof value?.claim === "string") : [];
  return <div className="lmw-analysis">
    <p className="lmw-warning">{t("aiWarning")}</p>
    {document.analysisStatus === "failed" ? <p role="alert">{t("failed")}</p> : !analysis ? <p className="lmw-muted">{t(document.analysisStatus === "completed" ? "invalidAnalysis" : "noAnalysis")}</p> : <>
      {typeof analysis.documentSummary === "string" && <p>{analysis.documentSummary}</p>}
      {typeof analysis.version === "string" && <p className="lmw-muted">{t("analysisVersion")}: {analysis.version}</p>}
      <h4>{t("matrix")}</h4><div className="lmw-table-scroll"><table className="lmw-matrix"><thead><tr><th>{t("requirement")}</th><th>{t("evidence")}</th><th>{t("missing")}</th></tr></thead><tbody>
        {checks.map((check, index) => <tr key={`${check.checkId}-${index}`}><td><strong>{check.requirement}</strong><p className="lmw-muted">{check.checkId}</p><p>{t(check.status === "not_applicable" ? "aiNotApplicable" : check.status)}</p></td><td>
          <p>{check.rationale}</p>{check.citations.length ? check.citations.map((citation, i) => <blockquote key={i}><strong>{document.filename} · p. {citation.page}</strong><p>“{citation.quote}”</p></blockquote>) : <p>{t("missingCitation")}</p>}
        </td><td>{check.gaps.length ? <ul>{check.gaps.map((gap, i) => <li key={i}>{gap}</li>)}</ul> : <p>{t("noMissingClaim")}</p>}</td></tr>)}
        {legacy.map((finding: any, i: number) => <tr key={`legacy-${i}`}><td>{typeof finding.relevance === "string" ? finding.relevance : t("noRequirementMatch")}</td><td><p>{finding.claim}</p><blockquote>{typeof finding.sourceReference === "string" && finding.sourceReference.trim() ? finding.sourceReference : t("missingCitation")}</blockquote></td><td>{t("noRequirementMatch")}</td></tr>)}
        {missingChecks.map(check => <tr key={check.id}><td><strong>{check.title[language]}</strong><p className="lmw-muted">{check.detail[language]}</p></td><td>{t("missingCitation")}</td><td>{t("noRequirementMatch")}<p>{check.documents.join(" · ")}</p></td></tr>)}
      </tbody></table></div>
      {Array.isArray(analysis.gaps) && analysis.gaps.length > 0 && <div><h4>{t("gaps")}</h4><ul>{analysis.gaps.filter((gap: unknown) => typeof gap === "string").map((gap: string, i: number) => <li key={i}>{gap}</li>)}</ul></div>}
      {Array.isArray(analysis.missingData) && analysis.missingData.length > 0 && <div><h4>{t("missingData")}</h4><ul>{analysis.missingData.filter((gap: unknown) => typeof gap === "string").map((gap: string, i: number) => <li key={i}>{gap}</li>)}</ul></div>}
    </>}
  </div>;
}
export function LeedMaterialEvidence({ material, documents, guides, language }: { material: any; documents: any[]; guides: MaterialGuide[]; language: WorkbenchLanguage }) {
  const t = (key: keyof typeof text) => text[key][language];
  const [documentType, setDocumentType] = useState<DocType>("other");
  const [readingFile, setReadingFile] = useState(false);
  const [decision, setDecision] = useState<HumanStatus | "">("");
  const [conclusion, setConclusion] = useState("");
  const [reference, setReference] = useState("");
  const [confirmed, setConfirmed] = useState(false);
  const utils = trpc.useUtils();
  const refresh = () => { void utils.leed.workspace.invalidate(); void utils.leed.materialHistory.invalidate({ materialId: material.id }); };
  const upload = trpc.leed.uploadMaterialDocument.useMutation({ onSuccess: () => { toast.success(t("uploaded")); refresh(); }, onError: error => toast.error(error.message) });
  const analyse = trpc.leed.analyseMaterialDocument.useMutation({ onSuccess: () => { toast.success(t("analysisDone")); refresh(); }, onError: error => { toast.error(error.message); refresh(); } });
  const review = trpc.leed.reviewMaterial.useMutation({ onSuccess: () => { toast.success(t("reviewed")); setDecision(""); setConclusion(""); setReference(""); setConfirmed(false); refresh(); }, onError: error => toast.error(error.message) });
  async function uploadPdf(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]; event.target.value = ""; if (!file) return;
    if (!file.name.toLowerCase().endsWith(".pdf") || file.size < 1 || file.size > 12 * 1024 * 1024) { toast.error(t("pdfInvalid")); return; }
    setReadingFile(true);
    try { upload.mutate({ materialId: material.id, documentType, filename: file.name, data: await pdfBase64(file) }); }
    catch { toast.error(t("pdfReadError")); } finally { setReadingFile(false); }
  }
  const conclusionWithEvidence = `${conclusion.trim()}\n\n${t("evidenceRef")}: ${reference.trim()}`;
  const canReview = !!decision && conclusion.trim().length >= 15 && !!reference.trim() && confirmed && (decision !== "conform" || documents.length > 0);
  return <div className="lmw-detail-stack"><section className="lmw-panel"><h3>{t("documents")}</h3>
    <div className="lmw-upload"><WorkbenchField label={t("docType")}><select value={documentType} onChange={event => setDocumentType(event.target.value as DocType)} disabled={upload.isPending || readingFile}>{documentTypes.map(type => <option key={type} value={type}>{t(type)}</option>)}</select></WorkbenchField>
      <WorkbenchField label={t("upload")}><Input type="file" accept="application/pdf,.pdf" onChange={uploadPdf} disabled={upload.isPending || readingFile} /></WorkbenchField>
    </div><p className="lmw-muted">{t("pdfHelp")}</p>
    {documents.length === 0 && <p className="lmw-empty">{t("noDocuments")}</p>}
    {documents.map(document => <article className="lmw-document" key={document.id}><div className="lmw-actions"><div>
      <a href={`/api/storage/object/${String(document.fileKey).split("/").map(encodeURIComponent).join("/")}`} target="_blank" rel="noopener noreferrer" className="lmw-link">{document.filename}</a>
      <p className="lmw-muted">{documentTypes.includes(document.documentType) ? t(document.documentType as DocType) : document.documentType}</p>
    </div><Button type="button" variant="outline" size="sm" disabled={analyse.isPending || document.analysisStatus === "queued"} onClick={() => analyse.mutate({ documentId: document.id, language })}>
      {t((analyse.isPending && analyse.variables?.documentId === document.id) || document.analysisStatus === "queued" ? "analysing" : "analyse")}
    </Button></div><details open={document.analysisStatus === "completed" || document.analysisStatus === "failed"}><summary>{t("matrix")}</summary><AnalysisMatrix document={document} guides={guides} language={language} /></details></article>)}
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
