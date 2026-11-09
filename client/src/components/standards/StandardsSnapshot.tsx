import type { StandardWorkspace } from "@shared/standards-types";
import {
  standardPlanSummary,
  STANDARD_PLAN_REPORT_TEXT,
} from "@shared/standards-plan-view";
import {
  assessmentFor,
  isExcluded,
  readinessForStandard,
  requirementIsVerified,
  safeCsvCell,
  safeIds,
} from "@shared/standards-progress";
import {
  standardStatusText,
  standardsText,
  type StandardsLanguage,
} from "@/lib/standards-ui-text";
import { localDate } from "./StandardsPrimitives";

export function standardsSnapshotCsv(
  workspace: StandardWorkspace,
  projectId: number | null | undefined,
  language: StandardsLanguage,
  now = Date.now()
) {
  const text = standardsText(language);
  const goalText = STANDARD_PLAN_REPORT_TEXT[language];
  const rows: unknown[][] = [
    [
      text("generatedAt"),
      text("scope"),
      text("exportStandard"),
      text("edition"),
      text("exportRequirement"),
      text("status"),
      text("exportValid"),
      text("exportChecked"),
      text("exportReferences"),
      text("owner"),
      text("due"),
      text("gap"),
      text("exportNotes"),
      text("justification"),
      text("reviewBy"),
      text("latestReview"),
      text("exportTotal"),
      text("exportApplicable"),
      text("exportVerified"),
      text("exportExcluded"),
      text("readiness"),
      text("exportOpen"),
      text("missing"),
      text("overdue"),
      text("shortBoundary"),
      goalText.goal,
      goalText.goalOwner,
      goalText.goalNotes,
      goalText.selected,
      goalText.mandatory,
      goalText.start,
    ],
  ];
  // ISO has no per-project snapshot. Denied corporate access exports no records.
  if (
    (projectId === null || projectId === undefined) &&
    workspace.canRead !== false
  ) {
    const evidence = workspace.evidence.filter(item => item.projectId === null);
    const assessments = workspace.assessments.filter(
      item => item.projectId === null
    );
    for (const standard of workspace.catalog) {
      const plan = workspace.plans?.find(
        item => item.scopeKey === "corporate" && item.standardId === standard.id
      );
      const ready = readinessForStandard(
        standard,
        assessments,
        evidence,
        null,
        now
      );
      for (const requirement of standard.requirements) {
        const assessment = assessmentFor(
          assessments,
          null,
          standard.id,
          requirement.id
        );
        rows.push([
          new Date(now).toISOString(),
          text("corporateScope"),
          standard.code,
          standard.edition,
          requirement.title[language],
          standardStatusText[assessment?.status || "not_started"][language],
          requirementIsVerified(requirement, assessment, evidence, now)
            ? text("yes")
            : text("no"),
          safeIds(assessment?.checkedEvidenceJson).join(";"),
          safeIds(assessment?.evidenceIdsJson).join(";"),
          assessment?.responsible || "",
          assessment?.dueAt ? new Date(assessment.dueAt).toISOString() : "",
          assessment?.gap || "",
          assessment?.notes || "",
          assessment?.justification || "",
          assessment?.reviewedBy || "",
          assessment?.reviewedAt
            ? new Date(assessment.reviewedAt).toISOString()
            : "",
          ready.total,
          ready.applicable,
          ready.verified,
          ready.excluded,
          ready.percent,
          ready.open,
          ready.missingEvidence,
          ready.overdue,
          text("boundary"),
          standardPlanSummary(
            workspace.plans?.find(
              plan =>
                plan.scopeKey === "corporate" && plan.standardId === standard.id
            ),
            language
          ),
          workspace.plans?.find(
            plan =>
              plan.scopeKey === "corporate" && plan.standardId === standard.id
          )?.responsible || "",
          workspace.plans?.find(
            plan =>
              plan.scopeKey === "corporate" && plan.standardId === standard.id
          )?.notes || "",
          plan?.selected === true ? text("yes") : text("no"),
          plan?.selected === true && plan.mandatory === true
            ? text("yes")
            : text("no"),
          plan?.plannedStartAt != null
            ? new Date(plan.plannedStartAt).toISOString()
            : "",
        ]);
      }
    }
  }
  return (
    "\uFEFF" +
    rows.map(row => row.map(safeCsvCell).join(",")).join("\r\n") +
    "\r\n"
  );
}

