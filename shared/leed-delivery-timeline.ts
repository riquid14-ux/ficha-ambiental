import {
  findLeedDeliveryTasks,
  getLeedDeliveryChecklistTemplates,
  leedDeliveryCompletionGate,
  leedDeliveryDocumentedDone,
  type LeedDeliveryChecklistTemplate,
  type LeedDeliveryStage,
  type LeedDeliveryTaskRecord,
} from "./leed-delivery-checklists";

export const LEED_DELIVERY_PHASES: LeedDeliveryStage[] = [
  "design",
  "construction",
  "commissioning",
];
export type LeedDeliveryTimelineTask = LeedDeliveryTaskRecord & {
  lifecycleStage?: string | null;
  dueAt?: number | string | Date | null;
  responsibleName?: string | null;
  creditId?: number | null;
};
export type LeedDeliveryTimelineRow = {
  entry: LeedDeliveryChecklistTemplate;
  task: LeedDeliveryTimelineTask | undefined;
  duplicate: boolean;
};
export type LeedDeliveryTimelineItem = {
  task: LeedDeliveryTimelineTask;
  stage: LeedDeliveryStage;
  templateId: string | null;
  dueAt: number | null;
  year: number | null;
  documentedDone: boolean;
  pending: boolean;
  overdue: boolean;
};
export type LeedDeliveryTimelinePhase = {
  stage: LeedDeliveryStage;
  total: number;
  created: number;
  missing: number;
  documented: number;
  notApplicable: number;
  pending: number;
  overdue: number;
  completion: number;
};

/** Never infer a schedule from template order, creation time or current year. */
export function leedDeliveryDueTimestamp(value: unknown): number | null {
  if (value === null || value === undefined || value === "") return null;
  const timestamp =
    value instanceof Date
      ? value.getTime()
      : typeof value === "number"
        ? value
        : typeof value === "string" && value.trim()
          ? /^\d+$/.test(value.trim())
            ? Number(value)
            : Date.parse(value)
          : NaN;
  return Number.isFinite(timestamp) &&
    timestamp > 0 &&
    Number.isFinite(new Date(timestamp).getTime())
    ? timestamp
    : null;
}

export function leedDeliveryLocalDateInput(value: unknown): string {
  const timestamp = leedDeliveryDueTimestamp(value);
  if (timestamp === null) return "";
  const date = new Date(timestamp);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

/** Checkbox intent is always based on the persisted record, never an unsaved draft. */
export function leedDeliveryCheckboxAction(
  row: LeedDeliveryTimelineRow
): "disabled" | "create" | "complete" | "editor" | "reopen" {
  if (row.duplicate) return "disabled";
  if (!row.task?.id) return "create";
  if (leedDeliveryDocumentedDone(row.task)) return "reopen";
  return leedDeliveryCompletionGate(row.task).valid ? "complete" : "editor";
}

export function buildLeedDeliveryTimeline(
  tasks: LeedDeliveryTimelineTask[],
  certificationId: number,
  now = Date.now(),
  templates = getLeedDeliveryChecklistTemplates()
) {
  const rows: LeedDeliveryTimelineRow[] = templates.map(entry => {
    const matches = findLeedDeliveryTasks(
      tasks.filter(task => Boolean(task.id)),
      entry,
      certificationId
    );
    return {
      entry,
      task: matches[0] as LeedDeliveryTimelineTask | undefined,
      duplicate: matches.length > 1,
    };
  });
  const identities = new Map<number, LeedDeliveryTimelineRow>();
  for (const row of rows) {
    for (const task of findLeedDeliveryTasks(
      tasks,
      row.entry,
      certificationId
    )) {
      if (task.id) identities.set(task.id, row);
    }
  }
  const seen = new Set<number>();
  const items: LeedDeliveryTimelineItem[] = [];
  for (const task of tasks) {
    if (
      !task.id ||
      seen.has(task.id) ||
      (task.certificationId !== undefined &&
        task.certificationId !== certificationId)
    )
      continue;
    seen.add(task.id);
    const row = identities.get(task.id);
    const stage = row?.entry.stage ?? task.lifecycleStage;
    if (!LEED_DELIVERY_PHASES.includes(stage as LeedDeliveryStage)) continue;
    const dueAt = leedDeliveryDueTimestamp(task.dueAt);
    const documentedDone = !row?.duplicate && leedDeliveryDocumentedDone(task);
    // Legacy done without evidence remains pending; N/A stays separate from completion.
    const pending = !documentedDone && task.status !== "not_applicable";
    items.push({
      task,
      stage: stage as LeedDeliveryStage,
      templateId: row?.entry.id ?? null,
      dueAt,
      year: dueAt === null ? null : new Date(dueAt).getFullYear(),
      documentedDone,
      pending,
      overdue: pending && dueAt !== null && dueAt < now,
    });
  }
  const dated = items
    .filter(item => item.dueAt !== null)
    .sort((a, b) => a.dueAt! - b.dueAt! || a.task.id! - b.task.id!);
  const undated = items.filter(item => item.dueAt === null);
  const phases: LeedDeliveryTimelinePhase[] = LEED_DELIVERY_PHASES.map(
    stage => {
      const stageRows = rows.filter(row => row.entry.stage === stage);
      const created = stageRows.filter(row => row.task).length;
      const documented = stageRows.filter(
        row =>
          !row.duplicate && row.task && leedDeliveryDocumentedDone(row.task)
      ).length;
      const notApplicable = stageRows.filter(
        row => !row.duplicate && row.task?.status === "not_applicable"
      ).length;
      return {
        stage,
        total: stageRows.length,
        created,
        missing: stageRows.length - created,
        documented,
        notApplicable,
        pending: created - documented - notApplicable,
        overdue: items.filter(item => item.stage === stage && item.overdue)
          .length,
        completion: stageRows.length
          ? Math.round((documented / stageRows.length) * 100)
          : 0,
      };
    }
  );
  return {
    rows,
    phases,
    dated,
    undated,
    years: Array.from(new Set(dated.map(item => item.year!))).sort(
      (a, b) => a - b
    ),
    total: items.length,
    pending: items.filter(item => item.pending).length,
    overdue: items.filter(item => item.overdue).length,
    missing: rows.filter(row => !row.task).length,
  };
}

export type LeedDeliveryTimeline = ReturnType<typeof buildLeedDeliveryTimeline>;
