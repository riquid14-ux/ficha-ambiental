import { describe, expect, it } from "vitest";
import {
  emptySin01State,
  emptySin01Month,
  sin01StateSchema,
  type Sin01Generator,
} from "../shared/sin01-certifications";
import {
  annualSin01Metrics,
  monthlySin01Metrics,
  celeSin01Summary,
  leedSin01Summary,
  eedGuideClass,
  deadlinesSin01,
} from "../shared/sin01-certification-calculations";
const generator = (
  id = "g1",
  extra: Partial<Sin01Generator> = {}
): Sin01Generator => ({
  id,
  name: "",
  model: "",
  electricKw: null,
  thermalKw: null,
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
  ...extra,
});
describe("SIN01 EED ratios and evidence gaps", () => {
  it("keeps no readings unknown", () => {
    const result = annualSin01Metrics(emptySin01State());
    expect(result.pue).toBeNull();
    expect(result.wue).toBeNull();
    expect(result.ref).toBeNull();
    expect(result.totalKwh).toBeNull();
    expect(result.monthsWithData).toBe(0);
  });
  it("weights PUE by IT energy rather than averaging monthly ratios", () => {
    const state = emptySin01State();
    state.months[0] = { ...emptySin01Month(1), totalKwh: 200, itKwh: 100 };
    state.months[1] = { ...emptySin01Month(2), totalKwh: 1100, itKwh: 1000 };
    expect(annualSin01Metrics(state).pue).toBeCloseTo(1300 / 1100);
    expect(annualSin01Metrics(state).completeEnergyMonths).toBe(2);
  });
  it("uses only paired periods for each ratio", () => {
    const state = emptySin01State();
    state.months[0] = {
      ...emptySin01Month(1),
      totalKwh: 100,
      itKwh: 80,
      renewableKwh: 50,
    };
    state.months[1] = { ...emptySin01Month(2), totalKwh: 1000, itKwh: null };
    expect(annualSin01Metrics(state).pue).toBe(1.25);
    expect(annualSin01Metrics(state).ref).toBe(0.5);
    expect(annualSin01Metrics(state).totalKwh).toBe(1100);
  });
  it("converts m3 to litres and separates all water from freshwater", () => {
    const month = {
      ...emptySin01Month(1),
      waterM3: 10,
      freshWaterM3: 0,
      potableWaterM3: 0,
      seawaterM3: 10,
      itKwh: 1000,
    };
    expect(monthlySin01Metrics(month).wue).toBe(10);
    expect(monthlySin01Metrics(month).freshWaterWue).toBe(0);
  });
  it("does not infer zero freshwater from seawater cooling", () => {
    const month = { ...emptySin01Month(1), seawaterM3: 10, itKwh: 1000 };
    expect(monthlySin01Metrics(month).freshWaterWue).toBeNull();
  });
  it("rejects invalid ratios and zero IT denominator", () => {
    expect(
      monthlySin01Metrics({ ...emptySin01Month(1), totalKwh: 10, itKwh: 20 })
        .pue
    ).toBeNull();
    expect(
      monthlySin01Metrics({ ...emptySin01Month(1), totalKwh: 10, itKwh: 0 }).pue
    ).toBeNull();
  });
  it("does not accept renewable energy exceeding total energy", () => {
    expect(
      monthlySin01Metrics({
        ...emptySin01Month(1),
        totalKwh: 10,
        renewableKwh: 11,
      }).ref
    ).toBeNull();
  });
  it("preserves zero as a genuine recorded observation", () => {
    const state = emptySin01State();
    state.months[0].waterM3 = 0;
    state.months[0].itKwh = 100;
    expect(annualSin01Metrics(state).wue).toBe(0);
    expect(annualSin01Metrics(state).completeWaterMonths).toBe(1);
  });
  it("strictly validates data and duplicate months", () => {
    const state = emptySin01State();
    expect(sin01StateSchema.safeParse(state).success).toBe(true);
    expect(
      sin01StateSchema.safeParse({
        ...state,
        months: [emptySin01Month(1), emptySin01Month(1)],
      }).success
    ).toBe(false);
    state.months[0].waterM3 = -1;
    expect(sin01StateSchema.safeParse(state).success).toBe(false);
  });
});
describe("SIN01 LEED scope and levels", () => {
  it("does not allocate score zero to missing data", () =>
    expect(leedSin01Summary(emptySin01State()).total).toBeNull());
  it("does not assign a level to a partial score", () => {
    const state = emptySin01State();
    state.leedScores.energy = 33;
    expect(leedSin01Summary(state)).toMatchObject({
      total: 33,
      complete: false,
      level: null,
      isArc: false,
    });
  });
  it("calculates a complete user scenario without awarding official certification", () => {
    const state = emptySin01State();
    state.leedScores = {
      energy: 26,
      human: 13,
      water: 12,
      transport: 6,
      waste: 5,
      practices: 6,
    };
    state.installation.leedTarget = "Platinum";
    expect(leedSin01Summary(state)).toMatchObject({
      total: 68,
      complete: true,
      level: "Gold",
      gap: 12,
      isArc: false,
    });
  });
  it("does not apply the v4.1 rubric to v5", () => {
    const state = emptySin01State();
    state.leedScores.energy = 20;
    state.installation.leedVersion = "v5";
    expect(leedSin01Summary(state)).toMatchObject({
      total: null,
      complete: false,
      level: null,
      versionSupported: false,
    });
  });
  it("bounds points per category", () => {
    const state = emptySin01State();
    state.leedScores.water = 16;
    expect(sin01StateSchema.safeParse(state).success).toBe(false);
  });
});
describe("SIN01 thermal inventory and fuel", () => {
  it("does not infer scope or zero emissions from an empty inventory", () => {
    const result = celeSin01Summary(emptySin01State());
    expect(result.thermalKw).toBeNull();
    expect(result.inScopeEstimate).toBeNull();
    expect(result.emissionsTonnes).toBeNull();
    expect(result.baseTonnes).toBeNull();
  });
  it("uses MW thermal, excludes below 3MW, but includes units exactly 3MW", () => {
    const state = emptySin01State();
    state.generators = [
      generator("1", { thermalKw: 2999 }),
      generator("2", { thermalKw: 3000 }),
      generator("3", { thermalKw: 18000 }),
    ];
    expect(celeSin01Summary(state)).toMatchObject({
      thermalKw: 21000,
      confirmedThermalKw: 21000,
      inScopeEstimate: true,
    });
  });
  it("does not treat precisely 20 MW as more than 20 MW", () => {
    const state = emptySin01State();
    state.generators = [generator("1", { thermalKw: 20000 })];
    expect(celeSin01Summary(state).inScopeEstimate).toBe(false);
  });
  it("labels power derived from electrical power and efficiency as estimated", () => {
    const state = emptySin01State();
    state.generators = [generator("1", { electricKw: 2500, efficiency: 0.4 })];
    expect(celeSin01Summary(state)).toMatchObject({
      estimatedThermalKw: 6250,
      confirmedThermalKw: 0,
      thermalKw: 6250,
    });
  });
  it("does not infer out of scope with unknown generators", () => {
    const state = emptySin01State();
    state.generators = [generator("1", { thermalKw: 6000 }), generator("2")];
    expect(celeSin01Summary(state).inScopeEstimate).toBeNull();
  });
  it("can flag more than20MW confirmed despite one unknown unit", () => {
    const state = emptySin01State();
    state.generators = [generator("1", { thermalKw: 25000 }), generator("2")];
    expect(celeSin01Summary(state).inScopeEstimate).toBe(true);
    expect(celeSin01Summary(state).thermalKw).toBeNull();
  });
  it("does not zero-rate HVO without proof and manual confirmation", () => {
    const state = emptySin01State();
    state.fuelBatches = [
      {
        id: "b1",
        generatorId: "",
        date: "2026-01-01",
        fuel: "hvo",
        litres: 100,
        factorKgCo2PerLitre: null,
        zeroRatedConfirmed: true,
        proofEvidenceId: "missing",
        note: "",
      },
    ];
    expect(celeSin01Summary(state)).toMatchObject({
      unprovenHvoLitres: 100,
      unquantifiedLitres: 100,
      emissionsTonnes: null,
    });
  });
  it("zero-rates only an HVO batch with actual referenced proof", () => {
    const state = emptySin01State();
    state.evidence = [
      {
        id: "proof",
        title: "Proof",
        fileKey: "private/key",
        filename: "proof.pdf",
        mimeType: "application/pdf",
        createdAt: 1,
        createdBy: 1,
      },
    ];
    state.fuelBatches = [
      {
        id: "b1",
        generatorId: "",
        date: "2026-01-01",
        fuel: "hvo",
        litres: 100,
        factorKgCo2PerLitre: null,
        zeroRatedConfirmed: true,
        proofEvidenceId: "proof",
        note: "",
      },
    ];
    expect(celeSin01Summary(state)).toMatchObject({
      proofHvoLitres: 100,
      unprovenHvoLitres: 0,
      emissionsTonnes: 0,
    });
  });
  it("requires an explicit positive factor for non-zero-rated fuel", () => {
    const state = emptySin01State();
    state.fuelBatches = [
      {
        id: "b1",
        generatorId: "",
        date: "2026-01-01",
        fuel: "diesel",
        litres: 100,
        factorKgCo2PerLitre: 2.68,
        zeroRatedConfirmed: false,
        proofEvidenceId: "",
        note: "",
      },
    ];
    expect(celeSin01Summary(state).emissionsTonnes).toBeCloseTo(0.268);
    state.fuelBatches[0].factorKgCo2PerLitre = 0;
    expect(celeSin01Summary(state).emissionsTonnes).toBeNull();
  });
  it("uses scheduled tests and an explicit adverse emergency scenario", () => {
    const state = emptySin01State();
    state.generators = [
      generator("1", {
        remainingTests: 2,
        testDurationHours: 1,
        litresPerHour: 50,
        pessimisticEmergencyHours: 3,
      }),
    ];
    state.installation.approvedFactorKgCo2PerLitre = 2;
    state.installation.euaPriceEur = 80;
    state.fuelBatches = [
      {
        id: "b1",
        generatorId: "1",
        date: "2026-01-01",
        fuel: "diesel",
        litres: 100,
        factorKgCo2PerLitre: 2,
        zeroRatedConfirmed: false,
        proofEvidenceId: "",
        note: "",
      },
    ];
    const result = celeSin01Summary(state);
    expect(result.remainingTestLitres).toBe(100);
    expect(result.baseTonnes).toBeCloseTo(0.4);
    expect(result.pessimisticTonnes).toBeCloseTo(0.7);
    expect(result.costEur).toBe(32);
  });
});
describe("CELE biomass aggregation from 2026", () => {
  it("does not exclude a unit automatically based on biomass or HVO declaration", () => {
    const state = emptySin01State();
    state.generators = [generator("1", { thermalKw: 25000, exclusivelyBiomass: true })];
    expect(celeSin01Summary(state).confirmedThermalKw).toBe(25000);
    expect(celeSin01Summary(state).inScopeEstimate).toBe(true);
  });
});
describe("SIN01 reporting year and guide-only comparisons", () => {
  it("puts annual deadlines in the year after the data year", () => {
    const dates = deadlinesSin01(2026, Date.UTC(2026, 10, 6));
    expect(
      dates.map(d => new Date(d.dueAt).toISOString().slice(0, 10))
    ).toEqual(["2027-03-31", "2027-05-15", "2027-09-30"]);
    expect(dates[0].daysRemaining).toBe(145);
  });
  it("shows overdue historical deadlines", () =>
    expect(
      deadlinesSin01(2024, Date.UTC(2026, 10, 6))[0].daysRemaining
    ).toBeLessThan(0));
  it("uses guide thresholds without rounding across class boundaries", () => {
    expect(eedGuideClass(1.15, "pue")?.letter).toBe("A");
    expect(eedGuideClass(1.15001, "pue")?.letter).toBe("B");
    expect(eedGuideClass(0.1, "wue")?.letter).toBe("A");
    expect(eedGuideClass(null, "pue")).toBeNull();
    expect(eedGuideClass(0.9, "pue")).toBeNull();
  });
});
