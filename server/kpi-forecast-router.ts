import { z } from "zod";
import { protectedProcedure, router } from "./_core/trpc";
import {
  assertForecastActor,
  createForecastData,
  forecastEventSchema,
  forecastId,
  forecastSettingsSchema,
  type AssertForecastProject,
} from "./kpi-forecast-data";
export const forecastWorkspaceInput = z.strictObject({
  projectId: forecastId,
  metricId: forecastId.optional(),
  horizonWeeks: z.number().int().min(1).max(12).default(6),
  comparisonProjectIds: z.array(forecastId).max(6).default([]),
});
export function createKpiForecastRouter({
  assertProjectModuleAccess,
}: {
  assertProjectModuleAccess: AssertForecastProject;
}) {
  const data = createForecastData(assertProjectModuleAccess);
  const reader = protectedProcedure.use(({ ctx, next }) => {
    assertForecastActor(ctx.user);
    return next({ ctx });
  });
  const admin = reader.use(({ ctx, next }) => {
    assertForecastActor(ctx.user, true);
    return next({ ctx });
  });
  return router({
    workspace: reader
      .input(forecastWorkspaceInput)
      .query(({ ctx, input }) => data.workspace(ctx.user, input)),
    saveSettings: admin
      .input(
        z.strictObject({
          projectId: forecastId,
          settings: forecastSettingsSchema,
        })
      )
      .mutation(({ ctx, input }) =>
        data.saveSettings(ctx.user, input.projectId, input.settings)
      ),
    saveEvent: admin
      .input(forecastEventSchema)
      .mutation(({ ctx, input }) => data.saveEvent(ctx.user, input)),
    deleteEvent: admin
      .input(z.strictObject({ projectId: forecastId, id: forecastId }))
      .mutation(({ ctx, input }) =>
        data.deleteEvent(ctx.user, input.projectId, input.id)
      ),
  });
}
