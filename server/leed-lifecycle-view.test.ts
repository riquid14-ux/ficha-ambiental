import { describe, expect, it } from "vitest";
import { lifecycleOverallProgress, lifecycleStageProgress } from "../shared/leed-lifecycle-view";

describe("LEED lifecycle view", () => {
  const tasks = [
    { lifecycleStage: "strategy", status: "done" },
    { lifecycleStage: "strategy", status: "in_progress" },
    { lifecycleStage: "design", status: "done" },
    { lifecycleStage: "design", status: "blocked" },
    { lifecycleStage: "construction", status: "not_started" },
  ];

  it("calculates each phase without treating missing phases as incomplete work", () => {
    expect(lifecycleStageProgress(tasks, "strategy")).toEqual({ total: 2, done: 1, percent: 50 });
    expect(lifecycleStageProgress(tasks, "commissioning")).toEqual({ total: 0, done: 0, percent: 0 });
  });

  it("calculates the overall certification plan progress", () => {
    expect(lifecycleOverallProgress(tasks)).toEqual({ total: 5, done: 2, percent: 40 });
  });
});
