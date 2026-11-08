import type { LeedLifecycleStage } from "./leed-planning";

export type LifecycleTaskLike = {
  lifecycleStage?: string | null;
  status?: string | null;
};

export function lifecycleStageProgress(tasks: LifecycleTaskLike[], stage: LeedLifecycleStage) {
  const scoped = tasks.filter(task => task.lifecycleStage === stage);
  const done = scoped.filter(task => task.status === "done").length;
  return {
    total: scoped.length,
    done,
    percent: scoped.length ? Math.round((done / scoped.length) * 100) : 0,
  };
}

export function lifecycleOverallProgress(tasks: LifecycleTaskLike[]) {
  const done = tasks.filter(task => task.status === "done").length;
  return {
    total: tasks.length,
    done,
    percent: tasks.length ? Math.round((done / tasks.length) * 100) : 0,
  };
}
