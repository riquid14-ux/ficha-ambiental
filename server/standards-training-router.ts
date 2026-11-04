import { TRPCError } from "@trpc/server";
import { z } from "zod";
import { router, partnerAllowedProcedure } from "./_core/trpc";
import {
  trainingId,
  trainingCourseInputSchema,
  trainingUploadSchema,
  TRAINING_ACKNOWLEDGEMENTS,
} from "../shared/standards-training";
import {
  assertTrainingActor,
  saveTrainingCourse,
  publishTrainingCourse,
  listTrainingCourses,
  readTrainingCourse,
  advanceTrainingTopic,
  completeTrainingCourse,
  listTrainingCompletions,
  trainingCompletionsCsv,
} from "./standards-training-data";
import { extractTrainingPresentation } from "./standards-training-extract";

// Explicitly uses the authenticated baseline, including CSRF, password-change and
// two-factor checks. Training permits all active roles, including EE partners;
// protectedProcedure additionally blocks that role and is not suitable here.
const learner = partnerAllowedProcedure.use(({ ctx, next }) => {
  assertTrainingActor(ctx.user);
  return next({ ctx });
});
const admin = learner.use(({ ctx, next }) => {
  assertTrainingActor(ctx.user, true);
  return next({ ctx });
});
const rates = new Map<string, { count: number; until: number }>();
export function limitTrainingRequests(
  userId: number,
  lane: string,
  max: number,
  now = Date.now()
) {
  for (const [key, bucket] of Array.from(rates.entries()))
    if (bucket.until <= now) rates.delete(key);
  const key = `${userId}:${lane}`,
    bucket = rates.get(key);
  if (!bucket && rates.size >= 10000)
    throw new TRPCError({
      code: "TOO_MANY_REQUESTS",
      message: "Tente mais tarde / Please retry later.",
    });
  if (bucket && bucket.count >= max)
    throw new TRPCError({
      code: "TOO_MANY_REQUESTS",
      message:
        "Limite de pedidos excedido; aguarde um minuto / Request limit exceeded; wait one minute.",
    });
  rates.set(key, {
    count: (bucket?.count ?? 0) + 1,
    until: bucket?.until ?? now + 60000,
  });
}
const page = z
  .strictObject({
    afterId: z.number().int().min(0).max(2147483647).default(0),
    courseId: trainingId.optional(),
  })
  .default({ afterId: 0 });
const courseKey = z.strictObject({ courseId: trainingId, version: trainingId });
const listKey = z
  .strictObject({ afterId: z.number().int().min(0).max(2147483647).default(0) })
  .default({ afterId: 0 });
export const standardsTrainingRouter = router({
  access: learner.query(({ ctx }) => ({
    canManage: ctx.user.role === "admin",
  })),
  list: learner.input(listKey).query(({ ctx, input }) => {
    limitTrainingRequests(ctx.user.id, "read", 180);
    return listTrainingCourses(ctx.user, false, input.afterId);
  }),
  adminList: admin.input(listKey).query(({ ctx, input }) => {
    limitTrainingRequests(ctx.user.id, "read", 180);
    return listTrainingCourses(ctx.user, true, input.afterId);
  }),
  read: learner
    .input(z.strictObject({ courseId: trainingId }))
    .query(({ ctx, input }) => {
      limitTrainingRequests(ctx.user.id, "read", 180);
      return readTrainingCourse(ctx.user, input.courseId);
    }),
  adminRead: admin
    .input(z.strictObject({ courseId: trainingId }))
    .query(({ ctx, input }) => {
      limitTrainingRequests(ctx.user.id, "read", 180);
      return readTrainingCourse(ctx.user, input.courseId, true);
    }),
  extract: admin
    .input(trainingUploadSchema)
    .mutation(async ({ ctx, input }) => {
      limitTrainingRequests(ctx.user.id, "upload", 4);
      const result = await extractTrainingPresentation(input);
      return {
        topics: result.topics,
        fileName: result.fileName,
        mimeType: result.mimeType,
        fileDigest: result.fileDigest,
      };
    }),
  save: admin.input(trainingCourseInputSchema).mutation(({ ctx, input }) => {
    limitTrainingRequests(
      ctx.user.id,
      input.presentation ? "upload" : "write",
      input.presentation ? 4 : 30
    );
    return saveTrainingCourse(ctx.user, input);
  }),
  publish: admin
    .input(courseKey.extend({ published: z.boolean() }))
    .mutation(({ ctx, input }) => {
      limitTrainingRequests(ctx.user.id, "write", 30);
      return publishTrainingCourse(
        ctx.user,
        input.courseId,
        input.version,
        input.published
      );
    }),
  next: learner
    .input(
      courseKey.extend({
        topicId: z.string().min(1).max(80),
        stageToken: z.string().min(1).max(1000),
      })
    )
    .mutation(({ ctx, input }) => {
      limitTrainingRequests(ctx.user.id, "next", 150);
      return advanceTrainingTopic(ctx.user, input);
    }),
  complete: learner
    .input(
      courseKey.extend({
        language: z.enum(["pt", "en"]),
        acknowledgement: z.enum([
          TRAINING_ACKNOWLEDGEMENTS.pt,
          TRAINING_ACKNOWLEDGEMENTS.en,
        ]),
      })
    )
    .mutation(({ ctx, input }) => {
      limitTrainingRequests(ctx.user.id, "write", 30);
      return completeTrainingCourse(ctx.user, input);
    }),
  myCompletions: learner.input(page).query(({ ctx, input }) => {
    limitTrainingRequests(ctx.user.id, "read", 180);
    return listTrainingCompletions(
      ctx.user,
      false,
      input.afterId,
      input.courseId
    );
  }),
  report: admin.input(page).query(({ ctx, input }) => {
    limitTrainingRequests(ctx.user.id, "read", 180);
    return listTrainingCompletions(
      ctx.user,
      true,
      input.afterId,
      input.courseId
    );
  }),
  exportCsv: admin.input(page).mutation(async ({ ctx, input }) => {
    limitTrainingRequests(ctx.user.id, "export", 60);
    const result = await listTrainingCompletions(
      ctx.user,
      true,
      input.afterId,
      input.courseId
    );
    return {
      csv: trainingCompletionsCsv(result.items),
      nextCursor: result.nextCursor,
      count: result.items.length,
    };
  }),
});
export type StandardsTrainingRouter = typeof standardsTrainingRouter;
