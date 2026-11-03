import type { StandardWorkspace } from "@shared/standards-types";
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
  projectId: number | undefined,
  language: StandardsLanguage,
  now = Date.now()
) {
  const text = standardsText(language);
  const projects = workspace.projects.filter(
    project => projectId === undefined || project.id === projectId
  );
  const header = [
    text("generatedAt"),
    text("project"),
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
    text("scope"),
  ];
  const rows: unknown[][] = [header];
  for (const project of projects) {
    const evidence = workspace.evidence.filter(
      item => item.projectId === project.id
    );
    const assessments = workspace.assessments.filter(
      item => item.projectId === project.id
    );
    for (const standard of workspace.catalog) {
      const ready = readinessForStandard(
        standard,
        assessments,
        evidence,
        project.id,
        now
      );
      for (const requirement of standard.requirements) {
        const assessment = assessmentFor(
          assessments,
          project.id,
          standard.id,
          requirement.id
        );
        rows.push([
          new Date(now).toISOString(),
          `${project.code} — ${project.name}`,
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
        ]);
      }
      if (!standard.requirements.length)
        rows.push([
          new Date(now).toISOString(),
          `${project.code} — ${project.name}`,
          standard.code,
          standard.edition,
          "",
          "",
          "",
          "",
          "",
          "",
          "",
          "",
          "",
          "",
          "",
          "",
          ready.total,
          ready.applicable,
          ready.verified,
          ready.excluded,
          ready.percent,
          ready.open,
          ready.missingEvidence,
          ready.overdue,
          text("boundary"),
        ]);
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
  projectId,
  language,
}: {
  workspace: StandardWorkspace;
  projectId?: number;
  language: StandardsLanguage;
}) {
  const text = standardsText(language);
  const now = Date.now();
  return (
    <section className="standards-print-report">
      <header>
        <p className="standards-kicker">STAND · Start Campus</p>
        <h1>{text("reportTitle")}</h1>
        <p>
          {text("generatedAt")}: {localDate(now, language, true)}
        </p>
        <p className="print-boundary">{text("boundary")}</p>
      </header>
      {workspace.projects
        .filter(project => projectId === undefined || project.id === projectId)
        .map(project => {
          const evidence = workspace.evidence.filter(
            item => item.projectId === project.id
          );
          const assessments = workspace.assessments.filter(
            item => item.projectId === project.id
          );
          return (
            <section key={project.id} className="print-project">
              <h2>
                {project.code} — {project.name}
              </h2>
              <table>
                <thead>
                  <tr>
                    <th>{text("exportStandard")}</th>
                    <th>{text("edition")}</th>
                    <th>{text("verified")}</th>
                    <th>{text("readiness")}</th>
                    <th>{text("open")}</th>
                    <th>{text("overdue")}</th>
                  </tr>
                </thead>
                <tbody>
                  {workspace.catalog.map(standard => {
                    const ready = readinessForStandard(
                      standard,
                      assessments,
                      evidence,
                      project.id,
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
                      </tr>
                    );
                  })}
                </tbody>
              </table>
              {workspace.catalog.map(standard => (
                <section key={standard.id} className="print-standard">
                  <h3>
                    {standard.code} · {standard.title[language]}
                  </h3>
                  <p>{standard.scopeNote[language]}</p>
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
                          project.id,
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
                                ? localDate(
                                    assessment.reviewedAt,
                                    language,
                                    true
                                  )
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
          );
        })}
    </section>
  );
}
