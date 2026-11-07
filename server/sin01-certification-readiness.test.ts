import { describe, expect, it } from "vitest";
import {
  emptySin01State,
  type Sin01State,
  type Sin01Generator,
} from "../shared/sin01-certifications";
import {
  eedGuideBands,
  eedGuideClass,
} from "../shared/sin01-certification-calculations";
import {
  sin01DateUtc,
  sin01PermitValidity,
  sin01RegimeReadiness,
} from "../shared/sin01-certification-readiness";
const now = Date.UTC(2026, 10, 7);
const doc = {
  id: "test-doc",
  title: "Fixture only",
  filename: "fixture.pdf",
  fileKey: "sin01-certifications/1/2026/fixture.pdf",
  mimeType: "application/pdf",
  createdBy: 1,
  createdAt: now,
};
function validated(state: Sin01State, regime: string) {
  state.evidence = [doc];
  state.checks
    .filter(c => c.id.startsWith(regime))
    .forEach(c => {
      c.status = "validated";
      c.evidenceIds = [doc.id];
    });
}
const generator: Sin01Generator = {
  id: "g1",
  name: "",
  model: "",
  electricKw: null,
  thermalKw: 21000,
  efficiency: null,
  exclusivelyBiomass: false,
  lastReadingDate: "",
  testHours: null,
  emergencyHours: null,
  remainingTests: null,
  testDurationHours: null,
  litresPerHour: null,
  pessimisticEmergencyHours: null,
  note: "",
};
describe("SIN01 certification readiness — conservative and stateless", () => {
  it("keeps empty regimes unknown rather than certified or completed", () => {
    const state = emptySin01State();
    expect(sin01RegimeReadiness(state, "eed", 2026, now)).toMatchObject({
      status: "noData",
      total: 3,
      validated: 0,
      pending: 3,
    });
    expect(sin01RegimeReadiness(state, "leed", 2026, now)).toMatchObject({
      status: "noData",
      total: 10,
      validated: 0,
    });
    expect(sin01RegimeReadiness(state, "cele", 2026, now)).toMatchObject({
      status: "scopePending",
      total: 7,
    });
  });
  it("restores missing expected controls in computed results without mutating state", () => {
    const state = emptySin01State();
    state.checks = [];
    const before = JSON.stringify(state);
    expect(sin01RegimeReadiness(state, "eed", 2026, now).pending).toBe(3);
    expect(JSON.stringify(state)).toBe(before);
  });
  it("requires twelve paired energy and freshwater months plus manual evidence-backed actions", () => {
    const state = emptySin01State();
    state.months = state.months.map(m => ({
      ...m,
      totalKwh: 120,
      itKwh: 100,
      freshWaterM3: 0,
    }));
    expect(sin01RegimeReadiness(state, "eed", 2026, now).status).toBe(
      "partial"
    );
    validated(state, "eed");
    expect(sin01RegimeReadiness(state, "eed", 2026, now).status).toBe(
      "readyForReview"
    );
    state.months[5].freshWaterM3 = null;
    expect(sin01RegimeReadiness(state, "eed", 2026, now).gaps).toContainEqual({
      key: "freshwaterMonthsMissing",
      count: 1,
    });
    state.months[0].totalKwh = 50;
    expect(sin01RegimeReadiness(state, "eed", 2026, now).gaps).toContainEqual({
      key: "energyMonthsMissing",
      count: 1,
    });
  });
  it("does not count manual validated actions without an existing linked file", () => {
    const state = emptySin01State();
    state.checks[0].status = "validated";
    state.checks[0].evidenceIds = ["gone"];
    const result = sin01RegimeReadiness(state, "eed", 2026, now);
    expect(result.validated).toBe(0);
    expect(
      result.actions.find(c => c.id === "eed-measurements")?.effectiveStatus
    ).toBe("review");
    expect(result.missingDocumentIds).toEqual(["gone"]);
    expect(state.checks[0].status).toBe("validated");
  });
  it("associates documents only through a regime's actions, certificate or fuel batches", () => {
    const state = emptySin01State();
    state.evidence = [doc, { ...doc, id: "unlinked" }];
    state.checks[0].evidenceIds = [doc.id, doc.id];
    expect(
      sin01RegimeReadiness(state, "eed", 2026, now).documents
    ).toHaveLength(1);
    expect(
      sin01RegimeReadiness(state, "leed", 2026, now).documents
    ).toHaveLength(0);
    state.installation.officialCertificateEvidenceId = doc.id;
    expect(sin01RegimeReadiness(state, "leed", 2026, now).certificate?.id).toBe(
      doc.id
    );
    state.fuelBatches = [
      {
        id: "b",
        generatorId: "",
        date: "2026-01-01",
        fuel: "hvo",
        litres: 20,
        factorKgCo2PerLitre: null,
        zeroRatedConfirmed: true,
        proofEvidenceId: doc.id,
        note: "",
      },
    ];
    expect(
      sin01RegimeReadiness(state, "cele", 2026, now).documents
    ).toHaveLength(1);
  });
  it("keeps LEED v5 unsupported and never treats a document as certification", () => {
    const state = emptySin01State();
    validated(state, "leed");
    state.installation.leedVersion = "v5";
    state.leedScores.energy = 33;
    state.installation.officialCertificateEvidenceId = doc.id;
    const before = JSON.stringify(state);
    expect(sin01RegimeReadiness(state, "leed", 2026, now).status).toBe(
      "unsupportedVersion"
    );
    expect(JSON.stringify(state)).toBe(before);
  });
  it("rejects malformed calendar dates and preserves expiry-day inclusiveness", () => {
    expect(sin01DateUtc("2026-02-30")).toBeNull();
    expect(sin01DateUtc("2026-13-01")).toBeNull();
    expect(sin01DateUtc("2026-1-1")).toBeNull();
    expect(sin01DateUtc("2024-02-29")).not.toBeNull();
    expect(sin01PermitValidity("2026-11-07", now).status).toBe("recorded");
    expect(sin01PermitValidity("2026-11-06", now).status).toBe("expired");
    expect(sin01PermitValidity("", now).status).toBe("unknown");
  });
  it("requires recorded CELE scope, permit and quantified fuel, not a thermal inference", () => {
    const state = emptySin01State();
    state.generators = [generator];
    state.installation.tegeeExpiry = "2026-11-06";
    expect(sin01RegimeReadiness(state, "cele", 2026, now).status).toBe(
      "scopePending"
    );
    state.installation.ceaScope = "in_scope";
    expect(sin01RegimeReadiness(state, "cele", 2026, now).status).toBe(
      "expiredPermit"
    );
    validated(state, "cele");
    state.installation.tegeeExpiry = "2027-01-01";
    state.installation.tegeeNumber = "Fixture";
    state.fuelBatches = [
      {
        id: "b",
        generatorId: "g1",
        date: "2026-01-01",
        fuel: "diesel",
        litres: 20,
        factorKgCo2PerLitre: null,
        zeroRatedConfirmed: false,
        proofEvidenceId: "",
        note: "",
      },
    ];
    expect(sin01RegimeReadiness(state, "cele", 2026, now).gaps).toContainEqual({
      key: "fuelFactorMissing",
    });
    state.installation.approvedFactorKgCo2PerLitre = 2;
    expect(sin01RegimeReadiness(state, "cele", 2026, now).status).toBe(
      "readyForReview"
    );
  });
  it("does not postpone statutory deadlines when an internal deadline is later", () => {
    const state = emptySin01State();
    state.checks.find(c => c.id === "eed-report")!.dueDate = "2028-01-01";
    const result = sin01RegimeReadiness(state, "eed", 2025, now);
    expect(result.nextAction?.id).toBe("eed-report");
    expect(result.overdue).toBe(1);
    expect(result.actions[0].statutoryDueAt).toBe(Date.UTC(2026, 4, 15));
    validated(state, "eed");
    expect(sin01RegimeReadiness(state, "eed", 2025, now).overdue).toBe(0);
  });
  it("preserves all existing EED guide boundaries and exposes the same discrete bands", () => {
    for (const metric of ["pue", "wue"] as const) {
      const bands = eedGuideBands(metric);
      expect(bands.map(b => b.letter).join("")).toBe("ABCDEFG");
      bands.forEach((band, i) => {
        if (band.upper !== null) {
          expect(eedGuideClass(band.upper, metric)?.letter).toBe(band.letter);
          expect(eedGuideClass(band.upper + 0.000001, metric)?.letter).toBe(
            bands[i + 1].letter
          );
        }
      });
      expect(eedGuideClass(null, metric)).toBeNull();
    }
    expect(eedGuideClass(0, "wue")?.letter).toBe("A");
    expect(eedGuideClass(0.9, "pue")).toBeNull();
  });
});