export function StandardsPrintReport({
  workspace,
  projectId = null,
  language,
}: {
  workspace: StandardWorkspace;
  projectId?: number | null;
  language: StandardsLanguage;
}) {
  const text = standardsText(language);
  const goalText = STANDARD_PLAN_REPORT_TEXT[language];
  const now = Date.now();
  if (projectId !== null || workspace.canRead === false) return null;
  const evidence = workspace.evidence.filter(item => item.projectId === null);
  const assessments = workspace.assessments.filter(
    item => item.projectId === null
  );
  return (
    <section className="standards-print-report">
      <header>
        <p className="standards-kicker">North Start · Start Campus</p>
        <h1>{text("reportTitle")}</h1>
        <p>{text("corporateScope")}</p>
        <p>
          {text("generatedAt")}: {localDate(now, language, true)}
        </p>
        <p className="print-boundary">{text("boundary")}</p>
      </header>
      <section className="print-project">
        <h2>{text("corporateScope")}</h2>
        <table>
          <thead>
            <tr>
              <th>{text("exportStandard")}</th>
              <th>{text("edition")}</th>
              <th>{text("verified")}</th>
              <th>{text("readiness")}</th>
              <th>{text("open")}</th>
              <th>{text("overdue")}</th>
              <th>{goalText.goal}</th>
            </tr>
          </thead>
          <tbody>
            {workspace.catalog.map(standard => {
              const ready = readinessForStandard(
                standard,
                assessments,
                evidence,
                null,
                now
              );
              return (
                <tr key={standard.id}>
                  <td>{standard.code}</td>
                  <td>{standard.edition}</td>
                  <td>
                    {ready.verified} / {ready.applicable}
                  </td>
                  <td>{ready.percent}%</td>
                  <td>{ready.open}</td>
                  <td>{ready.overdue}</td>
                  <td>
                    {standardPlanSummary(
                      workspace.plans?.find(
                        plan =>
                          plan.scopeKey === "corporate" &&
                          plan.standardId === standard.id
                      ),
                      language
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
        {workspace.catalog.map(standard => (
          <section key={standard.id} className="print-standard">
            <p>
              {goalText.selected}:{" "}
              {workspace.plans?.some(
                plan =>
                  plan.scopeKey === "corporate" &&
                  plan.standardId === standard.id &&
                  plan.selected
              )
                ? text("yes")
                : text("no")}{" "}
              · {goalText.mandatory}:{" "}
              {workspace.plans?.some(
                plan =>
                  plan.scopeKey === "corporate" &&
                  plan.standardId === standard.id &&
                  plan.selected &&
                  plan.mandatory
              )
                ? text("yes")
                : text("no")}
            </p>
            <p>
              {goalText.start}:{" "}
              {(() => {
                const plan = workspace.plans?.find(
                  item =>
                    item.scopeKey === "corporate" &&
                    item.standardId === standard.id
                );
                return plan?.plannedStartAt != null
                  ? localDate(plan.plannedStartAt, language, true)
                  : "—";
              })()}
            </p>
            <h3>
              {standard.code} · {standard.title[language]}
            </h3>
            <p>{standard.scopeNote[language]}</p>
            <p>
              {goalText.goal}:{" "}
              {standardPlanSummary(
                workspace.plans?.find(
                  plan =>
                    plan.scopeKey === "corporate" &&
                    plan.standardId === standard.id
                ),
                language
              )}
            </p>
            <table>
              <thead>
                <tr>
                  <th>{text("exportRequirement")}</th>
                  <th>{text("status")}</th>
                  <th>
                    {text("owner")} / {text("due")}
                  </th>
                  <th>
                    {text("gap")} / {text("latestReview")}
                  </th>
                </tr>
              </thead>
              <tbody>
                {standard.requirements.map(requirement => {
                  const assessment = assessmentFor(
                    assessments,
                    null,
                    standard.id,
                    requirement.id
                  );
                  const valid = requirementIsVerified(
                    requirement,
                    assessment,
                    evidence,
                    now
                  );
                  return (
                    <tr key={requirement.id}>
                      <td>{requirement.title[language]}</td>
                      <td>
                        {
                          standardStatusText[
                            assessment?.status || "not_started"
                          ][language]
                        }
                        {assessment?.status === "verified" && !valid
                          ? ` · ${text("needsRenewal")}`
                          : ""}
                        {isExcluded(assessment)
                          ? `: ${assessment?.justification}`
                          : ""}
                      </td>
                      <td>
                        {assessment?.responsible || text("unassigned")}
                        <br />
                        {assessment?.dueAt
                          ? localDate(assessment.dueAt, language)
                          : text("noDue")}
                      </td>
                      <td>
                        {assessment?.gap || assessment?.notes || "—"}
                        <br />
                        {assessment?.reviewedAt
                          ? localDate(assessment.reviewedAt, language, true)
                          : text("notReviewed")}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            <ul>
              {standard.sources.map(source => (
                <li key={source.url}>
                  {source.title}: {source.url}
                </li>
              ))}
            </ul>
          </section>
        ))}
      </section>
    </section>
  );
}
