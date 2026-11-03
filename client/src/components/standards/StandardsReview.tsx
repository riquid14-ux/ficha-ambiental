import { useRef, useState } from "react";
import {
  ArrowRight,
  BookOpen,
  CheckCircle2,
  ClipboardCheck,
  ExternalLink,
  FileCheck2,
  FileSearch,
  Files,
  Loader2,
  Save,
  X,
} from "lucide-react";
import { toast } from "sonner";
import type {
  AssessmentInput,
  StandardAssessment,
  StandardDefinition,
  StandardEvidence,
  StandardRequirement,
} from "@shared/standards-types";
import { STANDARD_STATUSES } from "@shared/standards-types";
import {
  isStandardsScope,
  safeIds,
  validateAssessment,
} from "@shared/standards-progress";
import { useLanguage } from "@/contexts/LanguageContext";
import {
  standardFamilyText,
  standardPhaseText,
  standardStatusText,
  standardsText,
} from "@/lib/standards-ui-text";
import {
  guidelineOutline,
  reviewInitialTab,
  reviewText,
  type StandardsReviewKey,
  type StandardsReviewTab,
} from "@/lib/standards-review-text";
import { trpc } from "@/lib/trpc";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  AssessmentBadge,
  dateInput,
  dateTimestamp,
  DocumentLink,
  evidenceIsCurrent,
  isSafeHttps,
  localDate,
} from "./StandardsPrimitives";
import { StandardsAnalysis } from "./StandardsAnalysis";
import "./standards-review-workflow.css";

function makeDraft(
  projectId: number | null,
  standard: StandardDefinition,
  requirement: StandardRequirement,
  assessment?: StandardAssessment
): AssessmentInput {
  return {
    projectId,
    standardId: standard.id,
    requirementId: requirement.id,
    status: assessment?.status || "not_started",
    checkedEvidence: safeIds(assessment?.checkedEvidenceJson),
    evidenceIds: safeIds(assessment?.evidenceIdsJson),
    notes: assessment?.notes || "",
    gap: assessment?.gap || "",
    responsible: assessment?.responsible || "",
    dueAt: assessment?.dueAt || null,
    justification: assessment?.justification || "",
  };
}

