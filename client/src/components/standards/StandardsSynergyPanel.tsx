import { useId, useState } from "react";
import { CheckCircle2, Link2 } from "lucide-react";
import type {
  StandardAssessment,
  StandardDefinition,
  StandardEvidence,
  StandardPlan,
  StandardRequirement,
} from "@shared/standards-types";
import {
  MAX_JOINT_ASSESSMENTS,
  synergyCandidateKey,
  type JointAssessmentRecord,
  type StandardsSynergyCandidate,
} from "@shared/standards-synergy";
import { standardsReuseLinks } from "@shared/standards-reuse";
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
  sourceStandardId,
  sourceRequirement,
  catalog = [],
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
  sourceStandardId?: string;
  sourceRequirement?: StandardRequirement;
  catalog?: StandardDefinition[];
}) {
  const { language } = useLanguage();
  const copy = synergyText(language);
  const text = standardsText(language);
  const filterId = useId();
  const sourceKey = `${sourceStandardId || ""}:${sourceRequirement?.id || ""}`;
  const [destinationChoice, setDestinationChoice] = useState<{
    sourceKey: string;
    standardId: string;
  } | null>(null);
  const selected = Object.values(targets);
  const sourceStandard = catalog.find(item => item.id === sourceStandardId);
  const destinations = candidates
    .map(candidate => candidate.standard)
    .filter(
      (standard, index, all) =>
        all.findIndex(item => item.id === standard.id) === index
    );
  const preferredDestination =
    sourceStandardId === "iso-14001"
      ? "iso-9001"
      : sourceStandardId === "iso-9001"
        ? "iso-14001"
        : undefined;
  const defaultDestination =
    destinations.find(standard => standard.id === preferredDestination)?.id ||
    plans.find(
      plan =>
        plan.scopeKey === "corporate" &&
        plan.selected === true &&
        destinations.some(standard => standard.id === plan.standardId)
    )?.standardId ||
    destinations[0]?.id;
  const destinationId =
    destinationChoice?.sourceKey === sourceKey &&
    destinations.some(item => item.id === destinationChoice.standardId)
      ? destinationChoice.standardId
      : defaultDestination;
  const chooseDestination = (standardId: string) =>
    setDestinationChoice({ sourceKey, standardId });
  const visibleCandidates = candidates.filter(
    candidate => candidate.standard.id === destinationId
  );
  const hiddenSelectedCount = selected.filter(
    record => record.standardId !== destinationId
  ).length;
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
      <div className="synergy-filter mt-4">
        <label className="standards-field-label" htmlFor={filterId}>
          {copy("destinationStandard")}
        </label>
        <select
          id={filterId}
          className="synergy-destination-select"
          value={destinationId}
          aria-describedby={`${filterId}-hint`}
          onChange={event => chooseDestination(event.target.value)}
        >
          {destinations.map(standard => (
            <option key={standard.id} value={standard.id}>
              {standard.code} · {standard.title[language]}
            </option>
          ))}
        </select>
        <p id={`${filterId}-hint`} className="review-hint mt-2">
          {copy("filterHint")}
        </p>
      </div>
      {selected.length > 0 && (
        <section
          className="synergy-selected mt-4"
          aria-label={copy("selectedTargets")}
        >
          <h4 className="standards-field-label">
            {copy("selectedCount", { count: selected.length })}
          </h4>
          <ul className="synergy-selected-list">
            {selected.map(record => {
              const candidate = candidates.find(
                item =>
                  item.standard.id === record.standardId &&
                  item.requirement.id === record.requirementId
              );
              const values = {
                code: candidate?.standard.code || record.standardId,
                clause: candidate?.requirement.clause || record.requirementId,
              };
              return (
                <li
                  key={synergyCandidateKey(
                    record.standardId,
                    record.requirementId
                  )}
                >
                  <button
                    type="button"
                    className="synergy-selected-link"
                    aria-current={
                      record.standardId === destinationId ? "true" : undefined
                    }
                    onClick={() => chooseDestination(record.standardId)}
                  >
                    {copy("selectedTarget", values)}
                    <span className="synergy-selected-state">
                      {copy(
                        record.humanConfirmed
                          ? "personallyConfirmed"
                          : "draftPending"
                      )}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
          {hiddenSelectedCount > 0 && (
            <p className="review-hint mt-2">
              {copy("hiddenDrafts", { count: hiddenSelectedCount })}
            </p>
          )}
        </section>
      )}
      <div className="mt-4 space-y-3">
        {visibleCandidates.map(candidate => {
          const { standard, requirement } = candidate;
          const key = synergyCandidateKey(standard.id, requirement.id);
          const target = targets[key];
          // Resolve the incoming links of the destination, then find this primary.
          // Clause numbers are deliberately not used as an equivalence heuristic.
          const reuseLink =
            sourceStandardId && sourceRequirement
              ? standardsReuseLinks(catalog, standard.id, requirement).find(
                  link =>
                    link.sourceStandard.id === sourceStandardId &&
                    link.sourceRequirement.id === sourceRequirement.id
                )
              : undefined;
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
          const checklist = (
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
                          <span className="review-copy">{item[language]}</span>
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
          );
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
              <div className="synergy-comparison mt-4">
                <section className="synergy-comparison-block">
                  <h5 className="standards-field-label">
                    {copy("primaryPreparing")}
                  </h5>
                  {sourceRequirement ? (
                    <>
                      <p className="synergy-support mt-2">
                        {copy("primaryIdentity", {
                          code:
                            sourceStandard?.code ||
                            sourceStandardId ||
                            copy("primaryFallback"),
                          clause: sourceRequirement.clause,
                        })}
                      </p>
                      <p className="review-copy mt-1">
                        {sourceRequirement.title[language]}
                      </p>
                    </>
                  ) : (
                    <p className="review-copy mt-2">
                      {copy("primaryFallback")}
                    </p>
                  )}
                  <p className="review-hint mt-2">
                    {copy("primarySourcesCount", {
                      count: sharedEvidenceIds.length,
                    })}
                  </p>
                </section>
                <section className="synergy-comparison-block">
                  <h5 className="standards-field-label">
                    {copy("reusableBasis")}
                  </h5>
                  <p className="review-copy mt-2">
                    {reuseLink?.commonBasis[language] || copy("basisFallback")}
                  </p>
                </section>
                <section className="synergy-comparison-block is-additions">
                  <h5 className="standards-field-label">
                    {copy("targetAdditions", values)}
                  </h5>
                  <p className="review-copy mt-2">
                    {reuseLink?.targetAdditions[language] ||
                      copy("additionsFallback", values)}
                  </p>
                </section>
              </div>
              <p className="review-hint mt-3">{copy("noAutomaticReview")}</p>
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
              {target ? (
                <>
                  {checklist}
                  <details className="synergy-guidance mt-3" open>
                    <summary>{copy("guidance", values)}</summary>
                    <p className="review-copy mt-3 whitespace-pre-wrap">
                      {requirement.guideline[language]}
                    </p>
                  </details>
                </>
              ) : (
                <details className="synergy-guidance mt-3">
                  <summary>{copy("previewDetails", values)}</summary>
                  {checklist}
                  <h5 className="standards-field-label mt-4">
                    {copy("guidance", values)}
                  </h5>
                  <p className="review-copy mt-3 whitespace-pre-wrap">
                    {requirement.guideline[language]}
                  </p>
                </details>
              )}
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
            {copy("batchHeading")}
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
