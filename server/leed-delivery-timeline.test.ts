import { describe, expect, it } from "vitest";
import {
  getLeedDeliveryChecklistTemplates,
  leedDeliveryTaskTitle,
} from "../shared/leed-delivery-checklists";
import {
  buildLeedDeliveryTimeline,
  leedDeliveryCheckboxAction,
  leedDeliveryDueTimestamp,
  leedDeliveryLocalDateInput,
} from "../shared/leed-delivery-timeline";

const templates = getLeedDeliveryChecklistTemplates();
const now = Date.parse("2026-11-04T12:00:00Z");
const base = {
  id: 1,
  certificationId: 7,
  lifecycleStage: "design",
  title: leedDeliveryTaskTitle(templates[0]),
  status: "not_started",
  externalReferenceUrl: null,
  completionNote: null,
  dueAt: null,
};
const evidence = {
  externalReferenceUrl: "https://example.org/signed-report",
  completionNote: "Reviewer confirmed signed report, page 4.",
};

describe("LEED actual delivery timeline", () => {
  it("orders only persisted actual due dates, independent of phase/template order", () => {
    const tasks = [
      {
        ...base,
        id: 3,
        title: leedDeliveryTaskTitle(templates[24]),
        lifecycleStage: "commissioning",
        dueAt: Date.parse("2028-03-01T12:00:00Z"),
      },
      {
        ...base,
        id: 2,
        title: leedDeliveryTaskTitle(templates[12]),
        lifecycleStage: "construction",
        dueAt: Date.parse("2026-12-01T12:00:00Z"),
      },
      { ...base, dueAt: Date.parse("2027-01-01T12:00:00Z") },
    ];
    const timeline = buildLeedDeliveryTimeline(tasks, 7, now);
    expect(timeline.dated.map(item => item.task.id)).toEqual([2, 1, 3]);
    expect(timeline.years).toEqual([2026, 2027, 2028]);
    expect(timeline.dated.map(item => item.dueAt)).toEqual(
      tasks.map(task => task.dueAt).sort((a, b) => a - b)
    );
    expect(tasks.map(task => task.id)).toEqual([3, 2, 1]);
  });
  it("never schedules templates, null dates, invalid dates or records without an ID", () => {
    const timeline = buildLeedDeliveryTimeline(
      [base, { ...base, id: undefined, dueAt: Date.parse("2027-01-01") }],
      7,
      now
    );
    expect(timeline.dated).toEqual([]);
    expect(timeline.years).toEqual([]);
    expect(timeline.undated.map(item => item.task.id)).toEqual([1]);
    expect(timeline.missing).toBe(35);
    expect(timeline.phases.map(phase => phase.documented)).toEqual([0, 0, 0]);
    for (const value of [
      null,
      undefined,
      "",
      "not a date",
      NaN,
      Infinity,
      0,
      -1,
    ])
      expect(leedDeliveryDueTimestamp(value)).toBeNull();
    expect(leedDeliveryLocalDateInput(null)).toBe("");
  });
  it("has truthful zero-state progress, including a zero-template denominator", () => {
    const timeline = buildLeedDeliveryTimeline([], 7, now);
    expect(timeline.total).toBe(0);
    expect(timeline.pending).toBe(0);
    expect(timeline.overdue).toBe(0);
    expect(timeline.missing).toBe(36);
    expect(timeline.undated).toEqual([]);
    expect(
      timeline.phases.every(
        phase =>
          phase.documented === 0 &&
          phase.completion === 0 &&
          phase.created === 0
      )
    ).toBe(true);
    const empty = buildLeedDeliveryTimeline([], 7, now, []);
    expect(
      empty.phases.every(
        phase => phase.completion === 0 && Number.isFinite(phase.completion)
      )
    ).toBe(true);
  });
  it("marks only pending past-due tasks overdue; legacy unaudited completion stays pending", () => {
    const past = now - 86400000;
    const timeline = buildLeedDeliveryTimeline(
      [
        { ...base, dueAt: past },
        {
          ...base,
          id: 2,
          title: leedDeliveryTaskTitle(templates[1]),
          status: "done",
          dueAt: past,
          ...evidence,
        },
        {
          ...base,
          id: 3,
          title: leedDeliveryTaskTitle(templates[2]),
          status: "not_applicable",
          dueAt: past,
          completionNote: "Excluded from approved project scope.",
        },
        {
          ...base,
          id: 4,
          title: leedDeliveryTaskTitle(templates[3]),
          status: "done",
          dueAt: past,
        },
        {
          ...base,
          id: 5,
          title: leedDeliveryTaskTitle(templates[4]),
          status: "blocked",
          dueAt: now + 86400000,
        },
        {
          ...base,
          id: 6,
          title: leedDeliveryTaskTitle(templates[5]),
          dueAt: null,
        },
      ],
      7,
      now
    );
    expect(
      timeline.dated.filter(item => item.overdue).map(item => item.task.id)
    ).toEqual([1, 4]);
    expect(timeline.overdue).toBe(2);
    expect(timeline.pending).toBe(4);
    expect(timeline.phases[0]).toMatchObject({
      documented: 1,
      notApplicable: 1,
      missing: 6,
      pending: 4,
      completion: 8,
    });
  });
  it("includes additional real phase tasks, excludes other certifications and does not invent a phase", () => {
    const timeline = buildLeedDeliveryTimeline(
      [
        { ...base, certificationId: 8, dueAt: now },
        {
          ...base,
          id: 2,
          title: "Additional site handover",
          lifecycleStage: "construction",
          dueAt: now,
        },
        {
          ...base,
          id: 3,
          title: "Procurement review",
          lifecycleStage: "procurement",
          dueAt: now,
        },
      ],
      7,
      now
    );
    expect(timeline.dated.map(item => item.task.id)).toEqual([2]);
    expect(timeline.dated[0].templateId).toBeNull();
    expect(timeline.missing).toBe(36);
    expect(
      timeline.phases.reduce((sum, phase) => sum + phase.documented, 0)
    ).toBe(0);
  });
  it("delegates invalid completion to the editor and uncreated points to explicit creation", () => {
    const entry = templates[0];
    expect(
      leedDeliveryCheckboxAction({ entry, task: undefined, duplicate: false })
    ).toBe("create");
    expect(
      leedDeliveryCheckboxAction({ entry, task: base, duplicate: false })
    ).toBe("editor");
    expect(
      leedDeliveryCheckboxAction({
        entry,
        task: { ...base, status: "done" },
        duplicate: false,
      })
    ).toBe("editor");
    expect(
      leedDeliveryCheckboxAction({
        entry,
        task: { ...base, ...evidence },
        duplicate: false,
      })
    ).toBe("complete");
    expect(
      leedDeliveryCheckboxAction({
        entry,
        task: { ...base, status: "done", ...evidence },
        duplicate: false,
      })
    ).toBe("reopen");
    expect(
      leedDeliveryCheckboxAction({
        entry,
        task: { ...base, ...evidence },
        duplicate: true,
      })
    ).toBe("disabled");
  });
  it("does not grant phase completion to duplicate identities even with valid evidence", () => {
    const timeline = buildLeedDeliveryTimeline(
      [
        { ...base, status: "done", ...evidence },
        { ...base, id: 2, status: "done", ...evidence },
      ],
      7,
      now
    );
    expect(timeline.rows[0].duplicate).toBe(true);
    expect(timeline.phases[0].documented).toBe(0);
    expect(timeline.undated.every(item => !item.documentedDone)).toBe(true);
  });
  it("accepts stored timestamps and valid date objects without replacing them", () => {
    const date = new Date("2026-12-01T12:00:00Z");
    expect(leedDeliveryDueTimestamp(date)).toBe(date.getTime());
    expect(leedDeliveryDueTimestamp(String(date.getTime()))).toBe(
      date.getTime()
    );
    expect(leedDeliveryDueTimestamp(date.toISOString())).toBe(date.getTime());
    expect(leedDeliveryLocalDateInput(date)).toBe("2026-12-01");
  });
});
