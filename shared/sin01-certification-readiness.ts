import {
  sin01ChecklistIds,
  sin01LeedPoints,
  type Sin01Check,
  type Sin01Evidence,
  type Sin01State,
} from "./sin01-certifications";
import {
  annualSin01Metrics,
  celeSin01Summary,
  deadlinesSin01,
  leedSin01Summary,
} from "./sin01-certification-calculations";

export type Sin01Regime = "eed" | "leed" | "cele";
export type Sin01ReadinessStatus =
  | "noData"
  | "partial"
  | "readyForReview"
  | "unsupportedVersion"
  | "scopePending"
  | "expiredPermit";
export type Sin01DataGap =
  | "energyMonthsMissing"
  | "freshwaterMonthsMissing"
  | "scoreCategoriesMissing"
  | "scopeNotRecorded"
  | "thermalDataMissing"
  | "fuelDataMissing"
  | "fuelFactorMissing"
  | "hvoProofMissing"
  | "permitMissing"
  | "permitValidityMissing"
  | "permitExpired"
  | "versionNotSupported"
  | "documentLinksMissing";

/** Strict calendar dates only. A malformed date is unknown, not a valid permit. */
export function sin01DateUtc(value: string): number | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const [year, month, day] = value.split("-").map(Number);
  const date = new Date(0);
  date.setUTCFullYear(year, month - 1, day);
  date.setUTCHours(0, 0, 0, 0);
  return date.toISOString().slice(0, 10) === value ? date.getTime() : null;
}

export function sin01PermitValidity(value: string, now = Date.now()) {
  const expiresAt = sin01DateUtc(value);
  const today = new Date(now);
  today.setUTCHours(0, 0, 0, 0);
  return {
    expiresAt,
    status:
      expiresAt === null
        ? "unknown"
        : expiresAt < today.getTime()
          ? "expired"
          : "recorded",
  } as const;
}

