import { useId, useState } from "react";
import { AlertTriangle, ArrowUpRight, FileSearch, ListChecks } from "lucide-react";
import { readLeedMaterialMetadata, type LeedMaterialCheck } from "@shared/leed-material-record";
import { asBuiltRequirementSchema, compareAsBuiltValue, isMaterialAnalysisCurrent, numericValueHasCitation, type AsBuiltRequirement } from "@shared/leed-as-built";
import type { MaterialGuide } from "@shared/leed-material-guides";
import { materialCreditIds, parseRecordJson, workbenchText as text, type WorkbenchLanguage } from "./leed-material-workbench-text";
import { submissionText } from "./leed-material-submission-text";
import { checkVerdict, documentaryVerdict, literalIdentityEvidence, privateDocumentUrl, procurementReviewScope, savedCitations, textFieldVerdict, validatedAnalysisChecks } from "./leed-material-analysis-view";
import { procurementDocumentLabel, procurementText } from "./leed-material-procurement-text";
import "./leed-as-built-review.css";

const copy = {
  title: { pt: "Comparação assistida · materiais LEED", en: "Assisted comparison · LEED materials" },
  summary: { pt: "Resumo documental", en: "Documentary summary" },
  disclaimer: { pt: "Evidência documental, não aprovação/pontos.", en: "Documentary evidence, not approval/points." },
  supported: { pt: "suportados", en: "supported" }, gaps: { pt: "lacunas", en: "gaps" }, conflicts: { pt: "conflitos", en: "conflicts" },
  scope: { pt: "Só requisitos LEED registados e exigências as-built entram neste resumo. Guias de referência ficam separados.", en: "Only registered LEED requirements and as-built specifications enter this summary. Reference guides are kept separate." },
  current: { pt: "Leitura atual · verificar cada citação", en: "Current reading · verify every citation" },
  stale: { pt: "Análise desatualizada — o material, os requisitos ou a versão mudaram, ou falta o contexto da análise. A evidência anterior é preservada, mas não conta como apoio atual. Volte a analisar o PDF.", en: "Outdated analysis — the material, requirements or version changed, or analysis context is missing. Previous evidence is preserved but does not count as current support. Reanalyze the PDF." },
  pending: { pt: "Requisitos por verificar", en: "Requirements awaiting review" },
  historical: { pt: "Evidência anterior — não conta como resultado atual", en: "Previous evidence — not a current result" },
  filters: { pt: "Filtrar requisitos", en: "Filter requirements" }, all: { pt: "Todos", en: "All" },
  gapFilter: { pt: "Lacunas", en: "Gaps" }, conflictFilter: { pt: "Conflitos", en: "Conflicts" }, evidenceFilter: { pt: "Com evidência", en: "With evidence" },
  evidenceHint: { pt: "Com evidência inclui citações históricas; não significa apoio atual.", en: "With evidence includes historical citations; it does not mean current support." },
  required: { pt: "Exigido", en: "Required" }, found: { pt: "Encontrado no PDF", en: "Found in the PDF" },
  asbuilt: { pt: "Exigência as-built", en: "As-built specification" }, leed: { pt: "Requisito LEED registado", en: "Registered LEED requirement" },
  source: { pt: "Fonte", en: "Source" }, revision: { pt: "Revisão", en: "Revision" }, value: { pt: "Valor / unidade extraídos", en: "Extracted value / unit" },
  documentary: { pt: "Verificação documental — sem limite numérico", en: "Documentary check — no numeric limit" },
  comparison: { pt: "Comparação guardada", en: "Saved comparison" },
  noScan: { pt: "Ainda não analisado neste PDF. Peça a documentação e compare-a com o requisito registado.", en: "Not yet analyzed in this PDF. Request documentation and compare it with the registered requirement." },
  noCreditText: { pt: "Falta o texto do requisito registado. Confirme o crédito ligado e os requisitos aplicáveis no scorecard antes de analisar.", en: "Registered requirement text is missing. Confirm the linked credit and applicable scorecard requirements before analysis." },
  linkedCredit: { pt: "Crédito ligado", en: "Linked credit" }, snapshot: { pt: "Texto guardado no registo — confirmar no scorecard atual", en: "Record snapshot — verify against the current scorecard" },
  actions: { pt: "Próximas ações · fechar lacunas", en: "Next actions · close gaps" },
  request: { pt: "Pedir evidência e uma citação verificável para", en: "Request evidence and a verifiable quotation for" },
  resolve: { pt: "Resolver o conflito documental e confirmar com o revisor", en: "Resolve the documentary conflict and confirm with the reviewer" },
  recheck: { pt: "Reanalisar com o material, requisitos e versão atuais", en: "Reanalyze with the current material, requirements and version" },
  verify: { pt: "Confirmar manualmente a evidência e o âmbito", en: "Manually confirm evidence and scope" },
  noActions: { pt: "Sem lacunas estruturadas atuais. Confirme as citações, identidade, âmbito e decisão humana; não é aprovação.", en: "No current structured gaps. Verify quotations, identity, scope and the human decision; this is not approval." },
  noRequirements: { pt: "Sem requisitos registados disponíveis. A equipa LEED deve confirmar o scorecard, versão, opção e adendas. Procurement pode continuar a extração e a confirmação sem inventar exigências as-built; a biblioteca não substitui requisitos do projeto.", en: "No registered requirements available. The LEED team must confirm the scorecard, version, option and addenda. Procurement can continue extraction and confirmation without inventing as-built specifications; the library does not replace project requirements." },
  noFilter: { pt: "Nenhum requisito neste filtro.", en: "No requirements in this filter." },
  guide: { pt: "Guia de referência · separado do parecer", en: "Reference guide · separate from the verdict" },
  guideHelp: { pt: "Verificações preparatórias, não requisitos LEED registados nem exigências da obra. Não entram nas contagens acima.", en: "Preparatory checks, not registered LEED or project specifications. They do not enter the counts above." },
  archived: { pt: "Outras verificações guardadas / histórico", en: "Other saved checks / history" },
  outside: { pt: "fora do âmbito sugerido — confirmar", en: "suggested out of scope — verify" },
} as const;

