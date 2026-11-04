import { useId, useState } from "react";
import { Link2 } from "lucide-react";
import type {
  LocalText,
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
import { connectionActionSummary } from "@shared/standards-connection-actions";
import {
  assessmentFor,
  isStandardsScope,
  validateAssessment,
} from "@shared/standards-progress";
import { standardPlanSummary } from "@shared/standards-plan-view";
import { useLanguage } from "@/contexts/LanguageContext";
import { standardsText } from "@/lib/standards-ui-text";
import { synergyText } from "@/lib/standards-synergy-text";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Textarea } from "@/components/ui/textarea";
import {
  AssessmentBadge,
  DocumentLink,
  evidenceIsCurrent,
} from "./StandardsPrimitives";
import "./standards-joint-actions.css";

/** Structurally identical to the existing panel's type; callers may keep that import. */
export type StandardsJointDrafts = Record<string, JointAssessmentRecord>;
export type StandardsJointActionsProps = {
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
  /** A starting point only; copied into target notes solely on an explicit click. */
  primaryNotes?: string;
};

const pair = (pt: string, en: string): LocalText => ({ pt, en });
/** Feature-local PT/EN dictionary, separate from persisted assessment content. */
export const standardsJointActionsText = {
  heading: pair(
    "Aplicar também noutra ISO",
    "Apply to another ISO standard too"
  ),
  destination: pair("Norma de destino", "Target standard"),
  selectorHint: pair(
    "Uma norma de cada vez; os destinos escolhidos mantêm-se abaixo.",
    "One standard at a time; chosen targets stay below."
  ),
  removeAction: pair("Retirar", "Remove"),
  include: pair(
    "Incluir {code} na mesma submissão",
    "Include {code} in the same submission"
  ),
  remove: pair(
    "Retirar {code} · cláusula {clause}",
    "Remove {code} · clause {clause}"
  ),
  selected: pair("Destinos escolhidos ({count})", "Chosen targets ({count})"),
  reuse: pair("Pode aproveitar", "You may reuse"),
  extras: pair("Acrescentar no destino", "Add for the target"),
  checklist: pair("Checklist completa de {code}", "Complete {code} checklist"),
  confirmItem: pair("Confirmar no destino", "Confirm for the target"),
  sameWording: pair("Texto igual à principal", "Same wording as the primary"),
  extraItem: pair("Extra do destino", "Additional target item"),
  notes: pair("Conclusão própria para {code}", "Own conclusion for {code}"),
  notesHint: pair(
    "Registe o que reviu e a adequação das fontes a este destino (mínimo 15 caracteres).",
    "Record what you reviewed and source suitability for this target (at least 15 characters)."
  ),
  copyNotes: pair("Usar a resposta acima", "Use the answer above"),
  sources: pair("Fontes partilhadas ({count})", "Shared sources ({count})"),
  sourceHint: pair(
    "As referências são partilhadas por ID; confira a cobertura deste destino. Acrescente fontes na revisão principal.",
    "References are shared by ID; check coverage for this target. Add sources in the primary review."
  ),
  documentsInvalid: pair(
    "Selecione fontes corporativas válidas na revisão principal antes de confirmar.",
    "Select current corporate sources in the primary review before confirming."
  ),
  confirmTarget: pair(
    "Revi pessoalmente todos os itens, a orientação e as fontes para {code}; confirmo esta conclusão independente.",
    "I personally reviewed all items, guidance and sources for {code}; I confirm this independent conclusion."
  ),
  boundary: pair(
    "Selecionar não guarda nem aprova; partilhar fontes não prova equivalência normativa. Consulte a norma licenciada.",
    "Selection saves or approves nothing; sharing sources does not prove normative equivalence. Consult the licensed standard."
  ),
} as const;

