import { useEffect, useRef, useState } from "react";
import { AlertTriangle, FileSearch, Loader2, Upload, X } from "lucide-react";
import type {
  DocumentGapResult,
  StandardDefinition,
  StandardRequirement,
} from "@shared/standards-types";
import { trpc } from "@/lib/trpc";
import { useLanguage } from "@/contexts/LanguageContext";
import { standardsText } from "@/lib/standards-ui-text";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "./StandardsPrimitives";
import { scoreDocumentFindings } from "@shared/standards-document-score";
import { StandardsDocumentScore } from "./StandardsDocumentScore";
import { getDocumentReviewCopy } from "./standards-document-review-text";

export function StandardsAnalysis({
  projectId,
  standard,
  requirement,
  canWrite,
}: {
  projectId: number | null;
  standard: StandardDefinition;
  requirement: StandardRequirement;
  canWrite: boolean;
}) {
  const { language } = useLanguage();
  const text = standardsText(language);
  const [content, setContent] = useState("");
  const [consent, setConsent] = useState(false);
  const [result, setResult] = useState<DocumentGapResult | null>(null);
  const [message, setMessage] = useState("");
  const [error, setError] = useState<"pdf" | "extract" | "analyse" | "inactive" | null>(
    null
  );
  const fileRef = useRef<HTMLInputElement>(null);
  // Invalidate old asynchronous responses whenever content or the active target changes.
  const generation = useRef(0);
  const analyse = trpc.standards.analyse.useMutation();
  const extract = trpc.standards.extractPdf.useMutation();
  const busy = analyse.isPending || extract.isPending;
  useEffect(() => {
    generation.current++;
    setResult(null);
    setMessage("");
    setError(null);
    setConsent(false);
  }, [standard.id, requirement.id, projectId, language, canWrite]);
  useEffect(
    () => () => {
      generation.current++;
    },
    []
  );
  async function upload(file?: File) {
    if (projectId !== null || !file || !canWrite || !consent || busy) return;
    setError(null);
    setMessage("");
    setResult(null);
    if (
      !(
        file.type === "application/pdf" ||
        file.name.toLowerCase().endsWith(".pdf")
      ) ||
      file.size > 6 * 1024 * 1024
    ) {
      setError("pdf");
      return;
    }
    const request = ++generation.current;
    try {
      const data = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () =>
          typeof reader.result === "string"
            ? resolve(reader.result.split(",")[1] || "")
            : reject(new Error("PDF_READ"));
        reader.onerror = () => reject(new Error("PDF_READ"));
        reader.readAsDataURL(file);
      });
      const output = await extract.mutateAsync({
        projectId: null,
        data,
        filename: file.name,
      });
      if (request !== generation.current) return;
      setContent(output.text);
      setMessage(text("extracted", { pages: output.pages }));
      if (!output.text.trim()) setError("extract");
    } catch {
      if (request === generation.current) setError("extract");
    } finally {
      if (fileRef.current) fileRef.current.value = "";
    }
  }
  async function run() {
    if (
      projectId !== null ||
      !canWrite ||
      !consent ||
      content.trim().length < 30 ||
      busy
    )
      return;
    const request = ++generation.current;
    setError(null);
    setResult(null);
    setMessage("");
    try {
      const output = await analyse.mutateAsync({
        projectId: null,
        standardId: standard.id,
        requirementId: requirement.id,
        text: content,
        language: language === "en" ? "en" : "pt",
      });
      if (request === generation.current) setResult(output);
    } catch (failure) {
      const code = (failure as { data?: { code?: string } })?.data?.code;
      if (request === generation.current) setError(code === "PRECONDITION_FAILED" ? "inactive" : "analyse");
    }
  }
  return (
    <section className="space-y-5" aria-label={text("analysisTitle")}>
      <div className="standards-notice">
        <FileSearch aria-hidden className="mt-0.5 size-5 shrink-0" />
        <div>
          <p className="font-semibold">{text("analysisTitle")}</p>
          <p className="mt-1 text-xs">{text("corporateScope")}</p>
          <p className="mt-2 text-sm leading-6">{text("analysisNotice")}</p>
          <p className="mt-2 text-xs leading-5">{text("analysisLimit")}</p>
        </div>
      </div>
      {!canWrite ? (
        <EmptyState
          title={text("readOnly")}
          description={text("readOnlyNote")}
        />
      ) : (
        <>
          <label className="flex cursor-pointer items-start gap-3 rounded-xl border bg-muted/20 p-4 text-sm">
            <Checkbox
              checked={consent}
              disabled={busy}
              onCheckedChange={checked => setConsent(checked === true)}
              className="mt-0.5"
            />
            <span>{text("aiConsent")}</span>
          </label>
          <div className="flex flex-wrap items-center gap-3">
            <Button
              variant="outline"
              disabled={!consent || busy}
              onClick={() => fileRef.current?.click()}
            >
              {extract.isPending ? (
                <Loader2 className="size-4 animate-spin" />
              ) : (
                <Upload className="size-4" />
              )}
              {text(extract.isPending ? "extracting" : "uploadPdf")}
            </Button>
            <span className="text-xs text-muted-foreground">
              {text("pdfLimit")}
            </span>
            <input
              ref={fileRef}
              type="file"
              accept="application/pdf,.pdf"
              className="sr-only"
              aria-label={text("uploadPdf")}
              disabled={!consent || busy}
              onChange={e => void upload(e.target.files?.[0])}
            />
          </div>
          <div>
            <label
              htmlFor="standards-analysis-text"
              className="standards-field-label"
            >
              {text("pasteText")}
            </label>
            <Textarea
              id="standards-analysis-text"
              value={content}
              maxLength={45000}
              disabled={busy}
              onChange={e => {
                generation.current++;
                setContent(e.target.value);
                setResult(null);
                setMessage("");
                setError(null);
              }}
              placeholder={text("pastePlaceholder")}
              className="min-h-52 bg-background text-sm leading-6"
            />
            <p className="mt-2 text-right text-xs text-muted-foreground">
              {content.length.toLocaleString(language)} / 45,000{" "}
              {text("textLength")}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button
              onClick={() => void run()}
              disabled={!consent || busy || content.trim().length < 30}
            >
              {analyse.isPending ? (
                <Loader2 className="size-4 animate-spin" />
              ) : (
                <FileSearch className="size-4" />
              )}
              {text(analyse.isPending ? "analysing" : "runAnalysis")}
            </Button>
            <Button
              variant="ghost"
              disabled={busy || (!content && !result)}
              onClick={() => {
                generation.current++;
                setContent("");
                setResult(null);
                setMessage("");
                setError(null);
                setConsent(false);
              }}
            >
              <X className="size-4" />
              {text("clearAnalysis")}
            </Button>
          </div>
        </>
      )}
      {message && (
        <p role="status" className="text-sm text-primary">
          {message}
        </p>
      )}
      {error && (
        <div role="alert" className="standards-error flex items-start gap-2">
          <AlertTriangle className="mt-0.5 size-4 shrink-0" />
          <span>
            {error === "inactive" ? getDocumentReviewCopy(language).aiInactive : text(
              error === "pdf"
                ? "invalidPdf"
                : error === "extract"
                  ? "extractionError"
                  : "analysisError"
            )}
          </span>
        </div>
      )}
      {result ? (
        <div className="space-y-4" aria-live="polite">
          {result.findings.length > 0 && (
            <StandardsDocumentScore
              value={scoreDocumentFindings(result.findings).value}
              label={getDocumentReviewCopy(language).singleScore}
              language={language}
              total={result.findings.length}
            />
          )}
          <p className="document-review-rubric">
            {getDocumentReviewCopy(language).rubric}
          </p>
          <div className="rounded-xl border bg-card p-5">
            <h4 className="font-semibold">{text("summary")}</h4>
            <p className="mt-2 whitespace-pre-wrap text-sm leading-6">
              {result.summary}
            </p>
          </div>
          {result.findings.map((finding, index) => (
            <article key={index} className="rounded-xl border bg-card p-5">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <h4 className="max-w-[80%] text-sm font-semibold">
                  {finding.item}
                </h4>
                <Badge
                  variant="outline"
                  className={`standards-outcome-${finding.outcome}`}
                >
                  {text(
                    finding.outcome === "missing"
                      ? "missingOutcome"
                      : finding.outcome
                  )}
                </Badge>
              </div>
              <p className="standards-field-label mt-4">{text("quote")}</p>
              {finding.quote ? (
                <blockquote className="border-l-2 border-primary/35 bg-muted/30 px-4 py-3 text-sm leading-6">
                  {finding.quote}
                </blockquote>
              ) : (
                <p className="text-sm text-muted-foreground">
                  {text("noQuote")}
                </p>
              )}
              <p className="standards-field-label mt-4">{text("nextAction")}</p>
              <p className="text-sm leading-6">{finding.action}</p>
            </article>
          ))}
          <div className="standards-notice text-xs leading-6">
            {result.limitation}
          </div>
        </div>
      ) : (
        canWrite &&
        !busy &&
        !error && (
          <p className="text-sm leading-6 text-muted-foreground">
            {text("analysisEmpty")}
          </p>
        )
      )}
    </section>
  );
}
