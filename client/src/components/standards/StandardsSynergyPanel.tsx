import { CheckCircle2, Link2 } from "lucide-react";
import type {
  StandardAssessment,
  StandardEvidence,
  StandardPlan,
} from "@shared/standards-types";
import {
  MAX_JOINT_ASSESSMENTS,
  synergyCandidateKey,
  type JointAssessmentRecord,
  type StandardsSynergyCandidate,
} from "@shared/standards-synergy";
import { assessmentFor, validateAssessment } from "@shared/standards-progress";
import { standardPlanSummary } from "@shared/standards-plan-view";
import { useLanguage } from "@/contexts/LanguageContext";
import { synergyText } from "@/lib/standards-synergy-text";
import { standardsText } from "@/lib/standards-ui-text";
import { Checkbox } from "@/components/ui/checkbox";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import {
  AssessmentBadge,
  DocumentLink,
  evidenceIsCurrent,
} from "./StandardsPrimitives";
import "./standards-synergy.css";

export type StandardsJointDrafts = Record<string, JointAssessmentRecord>;
export function StandardsSynergyPanel({
  candidates,
  targets,
  assessments,
  plans,
  evidence,
  sharedEvidenceIds,
  disabled,
  editable,
  batchConfirmed,
  canConfirmBatch,
  attempted,
  onSelect,
  onUpdate,
  onBatchConfirm,
}: {
  candidates: StandardsSynergyCandidate[];
  targets: StandardsJointDrafts;
  assessments: StandardAssessment[];
  plans: StandardPlan[];
  evidence: StandardEvidence[];
  sharedEvidenceIds: number[];
  disabled: boolean;
  editable: boolean;
  batchConfirmed: boolean;
  canConfirmBatch: boolean;
  attempted: boolean;
  onSelect: (candidate: StandardsSynergyCandidate, selected: boolean) => void;
  onUpdate: (key: string, update: Partial<JointAssessmentRecord>) => void;
  onBatchConfirm: (confirmed: boolean) => void;
}) {
  const { language } = useLanguage();
  const copy = synergyText(language);
  const text = standardsText(language);
  const selected = Object.values(targets);
  if (!candidates.length) return null;
  return (
    <section className="standards-synergy" aria-label={copy("heading")}>
      <div className="synergy-heading">
        <Link2 aria-hidden className="size-5 shrink-0" />
        <div>
          <h3 className="review-title">{copy("heading")}</h3>
          <p className="review-hint mt-2">{copy("boundary")}</p>
          <p className="review-hint mt-2">{copy("limit")}</p>
        </div>
      </div>
      <div className="mt-4 space-y-3">
        {candidates.map(candidate => {
          const { standard, requirement } = candidate;
          const key = synergyCandidateKey(standard.id, requirement.id);
          const target = targets[key];
          const existing = assessmentFor(
            assessments,
            null,
            standard.id,
            requirement.id
          );
          const sameStandardSelected = selected.some(
            record =>
              record.standardId === standard.id &&
              record.requirementId !== requirement.id
          );
          const atLimit = selected.length >= MAX_JOINT_ASSESSMENTS - 1;
          const invalid = target
            ? validateAssessment(requirement, target, evidence)
            : null;
          const ready =
            !!target &&
            !invalid &&
            sharedEvidenceIds.length > 0 &&
            sharedEvidenceIds.every(id => {
              const source = evidence.find(item => item.id === id);
              return !!source && evidenceIsCurrent(source);
            });
          const values = {
            code: standard.code,
            title: requirement.title[language],
            clause: requirement.clause,
          };
          return (
            <article
              key={key}
              className={`synergy-candidate ${target ? "is-selected" : ""}`}
              aria-label={copy("supports", values)}
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <p className="synergy-support">{copy("supports", values)}</p>
                  <h4 className="review-copy mt-1 font-semibold">
                    {requirement.title[language]}
                  </h4>
                  <p className="review-hint mt-1">
                    {text("edition")}: {standard.edition}
                  </p>
                </div>
                <AssessmentBadge
                  requirement={requirement}
                  assessment={existing}
                  evidence={evidence}
                />
              </div>
              <p className="review-hint mt-3">
                {copy("plan")}:{" "}
                {standardPlanSummary(
                  plans.find(
                    plan =>
                      plan.standardId === standard.id &&
                      plan.scopeKey === "corporate"
                  ),
                  language
                )}
              </p>
              {editable && (
                <label className="standards-check-row mt-3">
                  <Checkbox
                    disabled={
                      disabled || (!target && (atLimit || sameStandardSelected))
                    }
                    checked={!!target}
                    onCheckedChange={checked =>
                      onSelect(candidate, checked === true)
                    }
                  />
                  <span className="review-copy font-medium">
                    {copy("select", values)}
                  </span>
                </label>
              )}
              <div className="mt-4">
                <h5 className="standards-field-label">
                  {copy("allRequired", values)}
                </h5>
                <ul className="space-y-2">
                  {requirement.evidence.map((item, index) => {
                    const extra = candidate.extraEvidence.includes(index);
                    return (
                      <li
                        key={index}
                        className={`synergy-evidence ${extra ? "is-extra" : ""}`}
                      >
                        {target ? (
                          <label className="flex items-start gap-3">
                            <Checkbox
                              className="mt-1"
                              disabled={disabled}
                              checked={target.checkedEvidence.includes(index)}
                              onCheckedChange={checked =>
                                onUpdate(key, {
                                  checkedEvidence:
                                    checked === true
                                      ? [...target.checkedEvidence, index]
                                      : target.checkedEvidence.filter(
                                          value => value !== index
                                        ),
                                })
                              }
                            />
                            <span className="review-copy">
                              {item[language]}
                            </span>
                          </label>
                        ) : (
                          <p className="review-copy">{item[language]}</p>
                        )}
                        <p className="synergy-evidence-label mt-1">
                          {copy(extra ? "extra" : "same")}
                        </p>
                      </li>
                    );
                  })}
                </ul>
                {!candidate.extraEvidence.length && (
                  <p className="review-hint mt-2">{copy("noExtras")}</p>
                )}
              </div>
              <details className="synergy-guidance mt-3" open={!!target}>
                <summary>{copy("guidance", values)}</summary>
                <p className="review-copy mt-3 whitespace-pre-wrap">
                  {requirement.guideline[language]}
                </p>
              </details>
              {target && (
                <section
                  className="synergy-target mt-4"
                  aria-label={copy("reviewTarget", values)}
                >
                  <Badge variant="outline">{copy("requested")}</Badge>
                  <h5 className="standards-field-label mt-4">
                    {copy("sharedSources")}
                  </h5>
                  <p className="review-hint mb-3">{copy("sourceHint")}</p>
                  {sharedEvidenceIds.length ? (
                    <ul className="space-y-2">
                      {sharedEvidenceIds.map(id => {
                        const source = evidence.find(item => item.id === id);
                        return (
                          <li key={id} className="review-copy">
                            {source ? (
                              <DocumentLink evidence={source}>
                                {source.title}
                              </DocumentLink>
                            ) : (
                              `${text("unavailableReference")} #${id}`
                            )}
                            {source && (
                              <span className="review-hint">
                                {" "}
                                · {text("version")}: {source.version || "—"}
                              </span>
                            )}
                            {(!source || !evidenceIsCurrent(source)) && (
                              <span className="review-invalid">
                                {" "}
                                · {text("expired")}
                              </span>
                            )}
                          </li>
                        );
                      })}
                    </ul>
                  ) : (
                    <p className="review-hint review-invalid">
                      {copy("noSources")}
                    </p>
                  )}
                  <label
                    htmlFor={`synergy-notes-${key}`}
                    className="standards-field-label mt-4"
                  >
                    {copy("targetNotes", values)}
                  </label>
                  <Textarea
                    id={`synergy-notes-${key}`}
                    value={target.notes || ""}
                    maxLength={2000}
                    disabled={disabled}
                    aria-describedby={`synergy-notes-hint-${key}`}
                    className="min-h-28"
                    onChange={event =>
                      onUpdate(key, { notes: event.target.value })
                    }
                  />
                  <p
                    id={`synergy-notes-hint-${key}`}
                    className="review-hint mt-2"
                  >
                    {copy("targetNotesHint")}
                  </p>
                  <label className="standards-check-row mt-4">
                    <Checkbox
                      checked={target.humanConfirmed}
                      disabled={disabled || !ready}
                      onCheckedChange={checked =>
                        onUpdate(key, { humanConfirmed: checked === true })
                      }
                    />
                    <span className="review-copy">
                      {copy("targetConfirm", values)}
                    </span>
                  </label>
                  {attempted && (!ready || !target.humanConfirmed) && (
                    <p role="alert" className="review-hint review-invalid mt-2">
                      {copy("invalidTarget")}
                    </p>
                  )}
                </section>
              )}
            </article>
          );
        })}
      </div>
      {editable && selected.length > 0 && (
        <section className="synergy-batch mt-4">
          <h4 className="review-title flex items-center gap-2">
            <CheckCircle2 aria-hidden className="size-4" />
            {copy("heading")}
          </h4>
          <p className="review-hint mt-2">{copy("batchHint")}</p>
          <label className="standards-check-row mt-3">
            <Checkbox
              checked={batchConfirmed}
              disabled={disabled || !canConfirmBatch}
              onCheckedChange={checked => onBatchConfirm(checked === true)}
            />
            <span className="review-copy">{copy("batchConfirm")}</span>
          </label>
        </section>
      )}
    </section>
  );
}
