import { useState } from "react";
import {
  CheckCircle2,
  ExternalLink,
  FileCheck2,
  FileSearch,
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
import { safeIds } from "@shared/standards-progress";
import { useLanguage } from "@/contexts/LanguageContext";
import {
  standardFamilyText,
  standardPhaseText,
  standardStatusText,
  standardsText,
} from "@/lib/standards-ui-text";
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
  localDate,
} from "./StandardsPrimitives";
import { StandardsAnalysis } from "./StandardsAnalysis";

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
  const [draft, setDraft] = useState(() =>
    makeDraft(projectId, standard, requirement, assessment)
  );
  const [humanConfirmed, setHumanConfirmed] = useState(false);
  const [tab, setTab] = useState(initialTab);
  const [saveError, setSaveError] = useState(false);
  const save = trpc.standards.saveAssessment.useMutation();
  const scopeEvidence = evidence.filter(e => e.projectId === projectId);
  const familyEvidence = scopeEvidence.filter(
    e => e.familyKey === requirement.familyKey
  );
  const otherSelected = draft.evidenceIds.filter(
    id => !familyEvidence.some(e => e.id === id)
  );
  const checklistComplete = requirement.evidence.every((_, index) =>
    draft.checkedEvidence.includes(index)
  );
  const sourcesCurrent =
    draft.evidenceIds.length > 0 &&
    draft.evidenceIds.every(id => {
      const item = scopeEvidence.find(e => e.id === id);
      return !!item && evidenceIsCurrent(item);
    });
  const canVerify =
    checklistComplete &&
    sourcesCurrent &&
    (draft.notes || "").trim().length >= 15 &&
    humanConfirmed;
  const validDraft =
    draft.status === "verified"
      ? canVerify
      : draft.status === "not_applicable"
        ? (draft.justification || "").trim().length >= 15
        : true;
  function update<K extends keyof AssessmentInput>(
    key: K,
    value: AssessmentInput[K]
  ) {
    setDraft(previous => ({ ...previous, [key]: value }));
    setSaveError(false);
    if (key !== "status") setHumanConfirmed(false);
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
    if (projectId !== null || !canWrite || !validDraft || save.isPending)
      return;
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
  return (
    <Dialog
      open
      onOpenChange={open => {
        if (!open && !save.isPending) onClose();
      }}
    >
      <DialogContent
        showCloseButton={false}
        className="standards-review-dialog sm:max-w-[1100px]"
        onInteractOutside={e => {
          if (save.isPending) e.preventDefault();
        }}
      >
        <DialogHeader className="standards-review-heading">
          <div className="flex items-start justify-between gap-4">
            <div className="min-w-0">
              <p className="standards-kicker mb-2 text-primary">
                {standard.code} ·{" "}
                {standardFamilyText[requirement.familyKey][language]}
              </p>
              <DialogTitle className="pr-3 text-xl leading-7 md:text-2xl">
                {requirement.title[language]}
              </DialogTitle>
              <DialogDescription className="mt-2">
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
          <div className="mt-3 flex flex-wrap items-center gap-3">
            <AssessmentBadge
              requirement={requirement}
              assessment={assessment}
              evidence={scopeEvidence}
            />
            <span className="text-xs text-muted-foreground">
              {text("latestReview")}:{" "}
              {assessment?.reviewedAt
                ? localDate(assessment.reviewedAt, language, true)
                : text("notReviewed")}
              {assessment?.reviewedBy
                ? ` · ${text("reviewBy")} #${assessment.reviewedBy}`
                : ""}
            </span>
            {!canWrite && <Badge variant="outline">{text("readOnly")}</Badge>}
          </div>
        </DialogHeader>
        <Tabs
          value={tab}
          onValueChange={value => setTab(value as "review" | "analysis")}
          className="min-h-0"
        >
          <TabsList className="mx-5 mt-4 sm:mx-7">
            <TabsTrigger value="review">
              <FileCheck2 className="mr-2 size-4" />
              {text("review")}
            </TabsTrigger>
            <TabsTrigger value="analysis">
              <FileSearch className="mr-2 size-4" />
              {text("analysis")}
            </TabsTrigger>
          </TabsList>
          <div className="standards-review-scroll">
            <TabsContent value="review" className="mt-0">
              <div className="grid gap-7 lg:grid-cols-[1.05fr_1fr]">
                <div className="space-y-6">
                  <section>
                    <h3 className="standards-section-title">
                      {text("overview")}
                    </h3>
                    <p className="mt-3 text-sm leading-7 text-muted-foreground">
                      {requirement.overview[language]}
                    </p>
                  </section>
                  <section className="standards-guideline">
                    <h3 className="standards-section-title">
                      <FileCheck2 aria-hidden className="size-4" />
                      {text("writingGuideline")}
                    </h3>
                    <p className="mt-3 whitespace-pre-wrap text-sm leading-7">
                      {requirement.guideline[language]}
                    </p>
                  </section>
                  <section>
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="standards-section-title">
                        {text("expectedEvidence")}
                      </h3>
                      <span className="text-xs text-muted-foreground">
                        {draft.checkedEvidence.length} /{" "}
                        {requirement.evidence.length}
                      </span>
                    </div>
                    <p className="mt-2 text-xs leading-5 text-muted-foreground">
                      {text("checklistNote")}
                    </p>
                    <div className="mt-4 space-y-2">
                      {requirement.evidence.map((item, index) => (
                        <label
                          key={index}
                          className={`standards-check-row ${draft.checkedEvidence.includes(index) ? "is-checked" : ""}`}
                        >
                          <Checkbox
                            disabled={!canWrite || save.isPending}
                            checked={draft.checkedEvidence.includes(index)}
                            onCheckedChange={checked =>
                              toggle("checkedEvidence", index, checked === true)
                            }
                            className="mt-0.5"
                          />
                          <span className="text-sm leading-6">
                            {item[language]}
                          </span>
                        </label>
                      ))}
                    </div>
                  </section>
                  <section>
                    <h3 className="standards-section-title">
                      {text("reusableEvidence")}
                    </h3>
                    <p className="mt-2 text-xs leading-5 text-muted-foreground">
                      {text("reuseNote")}
                    </p>
                    <div className="mt-3 space-y-2">
                      {familyEvidence.length ? (
                        familyEvidence.map(item => (
                          <div key={item.id} className="rounded-xl border p-3">
                            <div className="flex items-start gap-3">
                              <Checkbox
                                aria-label={item.title}
                                className="mt-1"
                                disabled={!canWrite || save.isPending}
                                checked={draft.evidenceIds.includes(item.id)}
                                onCheckedChange={checked =>
                                  toggle(
                                    "evidenceIds",
                                    item.id,
                                    checked === true
                                  )
                                }
                              />
                              <div className="min-w-0 flex-1">
                                <DocumentLink evidence={item}>
                                  <span className="text-sm font-medium">
                                    {item.title}
                                  </span>
                                  <ExternalLink
                                    aria-hidden
                                    className="size-3.5 shrink-0"
                                  />
                                </DocumentLink>
                                <p className="mt-1 text-xs text-muted-foreground">
                                  {item.sourceSystem} · {text("version")}:{" "}
                                  {item.version || "—"} ·{" "}
                                  {item.owner || text("unassigned")}
                                </p>
                                <p
                                  className={`mt-1 text-xs ${evidenceIsCurrent(item) ? "text-muted-foreground" : "text-amber-700 dark:text-amber-300"}`}
                                >
                                  {item.validUntil
                                    ? `${text(evidenceIsCurrent(item) ? "expiry" : "expired")}: ${localDate(item.validUntil, language)}`
                                    : text("noExpiry")}
                                </p>
                              </div>
                            </div>
                          </div>
                        ))
                      ) : (
                        <p className="rounded-xl border border-dashed p-4 text-sm leading-6 text-muted-foreground">
                          {text("noEvidence")}
                        </p>
                      )}
                      {otherSelected.map(id => {
                        const item = scopeEvidence.find(e => e.id === id);
                        return (
                          <label key={id} className="standards-check-row">
                            <Checkbox
                              disabled={!canWrite || save.isPending}
                              checked
                              onCheckedChange={checked =>
                                toggle("evidenceIds", id, checked === true)
                              }
                            />
                            <span className="text-sm">
                              {item?.title ||
                                `${text("unavailableReference")} #${id}`}
                              <span className="mt-1 block text-xs text-amber-700 dark:text-amber-300">
                                {text("wrongFamily")}
                              </span>
                            </span>
                          </label>
                        );
                      })}
                    </div>
                  </section>
                </div>
                <div className="space-y-5">
                  <section className="rounded-2xl border bg-muted/15 p-5">
                    <h3 className="standards-section-title">
                      {text("review")}
                    </h3>
                    <div className="mt-5 grid gap-4 sm:grid-cols-2">
                      <div className="sm:col-span-2">
                        <label
                          htmlFor="standards-assessment-status"
                          className="standards-field-label"
                        >
                          {text("status")}
                        </label>
                        <select
                          id="standards-assessment-status"
                          className="standards-select w-full"
                          value={draft.status}
                          disabled={!canWrite || save.isPending}
                          onChange={e => {
                            update(
                              "status",
                              e.target.value as AssessmentInput["status"]
                            );
                            setHumanConfirmed(false);
                          }}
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
                          disabled={!canWrite || save.isPending}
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
                          disabled={!canWrite || save.isPending}
                          onChange={e =>
                            update("dueAt", dateTimestamp(e.target.value))
                          }
                        />
                      </div>
                    </div>
                    <div className="mt-4">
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
                        disabled={!canWrite || save.isPending}
                        placeholder={text("reviewNotesPlaceholder")}
                        className="min-h-36 text-sm leading-6"
                        onChange={e => update("notes", e.target.value)}
                      />
                    </div>
                    <div className="mt-4">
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
                        disabled={!canWrite || save.isPending}
                        placeholder={text("gapPlaceholder")}
                        className="min-h-28 text-sm leading-6"
                        onChange={e => update("gap", e.target.value)}
                      />
                    </div>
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
                          disabled={!canWrite || save.isPending}
                          placeholder={text("justificationPlaceholder")}
                          className="min-h-28"
                          onChange={e =>
                            update("justification", e.target.value)
                          }
                        />
                      </div>
                    )}
                  </section>
                  <div className="standards-notice">
                    <CheckCircle2
                      aria-hidden
                      className="mt-0.5 size-4 shrink-0"
                    />
                    <p className="text-xs leading-6">
                      {text("verificationRules")}
                    </p>
                  </div>
                  {draft.status === "verified" && canWrite && (
                    <label className="standards-check-row">
                      <Checkbox
                        checked={humanConfirmed}
                        disabled={
                          !checklistComplete ||
                          !sourcesCurrent ||
                          (draft.notes || "").trim().length < 15 ||
                          save.isPending
                        }
                        onCheckedChange={checked =>
                          setHumanConfirmed(checked === true)
                        }
                        className="mt-1"
                      />
                      <span className="text-sm leading-6">
                        {text("humanConfirm")}
                      </span>
                    </label>
                  )}
                  {!validDraft && canWrite && (
                    <p
                      role="status"
                      className="text-xs leading-6 text-amber-700 dark:text-amber-300"
                    >
                      {text(
                        draft.status === "not_applicable"
                          ? "invalidJustification"
                          : "invalidReview"
                      )}
                    </p>
                  )}
                  <p className="text-xs leading-6 text-muted-foreground">
                    {text("boundary")}
                  </p>
                </div>
              </div>
            </TabsContent>
            <TabsContent value="analysis" className="mt-0">
              <StandardsAnalysis
                key={`${projectId}-${standard.id}-${requirement.id}`}
                projectId={projectId}
                standard={standard}
                requirement={requirement}
                canWrite={canWrite}
              />
            </TabsContent>
          </div>
        </Tabs>
        <footer className="standards-review-footer">
          {saveError && (
            <p
              role="alert"
              className="mr-auto max-w-xl text-sm text-destructive"
            >
              {text("saveError")}
            </p>
          )}
          <Button variant="outline" onClick={onClose} disabled={save.isPending}>
            {text("close")}
          </Button>
          {canWrite && (
            <Button
              onClick={() => void persist()}
              disabled={save.isPending || !validDraft}
            >
              {save.isPending ? (
                <Loader2 className="size-4 animate-spin" />
              ) : (
                <Save className="size-4" />
              )}
              {text(save.isPending ? "saving" : "save")}
            </Button>
          )}
        </footer>
      </DialogContent>
    </Dialog>
  );
}
