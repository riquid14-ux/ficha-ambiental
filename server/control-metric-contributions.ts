import type {
  KpiSubmission,
  KpiSubmissionChange,
  KpiValue,
} from "../drizzle/schema";
import { timestamp } from "./reporting-control-helpers";

type Submission = Pick<
  KpiSubmission,
  | "id"
  | "projectId"
  | "companyId"
  | "weekYear"
  | "weekNumber"
  | "status"
  | "updatedAt"
> & { deliveredAt: number | null };
type Change = Pick<
  KpiSubmissionChange,
  "id" | "submissionId" | "action" | "createdAt" | "changedValues"
>;
type Value = Pick<KpiValue, "metricId" | "value">;
type StoredValue = Value & Pick<KpiValue, "submissionId">;

/**
 * Input submissions already belong to the selected weeks/projects. Keep one
 * delivered contribution for EACH project/company/ISO week, not one per period.
 * Duplicate weeks are ranked by latest eligible audit timestamp (or deliveredAt),
 * then deliveredAt, then submission ID. Audit timestamp ties use the highest
 * change ID. Future edits never participate in ranking or supply current values.
 * Status eligibility deliberately remains the current submitted/partial status;
 * this helper does not reconstruct historical status or expand source limits.
 */
export function selectControlMetricContributions(
  submissions: readonly Submission[],
  changes: readonly Change[],
  values: readonly StoredValue[],
  asOf: number
) {
  const latestChanges = new Map<number, Change>();
  for (const change of changes) {
    if (
      !["submitted", "imported", "corrected"].includes(change.action) ||
      !((timestamp(change.createdAt) ?? Infinity) <= asOf)
    )
      continue;
    const prior = latestChanges.get(change.submissionId);
    if (
      !prior ||
      timestamp(change.createdAt)! > timestamp(prior.createdAt)! ||
      (timestamp(change.createdAt) === timestamp(prior.createdAt) &&
        change.id > prior.id)
    )
      latestChanges.set(change.submissionId, change);
  }

  const groups = new Map<
    string,
    { submission: Submission; recordedAt: number }
  >();
  for (const submission of submissions) {
    if (
      !["submitted", "partial"].includes(submission.status || "") ||
      submission.deliveredAt === null ||
      !(submission.deliveredAt <= asOf)
    )
      continue;
    const key = `${submission.projectId}:${submission.companyId}:${submission.weekYear}:${submission.weekNumber}`;
    const recordedAt =
      timestamp(latestChanges.get(submission.id)?.createdAt) ??
      submission.deliveredAt;
    const prior = groups.get(key);
    if (
      !prior ||
      recordedAt > prior.recordedAt ||
      (recordedAt === prior.recordedAt &&
        (submission.deliveredAt > prior.submission.deliveredAt! ||
          (submission.deliveredAt === prior.submission.deliveredAt &&
            submission.id > prior.submission.id)))
    )
      groups.set(key, { submission, recordedAt });
  }

  return Array.from(groups.values(), ({ submission, recordedAt }) => {
    const latestChange = latestChanges.get(submission.id);
    let snapshot: Value[] | null = null;
    try {
      if (latestChange?.changedValues)
        snapshot = JSON.parse(latestChange.changedValues).current;
    } catch {
      /* Honest empty rather than future values when current rows are unsafe. */
    }
    const historicalSnapshot = Array.isArray(snapshot);
    const contributionValues: Value[] = Array.isArray(snapshot)
      ? snapshot
      : (timestamp(submission.updatedAt) ?? Infinity) <= asOf
        ? values.filter(value => value.submissionId === submission.id)
        : [];
    return {
      submission,
      values: contributionValues,
      recordedAt,
      historicalSnapshot,
    };
  });
}