type ReviewItem = {
  id: string; requirement: string; kind: "leed" | "asbuilt" | "guide";
  source?: string; revision?: string; deliverables?: string; asBuilt?: AsBuiltRequirement;
  missingText?: boolean; check?: LeedMaterialCheck;
};
type ReviewFilter = "all" | "gaps" | "conflicts" | "evidence";
const strings = (value: unknown) => Array.isArray(value) ? value.filter((item): item is string => typeof item === "string" && !!item.trim()) : [];

export function LeedMaterialAnalysisMatrix({ document, material, guides, language, leedSystem, credits, certification }: {
  document: any; material: any; guides: MaterialGuide[]; language: WorkbenchLanguage; leedSystem?: string; credits?: any[]; certification?: any;
}) {
  const t = (key: keyof typeof text) => text[key][language];
  const s = (key: keyof typeof submissionText) => submissionText[key][language];
  const c = (key: keyof typeof copy) => copy[key][language];
  const [filter, setFilter] = useState<ReviewFilter>("all");
  const regionId = useId();
  const analysis = parseRecordJson(document?.analysisJson);
  const checks = validatedAnalysisChecks(analysis);
  const snapshot = parseRecordJson(analysis?.epdSnapshot);
  const citations = savedCitations(snapshot?.citations);
  const metadata = readLeedMaterialMetadata(material.metadataJson) ?? {};
  const rawMetadata = parseRecordJson(material.metadataJson);
  const asBuilt = (Array.isArray(rawMetadata?.asBuiltRequirements) ? rawMetadata.asBuiltRequirements : []).flatMap((value: unknown) => {
    const parsed = asBuiltRequirementSchema.safeParse(value);
    return parsed.success ? [parsed.data] : [];
  });
  const version = leedSystem ?? (typeof analysis?.context?.version === "string" ? analysis.context.version : "");
  const scope = procurementReviewScope(material, version, credits);
  const scopedGuides = scope.plan ? scope.plan.guides : guides;
  // The server owns the saved context. Never synthesize a context for legacy results.
  const current = !scope.excludedIds.length && document?.analysisStatus === "completed" && !!version && isMaterialAnalysisCurrent(analysis, material, version, credits, certification);
  const versionMismatch = !!leedSystem && !!analysis && analysis.version !== leedSystem;
  const privateUrl = privateDocumentUrl(document?.fileKey);
  const creditIds = scope.plan ? scope.linkedIds : materialCreditIds(material);
  let snapshotCredits: any[] = [];
  try { const value = JSON.parse(material.requirementsSnapshot || "[]"); if (Array.isArray(value)) snapshotCredits = value; } catch { /* Missing snapshots remain explicit gaps. */ }
  const linkedCredits = credits !== undefined ? credits.filter(credit => creditIds.includes(credit.id)) : snapshotCredits.filter(credit => creditIds.includes(credit.id ?? credit.creditId));
  const items: ReviewItem[] = [];
  for (const credit of linkedCredits) {
    const id = credit.id ?? credit.creditId;
    const requirement = typeof credit.requirements === "string" ? credit.requirements.trim() : "";
    const source = [credit.itemCode, credit.title].filter(value => typeof value === "string" && value.trim()).join(" · ");
    if (!requirement) {
      items.push({ id: `credit:${id}:missing`, kind: "leed", requirement: source || `${c("linkedCredit")} #${id}`, source, missingText: true, deliverables: credit.deliverables });
      continue;
    }
    // The registered API chunks the unchanged source text at 2,400 characters.
    for (let offset = 0; offset < requirement.length; offset += 2400) {
      const checkId = `credit:${id}:${offset / 2400 + 1}`;
      items.push({ id: checkId, kind: "leed", requirement: requirement.slice(offset, offset + 2400), source: `${source}${credits === undefined ? ` · ${c("snapshot")}` : ""}`, deliverables: credit.deliverables, check: checks.find(check => check.checkId === checkId && check.creditId === id) });
    }
  }
  // Without a live scorecard or snapshot, preserve saved requirements as historical evidence.
  if (credits === undefined && !snapshotCredits.length) {
    for (const check of checks.filter(check => check.creditId !== null && (!scope.plan || creditIds.includes(check.creditId)) && /^credit:\d+:\d+$/.test(check.checkId))) {
      items.push({ id: check.checkId, kind: "leed", requirement: check.requirement, source: check.source, check });
    }
  }
  for (const id of creditIds) {
    if (!linkedCredits.some(credit => (credit.id ?? credit.creditId) === id) && !items.some(item => item.id.startsWith(`credit:${id}:`))) {
      items.push({ id: `credit:${id}:missing`, kind: "leed", requirement: `${c("linkedCredit")} #${id}`, missingText: true });
    }
  }
  for (const requirement of asBuilt) {
    const id = `asbuilt:${requirement.id}`;
    items.push({ id, kind: "asbuilt", requirement: requirement.requirement, source: requirement.source, revision: requirement.revision, asBuilt: requirement, check: checks.find(check => check.checkId === id && check.creditId === null) });
  }
  const guideItems: ReviewItem[] = scopedGuides.flatMap(guide => guide.checks.map(check => ({ id: check.id, kind: "guide" as const, requirement: check.title[language], source: guide.title[language], deliverables: check.documents.map(label => procurementDocumentLabel(label, language)).join(" · "), check: checks.find(result => result.checkId === check.id) })));
  const usedIds = new Set([...items, ...guideItems].map(item => item.id));
  const otherChecks = checks.filter(check => !usedIds.has(check.checkId));
  const legacy = !checks.length && Array.isArray(analysis?.findings) ? analysis.findings.filter((value: any) => typeof value?.claim === "string") : [];

  function status(item: ReviewItem): LeedMaterialCheck["status"] {
    const check = item.check;
    if (!current || !check || item.missingText || check.requirement !== item.requirement) return "insufficient";
    if (item.asBuilt && item.asBuilt.operator !== "documentary" && (check.status === "supports" || check.status === "does_not_support")) {
      const compared = compareAsBuiltValue(item.asBuilt, check.extractedValue, check.extractedUnit);
      if (check.extractedValue == null || !check.extractedUnit || !numericValueHasCitation(check.extractedValue, check.extractedUnit, check.citations)) return "insufficient";
      return compared;
    }
    return check.status;
  }
  const counts = {
    all: items.length,
    supported: items.filter(item => status(item) === "supports").length,
    gaps: items.filter(item => status(item) === "insufficient").length,
    conflicts: items.filter(item => status(item) === "does_not_support").length,
    evidence: items.filter(item => !!item.check?.citations.length).length,
    outside: items.filter(item => status(item) === "not_applicable").length,
  };
  const filtered = items.filter(item => filter === "all" || (filter === "gaps" && status(item) === "insufficient") || (filter === "conflicts" && status(item) === "does_not_support") || (filter === "evidence" && !!item.check?.citations.length));
  const identityVerdict = current ? documentaryVerdict(document, material, version) : "insufficient";
  const verdict = !current ? "insufficient" : counts.conflicts || identityVerdict === "mismatch" ? "mismatch" : counts.gaps ? "insufficient" : counts.supported ? "compatible" : counts.outside ? "outside" : "insufficient";
  const fields = [
    { label: t("productName"), recorded: material.productName, extracted: literalIdentityEvidence(analysis, "productName").value, citations: literalIdentityEvidence(analysis, "productName").citations },
    { label: t("manufacturer"), recorded: material.manufacturer, extracted: literalIdentityEvidence(analysis, "manufacturer").value, citations: literalIdentityEvidence(analysis, "manufacturer").citations },
    { label: t("productGrade"), recorded: metadata.productGrade, extracted: literalIdentityEvidence(analysis, "productGrade").value, citations: literalIdentityEvidence(analysis, "productGrade").citations },
    { label: t("epdNumber"), recorded: metadata.epdNumber, extracted: snapshot?.epdNumber, citations },
    { label: t("epdValidUntil"), recorded: metadata.epdValidUntil, extracted: snapshot?.validUntil, citations },
  ];
  const vocChecks = checks.filter(check => /^voc-profiles:/.test(check.checkId) || /voc|emission/i.test(check.requirement + " " + check.checkId));

  function quote(page: number, value: string, key: string | number) {
    return <blockquote key={key} className="lab-citation">
      {privateUrl ? <a href={`${privateUrl}#page=${page}`} target="_blank" rel="noopener noreferrer" className="lab-citation-link"><strong>{document.filename} · p. {page}</strong><ArrowUpRight size={16} aria-hidden="true" /></a> : <strong>{document?.filename} · p. {page}</strong>}
      <p>“{value}”</p>
    </blockquote>;
  }
  const anchorId = (id: string) => `leed-check-${document?.id ?? "pending"}-${encodeURIComponent(id)}`;
  function renderCard(item: ReviewItem) {
    const check = item.check;
    const result = status(item);
    const historical = !!check && (!current || check.requirement !== item.requirement);
    const limit = item.asBuilt && item.asBuilt.operator !== "documentary" ? `${{ min: "≥", max: "≤", equal: "=" }[item.asBuilt.operator]} ${item.asBuilt.value} ${item.asBuilt.unit}` : null;
    return <article className="lab-requirement" data-status={result} data-source={item.kind} key={item.id} id={anchorId(item.id)} aria-label={item.requirement}>
      <header className="lab-card-header"><span className="lab-source-label">{item.kind === "guide" ? s("preparatory") : c(item.kind === "asbuilt" ? "asbuilt" : "leed")}</span><strong className="lab-status" data-status={result}>{s(result === "supports" ? "compatible" : result === "does_not_support" ? "mismatch" : result === "not_applicable" ? "outside" : "insufficient")}</strong></header>
      <h4>{item.requirement}</h4>
      {historical && <p className="lab-history-note">{c("historical")}</p>}
      <div className="lab-comparison">
        <section className="lab-required"><h5>{c("required")}</h5>
          {limit ? <p className="lab-value">{limit}</p> : <p>{item.asBuilt ? c("documentary") : item.requirement}</p>}
          {item.source && <p className="lab-source"><strong>{c("source")}:</strong> {item.source}</p>}
          {item.revision && <p><strong>{c("revision")}:</strong> {item.revision}</p>}
          {item.deliverables && <p className="lab-deliverables">{item.deliverables}</p>}
          {item.missingText && <p className="lab-gap">{c("noCreditText")}</p>}
        </section>
        <section className="lab-found"><h5>{c("found")}</h5>
          {check ? <>
            {typeof check.extractedValue === "number" && <p><span className="lab-muted">{c("value")}: </span><strong className="lab-value">{check.extractedValue}{check.extractedUnit ? ` ${check.extractedUnit}` : ` · ${t("unset")}`}</strong></p>}
            <p>{check.rationale}</p>
            {check.citations.length ? check.citations.map((citation, i) => quote(citation.page, citation.quote, i)) : <p className="lab-gap">{t("missingCitation")}</p>}
            <p className="lab-ai-label">{t(check.status === "not_applicable" ? "aiNotApplicable" : check.status)}</p>
            {check.comparison && <p className="lab-muted"><strong>{c("comparison")}:</strong> {check.comparison}</p>}
            {check.source && check.source !== item.source && <p className="lab-muted"><strong>{c("source")} ({c("comparison")}):</strong> {check.source}</p>}
          </> : <><p className="lab-gap">{t("missingCitation")}</p><p className="lab-muted">{c("noScan")}</p></>}
        </section>
      </div>
      {!!check?.gaps.length && <footer className="lab-card-gaps"><strong>{t("missing")}</strong><ul>{check.gaps.map((gap, i) => <li key={i}>{gap}</li>)}</ul></footer>}
    </article>;
  }
  const actions = items.flatMap(item => {
    const result = status(item);
    const messages = [...(item.check?.gaps ?? [])];
    if (item.missingText) messages.unshift(c("noCreditText"));
    else if (!item.check) messages.unshift(`${c("request")}: ${item.requirement}`);
    else if (!current || item.check.requirement !== item.requirement) messages.unshift(c("recheck"));
    else if (result === "does_not_support") messages.unshift(c("resolve"));
    else if (result === "insufficient") messages.unshift(item.check.citations.length ? c("verify") : `${c("request")}: ${item.requirement}`);
    return messages.length ? [{ item, messages: Array.from(new Set(messages)) }] : [];
  });
  const reportedGaps = strings(analysis?.gaps);
  const missingData = strings(analysis?.missingData);

  return <div className="lmw-analysis lab-review">
    <section className="lab-summary" aria-label={c("summary")} data-current={current}>
      <div className="lab-summary-top"><div><p className="lab-kicker">{c("title")}</p><h3>{c("disclaimer")}</h3></div><FileSearch size={26} aria-hidden="true" /></div>
      <div className="lab-summary-counts" aria-live="polite">
        <div data-tone={current && counts.supported ? "supported" : "neutral"}><strong>{counts.supported}</strong><span>{c("supported")}</span></div>
        <div data-tone="gap"><strong>{counts.gaps}</strong><span>{c("gaps")}</span></div>
        <div data-tone={counts.conflicts ? "conflict" : "neutral"}><strong>{counts.conflicts}</strong><span>{c("conflicts")}</span></div>
      </div>
      <p className="lab-muted">{c("scope")}</p>
      {!!counts.outside && <p className="lab-muted">{counts.outside} {c("outside")}</p>}
      <div className="lab-summary-footer"><strong>{s("verdict")}: {s(verdict)}</strong><span>{current ? c("current") : c("pending")}</span></div>
    </section>
    <p className="lmw-warning">{s("advisory")}</p>
    {!!scope.excludedIds.length && <details className="lab-details"><summary>{procurementText.outsideLinks[language]} · {scope.excludedIds.length}</summary><p className="lmw-warning">{procurementText.outsideLinksHelp[language]}</p><p>{scope.excludedIds.map(id => `#${id}`).join(" · ")}</p></details>}
    {document?.analysisStatus === "queued" && <p role="status" className="lab-notice">{s("processing")}</p>}
    {document?.analysisStatus === "failed" && <p role="alert" className="lab-notice">{t("failed")}</p>}
    {analysis && !current && <p role="status" className="lab-notice"><AlertTriangle size={20} aria-hidden="true" />{c("stale")}</p>}
    {!analysis && <p className="lab-muted">{t(document?.analysisStatus === "completed" ? "invalidAnalysis" : "noAnalysis")}</p>}
    {analysis && document?.analysisStatus !== "completed" && <p className="lab-history-note">{s("previousResult")}</p>}
    {versionMismatch && <p role="alert" className="lab-notice">{s("versionMismatch")}</p>}
    {analysis && <div className="lab-analysis-meta">
      {typeof analysis.documentSummary === "string" && <p>{analysis.documentSummary}</p>}
      {leedSystem && <p>{s("currentVersion")}: <strong>{leedSystem}</strong></p>}
      {typeof analysis.version === "string" && <p>{t("analysisVersion")}: {analysis.version}</p>}
      {document?.analysedAt && <p>{s("lastResult")}: {new Date(document.analysedAt).toLocaleString(language === "en" ? "en-GB" : "pt-PT")}</p>}
    </div>}
    {!items.some(item => item.kind === "leed" && !item.missingText) && <p className="lab-muted">{s("noRegistered")}</p>}
    <section className="lab-main" aria-label={t("matrix")}>
      <div className="lab-section-heading"><h4>{t("matrix")}</h4><span className="lab-muted">{counts.all} {t("requirements")}</span></div>
      <div className="lab-filters" role="group" aria-label={c("filters")}>{([
        ["all", "all", counts.all], ["gaps", "gapFilter", counts.gaps], ["conflicts", "conflictFilter", counts.conflicts], ["evidence", "evidenceFilter", counts.evidence],
      ] as const).map(([key, label, count]) => <button type="button" key={key} aria-label={`${c(label)} ${count}`} aria-pressed={filter === key} aria-controls={regionId} onClick={() => setFilter(key)}>{c(label)} <span>{count}</span></button>)}</div>
      <p className="lab-muted">{c("evidenceHint")}</p>
      <div id={regionId} className="lab-card-grid">{filtered.map(renderCard)}</div>
      {!items.length && <p className="lab-empty">{c("noRequirements")}</p>}
      {!!items.length && !filtered.length && <p role="status" className="lab-empty">{c("noFilter")}</p>}
    </section>
    <section className="lab-checklist" aria-label={c("actions")}>
      <h4><ListChecks size={22} aria-hidden="true" />{c("actions")}</h4>
      {actions.length || reportedGaps.length || missingData.length ? <>
        <ul className="lab-action-list">{actions.map(({ item, messages }) => <li key={item.id}><span className="lab-action-mark" aria-hidden="true" />
          <div><a href={`#${anchorId(item.id)}`} onClick={() => setFilter("all")}>{item.requirement}</a><ul>{messages.map((message, i) => <li key={i}>{message}</li>)}</ul></div>
        </li>)}</ul>
        {reportedGaps.length > 0 && <div><h5>{t("gaps")}{!current && <span> · {c("historical")}</span>}</h5><ul>{reportedGaps.map((gap, i) => <li key={i}>{gap}</li>)}</ul></div>}
        {missingData.length > 0 && <div><h5>{t("missingData")}{!current && <span> · {c("historical")}</span>}</h5><ul>{missingData.map((gap, i) => <li key={i}>{gap}</li>)}</ul></div>}
      </> : <p className="lab-muted">{items.length ? c("noActions") : c("noRequirements")}</p>}
    </section>
    <details className="lab-details"><summary>{s("fields")}</summary><p className="lab-muted">{s("exactOnly")}</p>
      <div className="lab-field-grid">{fields.map(field => <section className="lab-field-card" key={field.label}><h5>{field.label}</h5><dl>
        <div><dt>{s("declared")}</dt><dd>{field.recorded || t("unset")}</dd></div>
        <div><dt>{s("extracted")}</dt><dd>{field.citations.length && typeof field.extracted === "string" ? field.extracted : s("notExtracted")}</dd></div>
      </dl><p>{s(current ? textFieldVerdict(field.recorded, field.extracted, field.citations) : "insufficient")}</p>
        {field.label === t("epdValidUntil") && typeof snapshot?.validUntil === "string" && <p className="lab-muted">{s(new Date(`${snapshot.validUntil}T23:59:59.999Z`).getTime() < Date.now() ? "expiredEpd" : "epdDateOnly")}</p>}
      </section>)}</div>
      {citations.length > 0 && <details><summary>{s("extractionCitations")}</summary>{citations.map((citation, index) => quote(citation.page, citation.quote, index))}</details>}
      <section className="lab-voc"><h4>{s("vocChecks")}</h4><p className="lab-muted">{s("vocStructured")}</p><dl className="lab-voc-fields">
        {(["vocContentGL", "vocCategory", "vocStandard", "emissionsTestReference"] as const).map(key => <div key={key}><dt>{t(key)}</dt><dd>{metadata[key] ?? t("unset")}</dd></div>)}
      </dl>{vocChecks.length ? <ul>{vocChecks.map(check => <li key={check.checkId}><a href={`#${anchorId(check.checkId)}`}>{check.requirement}</a> — {s(current ? checkVerdict(check) : "insufficient")}</li>)}</ul> : <p className="lab-muted">{s("noVocChecks")}</p>}</section>
    </details>
    {(guideItems.length > 0 || otherChecks.length > 0 || legacy.length > 0) && <details className="lab-details lab-guide"><summary>{c("guide")} · {guideItems.length}</summary><p className="lab-muted">{c("guideHelp")}</p>
      <div className="lab-card-grid">{guideItems.map(renderCard)}</div>
      {(otherChecks.length > 0 || legacy.length > 0) && <details><summary>{c("archived")}</summary><p className="lab-history-note">{c("historical")}</p>
        {otherChecks.map(check => <section className="lab-archived" key={check.checkId}><h5>{check.requirement}</h5><p>{check.rationale}</p><p>{t(check.status === "not_applicable" ? "aiNotApplicable" : check.status)}</p>{check.citations.map((citation, i) => quote(citation.page, citation.quote, i))}{check.gaps.length > 0 && <ul>{check.gaps.map((gap, i) => <li key={i}>{gap}</li>)}</ul>}</section>)}
        {legacy.map((finding: any, i: number) => <section className="lab-archived" key={`legacy-${i}`}><p>{finding.claim}</p><p>{typeof finding.sourceReference === "string" && finding.sourceReference.trim() ? finding.sourceReference : t("missingCitation")}</p><p>{t("noRequirementMatch")}</p></section>)}
      </details>}
    </details>}
  </div>;
}
