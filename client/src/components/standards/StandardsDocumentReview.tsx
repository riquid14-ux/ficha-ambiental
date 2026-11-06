import { useEffect, useRef, useState } from "react";
import { Download, FileSearch, Loader2, Upload, X } from "lucide-react";
import type { StandardWorkspace } from "@shared/standards-types";
import {
  findingCredit,
  hasReadableDocumentText,
  type StandardsJointDocumentResult,
} from "@shared/standards-document-score";
import { trpc } from "@/lib/trpc";
import { useLanguage } from "@/contexts/LanguageContext";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Textarea } from "@/components/ui/textarea";
import { StandardsDocumentScore } from "./StandardsDocumentScore";
import {
  documentReviewError,
  getDocumentReviewCopy,
} from "./standards-document-review-text";
import "./standards-document-review.css";

/** Mount only while the corporate ai-review tab is active. No queries or persistence. */
export function StandardsDocumentReview({
  workspace,
  canWrite,
}: {
  workspace: StandardWorkspace;
  canWrite: boolean;
}) {
  const { language } = useLanguage();
  const copy = getDocumentReviewCopy(language);
  const allowed = canWrite && workspace.canWrite && workspace.canRead !== false;
  const [firstId, setFirstId] = useState("");
  const [firstRequirement, setFirstRequirement] = useState("");
  const [secondId, setSecondId] = useState("");
  const [secondRequirement, setSecondRequirement] = useState("");
  const [referenceId, setReferenceId] = useState("");
  const [content, setContent] = useState("");
  const [consent, setConsent] = useState(false);
  const [result, setResult] = useState<StandardsJointDocumentResult | null>(
    null
  );
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [pending, setPending] = useState<"analyse" | "pdf" | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const generation = useRef(0);
  const locked = useRef(false);
  const context = `${language}:${firstId}:${firstRequirement}:${secondId}:${secondRequirement}:${referenceId}:${allowed}`;
  const currentContext = useRef(context);
  currentContext.current = context;
  const analyse = trpc.standards.analyseJoint.useMutation({ gcTime: 0 });
  const extract = trpc.standards.extractPdf.useMutation({ gcTime: 0 });
  const first = workspace.catalog.find(item => item.id === firstId);
  const second = workspace.catalog.find(item => item.id === secondId);
  const firstReq = first?.requirements.find(
    item => item.id === firstRequirement
  );
  const secondReq = second?.requirements.find(
    item => item.id === secondRequirement
  );
  const references = workspace.evidence.filter(
    item => item.projectId === null && item.scopeKey === "corporate"
  );
  const reference = references.find(item => String(item.id) === referenceId);
  const readable = hasReadableDocumentText(content);
  const validTargets =
    !!firstReq && (!secondId || (!!secondReq && secondId !== firstId));
  const busy = pending !== null;
  // Invalidate both provider and PDF responses when targets, language, reference or access change.
  useEffect(() => {
    generation.current++;
    setResult(null);
    setError("");
    setMessage("");
    setConsent(false);
  }, [context]);
  useEffect(
    () => () => {
      generation.current++;
    },
    []
  );
  function invalidate() {
    generation.current++;
    setResult(null);
    setError("");
    setMessage("");
  }
  function clear() {
    invalidate();
    setContent("");
    setConsent(false);
    setReferenceId("");
    setFirstId("");
    setFirstRequirement("");
    setSecondId("");
    setSecondRequirement("");
    if (fileRef.current) fileRef.current.value = "";
    analyse.reset();
    extract.reset();
  }
  async function upload(file?: File) {
    if (!file || !allowed || !consent || locked.current) return;
    invalidate();
    setContent("");
    if (
      !(
        file.type === "application/pdf" ||
        file.name.toLowerCase().endsWith(".pdf")
      ) ||
      file.size > 6 * 1024 * 1024 ||
      !file.size
    ) {
      setError(copy.invalidPdf);
      if (fileRef.current) fileRef.current.value = "";
      return;
    }
    // Never retain an older document if a newly selected PDF cannot be read.
    setContent("");
    const request = ++generation.current;
    const requestContext = context;
    locked.current = true;
    setPending("pdf");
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
      if (
        request !== generation.current ||
        requestContext !== currentContext.current
      )
        return;
      const output = await extract.mutateAsync({
        projectId: null,
        data,
        filename: file.name,
      });
      if (
        request !== generation.current ||
        requestContext !== currentContext.current
      )
        return;
      if (!hasReadableDocumentText(output.text)) {
        setError(copy.noReadable);
        return;
      }
      setContent(output.text);
      setMessage(`${copy.extracted} ${output.pages}`);
    } catch (failure) {
      if (
        request === generation.current &&
        requestContext === currentContext.current
      )
        setError(documentReviewError(failure, language, "extractError"));
    } finally {
      locked.current = false;
      setPending(null);
      extract.reset();
      if (fileRef.current) fileRef.current.value = "";
    }
  }
  async function run() {
    if (
      !allowed ||
      !consent ||
      !readable ||
      !validTargets ||
      content.length > 45000 ||
      locked.current
    )
      return;
    invalidate();
    const request = ++generation.current;
    const requestContext = context;
    locked.current = true;
    setPending("analyse");
    try {
      const targets = [
        { standardId: firstId, requirementId: firstRequirement },
      ];
      if (secondId)
        targets.push({
          standardId: secondId,
          requirementId: secondRequirement,
        });
      const output = await analyse.mutateAsync({
        projectId: null,
        targets,
        text: content,
        language: language === "en" ? "en" : "pt",
      });
      if (
        request === generation.current &&
        requestContext === currentContext.current
      )
        setResult(output);
    } catch (failure) {
      if (
        request === generation.current &&
        requestContext === currentContext.current
      )
        setError(documentReviewError(failure, language));
    } finally {
      locked.current = false;
      setPending(null);
      analyse.reset();
    }
  }
  function download() {
    if (!result) return;
    // Explicit local export only; metadata is never sent to the AI provider.
    const blob = new Blob(
      [
        JSON.stringify(
          {
            scope: "corporate",
            language,
            reference: reference
              ? {
                  id: reference.id,
                  title: reference.title,
                  sourceSystem: reference.sourceSystem,
                  sourceUrl: reference.sourceUrl,
                  version: reference.version,
                }
              : null,
            analysis: result,
          },
          null,
          2
        ),
      ],
      { type: "application/json" }
    );
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = "iso-document-review.json";
    anchor.click();
    URL.revokeObjectURL(url);
  }
  function targetSelect(slot: "first" | "second") {
    const isFirst = slot === "first";
    const selected = isFirst ? first : second;
    const requirementId = isFirst ? firstRequirement : secondRequirement;
    return (
      <fieldset className="document-review-target">
        <legend className="font-semibold text-sm">
          {isFirst ? copy.first : copy.second}
        </legend>
        <label
          className="standards-field-label"
          htmlFor={`document-review-${slot}-iso`}
        >
          {copy.standard}
        </label>
        <select
          id={`document-review-${slot}-iso`}
          className="document-review-select"
          value={isFirst ? firstId : secondId}
          disabled={!allowed}
          onChange={event => {
            invalidate();
            if (isFirst) {
              setFirstId(event.target.value);
              setFirstRequirement("");
              if (event.target.value === secondId) {
                setSecondId("");
                setSecondRequirement("");
              }
            } else {
              setSecondId(event.target.value);
              setSecondRequirement("");
            }
          }}
        >
          <option value="">{isFirst ? copy.choose : copy.none}</option>
          {workspace.catalog
            .filter(item => isFirst || item.id !== firstId)
            .map(item => (
              <option key={item.id} value={item.id}>
                {item.code} · {item.title[language]}
              </option>
            ))}
        </select>
        <label
          className="standards-field-label mt-3"
          htmlFor={`document-review-${slot}-requirement`}
        >
          {copy.requirement}
        </label>
        <select
          id={`document-review-${slot}-requirement`}
          className="document-review-select"
          value={requirementId}
          disabled={!allowed || !selected}
          onChange={event => {
            invalidate();
            if (isFirst) setFirstRequirement(event.target.value);
            else setSecondRequirement(event.target.value);
          }}
        >
          <option value="">{copy.choose}</option>
          {selected?.requirements.map(item => (
            <option key={item.id} value={item.id}>
              {item.clause} · {item.title[language]}
            </option>
          ))}
        </select>
      </fieldset>
    );
  }
  return (
    <section className="document-review space-y-5" aria-label={copy.title}>
      <header className="standards-notice">
        <FileSearch aria-hidden="true" className="size-5 shrink-0 mt-1" />
        <div>
          <h3 className="font-semibold">{copy.title}</h3>
          <p className="text-xs mt-1">{copy.scope}</p>
          <p className="text-sm leading-6 mt-2">{copy.intro}</p>
          <p className="text-xs leading-5 mt-2">{copy.limits}</p>
        </div>
      </header>
      {!allowed && <p role="status">{copy.readOnly}</p>}
      <div className="document-review-targets">
        {targetSelect("first")}
        {targetSelect("second")}
      </div>
      {firstReq && secondReq && firstReq.familyKey !== secondReq.familyKey && (
        <p className="text-sm text-muted-foreground">{copy.differentFamily}</p>
      )}
      <div className="rounded-xl border p-4">
        <label
          className="standards-field-label"
          htmlFor="document-review-reference"
        >
          {copy.evidence}
        </label>
        <select
          id="document-review-reference"
          className="document-review-select"
          value={referenceId}
          disabled={!allowed}
          onChange={event => {
            invalidate();
            setReferenceId(event.target.value);
          }}
        >
          <option value="">{copy.noEvidence}</option>
          {references.map(item => (
            <option key={item.id} value={item.id}>
              {item.title} · {item.sourceSystem}
              {item.version ? ` · ${item.version}` : ""}
            </option>
          ))}
        </select>
        <p className="text-xs leading-5 text-muted-foreground mt-2">
          {copy.metadataOnly}
        </p>
        {reference && (
          <div className="text-xs mt-2 space-y-1">
            <p>
              {copy.source}: {reference.sourceSystem} · {copy.version}:{" "}
              {reference.version || "—"} · {copy.owner}:{" "}
              {reference.owner || "—"}
            </p>
            <p className="break-all">{reference.sourceUrl}</p>
            {reference.validUntil !== null &&
              reference.validUntil <= Date.now() && (
                <p className="text-amber-700">{copy.expired}</p>
              )}
          </div>
        )}
      </div>
      {allowed && (
        <>
          <label className="flex items-start gap-3 rounded-xl border bg-muted/20 p-4 text-sm leading-6">
            <Checkbox
              aria-label={copy.consent}
              checked={consent}
              onCheckedChange={checked => {
                invalidate();
                setConsent(checked === true);
              }}
              className="mt-1"
            />
            <span>{copy.consent}</span>
          </label>
          <div className="flex flex-wrap items-center gap-3">
            <Button
              variant="outline"
              disabled={!consent || busy}
              onClick={() => fileRef.current?.click()}
            >
              <Upload aria-hidden="true" className="size-4" />
              {copy.upload}
            </Button>
            <span className="text-xs text-muted-foreground">
              {copy.pdfLimit}
            </span>
            <input
              ref={fileRef}
              type="file"
              accept="application/pdf,.pdf"
              aria-label={copy.upload}
              className="sr-only"
              disabled={!consent || busy}
              onChange={event => void upload(event.target.files?.[0])}
            />
          </div>
          <div>
            <label
              htmlFor="document-review-text"
              className="standards-field-label"
            >
              {copy.paste}
            </label>
            <Textarea
              id="document-review-text"
              value={content}
              maxLength={45000}
              placeholder={copy.placeholder}
              className="min-h-52 text-sm leading-6"
              onChange={event => {
                invalidate();
                setContent(event.target.value);
              }}
            />
            <p className="mt-2 text-right text-xs text-muted-foreground">
              {content.length.toLocaleString(language)} / 45 000
            </p>
            {!!content && !readable && (
              <p className="text-xs text-muted-foreground">{copy.noReadable}</p>
            )}
          </div>
          <div className="flex flex-wrap gap-2">
            <Button
              disabled={!consent || busy || !readable || !validTargets}
              onClick={() => void run()}
            >
              {pending === "analyse" ? (
                <Loader2 aria-hidden="true" className="size-4 animate-spin" />
              ) : (
                <FileSearch aria-hidden="true" className="size-4" />
              )}
              {pending === "analyse" ? copy.busy : copy.run}
            </Button>
            <Button variant="ghost" onClick={clear}>
              <X aria-hidden="true" className="size-4" />
              {copy.clear}
            </Button>
          </div>
        </>
      )}
      {pending === "pdf" && <p role="status">{copy.extracting}</p>}
      {message && (
        <p role="status" className="text-sm text-primary">
          {message}
        </p>
      )}
      {error && (
        <p role="alert" className="standards-error text-sm">
          {error}
        </p>
      )}
      <div className="document-review-rubric">
        <p>{copy.rubric}</p>
        <p>{copy.jointRule}</p>
      </div>
      {result && allowed ? (
        <div className="space-y-5" aria-live="polite">
          <div className="document-review-scores">
            <StandardsDocumentScore
              value={result.jointScore}
              label={
                result.targets.length === 2 ? copy.jointScore : copy.singleScore
              }
              language={language}
            />
            {result.targets.length === 2 &&
              result.targets.map(target => (
                <StandardsDocumentScore
                  key={target.standardId}
                  value={target.score.value}
                  label={`${target.code} · ${target.clause}`}
                  language={language}
                  total={target.score.total}
                />
              ))}
            {result.commonScore !== null && (
              <StandardsDocumentScore
                value={result.commonScore}
                label={copy.commonScore}
                language={language}
                total={result.commonNeeds.length}
              />
            )}
          </div>
          {result.targets.map(target => (
            <article
              key={target.standardId}
              className="rounded-xl border bg-card p-5 space-y-4"
            >
              <h4 className="font-semibold">
                {target.code} · {target.clause} · {target.title}
              </h4>
              <div>
                <h5 className="standards-field-label">{copy.summary}</h5>
                <p className="text-sm whitespace-pre-wrap leading-6">
                  {target.summary}
                </p>
              </div>
              <div className="overflow-x-auto">
                <table className="document-review-table">
                  <caption>{copy.dimensions}</caption>
                  <thead>
                    <tr>
                      <th>{copy.dimension}</th>
                      <th>{copy.outcome}</th>
                      <th>{copy.credit}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {target.findings.map((finding, index) => (
                      <tr key={index}>
                        <th scope="row">
                          {index + 1}. {finding.item}
                        </th>
                        <td>
                          <span
                            className={`document-review-outcome-${finding.outcome}`}
                          >
                            {copy[finding.outcome]}
                          </span>
                        </td>
                        <td>{findingCredit(finding)} / 1</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {target.findings.map((finding, index) => (
                <section key={index} className="document-review-finding">
                  <h5 className="font-semibold text-sm">
                    {index + 1}. {finding.item}
                  </h5>
                  <p className="standards-field-label mt-3">{copy.quote}</p>
                  {finding.quote ? (
                    <blockquote className="document-review-quote">
                      {finding.quote}
                    </blockquote>
                  ) : (
                    <p className="text-sm text-muted-foreground">
                      {copy.noQuote}
                    </p>
                  )}
                  <p className="standards-field-label mt-3">{copy.action}</p>
                  <p className="text-sm leading-6 whitespace-pre-wrap">
                    {finding.action}
                  </p>
                </section>
              ))}
            </article>
          ))}
          {result.targets.length === 2 && (
            <section className="rounded-xl border p-5 space-y-3">
              <h4 className="font-semibold">{copy.common}</h4>
              <p className="text-xs text-muted-foreground">
                {copy.pairingNotice}
              </p>
              {result.commonNeeds.length ? (
                result.commonNeeds.map((pair, index) => (
                  <article key={index} className="document-review-finding">
                    <p className="text-sm">
                      <strong>{result.targets[0].code}:</strong>{" "}
                      {result.targets[0].findings[pair.firstEvidenceIndex].item}
                    </p>
                    <p className="text-sm">
                      <strong>{result.targets[1].code}:</strong>{" "}
                      {
                        result.targets[1].findings[pair.secondEvidenceIndex]
                          .item
                      }
                    </p>
                    <p className="text-sm mt-2">{pair.reason}</p>
                    <p
                      className={`text-xs mt-2 document-review-outcome-${pair.outcome}`}
                    >
                      {copy[pair.outcome]} · {copy.credit}: {pair.credit} / 1
                    </p>
                  </article>
                ))
              ) : (
                <p className="text-sm">{copy.noCommon}</p>
              )}
              <h4 className="font-semibold pt-3">{copy.extras}</h4>
              {result.extras.map((extra, index) => (
                <div key={extra.standardId}>
                  <h5 className="text-sm font-semibold">
                    {result.targets[index].code} ·{" "}
                    {result.targets[index].clause}
                  </h5>
                  {extra.evidenceIndices.length ? (
                    <ul className="list-disc pl-5 text-sm space-y-1 mt-2">
                      {extra.evidenceIndices.map(itemIndex => (
                        <li key={itemIndex}>
                          {result.targets[index].findings[itemIndex].item} —{" "}
                          {
                            copy[
                              result.targets[index].findings[itemIndex].outcome
                            ]
                          }
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="text-xs mt-1">{copy.noExtras}</p>
                  )}
                </div>
              ))}
            </section>
          )}
          <p className="standards-notice text-xs leading-5">
            {result.limitation}
          </p>
          <p className="text-xs text-muted-foreground">
            {copy.downloadWarning}
          </p>
          <Button variant="outline" onClick={download}>
            <Download aria-hidden="true" className="size-4" />
            {copy.download}
          </Button>
        </div>
      ) : (
        !busy &&
        !error && <p className="text-sm text-muted-foreground">{copy.empty}</p>
      )}
    </section>
  );
}
