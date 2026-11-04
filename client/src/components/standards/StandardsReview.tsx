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
  type StandardsReuseLink,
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
import { type StandardsJointDrafts } from "./StandardsSynergyPanel";
import { StandardsInlineReuse } from "./StandardsInlineReuse";
import { StandardsJointActions } from "./StandardsJointActions";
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
  initialJointTarget,
  initialReuseEvidenceIds = [],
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
  initialJointTarget?: { standardId: string; requirementId: string };
  initialReuseEvidenceIds?: number[];
}) {
  const { language } = useLanguage();
  const text = standardsText(language);
  const copy = reviewText(language);
  const synergy = synergyText(language);
  const [draft, setDraft] = useState(() => {
    const current = makeDraft(projectId, standard, requirement, assessment);
    if (!canWrite || projectId !== null || !initialReuseEvidenceIds.length)
      return current;
    const offers = standardsReuseOffers(
      catalog,
      standard.id,
      requirement,
      assessments,
      evidence
    );
    const allowed = new Set(
      offers.flatMap(offer => offer.documents.map(document => document.id))
    );
    const reused = initialReuseEvidenceIds.filter(id => allowed.has(id));
    // An explicit list action links references, never the source's answers or approval.
    return reused.length
      ? {
          ...current,
          evidenceIds: Array.from(new Set([...current.evidenceIds, ...reused])),
          status:
            current.status === "verified"
              ? ("in_progress" as const)
              : current.status,
        }
      : current;
  });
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
  const jointRef = useRef<HTMLDivElement>(null);
  const initialJointHandled = useRef(false);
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
    navigate("assessment");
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
  function prepareTogether(link: StandardsReuseLink) {
    if (
      disabled ||
      link.sourceStandard.id !== standard.id ||
      link.sourceRequirement.id !== requirement.id
    )
      return;
    const candidate = candidates.find(
      item =>
        item.standard.id === link.targetStandard.id &&
        item.requirement.id === link.targetRequirement.id
    );
    if (!candidate) return;
    selectTarget(candidate, true);
    navigate("assessment");
    requestAnimationFrame(() =>
      jointRef.current?.scrollIntoView?.({ block: "start", behavior: "auto" })
    );
  }
  useEffect(() => {
    if (initialJointHandled.current || !initialJointTarget) return;
    initialJointHandled.current = true;
    const candidate = candidates.find(
      item =>
        item.standard.id === initialJointTarget.standardId &&
        item.requirement.id === initialJointTarget.requirementId
    );
    if (candidate && editable) selectTarget(candidate, true);
    // Selection is a local pending draft; no checklist or approval is copied.
  }, [initialJointTarget, candidates, editable]);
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

  const activeTab =
    tab === "guidance" || tab === "requirement"
      ? "guidance"
      : tab === "analysis"
        ? "analysis"
        : "assessment";
  return (
    <Dialog
      open
      onOpenChange={open => {
        if (!open && !pending) onClose();
      }}
    >
      <DialogContent
        showCloseButton={false}
        className="standards-review-workflow iso-review-simple sm:max-w-[960px]"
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
              <p className="standards-kicker mb-2 text-muted-foreground">
                {standard.code} · {requirement.clause}
              </p>
              <DialogTitle className="text-lg leading-7 md:text-xl">
                {requirement.title[language]}
              </DialogTitle>
              <DialogDescription className="mt-2">
                {text("corporateScope")}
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
          {selectedTargets.length > 0 && (
            <div
              className="iso-joint-route"
              aria-label={
                language === "en"
                  ? "This submission covers"
                  : "Esta submissão prepara"
              }
            >
              <Link2 aria-hidden className="size-4 shrink-0" />
              <button type="button" onClick={() => navigate("assessment")}>
                <strong>
                  {standard.code} · {requirement.clause.split(/[—–]/)[0].trim()}
                </strong>
                <span>
                  {confirmedCount}/{requirement.evidence.length}{" "}
                  {language === "en" ? "items checked" : "itens revistos"}
                </span>
              </button>
              <ArrowRight aria-hidden className="size-4 shrink-0" />
              {selectedTargets.map(target => {
                const candidate = candidates.find(
                  item =>
                    item.standard.id === target.standardId &&
                    item.requirement.id === target.requirementId
                );
                if (!candidate) return null;
                return (
                  <button
                    type="button"
                    key={`${target.standardId}:${target.requirementId}`}
                    onClick={() => {
                      navigate("assessment");
                      requestAnimationFrame(() =>
                        jointRef.current?.scrollIntoView?.({ block: "start" })
                      );
                    }}
                  >
                    <strong>
                      {candidate.standard.code} ·{" "}
                      {candidate.requirement.clause.split(/[—–]/)[0].trim()}
                    </strong>
                    <span>
                      {target.checkedEvidence.length}/
                      {candidate.requirement.evidence.length}{" "}
                      {language === "en"
                        ? "items checked · complete extras below"
                        : "itens revistos · completar extras abaixo"}
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </DialogHeader>
        <Tabs
          value={activeTab}
          onValueChange={value => navigate(value as StandardsReviewTab)}
          className="review-tabs"
        >
          <TabsList className="review-tab-list" aria-label={copy("navigation")}>
            <TabsTrigger value="assessment">
              {language === "en"
                ? "Work on this requirement"
                : "Trabalhar neste ponto"}
            </TabsTrigger>
            <TabsTrigger value="guidance">
              {language === "en" ? "Help and history" : "Ajuda e histórico"}
            </TabsTrigger>
            <TabsTrigger value="analysis">{text("analysis")}</TabsTrigger>
          </TabsList>
          <div className="review-body" ref={bodyRef}>
            <TabsContent value="assessment" className="review-panel space-y-4">
              <p className="text-sm leading-6 text-muted-foreground">
                {requirement.overview[language]}
              </p>
              {selectedTargets.length === 0 && (
                <StandardsInlineReuse
                  catalog={catalog}
                  standard={standard}
                  requirement={requirement}
                  assessments={assessments}
                  evidence={scopeEvidence}
                  selectedEvidenceIds={draft.evidenceIds}
                  disabled={disabled}
                  onReuse={reuseOffer}
                  onPrepareTogether={prepareTogether}
                />
              )}
              <section className="review-card" aria-label={copy("evidence")}>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="review-title">
                    {language === "en"
                      ? "1. Link the document"
                      : "1. Associar o documento"}
                  </h3>
                  <span className="text-xs text-muted-foreground">
                    {copy("linkedCount", { count: draft.evidenceIds.length })}
                  </span>
                </div>
                {draft.evidenceIds.length > 0 && (
                  <div className="mt-3 space-y-2">
                    {draft.evidenceIds.map(id =>
                      evidenceDocument(
                        id,
                        scopeEvidence.find(item => item.id === id),
                        scopeEvidence.find(item => item.id === id)
                          ?.familyKey !== requirement.familyKey
                      )
                    )}
                  </div>
                )}
                {familyEvidence.some(
                  item => !draft.evidenceIds.includes(item.id)
                ) && (
                  <details
                    className="review-outline mt-3"
                    open={!draft.evidenceIds.length}
                  >
                    <summary>
                      {language === "en"
                        ? "Choose a registered document"
                        : "Escolher um documento registado"}
                    </summary>
                    <div className="mt-3 space-y-2">
                      {familyEvidence
                        .filter(item => !draft.evidenceIds.includes(item.id))
                        .map(item => evidenceDocument(item.id, item))}
                    </div>
                  </details>
                )}
                {!familyEvidence.length && !draft.evidenceIds.length && (
                  <p className="mt-3 text-sm text-muted-foreground">
                    {language === "en"
                      ? "Register a SharePoint or ACC reference in Shared documents, then link it here."
                      : "Regista uma referência do SharePoint ou ACC em Documentos comuns e associa-a aqui."}
                  </p>
                )}
              </section>
              <section className="review-card" aria-label={copy("draft")}>
                <h3 className="review-title">
                  {language === "en"
                    ? "2. Record what is covered"
                    : "2. Indicar o que está cumprido"}
                </h3>
                <label
                  htmlFor="standards-assessment-notes"
                  className="standards-field-label mt-4"
                >
                  {text("reviewNotes")}
                </label>
                <Textarea
                  id="standards-assessment-notes"
                  value={draft.notes || ""}
                  maxLength={2000}
                  disabled={disabled}
                  placeholder={text("reviewNotesPlaceholder")}
                  className="min-h-24 text-sm leading-6"
                  onChange={e => update("notes", e.target.value)}
                />
                <div className="mt-4 grid gap-4 sm:grid-cols-3">
                  <div>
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
                <details className="review-outline mt-4" open={!!draft.gap}>
                  <summary>{text("gap")}</summary>
                  <label htmlFor="standards-assessment-gap" className="sr-only">
                    {text("gap")}
                  </label>
                  <Textarea
                    id="standards-assessment-gap"
                    value={draft.gap || ""}
                    maxLength={2000}
                    disabled={disabled}
                    placeholder={text("gapPlaceholder")}
                    className="mt-3 min-h-20"
                    onChange={e => update("gap", e.target.value)}
                  />
                </details>
                {draft.status === "not_applicable" && (
                  <div className="mt-4">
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
                      onChange={e => update("justification", e.target.value)}
                    />
                  </div>
                )}
              </section>
              <details
                className="review-card review-outline"
                open={
                  draft.status === "verified" ||
                  invalidChecked.length > 0 ||
                  attempted
                }
              >
                <summary>
                  {language === "en"
                    ? "3. Confirm the evidence before closing"
                    : "3. Confirmar as evidências antes de concluir"}{" "}
                  <span className="text-muted-foreground">
                    · {confirmedCount}/{requirement.evidence.length}
                  </span>
                </summary>
                <p className="review-hint mt-3">{text("checklistNote")}</p>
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
                        className="mt-1"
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
                {draft.status === "verified" && editable && (
                  <label className="standards-check-row mt-4">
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
                    />
                    <span className="review-copy">{text("humanConfirm")}</span>
                  </label>
                )}
              </details>
              <div ref={jointRef} className="iso-joint-workspace">
                <StandardsJointActions
                  candidates={candidates}
                  sourceStandardId={standard.id}
                  sourceRequirement={requirement}
                  catalog={catalog}
                  targets={targets}
                  assessments={assessments}
                  plans={plans}
                  evidence={scopeEvidence}
                  sharedEvidenceIds={draft.evidenceIds}
                  primaryNotes={draft.notes || ""}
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
              </div>
            </TabsContent>
            <TabsContent value="guidance" className="review-panel space-y-4">
              <section className="review-card review-guidance">
                <h3 className="review-title">{copy("prepare")}</h3>
                <p className="review-copy mt-3 whitespace-pre-wrap">
                  {requirement.guideline[language]}
                </p>
              </section>
              {latestAssessment()}
              <details className="review-card review-outline">
                <summary>
                  {text("scope")} · {text("officialSources")}
                </summary>
                <p className="review-copy mt-3">
                  {standard.scopeNote[language]}
                </p>
                <p className="review-hint mt-3">
                  {text("edition")}: {standard.edition}
                </p>
                <ul className="mt-3 space-y-2">
                  {standard.sources.map(source => (
                    <li key={source.url}>
                      {isSafeHttps(source.url) ? (
                        <a
                          href={source.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="standards-source-link text-sm"
                        >
                          {source.title}
                          <ExternalLink className="size-3" />
                        </a>
                      ) : (
                        source.title
                      )}
                    </li>
                  ))}
                </ul>
              </details>
            </TabsContent>
            <TabsContent value="analysis" className="review-panel">
              <StandardsAnalysis
                key={`${projectId}-${standard.id}-${requirement.id}`}
                projectId={projectId}
                standard={standard}
                requirement={requirement}
                canWrite={editable}
              />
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
              <p role="alert" className="review-hint review-invalid">
                {needsJustification
                  ? text("invalidJustification")
                  : copy(activeIssues[0]?.key || "verificationPending")}
              </p>
            ) : (
              <p className="review-hint">
                {language === "en"
                  ? "Shared documents. A separate decision for each ISO."
                  : "Documentos partilhados. Decisão própria em cada ISO."}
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
                  <Save className="size-4" />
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