export function sin01RegimeReadiness(
  state: Sin01State,
  regime: Sin01Regime,
  year: number,
  now = Date.now()
) {
  const annual = annualSin01Metrics(state);
  const leed = leedSin01Summary(state);
  const cele = celeSin01Summary(state);
  const deadlines = deadlinesSin01(year, now);
  const today = new Date(now);
  today.setUTCHours(0, 0, 0, 0);
  const evidenceById = new Map(state.evidence.map(e => [e.id, e]));
  // Keep missing expected controls visible rather than treating an empty list as complete.
  const actions = sin01ChecklistIds
    .filter(id => id.startsWith(`${regime}-`))
    .map(id => {
      const recorded = state.checks.find(c => c.id === id);
      const check: Sin01Check = recorded ?? {
        id,
        status: "todo",
        owner: "",
        dueDate: "",
        note: "",
        evidenceIds: [],
      };
      const linkedEvidence = check.evidenceIds
        .map(id => evidenceById.get(id))
        .filter((e): e is Sin01Evidence => !!e);
      const missingEvidenceIds = check.evidenceIds.filter(
        id => !evidenceById.has(id)
      );
      const effectiveStatus =
        check.status === "validated" && !linkedEvidence.length
          ? "review"
          : check.status;
      const statutoryDueAt = deadlines.find(d => d.id === id)?.dueAt ?? null;
      const internalDueAt = sin01DateUtc(check.dueDate);
      // An internal deadline does not replace or postpone the annual-cycle deadline.
      const dueDates = [internalDueAt, statutoryDueAt].filter(
        (d): d is number => d !== null
      );
      const nextDueAt = dueDates.length ? Math.min(...dueDates) : null;
      return {
        ...check,
        recorded: !!recorded,
        effectiveStatus,
        linkedEvidence,
        missingEvidenceIds,
        statutoryDueAt,
        internalDueAt,
        overdue:
          effectiveStatus !== "validated" &&
          nextDueAt !== null &&
          nextDueAt < today.getTime(),
        nextDueAt,
      };
    })
    .sort(
      (a, b) =>
        Number(a.effectiveStatus === "validated") -
          Number(b.effectiveStatus === "validated") ||
        Number(b.overdue) - Number(a.overdue) ||
        (a.nextDueAt ?? Infinity) - (b.nextDueAt ?? Infinity)
    );
  const linkedIds = new Set(actions.flatMap(a => a.evidenceIds));
  if (regime === "leed" && state.installation.officialCertificateEvidenceId)
    linkedIds.add(state.installation.officialCertificateEvidenceId);
  if (regime === "cele")
    state.fuelBatches.forEach(b => {
      if (b.proofEvidenceId) linkedIds.add(b.proofEvidenceId);
    });
  const documents = state.evidence.filter(e => linkedIds.has(e.id));
  const missingDocumentIds = Array.from(linkedIds).filter(
    id => !evidenceById.has(id)
  );
  const validated = actions.filter(
    a => a.effectiveStatus === "validated"
  ).length;
  const pending = actions.length - validated;
  const overdue = actions.filter(a => a.overdue).length;
  const permit = sin01PermitValidity(state.installation.tegeeExpiry, now);
  const gaps: { key: Sin01DataGap; count?: number }[] = [];
  let hasData = false;
  if (regime === "eed") {
    hasData = annual.monthsWithData > 0;
    if (annual.completeEnergyMonths < 12)
      gaps.push({
        key: "energyMonthsMissing",
        count: 12 - annual.completeEnergyMonths,
      });
    if (annual.completeFreshWaterMonths < 12)
      gaps.push({
        key: "freshwaterMonthsMissing",
        count: 12 - annual.completeFreshWaterMonths,
      });
  } else if (regime === "leed") {
    hasData = sin01LeedPoints.some(c => state.leedScores[c.id] !== null);
    if (!leed.versionSupported) gaps.push({ key: "versionNotSupported" });
    else {
      const count = sin01LeedPoints.filter(
        c => state.leedScores[c.id] === null
      ).length;
      if (count) gaps.push({ key: "scoreCategoriesMissing", count });
    }
  } else {
    hasData =
      !!state.generators.length ||
      !!state.fuelBatches.length ||
      state.installation.ceaScope !== "pending";
    if (state.installation.ceaScope === "pending")
      gaps.push({ key: "scopeNotRecorded" });
    // Out-of-scope is only the team's recorded decision, never inferred from power.
    if (state.installation.ceaScope !== "out_of_scope") {
      if (cele.thermalKw === null) gaps.push({ key: "thermalDataMissing" });
      if (!state.fuelBatches.length) gaps.push({ key: "fuelDataMissing" });
      if (cele.unquantifiedLitres > 0) gaps.push({ key: "fuelFactorMissing" });
      if (cele.unprovenHvoLitres > 0) gaps.push({ key: "hvoProofMissing" });
      if (!state.installation.tegeeNumber.trim())
        gaps.push({ key: "permitMissing" });
      if (permit.status === "unknown")
        gaps.push({ key: "permitValidityMissing" });
      if (permit.status === "expired") gaps.push({ key: "permitExpired" });
    }
  }
  if (missingDocumentIds.length)
    gaps.push({
      key: "documentLinksMissing",
      count: missingDocumentIds.length,
    });
  const status: Sin01ReadinessStatus =
    regime === "leed" && !leed.versionSupported
      ? "unsupportedVersion"
      : regime === "cele" && state.installation.ceaScope === "pending"
        ? "scopePending"
        : regime === "cele" &&
            state.installation.ceaScope !== "out_of_scope" &&
            permit.status === "expired"
          ? "expiredPermit"
          : !gaps.length && !pending
            ? "readyForReview"
            : !hasData && !documents.length && validated === 0
              ? "noData"
              : "partial";
  return {
    regime,
    status,
    gaps,
    actions,
    documents,
    missingDocumentIds,
    validated,
    pending,
    overdue,
    total: actions.length,
    nextAction: actions.find(a => a.effectiveStatus !== "validated") ?? null,
    permit,
    certificate:
      regime === "leed"
        ? (evidenceById.get(state.installation.officialCertificateEvidenceId) ??
          null)
        : null,
  };
}
