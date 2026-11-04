import { beforeEach, describe, expect, it, vi } from "vitest";
import type { TrpcContext } from "./_core/context";
import { TRAINING_ACKNOWLEDGEMENTS } from "../shared/standards-training";
const mocks = vi.hoisted(() => ({
  list: vi.fn(),
  report: vi.fn(),
  complete: vi.fn(),
  next: vi.fn(),
  save: vi.fn(),
  publish: vi.fn(),
  read: vi.fn(),
}));
vi.mock("./standards-training-data", async importOriginal => {
  const actual =
    await importOriginal<typeof import("./standards-training-data")>();
  return {
    ...actual,
    listTrainingCourses: mocks.list,
    listTrainingCompletions: mocks.report,
    completeTrainingCourse: mocks.complete,
    advanceTrainingTopic: mocks.next,
    saveTrainingCourse: mocks.save,
    publishTrainingCourse: mocks.publish,
    readTrainingCourse: mocks.read,
  };
});
import {
  standardsTrainingRouter,
  limitTrainingRequests,
} from "./standards-training-router";
function context(
  role: NonNullable<TrpcContext["user"]>["role"] = "ee",
  fields: object = {}
): TrpcContext {
  return {
    user: {
      id: 221,
      role,
      accountStatus: "active",
      name: "Synthetic",
      fullName: null,
      email: "synthetic@example.invalid",
      createdAt: new Date(),
      totpEnabled: 1,
      mustChangePassword: 0,
      ...fields,
    } as any,
    req: { protocol: "https", headers: {} } as any,
    res: {} as any,
  };
}
beforeEach(() => {
  vi.clearAllMocks();
  mocks.list.mockResolvedValue({ items: [], nextCursor: null });
  mocks.report.mockResolvedValue({ items: [], nextCursor: null });
});
describe("standalone training protected endpoints", () => {
  it("permits every active authenticated role without corporate ISO workspace", async () => {
    for (const role of [
      "user",
      "admin",
      "ee",
      "ee_partner",
      "raa",
      "rap",
      "dono_obra",
      "observador",
      "pm",
    ] as const) {
      const caller = standardsTrainingRouter.createCaller(context(role));
      expect(await caller.access()).toEqual({ canManage: role === "admin" });
      await caller.list();
    }
    expect(mocks.list).toHaveBeenCalledTimes(9);
  });
  it("rejects null and nonapproved accounts before reading", async () => {
    await expect(
      standardsTrainingRouter.createCaller({ ...context(), user: null }).list()
    ).rejects.toThrow();
    for (const status of ["pending", "suspended", "rejected", null])
      await expect(
        standardsTrainingRouter
          .createCaller(context("ee", { accountStatus: status }))
          .list()
      ).rejects.toThrow();
    expect(mocks.list).not.toHaveBeenCalled();
  });
  it("preserves password and two-factor enrollment gates", async () => {
    await expect(
      standardsTrainingRouter
        .createCaller(context("ee", { mustChangePassword: 1 }))
        .list()
    ).rejects.toThrow();
    await expect(
      standardsTrainingRouter
        .createCaller(context("ee", { totpEnabled: 0, createdAt: new Date(0) }))
        .list()
    ).rejects.toThrow();
    expect(mocks.list).not.toHaveBeenCalled();
  });
  it("only admin can manage/publish/report; DO remains a learner", async () => {
    for (const role of [
      "dono_obra",
      "ee",
      "pm",
      "raa",
      "ee_partner",
    ] as const) {
      const caller = standardsTrainingRouter.createCaller(context(role));
      await expect(caller.adminList()).rejects.toThrow();
      await expect(caller.report()).rejects.toThrow();
      await expect(
        caller.publish({ courseId: 12, version: 1, published: true })
      ).rejects.toThrow();
    }
    await standardsTrainingRouter.createCaller(context("admin")).adminList();
    await standardsTrainingRouter.createCaller(context("admin")).report();
    expect(mocks.list.mock.calls.at(-1)?.[1]).toBe(true);
    expect(mocks.report.mock.calls.at(-1)?.[1]).toBe(true);
  });
  it("routes own identity from context and rejects submitted identity or final topic arrays", async () => {
    const caller = standardsTrainingRouter.createCaller(context());
    const input = {
      courseId: 12,
      version: 1,
      language: "pt" as const,
      acknowledgement: TRAINING_ACKNOWLEDGEMENTS.pt,
    };
    await caller.complete(input);
    expect(mocks.complete).toHaveBeenCalledWith(
      expect.objectContaining({ id: 221 }),
      input
    );
    await expect(
      caller.complete({ ...input, userId: 222 } as any)
    ).rejects.toThrow();
    await expect(
      caller.complete({ ...input, topicsRead: ["all"] } as any)
    ).rejects.toThrow();
    await expect(
      caller.next({
        courseId: 12,
        version: 1,
        topicId: "required:0",
        topicsRead: ["all"],
      } as any)
    ).rejects.toThrow();
    expect(mocks.complete).toHaveBeenCalledTimes(1);
  });
  it("rejects cross-origin mutation before completion", async () => {
    const ctx = context();
    (ctx.req as any).get = (header: string) =>
      header === "origin" ? "https://evil.invalid" : "safe.invalid";
    await expect(
      standardsTrainingRouter
        .createCaller(ctx)
        .complete({
          courseId: 12,
          version: 1,
          language: "pt",
          acknowledgement: TRAINING_ACKNOWLEDGEMENTS.pt,
        })
    ).rejects.toThrow();
    expect(mocks.complete).not.toHaveBeenCalled();
  });
  it("bounds per-user lane counts and clears expired buckets", () => {
    const now = Date.now();
    limitTrainingRequests(99991, "synthetic-test", 2, now);
    limitTrainingRequests(99991, "synthetic-test", 2, now);
    expect(() =>
      limitTrainingRequests(99991, "synthetic-test", 2, now)
    ).toThrow();
    expect(() =>
      limitTrainingRequests(99991, "synthetic-test", 2, now + 60001)
    ).not.toThrow();
  });
});