export function StandardsJointActions({
  candidates,
  sourceStandardId,
  sourceRequirement,
  catalog = [],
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
  primaryNotes,
}: StandardsJointActionsProps) {
  const { language } = useLanguage();
  const text = standardsText(language);
  const synergy = synergyText(language);
  const copy = (
    key: keyof typeof standardsJointActionsText,
    values: Record<string, string | number> = {}
  ) => {
    let result: string = standardsJointActionsText[key][language];
    for (const [name, value] of Object.entries(values))
      result = result.replaceAll(`{${name}}`, String(value));
    return result;
  };
  const id = useId();
  const sourceKey = `${sourceStandardId || ""}:${sourceRequirement?.id || ""}`;
  const selected = Object.values(targets);
  const [disclosure, setDisclosure] = useState<{
    sourceKey: string;
    open: boolean;
  } | null>(null);
  const [choice, setChoice] = useState<{
    sourceKey: string;
    standardId: string;
  } | null>(null);
  const open =
    disclosure?.sourceKey === sourceKey ? disclosure.open : selected.length > 0;
  const destinations = candidates
    .map(item => item.standard)
    .filter(
      (standard, index, all) =>
        all.findIndex(item => item.id === standard.id) === index
    );
  const preferred =
    sourceStandardId === "iso-14001"
      ? "iso-9001"
      : sourceStandardId === "iso-9001"
        ? "iso-14001"
        : undefined;
  const defaultDestination =
    destinations.find(item => item.id === preferred)?.id ||
    plans.find(
      plan =>
        plan.scopeKey === "corporate" &&
        plan.selected === true &&
        destinations.some(item => item.id === plan.standardId)
    )?.standardId ||
    destinations[0]?.id;
  const destinationId =
    choice?.sourceKey === sourceKey &&
    destinations.some(item => item.id === choice.standardId)
      ? choice.standardId
      : defaultDestination;
  const selectedCandidates = candidates.filter(
    candidate =>
      !!targets[
        synergyCandidateKey(candidate.standard.id, candidate.requirement.id)
      ]
  );
  // Selected drafts are always visible, even when browsing a different destination.
  const previewCandidates = candidates.filter(
    candidate =>
      candidate.standard.id === destinationId &&
      !targets[
        synergyCandidateKey(candidate.standard.id, candidate.requirement.id)
      ]
  );
  const sourceStandard = catalog.find(item => item.id === sourceStandardId);
  const locked = disabled || !editable;
  const documentsCurrent = (ids: number[]) =>
    ids.length > 0 &&
    ids.every(documentId => {
      const document = evidence.find(item => item.id === documentId);
      return (
        !!document &&
        isStandardsScope(document, null) &&
        evidenceIsCurrent(document)
      );
    });
  const sharedCurrent = documentsCurrent(sharedEvidenceIds);

  if (!candidates.length) return null;

  function candidateCard(candidate: StandardsSynergyCandidate) {
    const { standard, requirement } = candidate;
    const key = synergyCandidateKey(standard.id, requirement.id);
    const target = targets[key];
    const values = { code: standard.code, clause: requirement.clause };
    const sameStandardSelected = selected.some(
      record =>
        record.standardId === standard.id &&
        record.requirementId !== requirement.id
    );
    const selectionBlocked =
      locked ||
      (!target &&
        (selected.length >= MAX_JOINT_ASSESSMENTS - 1 || sameStandardSelected));
    const ready =
      !!target &&
      target.projectId === null &&
      target.status === "verified" &&
      !validateAssessment(requirement, target, evidence) &&
      sharedCurrent &&
      documentsCurrent(target.evidenceIds);
    const reuseLink =
      sourceStandardId && sourceRequirement
        ? standardsReuseLinks(catalog, standard.id, requirement).find(
            link =>
              link.sourceStandard.id === sourceStandardId &&
              link.sourceRequirement.id === sourceRequirement.id
          )
        : undefined;
    const actions = reuseLink
      ? connectionActionSummary(reuseLink, language)
      : {
          reuseBullets: [],
          extraBullets: requirement.evidence.map(item => item[language]),
        };
    const matchingIndexes = new Set(
      candidate.matchingEvidence.map(item => item.targetIndex)
    );
    const plan = plans.find(
      item => item.standardId === standard.id && item.scopeKey === "corporate"
    );
    return (
      <article
        key={key}
        className={`joint-action-card ${target ? "is-selected" : ""}`}
        aria-label={`${standard.code} · ${requirement.clause} · ${requirement.title[language]}`}
      >
        <div className="joint-action-heading">
          <div>
            <p className="joint-action-route">
              {sourceStandard?.code ||
                sourceStandardId ||
                synergy("primaryFallback")}
              {sourceRequirement ? ` · ${sourceRequirement.clause}` : ""}
              {" → "}
              {standard.code} · {requirement.clause}
            </p>
            <h4 className="joint-action-title">
              {requirement.title[language]}
            </h4>
          </div>
          <AssessmentBadge
            requirement={requirement}
            assessment={assessmentFor(
              assessments,
              null,
              standard.id,
              requirement.id
            )}
            evidence={evidence}
          />
        </div>
        <div className="joint-action-summary">
          {actions.reuseBullets.length > 0 && (
            <div>
              <h5>{copy("reuse")}</h5>
              <ul>
                {actions.reuseBullets.map((item, index) => (
                  <li key={index}>{item}</li>
                ))}
              </ul>
            </div>
          )}
          <div>
            <h5>{copy("extras")}</h5>
            <ul>
              {actions.extraBullets.map((item, index) => (
                <li key={index}>{item}</li>
              ))}
            </ul>
          </div>
        </div>
        {editable && (
          <label className="joint-action-check joint-action-include">
            <Checkbox
              checked={!!target}
              disabled={selectionBlocked}
              onCheckedChange={checked => {
                if (!selectionBlocked) onSelect(candidate, checked === true);
              }}
            />
            <span>{copy("include", values)}</span>
          </label>
        )}
        {target && (
          <section
            className="joint-action-review"
            aria-label={synergy("reviewTarget", {
              ...values,
              title: requirement.title[language],
            })}
          >
            <h5 className="joint-action-label">{copy("checklist", values)}</h5>
            <ul className="joint-action-evidence-list">
              {requirement.evidence.map((item, index) => (
                <li
                  key={index}
                  className={`joint-action-evidence ${matchingIndexes.has(index) ? "is-same" : "is-extra"}`}
                >
                  <label className="joint-action-check">
                    <Checkbox
                      checked={target.checkedEvidence.includes(index)}
                      disabled={locked}
                      onCheckedChange={checked => {
                        if (locked) return;
                        onUpdate(key, {
                          checkedEvidence:
                            checked === true
                              ? Array.from(
                                  new Set([...target.checkedEvidence, index])
                                )
                              : target.checkedEvidence.filter(
                                  value => value !== index
                                ),
                        });
                      }}
                    />
                    <span>{item[language]}</span>
                  </label>
                  <div className="joint-action-item-hint">
                    <span>{copy("confirmItem")}</span>
                    <span className="joint-action-wording">
                      {copy(
                        matchingIndexes.has(index) ? "sameWording" : "extraItem"
                      )}
                    </span>
                  </div>
                </li>
              ))}
            </ul>
            <div className="joint-action-notes-heading">
              <label
                className="joint-action-label"
                htmlFor={`${id}-notes-${key}`}
              >
                {copy("notes", values)}
              </label>
              {primaryNotes?.trim() && editable && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={locked}
                  onClick={() => {
                    if (!locked)
                      onUpdate(key, { notes: primaryNotes.slice(0, 2000) });
                  }}
                >
                  {copy("copyNotes")}
                </Button>
              )}
            </div>
            <Textarea
              id={`${id}-notes-${key}`}
              value={target.notes || ""}
              maxLength={2000}
              disabled={locked}
              aria-describedby={`${id}-notes-hint-${key}`}
              className="joint-action-notes"
              onChange={event => {
                if (!locked) onUpdate(key, { notes: event.target.value });
              }}
            />
            <p id={`${id}-notes-hint-${key}`} className="joint-action-hint">
              {copy("notesHint")}
            </p>
            <details className="joint-action-detail">
              <summary>
                {copy("sources", { count: sharedEvidenceIds.length })}
              </summary>
              <p className="joint-action-hint">{copy("sourceHint")}</p>
              <ul className="joint-action-documents">
                {sharedEvidenceIds.map(documentId => {
                  const document = evidence.find(
                    item => item.id === documentId
                  );
                  return (
                    <li key={documentId}>
                      {document ? (
                        <DocumentLink evidence={document}>
                          {document.title}
                        </DocumentLink>
                      ) : (
                        `${text("unavailableReference")} #${documentId}`
                      )}
                      {document && (
                        <span className="joint-action-hint">
                          {" "}
                          · {text("version")}: {document.version || "—"}
                        </span>
                      )}
                      {(!document ||
                        !isStandardsScope(document, null) ||
                        !evidenceIsCurrent(document)) && (
                        <span className="joint-action-invalid">
                          {" "}
                          · {text("expired")}
                        </span>
                      )}
                    </li>
                  );
                })}
              </ul>
            </details>
            {!sharedCurrent && (
              <p className="joint-action-invalid">{copy("documentsInvalid")}</p>
            )}
          </section>
        )}
        <details className="joint-action-detail">
          <summary>{synergy("guidance", values)}</summary>
          {!target && (
            <ul className="joint-action-preview">
              {requirement.evidence.map((item, index) => (
                <li key={index}>{item[language]}</li>
              ))}
            </ul>
          )}
          <p className="joint-action-guidance">
            {requirement.guideline[language]}
          </p>
          {plan && (
            <p className="joint-action-hint">
              {synergy("plan")}: {standardPlanSummary(plan, language)}
            </p>
          )}
        </details>
        {target && (
          <>
            <label className="joint-action-check joint-action-human">
              <Checkbox
                checked={target.humanConfirmed}
                disabled={locked || !ready}
                onCheckedChange={checked => {
                  if (!locked && ready)
                    onUpdate(key, { humanConfirmed: checked === true });
                }}
              />
              <span>{copy("confirmTarget", values)}</span>
            </label>
            {attempted && (!ready || !target.humanConfirmed) && (
              <p role="alert" className="joint-action-invalid">
                {synergy("invalidTarget")}
              </p>
            )}
          </>
        )}
      </article>
    );
  }

  return (
    <section className="standards-joint-actions" aria-label={copy("heading")}>
      <details
        className="joint-action-disclosure"
        open={open}
        onToggle={event => {
          const nextOpen = event.currentTarget.open;
          setDisclosure(previous =>
            previous?.sourceKey === sourceKey && previous.open === nextOpen
              ? previous
              : { sourceKey, open: nextOpen }
          );
        }}
      >
        <summary className="joint-action-trigger">
          <Link2 aria-hidden className="size-4" />
          <h3>{copy("heading")}</h3>
          {selected.length > 0 && (
            <span className="joint-action-count">{selected.length}</span>
          )}
        </summary>
        {open && (
          <div className="joint-action-content">
            <div className="joint-action-filter">
              <label
                className="joint-action-label"
                htmlFor={`${id}-destination`}
              >
                {copy("destination")}
              </label>
              <select
                id={`${id}-destination`}
                value={destinationId}
                aria-describedby={`${id}-destination-hint`}
                onChange={event =>
                  setChoice({ sourceKey, standardId: event.target.value })
                }
              >
                {destinations.map(standard => (
                  <option key={standard.id} value={standard.id}>
                    {standard.code}
                  </option>
                ))}
              </select>
              <p id={`${id}-destination-hint`} className="joint-action-hint">
                {copy("selectorHint")} {synergy("limit")}
              </p>
            </div>
            {selected.length > 0 && (
              <section
                className="joint-action-selected"
                aria-label={synergy("selectedTargets")}
              >
                <h4 className="joint-action-label">
                  {copy("selected", { count: selected.length })}
                </h4>
                <ul>
                  {selected.map(record => {
                    const candidate = candidates.find(
                      item =>
                        item.standard.id === record.standardId &&
                        item.requirement.id === record.requirementId
                    );
                    const key = synergyCandidateKey(
                      record.standardId,
                      record.requirementId
                    );
                    const values = {
                      code: candidate?.standard.code || record.standardId,
                      clause:
                        candidate?.requirement.clause || record.requirementId,
                    };
                    return (
                      <li key={key}>
                        <button
                          type="button"
                          className="joint-action-selected-link"
                          onClick={() =>
                            setChoice({
                              sourceKey,
                              standardId: record.standardId,
                            })
                          }
                        >
                          {synergy("selectedTarget", values)}
                          <span>
                            {synergy(
                              record.humanConfirmed
                                ? "personallyConfirmed"
                                : "draftPending"
                            )}
                          </span>
                        </button>
                        {editable && candidate && (
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            disabled={locked}
                            aria-label={copy("remove", values)}
                            onClick={() => {
                              if (!locked) onSelect(candidate, false);
                            }}
                          >
                            {copy("removeAction")}
                          </Button>
                        )}
                      </li>
                    );
                  })}
                </ul>
              </section>
            )}
            <div className="joint-action-cards">
              {selectedCandidates.map(candidateCard)}
              {previewCandidates.map(candidateCard)}
            </div>
            {editable && selected.length > 0 && (
              <section
                className="joint-action-batch"
                aria-label={synergy("batchHeading")}
              >
                <h4 className="joint-action-label">
                  {synergy("batchHeading")}
                </h4>
                <p className="joint-action-hint">{synergy("batchHint")}</p>
                <label className="joint-action-check">
                  <Checkbox
                    checked={batchConfirmed}
                    disabled={locked || !canConfirmBatch}
                    onCheckedChange={checked => {
                      if (!locked && canConfirmBatch)
                        onBatchConfirm(checked === true);
                    }}
                  />
                  <span>{synergy("batchConfirm")}</span>
                </label>
              </section>
            )}
          </div>
        )}
      </details>
      <p className="joint-action-boundary">{copy("boundary")}</p>
    </section>
  );
}