export function StandardsReview({
  projectId,
  standard,
  requirement,
  assessment,
  evidence,
  canWrite,
  onClose,
  onSaved,
  initialTab = "review",
}: {
  projectId: number | null;
  standard: StandardDefinition;
  requirement: StandardRequirement;
  assessment?: StandardAssessment;
  evidence: StandardEvidence[];
  canWrite: boolean;
  onClose: () => void;
  onSaved: () => Promise<unknown>;
  initialTab?: "review" | "analysis";
}) {
  const { language } = useLanguage();
  const text = standardsText(language);
  const copy = reviewText(language);
  const [draft, setDraft] = useState(() =>
    makeDraft(projectId, standard, requirement, assessment)
  );
  const [humanConfirmed, setHumanConfirmed] = useState(false);
  const [tab, setTab] = useState<StandardsReviewTab>(() =>
    reviewInitialTab(initialTab)
  );
  const [saveError, setSaveError] = useState(false);
  const [attempted, setAttempted] = useState(false);
  const bodyRef = useRef<HTMLDivElement>(null);
  const save = trpc.standards.saveAssessment.useMutation();
  const editable = canWrite && projectId === null;
  const disabled = !editable || save.isPending;
  const scopeEvidence = evidence.filter(e => isStandardsScope(e, projectId));
  const familyEvidence = scopeEvidence.filter(
    e => e.familyKey === requirement.familyKey
  );
  const otherSelected = draft.evidenceIds.filter(
    id => !familyEvidence.some(e => e.id === id)
  );
  const invalidChecked = draft.checkedEvidence.filter(
    id => id >= requirement.evidence.length
  );
  const confirmedCount = requirement.evidence.filter((_, index) =>
    draft.checkedEvidence.includes(index)
  ).length;
  const checklistComplete =
    invalidChecked.length === 0 &&
    confirmedCount === requirement.evidence.length;
  const sourcesExist = draft.evidenceIds.every(id =>
    scopeEvidence.some(e => e.id === id)
  );
  const sourcesCurrent =
    draft.evidenceIds.length > 0 &&
    draft.evidenceIds.every(id => {
      const item = scopeEvidence.find(e => e.id === id);
      return !!item && evidenceIsCurrent(item);
    });
  const notesComplete = (draft.notes || "").trim().length >= 15;
  const canVerify =
    checklistComplete && sourcesCurrent && notesComplete && humanConfirmed;
  // Keep the existing server validation authoritative, including malformed historical selections.
  const validDraft =
    !validateAssessment(requirement, draft, scopeEvidence) &&
    (draft.status !== "verified" || canVerify);
  const outline = guidelineOutline(requirement.guideline[language]);
  type Issue = { key: StandardsReviewKey; tab: "evidence" | "assessment" };
  const verificationIssues: Issue[] = [];
  if (!checklistComplete)
    verificationIssues.push({
      key: invalidChecked.length ? "invalidChecklist" : "missingChecklist",
      tab: "evidence",
    });
  if (!sourcesCurrent)
    verificationIssues.push({
      key: draft.evidenceIds.length ? "invalidSources" : "missingSources",
      tab: "evidence",
    });
  if (!notesComplete)
    verificationIssues.push({ key: "missingNotes", tab: "assessment" });
  if (!humanConfirmed)
    verificationIssues.push({ key: "missingHuman", tab: "assessment" });
  const draftIssues: Issue[] = [];
  if (invalidChecked.length)
    draftIssues.push({ key: "invalidChecklist", tab: "evidence" });
  if (!sourcesExist)
    draftIssues.push({ key: "invalidDraftSources", tab: "evidence" });
  const needsJustification =
    draft.status === "not_applicable" &&
    (draft.justification || "").trim().length < 15;
  const activeIssues =
    draft.status === "verified" ? verificationIssues : draftIssues;
  const nextIssue =
    activeIssues[0] ||
    (draft.status !== "not_applicable"
      ? verificationIssues.find(issue => issue.key !== "missingHuman")
      : undefined);

  function navigate(next: StandardsReviewTab) {
    setTab(next);
    if (bodyRef.current) bodyRef.current.scrollTop = 0;
  }
  function update<K extends keyof AssessmentInput>(
    key: K,
    value: AssessmentInput[K]
  ) {
    setDraft(previous => ({ ...previous, [key]: value }));
    setSaveError(false);
    setHumanConfirmed(false);
    setAttempted(false);
  }
  function toggle(
    key: "checkedEvidence" | "evidenceIds",
    id: number,
    checked: boolean
  ) {
    update(
      key,
      checked
        ? Array.from(new Set([...draft[key], id]))
        : draft[key].filter(value => value !== id)
    );
  }
  async function persist() {
    if (projectId !== null || !canWrite || save.isPending) return;
    if (!validDraft) {
      setAttempted(true);
      navigate(
        needsJustification ? "assessment" : activeIssues[0]?.tab || "assessment"
      );
      return;
    }
    setSaveError(false);
    try {
      await save.mutateAsync({
        ...draft,
        projectId: null,
        notes: draft.notes?.trim() || null,
        gap: draft.gap?.trim() || null,
        responsible: draft.responsible?.trim() || null,
        justification: draft.justification?.trim() || null,
      });
      await onSaved();
      toast.success(text("saved"));
      onClose();
    } catch {
      setSaveError(true);
    }
  }
  function requestVerification() {
    if (disabled) return;
    update("status", "verified");
    setAttempted(true);
    // This is only a requested draft state, never automatic approval or persistence.
    navigate(verificationIssues[0]?.tab || "assessment");
  }
  function nextAction() {
    const target = needsJustification
      ? "assessment"
      : nextIssue?.tab || "assessment";
    return (
      <div className="review-next" role={attempted ? "alert" : "status"}>
        <div>
          <p className="text-xs font-semibold text-primary">
            {copy("nextAction")}
          </p>
          <p className="review-copy mt-1">
            {needsJustification
              ? text("invalidJustification")
              : nextIssue
                ? copy(nextIssue.key)
                : copy(draft.status === "verified" ? "readyVerify" : "ready")}
          </p>
        </div>
        {(nextIssue || needsJustification || tab !== "assessment") && (
          <Button variant="outline" size="sm" onClick={() => navigate(target)}>
            {copy(target === "evidence" ? "goEvidence" : "goAssessment")}
            <ArrowRight aria-hidden className="size-4" />
          </Button>
        )}
      </div>
    );
  }
  function latestAssessment() {
    return (
      <section
        className="review-card review-card-muted"
        aria-label={copy("latestAssessment")}
      >
        <h3 className="review-title">{copy("latestAssessment")}</h3>
        <p className="review-hint mt-1">{copy("savedRecord")}</p>
        {assessment ? (
          <>
            <div className="mt-4">
              <AssessmentBadge
                requirement={requirement}
                assessment={assessment}
                evidence={scopeEvidence}
              />
            </div>
            <dl className="review-meta mt-4">
              <div>
                <dt>{text("reviewBy")}</dt>
                <dd>
                  {assessment.reviewedBy ? `#${assessment.reviewedBy}` : "—"}
                </dd>
              </div>
              <div>
                <dt>{text("latestReview")}</dt>
                <dd>
                  {assessment.reviewedAt
                    ? localDate(assessment.reviewedAt, language, true)
                    : text("notReviewed")}
                </dd>
              </div>
              <div>
                <dt>{text("owner")}</dt>
                <dd className="break-words">
                  {assessment.responsible || text("unassigned")}
                </dd>
              </div>
              <div>
                <dt>{text("due")}</dt>
                <dd>
                  {assessment.dueAt
                    ? localDate(assessment.dueAt, language)
                    : text("noDue")}
                </dd>
              </div>
            </dl>
            <div className="review-summary-block">
              <h4 className="standards-field-label">{text("reviewNotes")}</h4>
              <p className="review-copy">
                {assessment.notes || copy("noConclusion")}
              </p>
            </div>
            <div className="review-summary-block">
              <h4 className="standards-field-label">{text("gap")}</h4>
              <p className="review-copy">
                {assessment.gap || copy("noAction")}
              </p>
            </div>
            {assessment.justification && (
              <div className="review-summary-block">
                <h4 className="standards-field-label">
                  {text("justification")}
                </h4>
                <p className="review-copy">{assessment.justification}</p>
              </div>
            )}
          </>
        ) : (
          <p className="review-copy mt-4 text-muted-foreground">
            {copy("noAssessment")}
          </p>
        )}
      </section>
    );
  }
  function evidenceDocument(
    id: number,
    item?: StandardEvidence,
    otherFamily = false
  ) {
    const current = !!item && evidenceIsCurrent(item);
    return (
      <div
        key={id}
        className={`review-document ${draft.evidenceIds.includes(id) ? "is-selected" : ""}`}
      >
        <div className="flex items-start gap-3">
          <Checkbox
            aria-label={item?.title || `${text("unavailableReference")} #${id}`}
            className="mt-1"
            disabled={disabled}
            checked={draft.evidenceIds.includes(id)}
            onCheckedChange={checked =>
              toggle("evidenceIds", id, checked === true)
            }
          />
          <div className="min-w-0 flex-1">
            {item ? (
              <>
                <DocumentLink evidence={item}>
                  <span className="text-sm font-medium">{item.title}</span>
                  {isSafeHttps(item.sourceUrl) && (
                    <ExternalLink aria-hidden className="size-3.5 shrink-0" />
                  )}
                </DocumentLink>
                <p className="review-hint mt-1">
                  {item.sourceSystem} · {text("version")}: {item.version || "—"}{" "}
                  · {item.owner || text("unassigned")}
                </p>
                <p
                  className={`review-hint mt-1 ${!current ? "review-invalid" : ""}`}
                >
                  {!isSafeHttps(item.sourceUrl)
                    ? copy("sourceInvalid")
                    : item.validUntil
                      ? `${text(current ? "expiry" : "expired")}: ${localDate(item.validUntil, language)}`
                      : text("noExpiry")}
                </p>
              </>
            ) : (
              <>
                <p className="text-sm font-medium">
                  {text("unavailableReference")} #{id}
                </p>
                <p className="review-hint review-invalid mt-1">
                  {copy("sourceInvalid")}
                </p>
              </>
            )}
            {otherFamily && item && (
              <p className="review-hint mt-1">{text("wrongFamily")}</p>
            )}
          </div>
        </div>
      </div>
    );
  }

  return (
    <Dialog
      open
      onOpenChange={open => {
        if (!open && !save.isPending) onClose();
      }}
    >
      <DialogContent
        showCloseButton={false}
        className="standards-review-workflow sm:max-w-[1120px]"
        onInteractOutside={e => {
          if (save.isPending) e.preventDefault();
        }}
        onEscapeKeyDown={e => {
          if (save.isPending) e.preventDefault();
        }}
      >
        <DialogHeader className="review-heading">
          <div className="flex items-start justify-between gap-4">
            <div className="min-w-0">
              <p className="standards-kicker mb-2 text-primary">
                {standard.code} ·{" "}
                {standardFamilyText[requirement.familyKey][language]}
              </p>
              <DialogTitle className="pr-3 text-lg leading-6 md:text-2xl md:leading-7">
                {requirement.title[language]}
              </DialogTitle>
              <DialogDescription className="mt-2 text-xs leading-5">
                {text("corporateScope")} ·{" "}
                {standardPhaseText[requirement.phase][language]} ·{" "}
                {text("priority")}: {text(requirement.priority)}
              </DialogDescription>
            </div>
            <DialogClose asChild>
              <Button
                size="icon"
                variant="ghost"
                disabled={save.isPending}
                aria-label={text("close")}
              >
                <X className="size-5" />
              </Button>
            </DialogClose>
          </div>
          <div className="review-current mt-2">
            <span>{copy("savedStatus")}:</span>
            <AssessmentBadge
              requirement={requirement}
              assessment={assessment}
              evidence={scopeEvidence}
            />
            <span className="review-hint">
              {text("latestReview")}:{" "}
              {assessment?.reviewedAt
                ? localDate(assessment.reviewedAt, language, true)
                : text("notReviewed")}
              {assessment?.reviewedBy
                ? ` · ${text("reviewBy")} #${assessment.reviewedBy}`
                : ""}
            </span>
            {!editable && <Badge variant="outline">{text("readOnly")}</Badge>}
          </div>
        </DialogHeader>
        <Tabs
          value={tab}
          onValueChange={value => navigate(value as StandardsReviewTab)}
          className="review-tabs"
        >
          <TabsList className="review-tab-list" aria-label={copy("navigation")}>
            <TabsTrigger value="requirement">
              <BookOpen aria-hidden className="size-4" />
              {copy("requirement")}
            </TabsTrigger>
            <TabsTrigger value="guidance">
              <FileCheck2 aria-hidden className="size-4" />
              {copy("guidance")}
            </TabsTrigger>
            <TabsTrigger value="evidence">
              <Files aria-hidden className="size-4" />
              {copy("evidence")}
            </TabsTrigger>
            <TabsTrigger value="assessment">
              <ClipboardCheck aria-hidden className="size-4" />
              {copy("assessment")}
            </TabsTrigger>
            <TabsTrigger value="analysis">
              <FileSearch aria-hidden className="size-4" />
              {text("analysis")}
            </TabsTrigger>
          </TabsList>
          <div className="review-body" ref={bodyRef}>
            <nav className="review-steps" aria-label={copy("navigation")}>
              {(
                [
                  ["guidance", "readGuidance"],
                  ["evidence", "linkEvidence"],
                  ["assessment", "reviewSave"],
                ] as const
              ).map(([target, label], index) => (
                <button
                  type="button"
                  key={target}
                  aria-current={tab === target ? "step" : undefined}
                  onClick={() => navigate(target)}
                >
                  <span aria-hidden>{index + 1}</span>
                  {copy(label)}
                </button>
              ))}
            </nav>
            <TabsContent value="requirement" className="review-panel">
              <div className="review-grid">
                <div className="space-y-5">
                  <section className="review-card">
                    <h3 className="review-title">{text("overview")}</h3>
                    <p className="review-copy mt-3">
                      {requirement.overview[language]}
                    </p>
                    <p className="review-hint mt-3">{copy("reviewPurpose")}</p>
                    <Button
                      variant="outline"
                      className="mt-4"
                      onClick={() => navigate("guidance")}
                    >
                      {copy("readGuidance")}
                      <ArrowRight aria-hidden className="size-4" />
                    </Button>
                  </section>
                  <section className="review-card">
                    <h3 className="review-title">{text("clause")}</h3>
                    <p className="review-copy mt-3 font-medium">
                      {standard.code} · {requirement.clause}
                    </p>
                    <p className="review-hint mt-2">
                      {text("edition")}: {standard.edition}
                    </p>
                    <p className="review-hint mt-3">{copy("referenceNote")}</p>
                    <h4 className="standards-field-label mt-5">
                      {text("scope")}
                    </h4>
                    <p className="review-copy">
                      {standard.scopeNote[language]}
                    </p>
                    <h4 className="standards-field-label mt-5">
                      {text("officialSources")}
                    </h4>
                    <ul className="space-y-3">
                      {standard.sources.length ? (
                        standard.sources.map(source => (
                          <li key={source.url} className="review-copy">
                            {isSafeHttps(source.url) ? (
                              <a
                                href={source.url}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="standards-source-link"
                              >
                                {source.title}
                                <ExternalLink
                                  aria-hidden
                                  className="size-3.5 shrink-0"
                                />
                              </a>
                            ) : (
                              <span>{source.title}</span>
                            )}
                          </li>
                        ))
                      ) : (
                        <li className="review-hint">{copy("noSources")}</li>
                      )}
                    </ul>
                  </section>
                </div>
                {latestAssessment()}
              </div>
            </TabsContent>
            <TabsContent value="guidance" className="review-panel space-y-5">
              <section className="review-card review-guidance">
                <h3 className="review-title">{copy("prepare")}</h3>
                <p className="review-hint mt-2">{copy("guidanceNote")}</p>
                <p className="review-copy mt-5 whitespace-pre-wrap">
                  {requirement.guideline[language]}
                </p>
              </section>
              {outline.length > 0 && (
                <details className="review-card review-outline">
                  <summary>{copy("outline")}</summary>
                  <p className="review-hint mt-3">{copy("outlineNote")}</p>
                  <ol>
                    {outline.map((topic, index) => (
                      <li key={index} className="review-copy">
                        {topic}
                      </li>
                    ))}
                  </ol>
                </details>
              )}
              <div className="flex justify-end">
                <Button variant="outline" onClick={() => navigate("evidence")}>
                  {copy("linkEvidence")}
                  <ArrowRight aria-hidden className="size-4" />
                </Button>
              </div>
            </TabsContent>
            <TabsContent value="evidence" className="review-panel">
              <div className="mb-5">
                <h3 className="review-title">{copy("evidence")}</h3>
                <p className="review-hint mt-1">{copy("evidencePurpose")}</p>
              </div>
              <div className="review-grid review-evidence-grid">
                <section className="review-card">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h4 className="review-title">{copy("checklistStep")}</h4>
                    <Badge variant="outline">{copy("expectedRequired")}</Badge>
                  </div>
                  <p className="review-hint mt-2">{text("checklistNote")}</p>
                  <p className="mt-4 text-xs font-semibold text-primary">
                    {copy("confirmedCount", {
                      count: confirmedCount,
                      total: requirement.evidence.length,
                    })}
                  </p>
                  <div className="mt-3 space-y-2">
                    {requirement.evidence.map((item, index) => (
                      <label
                        key={index}
                        className={`standards-check-row ${draft.checkedEvidence.includes(index) ? "is-checked" : ""}`}
                      >
                        <Checkbox
                          disabled={disabled}
                          checked={draft.checkedEvidence.includes(index)}
                          onCheckedChange={checked =>
                            toggle("checkedEvidence", index, checked === true)
                          }
                          className="mt-0.5"
                        />
                        <span className="review-copy">{item[language]}</span>
                      </label>
                    ))}
                    {invalidChecked.map(id => (
                      <label key={id} className="standards-check-row">
                        <Checkbox
                          checked
                          disabled={disabled}
                          onCheckedChange={checked =>
                            toggle("checkedEvidence", id, checked === true)
                          }
                        />
                        <span className="review-hint review-invalid">
                          {copy("invalidChecklist")} #{id}
                        </span>
                      </label>
                    ))}
                  </div>
                </section>
                <section className="review-card">
                  <h4 className="review-title">{copy("sourcesStep")}</h4>
                  <p className="review-hint mt-2">{text("reuseNote")}</p>
                  <p className="mt-4 text-xs font-semibold text-primary">
                    {copy("linkedCount", { count: draft.evidenceIds.length })}
                  </p>
                  <div className="mt-3 space-y-2">
                    {familyEvidence.length ? (
                      familyEvidence.map(item =>
                        evidenceDocument(item.id, item)
                      )
                    ) : (
                      <p className="rounded-xl border border-dashed p-4 review-copy text-muted-foreground">
                        {text("noEvidence")}
                      </p>
                    )}
                    {otherSelected.map(id =>
                      evidenceDocument(
                        id,
                        scopeEvidence.find(e => e.id === id),
                        true
                      )
                    )}
                  </div>
                </section>
              </div>
              <div className="mt-5 flex justify-end">
                <Button
                  variant="outline"
                  onClick={() => navigate("assessment")}
                >
                  {copy("reviewSave")}
                  <ArrowRight aria-hidden className="size-4" />
                </Button>
              </div>
            </TabsContent>
            <TabsContent value="assessment" className="review-panel">
              {editable && nextAction()}
              <div className="review-grid">
                <section className="review-card" aria-label={copy("draft")}>
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <h3 className="review-title">{copy("assessment")}</h3>
                    <Badge variant="outline">{copy("draft")}</Badge>
                  </div>
                  <p className="review-hint mt-2">
                    {copy("assessmentPurpose")}
                  </p>
                  <div className="mt-5 grid gap-4 sm:grid-cols-2">
                    <div className="sm:col-span-2">
                      <label
                        htmlFor="standards-assessment-status"
                        className="standards-field-label"
                      >
                        {text("status")} · {copy("draftStatus")}
                      </label>
                      <select
                        id="standards-assessment-status"
                        className="standards-select w-full"
                        value={draft.status}
                        disabled={disabled}
                        onChange={e =>
                          update(
                            "status",
                            e.target.value as AssessmentInput["status"]
                          )
                        }
                      >
                        {STANDARD_STATUSES.map(status => (
                          <option key={status} value={status}>
                            {standardStatusText[status][language]}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label
                        htmlFor="standards-assessment-owner"
                        className="standards-field-label"
                      >
                        {text("owner")}
                      </label>
                      <Input
                        id="standards-assessment-owner"
                        value={draft.responsible || ""}
                        maxLength={200}
                        placeholder={text("unassigned")}
                        disabled={disabled}
                        onChange={e => update("responsible", e.target.value)}
                      />
                    </div>
                    <div>
                      <label
                        htmlFor="standards-assessment-due"
                        className="standards-field-label"
                      >
                        {text("due")}
                      </label>
                      <Input
                        id="standards-assessment-due"
                        type="date"
                        value={dateInput(draft.dueAt)}
                        disabled={disabled}
                        onChange={e =>
                          update("dueAt", dateTimestamp(e.target.value))
                        }
                      />
                    </div>
                  </div>
                  <div className="mt-5">
                    <label
                      htmlFor="standards-assessment-notes"
                      className="standards-field-label"
                    >
                      {text("reviewNotes")}
                    </label>
                    <Textarea
                      id="standards-assessment-notes"
                      value={draft.notes || ""}
                      maxLength={2000}
                      disabled={disabled}
                      placeholder={text("reviewNotesPlaceholder")}
                      className="min-h-32 text-sm leading-6"
                      aria-describedby="review-conclusion-hint"
                      onChange={e => update("notes", e.target.value)}
                    />
                    <p id="review-conclusion-hint" className="review-hint mt-2">
                      {copy("conclusionHint")}
                    </p>
                  </div>
                  <div className="mt-5">
                    <label
                      htmlFor="standards-assessment-gap"
                      className="standards-field-label"
                    >
                      {text("gap")}
                    </label>
                    <Textarea
                      id="standards-assessment-gap"
                      value={draft.gap || ""}
                      maxLength={2000}
                      disabled={disabled}
                      placeholder={text("gapPlaceholder")}
                      className="min-h-28 text-sm leading-6"
                      aria-describedby="review-actions-hint"
                      onChange={e => update("gap", e.target.value)}
                    />
                    <p id="review-actions-hint" className="review-hint mt-2">
                      {copy("actionsHint")}
                    </p>
                  </div>
                  {draft.status === "not_applicable" && (
                    <div className="mt-5">
                      <label
                        htmlFor="standards-assessment-justification"
                        className="standards-field-label"
                      >
                        {text("justification")}
                      </label>
                      <Textarea
                        id="standards-assessment-justification"
                        value={draft.justification || ""}
                        maxLength={2000}
                        disabled={disabled}
                        placeholder={text("justificationPlaceholder")}
                        className="min-h-28"
                        onChange={e => update("justification", e.target.value)}
                      />
                    </div>
                  )}
                  {draft.status === "verified" && editable && (
                    <section className="review-summary-block">
                      <h4 className="review-title flex items-center gap-2">
                        <CheckCircle2
                          aria-hidden
                          className="size-4 text-primary"
                        />
                        {copy("humanReview")}
                      </h4>
                      <p className="review-hint mt-2">{copy("humanHint")}</p>
                      <label className="standards-check-row mt-3">
                        <Checkbox
                          checked={humanConfirmed}
                          disabled={
                            !checklistComplete ||
                            !sourcesCurrent ||
                            !notesComplete ||
                            save.isPending
                          }
                          onCheckedChange={checked => {
                            setHumanConfirmed(checked === true);
                            setAttempted(false);
                          }}
                          className="mt-1"
                        />
                        <span className="review-copy">
                          {text("humanConfirm")}
                        </span>
                      </label>
                      <details className="review-outline mt-3">
                        <summary>{copy("expectedRequired")}</summary>
                        <p className="review-hint mt-2">
                          {text("verificationRules")}
                        </p>
                      </details>
                    </section>
                  )}
                </section>
                <div className="space-y-4">
                  {latestAssessment()}
                  <p className="review-hint">{text("boundary")}</p>
                </div>
              </div>
            </TabsContent>
            <TabsContent value="analysis" className="review-panel">
              <StandardsAnalysis
                key={`${projectId}-${standard.id}-${requirement.id}`}
                projectId={projectId}
                standard={standard}
                requirement={requirement}
                canWrite={editable}
              />
              <div className="mt-5 flex justify-end">
                <Button
                  variant="outline"
                  onClick={() => navigate("assessment")}
                >
                  {copy("goAssessment")}
                  <ArrowRight aria-hidden className="size-4" />
                </Button>
              </div>
            </TabsContent>
          </div>
        </Tabs>
        <footer className="review-footer">
          <div className="review-footer-note">
            {saveError ? (
              <p role="alert" className="text-sm text-destructive">
                {text("saveError")}
              </p>
            ) : attempted && !validDraft ? (
              <div role="alert">
                <p className="review-hint review-invalid">
                  {needsJustification
                    ? text("invalidJustification")
                    : copy(activeIssues[0]?.key || "verificationPending")}
                </p>
                <button
                  type="button"
                  className="text-xs font-semibold text-primary underline underline-offset-4"
                  onClick={() =>
                    navigate(
                      needsJustification
                        ? "assessment"
                        : activeIssues[0]?.tab || "assessment"
                    )
                  }
                >
                  {copy(
                    !needsJustification && activeIssues[0]?.tab === "evidence"
                      ? "goEvidence"
                      : "goAssessment"
                  )}
                </button>
              </div>
            ) : (
              <p className="review-hint">
                {copy(
                  editable && draft.status !== "verified"
                    ? "draftSaveHint"
                    : "savedUnchanged"
                )}
              </p>
            )}
          </div>
          <Button variant="outline" onClick={onClose} disabled={save.isPending}>
            {text("close")}
          </Button>
          {editable && (
            <>
              {draft.status !== "verified" && (
                <Button
                  variant="outline"
                  onClick={requestVerification}
                  disabled={save.isPending}
                >
                  <CheckCircle2 aria-hidden className="size-4" />
                  {copy("verify")}
                </Button>
              )}
              <Button onClick={() => void persist()} disabled={save.isPending}>
                {save.isPending ? (
                  <Loader2 className="size-4 animate-spin" />
                ) : (
                  <Save aria-hidden className="size-4" />
                )}
                {save.isPending
                  ? text("saving")
                  : draft.status === "verified"
                    ? copy("saveVerification")
                    : text("save")}
              </Button>
            </>
          )}
        </footer>
      </DialogContent>
    </Dialog>
  );
}
