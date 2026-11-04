import { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowRight,
  BookOpen,
  CheckCircle2,
  ClipboardCheck,
  ExternalLink,
  FileCheck2,
  FileSearch,
  Files,
  Link2,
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
  StandardPlan,
  StandardRequirement,
} from "@shared/standards-types";
import { STANDARD_STATUSES } from "@shared/standards-types";
import {
  MAX_JOINT_ASSESSMENTS,
  standardsSynergyCandidates,
  synergyCandidateKey,
  type JointAssessmentRecord,
  type StandardsSynergyCandidate,
} from "@shared/standards-synergy";
import {
  standardsReuseOffers,
  type StandardsReuseOffer,
} from "@shared/standards-reuse";
import {
  assessmentFor,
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
import { synergyText } from "@/lib/standards-synergy-text";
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
import {
  StandardsSynergyPanel,
  type StandardsJointDrafts,
} from "./StandardsSynergyPanel";
import { StandardsReuseSources } from "./StandardsReuseSources";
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

function cleanDraft(
  draft: AssessmentInput
): AssessmentInput & { projectId: null } {
  return {
    ...draft,
    projectId: null,
    notes: draft.notes?.trim() || null,
    gap: draft.gap?.trim() || null,
    responsible: draft.responsible?.trim() || null,
    justification: draft.justification?.trim() || null,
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
  catalog = [],
  assessments = [],
  plans = [],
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
  catalog?: StandardDefinition[];
  assessments?: StandardAssessment[];
  plans?: StandardPlan[];
  initialTab?: "review" | "analysis" | "connections";
}) {
  const { language } = useLanguage();
  const text = standardsText(language);
  const copy = reviewText(language);
  const synergy = synergyText(language);
  const [draft, setDraft] = useState(() =>
    makeDraft(projectId, standard, requirement, assessment)
  );
  const [humanConfirmed, setHumanConfirmed] = useState(false);
  const [targets, setTargets] = useState<StandardsJointDrafts>({});
  const [batchConfirmed, setBatchConfirmed] = useState(false);
  const [jointAttempted, setJointAttempted] = useState(false);
  const candidates = useMemo(
    () =>
      projectId === null
        ? standardsSynergyCandidates(catalog, standard.id, requirement)
        : [],
    [catalog, standard.id, requirement, projectId]
  );
  const [tab, setTab] = useState<StandardsReviewTab>(() =>
    reviewInitialTab(initialTab)
  );
  const [saveError, setSaveError] = useState(false);
  const [attempted, setAttempted] = useState(false);
  const bodyRef = useRef<HTMLDivElement>(null);
  const save = trpc.standards.saveAssessment.useMutation();
  const saveJoint = trpc.standards.saveJointAssessments.useMutation();
  const pending = save.isPending || saveJoint.isPending;
  const editable = canWrite && projectId === null;
  const disabled = !editable || pending;
  const scopeEvidence = evidence.filter(e => isStandardsScope(e, projectId));
  const familyEvidence = scopeEvidence.filter(
    e => e.familyKey === requirement.familyKey
  );
  const reuseOffers = useMemo(
    () =>
      projectId === null
        ? standardsReuseOffers(
            catalog,
            standard.id,
            requirement,
            assessments,
            evidence
          )
        : [],
    [catalog, standard.id, requirement, assessments, evidence, projectId]
  );
  function reuseOffer(offer: StandardsReuseOffer) {
    if (disabled) return;
    // References only: preserve source assessment and require a new destination decision.
    update(
      "evidenceIds",
      Array.from(
        new Set([
          ...draft.evidenceIds,
          ...offer.documents.map(document => document.id),
        ])
      )
    );
    toast.success(
      language === "en"
        ? "Documents linked to this draft. Check the target additions before verifying."
        : "Documentos associados ao rascunho. Confere os extras do destino antes de verificar."
    );
    navigate("evidence");
  }
  const sourceFingerprint = JSON.stringify(
    draft.evidenceIds.map(id => {
      const source = scopeEvidence.find(item => item.id === id);
      return source
        ? [
            id,
            source.sourceUrl,
            source.sourceSystem,
            source.version,
            source.owner,
            source.validUntil,
            source.updatedAt,
          ]
        : [id, null];
    })
  );
  useEffect(() => {
    // Refreshed/versioned documents need a new decision, even when IDs stay identical.
    setHumanConfirmed(false);
    setBatchConfirmed(false);
    setTargets(previous =>
      Object.fromEntries(
        Object.entries(previous).map(([key, target]) => [
          key,
          { ...target, humanConfirmed: false },
        ])
      )
    );
  }, [sourceFingerprint]);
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
  const selectedTargets = Object.values(targets);
  const targetsValid =
    selectedTargets.length > 0 &&
    selectedTargets.every(target => {
      const candidate = candidates.find(
        item =>
          item.standard.id === target.standardId &&
          item.requirement.id === target.requirementId
      );
      return (
        !!candidate &&
        target.status === "verified" &&
        target.humanConfirmed &&
        !validateAssessment(candidate.requirement, target, scopeEvidence)
      );
    });
  const canConfirmBatch =
    validDraft && draft.status === "verified" && targetsValid;
  const validJoint = canConfirmBatch && batchConfirmed;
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
    setBatchConfirmed(false);
    setJointAttempted(false);
    if (key === "evidenceIds") {
      const ids = value as number[];
      setTargets(previous =>
        Object.fromEntries(
          Object.entries(previous).map(([id, target]) => [
            id,
            { ...target, evidenceIds: [...ids], humanConfirmed: false },
          ])
        )
      );
    }
  }
  function selectTarget(
    candidate: StandardsSynergyCandidate,
    selected: boolean
  ) {
    if (disabled) return;
    const key = synergyCandidateKey(
      candidate.standard.id,
      candidate.requirement.id
    );
    setTargets(previous => {
      if (!selected) {
        const next = { ...previous };
        delete next[key];
        return next;
      }
      if (
        Object.keys(previous).length >= MAX_JOINT_ASSESSMENTS - 1 ||
        Object.values(previous).some(
          target => target.standardId === candidate.standard.id
        )
      )
        return previous;
      const existing = assessmentFor(
        assessments,
        null,
        candidate.standard.id,
        candidate.requirement.id
      );
      return {
        ...previous,
        [key]: {
          ...makeDraft(
            null,
            candidate.standard,
            candidate.requirement,
            existing
          ),
          status: "verified",
          checkedEvidence: [],
          evidenceIds: [...draft.evidenceIds],
          notes: "",
          humanConfirmed: false,
        },
      };
    });
    setBatchConfirmed(false);
    setJointAttempted(false);
    setSaveError(false);
  }
  function updateTarget(key: string, patch: Partial<JointAssessmentRecord>) {
    if (disabled) return;
    setTargets(previous =>
      previous[key]
        ? {
            ...previous,
            [key]: {
              ...previous[key],
              ...patch,
              humanConfirmed:
                Object.keys(patch).length === 1 && "humanConfirmed" in patch
                  ? patch.humanConfirmed === true
                  : false,
            },
          }
        : previous
    );
    setBatchConfirmed(false);
    setJointAttempted(false);
    setSaveError(false);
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
  async function persist(joint = selectedTargets.length > 0) {
    if (projectId !== null || !canWrite || pending) return;
    if (joint && !validJoint) {
      setJointAttempted(true);
      navigate("assessment");
      return;
    }
    if (!validDraft) {
      setAttempted(true);
      navigate(
        needsJustification ? "assessment" : activeIssues[0]?.tab || "assessment"
      );
      return;
    }
    setSaveError(false);
    try {
      if (joint) {
        await saveJoint.mutateAsync({
          projectId: null,
          humanConfirmed: true,
          assessments: [draft, ...selectedTargets].map(record => ({
            ...cleanDraft(record),
            projectId: null,
            status: "verified",
            humanConfirmed: true,
          })),
        });
      } else await save.mutateAsync(cleanDraft(draft));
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

  function jointReviewPanel() {
    return (
      <StandardsSynergyPanel
        candidates={candidates}
        sourceStandardId={standard.id}
        sourceRequirement={requirement}
        catalog={catalog}
        targets={targets}
        assessments={assessments}
        plans={plans}
        evidence={scopeEvidence}
        sharedEvidenceIds={draft.evidenceIds}
        disabled={disabled}
        editable={editable}
        batchConfirmed={batchConfirmed}
        canConfirmBatch={canConfirmBatch}
        attempted={jointAttempted}
        onSelect={selectTarget}
        onUpdate={updateTarget}
        onBatchConfirm={confirmed => {
          setBatchConfirmed(confirmed);
          setJointAttempted(false);
        }}
      />
    );
  }

  return (
    <Dialog
      open
      onOpenChange={open => {
        if (!open && !pending) onClose();
      }}
    >
      <DialogContent
        showCloseButton={false}
        className="standards-review-workflow sm:max-w-[1120px]"
        onInteractOutside={e => {
          if (pending) e.preventDefault();
        }}
        onEscapeKeyDown={e => {
          if (pending) e.preventDefault();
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
                disabled={pending}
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
            <TabsTrigger value="connections">
              <Link2 aria-hidden className="size-4" />
              {language === "en" ? "ISO connections" : "Conexões ISO"}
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
            {reuseOffers.some(offer => offer.documents.length) &&
              tab !== "connections" && (
                <div className="iso-reuse-banner">
                  <div className="text-sm">
                    <strong>
                      {language === "en"
                        ? "You have documents in another ISO"
                        : "Já tens documentos noutra ISO"}
                    </strong>
                    <p className="text-xs text-muted-foreground mt-1">
                      {Array.from(
                        new Set(
                          reuseOffers
                            .filter(offer => offer.documents.length)
                            .map(offer => offer.link.sourceStandard.code)
                        )
                      ).join(" · ")}
                    </p>
                  </div>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => navigate("connections")}
                  >
                    {language === "en" ? "View and reuse" : "Ver e reutilizar"}
                    <ArrowRight className="size-4" />
                  </Button>
                </div>
              )}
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
                            pending
                          }
                          onCheckedChange={checked => {
                            setHumanConfirmed(checked === true);
                            setAttempted(false);
                            setBatchConfirmed(false);
                            setJointAttempted(false);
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
              {jointReviewPanel()}
            </TabsContent>
            <TabsContent value="connections" className="review-panel space-y-6">
              <StandardsReuseSources
                offers={reuseOffers}
                selectedEvidenceIds={draft.evidenceIds}
                disabled={disabled}
                editable={editable}
                onReuse={reuseOffer}
              />
              {jointReviewPanel()}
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
            ) : jointAttempted && !validJoint ? (
              <p role="alert" className="review-hint review-invalid">
                {synergy("batchInvalid")}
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
          <Button variant="outline" onClick={onClose} disabled={pending}>
            {text("close")}
          </Button>
          {editable && (
            <>
              {draft.status !== "verified" && (
                <Button
                  variant="outline"
                  onClick={requestVerification}
                  disabled={pending}
                >
                  <CheckCircle2 aria-hidden className="size-4" />
                  {copy("verify")}
                </Button>
              )}
              {selectedTargets.length > 0 && (
                <Button
                  variant="outline"
                  onClick={() => void persist(false)}
                  disabled={pending}
                >
                  {synergy("savePrimary")}
                </Button>
              )}
              <Button onClick={() => void persist()} disabled={pending}>
                {pending ? (
                  <Loader2 className="size-4 animate-spin" />
                ) : (
                  <Save aria-hidden className="size-4" />
                )}
                {pending
                  ? text("saving")
                  : selectedTargets.length > 0
                    ? synergy("saveJoint", {
                        count: selectedTargets.length + 1,
                      })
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
