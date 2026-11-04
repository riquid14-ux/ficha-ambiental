import { readLeedMaterialMetadata } from "@shared/leed-material-record";
import type { MaterialGuide } from "@shared/leed-material-guides";
import { parseRecordJson, workbenchText as text, type WorkbenchLanguage } from "./leed-material-workbench-text";
import { submissionText } from "./leed-material-submission-text";
import { checkVerdict, documentaryVerdict, savedCitations, textFieldVerdict, validatedAnalysisChecks } from "./leed-material-analysis-view";

export function LeedMaterialAnalysisMatrix({ document, material, guides, language, leedSystem }: {
  document: any; material: any; guides: MaterialGuide[]; language: WorkbenchLanguage; leedSystem?: string;
}) {
  const t = (key: keyof typeof text) => text[key][language];
  const s = (key: keyof typeof submissionText) => submissionText[key][language];
  const analysis = parseRecordJson(document.analysisJson);
  const checks = validatedAnalysisChecks(analysis);
  const missingChecks = guides.flatMap(guide => guide.checks).filter(check => !checks.some(result => result.checkId === check.id));
  const legacy = !checks.length && Array.isArray(analysis?.findings) ? analysis.findings.filter((value: any) => typeof value?.claim === "string") : [];
  const snapshot = parseRecordJson(analysis?.epdSnapshot);
  const citations = savedCitations(snapshot?.citations);
  const metadata = readLeedMaterialMetadata(material.metadataJson) ?? {};
  const versionMismatch = !!leedSystem && analysis?.version !== leedSystem;
  const verdict = documentaryVerdict(document, material, leedSystem);
  const fields = [
    { label: t("productName"), recorded: material.productName, extracted: snapshot?.productName },
    { label: t("manufacturer"), recorded: material.manufacturer, extracted: snapshot?.manufacturer },
    { label: t("productGrade"), recorded: metadata.productGrade, extracted: snapshot?.productGrade },
    { label: t("epdNumber"), recorded: metadata.epdNumber, extracted: snapshot?.epdNumber },
    { label: s("epdEdition"), recorded: undefined, extracted: undefined },
    { label: t("epdValidUntil"), recorded: metadata.epdValidUntil, extracted: snapshot?.validUntil },
  ];
  const vocChecks = checks.filter(check => /^voc-profiles:/.test(check.checkId) || /voc|emission/i.test(check.requirement + " " + check.checkId));
  const strings = (value: unknown) => Array.isArray(value) ? value.filter((item): item is string => typeof item === "string") : [];
  function quote(page: number, value: string, key: string | number) { return <blockquote key={key}><strong>{document.filename} · p. {page}</strong><p>“{value}”</p></blockquote>; }
  return <div className="lmw-analysis">
    <p className="lmw-warning">{s("advisory")}</p>
    {document.analysisStatus === "queued" && <p role="status">{s("processing")}</p>}
    {document.analysisStatus === "failed" && <p role="alert">{t("failed")}</p>}
    {!analysis ? <p className="lmw-muted">{t(document.analysisStatus === "completed" ? "invalidAnalysis" : "noAnalysis")}</p> : <>
      {document.analysisStatus !== "completed" && <p className="lmw-warning">{s("previousResult")}</p>}
      <div className="lmw-verdict" data-verdict={verdict}><strong>{s("verdict")}: {s(verdict)}</strong><p className="lmw-muted">{s("partial")}</p></div>
      {typeof analysis.documentSummary === "string" && <p>{analysis.documentSummary}</p>}
      {leedSystem && <p className="lmw-muted">{s("currentVersion")}: {leedSystem}</p>}
      {typeof analysis.version === "string" && <p className="lmw-muted">{t("analysisVersion")}: {analysis.version}</p>}
      {document.analysedAt && <p className="lmw-muted">{s("lastResult")}: {new Date(document.analysedAt).toLocaleString(language === "en" ? "en-GB" : "pt-PT")}</p>}
      {versionMismatch && <p role="alert" className="lmw-warning">{s("versionMismatch")}</p>}
      {!checks.some(check => check.creditId !== null) && <p className="lmw-warning">{s("noRegistered")}</p>}
      <section><h4>{s("fields")}</h4><p className="lmw-muted">{s("exactOnly")}</p><div className="lmw-table-scroll"><table className="lmw-matrix"><thead><tr><th>{s("field")}</th><th>{s("declared")}</th><th>{s("extracted")}</th><th>{s("verdict")}</th></tr></thead><tbody>
        {fields.map(field => <tr key={field.label}><td><strong>{field.label}</strong></td><td>{field.recorded || t("unset")}</td><td>{citations.length && typeof field.extracted === "string" ? field.extracted : s("notExtracted")}</td><td>{s(textFieldVerdict(field.recorded, field.extracted, citations))}
          {field.label === t("epdValidUntil") && typeof snapshot?.validUntil === "string" && <p className="lmw-muted">{s(new Date(`${snapshot.validUntil}T23:59:59.999Z`).getTime() < Date.now() ? "expiredEpd" : "epdDateOnly")}</p>}
        </td></tr>)}
      </tbody></table></div>
        {citations.length > 0 && <details><summary>{s("extractionCitations")}</summary>{citations.map((citation, index) => quote(citation.page, citation.quote, index))}</details>}
      </section>
      <section><h4>{s("vocChecks")}</h4><p className="lmw-muted">{s("vocStructured")}</p><dl className="lmw-voc-fields">
        {(["vocContentGL", "vocCategory", "vocStandard", "emissionsTestReference"] as const).map(key => <div key={key}><dt>{t(key)}</dt><dd>{metadata[key] ?? t("unset")}</dd></div>)}
      </dl>{vocChecks.length ? <ul>{vocChecks.map(check => <li key={check.checkId}><a className="lmw-link" href={`#leed-check-${document.id}-${encodeURIComponent(check.checkId)}`}>{check.requirement}</a> — {s(checkVerdict(check))}</li>)}</ul> : <p className="lmw-muted">{s("noVocChecks")}</p>}</section>
      <h4>{t("matrix")}</h4><div className="lmw-table-scroll"><table className="lmw-matrix"><thead><tr><th>{t("requirement")}</th><th>{t("evidence")}</th><th>{s("verdict")}</th><th>{t("missing")}</th></tr></thead><tbody>
        {checks.map((check, index) => <tr key={`${check.checkId}-${index}`} id={`leed-check-${document.id}-${encodeURIComponent(check.checkId)}`}><td><strong>{check.requirement}</strong><p className="lmw-muted">{check.checkId}</p><p className="lmw-muted">{s(check.creditId === null ? "preparatory" : "registered")}</p></td><td>
          <p>{check.rationale}</p>{check.citations.length ? check.citations.map((citation, i) => quote(citation.page, citation.quote, i)) : <p>{t("missingCitation")}</p>}
        </td><td><strong>{s(checkVerdict(check))}</strong><p className="lmw-muted">{t(check.status === "not_applicable" ? "aiNotApplicable" : check.status)}</p></td><td>{check.gaps.length ? <ul>{check.gaps.map((gap, i) => <li key={i}>{gap}</li>)}</ul> : <p>{t("noMissingClaim")}</p>}</td></tr>)}
        {legacy.map((finding: any, i: number) => <tr key={`legacy-${i}`}><td>{typeof finding.relevance === "string" ? finding.relevance : t("noRequirementMatch")}</td><td><p>{finding.claim}</p><blockquote>{typeof finding.sourceReference === "string" && finding.sourceReference.trim() ? finding.sourceReference : t("missingCitation")}</blockquote></td><td>{s("insufficient")}</td><td>{t("noRequirementMatch")}</td></tr>)}
        {missingChecks.map(check => <tr key={check.id}><td><strong>{check.title[language]}</strong><p className="lmw-muted">{s("preparatory")}</p></td><td>{t("missingCitation")}</td><td>{s("insufficient")}</td><td>{t("noRequirementMatch")}<p>{check.documents.join(" · ")}</p></td></tr>)}
      </tbody></table></div>
      {strings(analysis.gaps).length > 0 && <section><h4>{t("gaps")}</h4><ul>{strings(analysis.gaps).map((gap, i) => <li key={i}>{gap}</li>)}</ul></section>}
      {strings(analysis.missingData).length > 0 && <section><h4>{t("missingData")}</h4><ul>{strings(analysis.missingData).map((gap, i) => <li key={i}>{gap}</li>)}</ul></section>}
    </>}
  </div>;
}
