import React from "react";
import type { Sin01Check } from "@shared/sin01-certifications";
import { sin01T, sin01CheckLabels } from "@/lib/sin01-certifications-text";
import {
  Sin01Panel,
  Sin01Select,
  Sin01Field,
  Sin01Notes,
  sin01CheckCanValidate,
  type Sin01PanelProps,
} from "./Sin01Common";
export function Sin01CheckPanel({
  state,
  language,
  disabled,
  onChange,
  regime,
  title,
}: Sin01PanelProps & { regime: "eed" | "leed" | "cele"; title?: string }) {
  const t = sin01T(language);
  const update = (id: string, patch: Partial<Sin01Check>) =>
    onChange({
      ...state,
      checks: state.checks.map(c => (c.id === id ? { ...c, ...patch } : c)),
    });
  return (
    <Sin01Panel title={title ?? t("prereqs")} description={t("validationHelp")}>
      <fieldset disabled={disabled} className="sin01-checks">
        {state.checks
          .filter(c => c.id.startsWith(`${regime}-`))
          .map(check => (
            <details className="sin01-check" key={check.id}>
              <summary>
                <span>
                  {sin01CheckLabels[check.id]?.[language === "en" ? 1 : 0] ??
                    check.id}
                </span>
                <span className={`sin01-status is-${check.status}`}>
                  {t(check.status)}
                </span>
                {check.owner && <small>{check.owner}</small>}
              </summary>
              <div className="sin01-check-body">
                <div className="sin01-form-grid">
                  <Sin01Select
                    label={t("status")}
                    value={check.status}
                    onChange={status =>
                      update(check.id, {
                        status: status as Sin01Check["status"],
                      })
                    }
                    options={[
                      { value: "todo", label: t("todo") },
                      { value: "review", label: t("review") },
                      {
                        value: "validated",
                        label: t("validated"),
                        disabled: !sin01CheckCanValidate(check, state.evidence),
                      },
                    ]}
                  />
                  <Sin01Field
                    label={t("owner")}
                    value={check.owner}
                    onChange={owner => update(check.id, { owner })}
                  />
                  <Sin01Field
                    label={t("dueDate")}
                    type="date"
                    value={check.dueDate}
                    onChange={dueDate => update(check.id, { dueDate })}
                  />
                </div>
                <div className="sin01-evidence-checklist">
                  <p>{t("proof")}</p>
                  {!state.evidence.length && (
                    <p className="sin01-muted">{t("noEvidence")}</p>
                  )}
                  {state.evidence.map(e => (
                    <label key={e.id}>
                      <input
                        type="checkbox"
                        checked={check.evidenceIds.includes(e.id)}
                        onChange={event => {
                          const evidenceIds = event.target.checked
                            ? [...check.evidenceIds, e.id]
                            : check.evidenceIds.filter(id => id !== e.id);
                          update(check.id, {
                            evidenceIds,
                            status:
                              check.status === "validated" &&
                              !evidenceIds.length
                                ? "review"
                                : check.status,
                          });
                        }}
                      />
                      {e.title}
                    </label>
                  ))}
                </div>
                <Sin01Notes
                  label={t("notes")}
                  value={check.note}
                  onChange={note => update(check.id, { note })}
                />
              </div>
            </details>
          ))}
      </fieldset>
    </Sin01Panel>
  );
}
