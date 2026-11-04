import { readinessForStandard } from "./standards-progress";
import { standardStepRows, type StandardStepRow } from "./standards-steps";
import type {
  LocalText,
  StandardDefinition,
  StandardPlan,
  StandardWorkspace,
} from "./standards-types";

export const FIRST_STANDARD_START = Date.UTC(2000, 0, 1);
export const LAST_STANDARD_START = Date.UTC(2100, 11, 31);

/** Date-only business values are UTC midnight. Do not use local-time date parsing. */
export function roadmapDateTimestamp(value: string): number | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const [year, month, day] = value.split("-").map(Number);
  const timestamp = Date.UTC(year, month - 1, day);
  const date = new Date(timestamp);
  return year >= 2000 &&
    year <= 2100 &&
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day
    ? timestamp
    : null;
}
export function roadmapDateInput(value: number | null | undefined): string {
  return value == null ||
    !Number.isFinite(value) ||
    !Number.isFinite(new Date(value).getTime())
    ? ""
    : new Date(value).toISOString().slice(0, 10);
}
export function validStandardStart(value: number): boolean {
  return (
    Number.isSafeInteger(value) &&
    value >= FIRST_STANDARD_START &&
    value <= LAST_STANDARD_START &&
    value % 86_400_000 === 0
  );
}

export type StandardRoadmapTarget = {
  /** An annual goal is a range, never a fabricated exact audit appointment. */
  precision: "date" | "year";
  from: number;
  to: number;
  year?: number;
};
export function standardRoadmapTarget(
  plan?: StandardPlan
): StandardRoadmapTarget | null {
  if (!plan || plan.scopeKey !== "corporate") return null;
  if (
    plan.mode === "date" &&
    plan.targetAt != null &&
    validStandardStart(plan.targetAt)
  )
    return { precision: "date", from: plan.targetAt, to: plan.targetAt };
  if (
    plan.mode === "year" &&
    plan.targetYear != null &&
    Number.isInteger(plan.targetYear) &&
    plan.targetYear >= 2000 &&
    plan.targetYear <= 2100
  )
    return {
      precision: "year",
      from: Date.UTC(plan.targetYear, 0, 1),
      to: Date.UTC(plan.targetYear, 11, 31),
      year: plan.targetYear,
    };
  return null;
}

export type StandardRoadmapItem = {
  standard: StandardDefinition;
  plan?: StandardPlan;
  selected: boolean;
  mandatory: boolean;
  startAt: number | null;
  startSource: "editable" | "actual" | null;
  target: StandardRoadmapTarget | null;
  readiness: ReturnType<typeof readinessForStandard>;
  pending: StandardStepRow[];
  dated: StandardStepRow[];
  undated: StandardStepRow[];
  /** Latest RECORDED pending deadline, not completion or predicted closure. */
  lastClosureDueAt: number | null;
  afterTarget: number;
  beforeStart: number;
};
const realDeadline = (row: StandardStepRow): boolean =>
  row.assessment?.dueAt != null &&
  Number.isSafeInteger(row.assessment.dueAt) &&
  row.assessment.dueAt >= 0 &&
  Number.isFinite(new Date(row.assessment.dueAt).getTime());

/** Corporate-only, read-only derivation. A saved goal never verifies a checkpoint. */
export function standardsRoadmapItems(
  workspace: StandardWorkspace,
  now = Date.now()
): StandardRoadmapItem[] {
  const readable = workspace.canRead !== false;
  const assessments = readable ? workspace.assessments : [];
  const evidence = readable ? workspace.evidence : [];
  return workspace.catalog.map(standard => {
    const plan = readable
      ? workspace.plans?.find(
          item =>
            item.scopeKey === "corporate" && item.standardId === standard.id
        )
      : undefined;
    const selected = plan?.selected === true;
    const pending = standardStepRows(
      standard,
      assessments,
      evidence,
      now
    ).filter(row => !row.verified && !row.excluded);
    const dated = pending
      .filter(realDeadline)
      .sort((a, b) => a.assessment!.dueAt! - b.assessment!.dueAt!);
    const undated = pending.filter(row => !realDeadline(row));
    const editableStart =
      plan?.plannedStartAt != null && validStandardStart(plan.plannedStartAt)
        ? plan.plannedStartAt
        : null;
    const actualStart =
      plan?.mode === "now" &&
      plan.startedAt != null &&
      Number.isSafeInteger(plan.startedAt) &&
      plan.startedAt >= 0 &&
      plan.startedAt <= now
        ? plan.startedAt
        : null;
    const startAt = editableStart ?? actualStart;
    const target = standardRoadmapTarget(plan);
    // Due dates use the assessment's own timestamp convention (often local end-of-day).
    // Compare calendar days to a date-only target so the same target day is not a conflict.
    const targetEnd = target ? target.to + 86_400_000 - 1 : null;
    return {
      standard,
      plan,
      selected,
      mandatory: selected && plan?.mandatory === true,
      startAt,
      startSource:
        editableStart != null
          ? "editable"
          : actualStart != null
            ? "actual"
            : null,
      target,
      readiness: readinessForStandard(
        standard,
        assessments,
        evidence,
        null,
        now
      ),
      pending,
      dated,
      undated,
      lastClosureDueAt: dated.length
        ? dated[dated.length - 1].assessment!.dueAt!
        : null,
      afterTarget:
        targetEnd == null
          ? 0
          : dated.filter(row => row.assessment!.dueAt! > targetEnd).length,
      beforeStart:
        startAt == null
          ? 0
          : dated.filter(row => row.assessment!.dueAt! < startAt).length,
    };
  });
}

export function standardRoadmapRange(
  items: StandardRoadmapItem[]
): { from: number; to: number } | null {
  const dates = items
    .flatMap(item => [
      item.startAt,
      ...(item.target ? [item.target.from, item.target.to] : []),
      ...item.dated.map(row => row.assessment!.dueAt!),
    ])
    .filter((date): date is number => date != null);
  if (!dates.length) return null;
  const from = Math.min(...dates),
    to = Math.max(...dates);
  return { from, to };
}
export function standardRoadmapPosition(
  date: number,
  range: { from: number; to: number }
): number {
  return range.to === range.from
    ? 50
    : Math.max(
        0,
        Math.min(100, ((date - range.from) / (range.to - range.from)) * 100)
      );
}

const roadmapPair = (pt: string, en: string): LocalText => ({ pt, en });
/** Local feature vocabulary; intentionally isolated from the global translation bridge. */
export const standardsRoadmapUIText = {
  title: roadmapPair("Calendário dos objetivos ISO", "ISO objectives roadmap"),
  hint: roadmapPair(
    "Escolha as normas a iniciar. A timeline usa apenas inícios, metas e prazos de requisitos registados; não prevê etapas nem datas de auditorias externas.",
    "Choose which standards to start. The timeline uses only recorded starts, goals and checkpoint deadlines; it does not predict stages or external audit dates."
  ),
  chosenCount: roadmapPair(
    "{chosen} de {total} objetivos escolhidos",
    "{chosen} of {total} objectives chosen"
  ),
  mandatoryCount: roadmapPair(
    "{count} obrigatórios internamente",
    "{count} internally mandatory"
  ),
  catalogue: roadmapPair(
    "Escolher / editar objetivos",
    "Choose / edit objectives"
  ),
  choose: roadmapPair("Escolher / editar objetivo", "Choose / edit objective"),
  selected: roadmapPair("Objetivo escolhido", "Chosen objective"),
  unselected: roadmapPair("Não escolhido", "Not chosen"),
  mandatory: roadmapPair("Obrigatória internamente", "Internally mandatory"),
  optional: roadmapPair("Voluntária no programa", "Voluntary in the programme"),
  selectLabel: roadmapPair(
    "Incluir nos objetivos a iniciar",
    "Include in objectives to start"
  ),
  selectionHint: roadmapPair(
    "A escolha inclui esta norma no programa corporativo. As 15 normas continuam disponíveis no catálogo.",
    "Selection includes this standard in the corporate programme. All 15 standards remain available in the catalogue."
  ),
  mandatoryLabel: roadmapPair(
    "Marcar como obrigatória internamente",
    "Mark as internally mandatory"
  ),
  mandatoryHint: roadmapPair(
    "Compromisso interno da organização — não significa que uma ISO voluntária seja uma obrigação legal nem que esteja certificada.",
    "An internal organisational commitment — it does not make a voluntary ISO standard a legal obligation or mean it is certified."
  ),
  startLabel: roadmapPair(
    "Data de início planeada / registada",
    "Planned / recorded start date"
  ),
  startHint: roadmapPair(
    "Editável, incluindo datas passadas para registar o início. De 2000 a 2100, sem ultrapassar a meta definida; guardar não altera avaliações.",
    "Editable, including past dates to record the start. From 2000 to 2100, no later than the goal; saving does not change assessments."
  ),
  invalidStart: roadmapPair(
    "Indique uma data de início válida entre 2000 e 2100.",
    "Enter a valid start date between 2000 and 2100."
  ),
  startAfterTarget: roadmapPair(
    "O início não pode ser posterior à data-alvo ou a 31 de dezembro do ano da meta.",
    "Start cannot be later than the target date or 31 December of the target year."
  ),
  start: roadmapPair("Início", "Start"),
  actualStart: roadmapPair("Início efetivo registado", "Recorded actual start"),
  noDate: roadmapPair("Sem data definida", "No date set"),
  closure: roadmapPair(
    "Último prazo de fecho registado",
    "Latest recorded closure deadline"
  ),
  closureHint: roadmapPair(
    "Prazos dos requisitos ainda pendentes; não são datas de conclusão.",
    "Deadlines for still-pending checkpoints; these are not completion dates."
  ),
  auditTarget: roadmapPair(
    "Meta de preparação para auditoria / certificação",
    "Audit / certification preparation goal"
  ),
  verificationTarget: roadmapPair(
    "Meta de preparação para verificação",
    "Verification preparation goal"
  ),
  guidanceTarget: roadmapPair(
    "Meta de implementação da orientação",
    "Guidance implementation goal"
  ),
  technicalTarget: roadmapPair(
    "Meta de implementação técnica",
    "Technical implementation goal"
  ),
  targetHint: roadmapPair(
    "Meta interna, não uma auditoria marcada ou certificação obtida.",
    "Internal goal, not a booked audit or awarded certification."
  ),
  yearOnly: roadmapPair(
    "{year} — ano apenas, sem dia marcado",
    "{year} — year only, no appointed day"
  ),
  readiness: roadmapPair("Preparação interna", "Internal readiness"),
  verifiedCount: roadmapPair(
    "{verified} / {applicable} requisitos aplicáveis verificados",
    "{verified} / {applicable} applicable checkpoints verified"
  ),
  pendingCount: roadmapPair(
    "{count} pendências",
    "{count} pending checkpoints"
  ),
  undatedCount: roadmapPair(
    "{count} pendências sem prazo",
    "{count} pending checkpoints without a deadline"
  ),
  missingCount: roadmapPair(
    "{count} sem evidência válida",
    "{count} without valid evidence"
  ),
  overdueCount: roadmapPair(
    "{count} prazos ultrapassados",
    "{count} overdue deadlines"
  ),
  boundary: roadmapPair(
    "A preparação é calculada conservadoramente a partir dos requisitos e evidências válidas. Mesmo 100% de preparação interna não equivale a certificação externa. Orientações e normas de verificação não são tratadas como normas certificáveis.",
    "Readiness is calculated conservatively from checkpoints and valid evidence. Even 100% internal readiness does not equal external certification. Guidance and verification standards are not treated as certifiable standards."
  ),
  empty: roadmapPair(
    "Ainda não há objetivos escolhidos. Escolha uma norma e guarde a seleção no seu plano.",
    "No objectives chosen yet. Choose a standard and save its selection in its plan."
  ),
  emptyStandard: roadmapPair(
    "Esta norma ainda não foi escolhida. Edite o seu plano para a incluir nos objetivos corporativos.",
    "This standard has not been chosen yet. Edit its plan to include it in corporate objectives."
  ),
  denied: roadmapPair(
    "O planeamento ISO corporativo requer permissão de leitura.",
    "Corporate ISO planning requires read permission."
  ),
  timeline: roadmapPair(
    "Timeline com datas registadas",
    "Timeline of recorded dates"
  ),
  period: roadmapPair("Período representado", "Displayed period"),
  datedQueue: roadmapPair(
    "Pendências com prazo",
    "Pending checkpoints with deadlines"
  ),
  undatedQueue: roadmapPair("Fila sem data", "Undated queue"),
  emptyQueue: roadmapPair(
    "Nenhuma pendência nesta fila.",
    "No pending checkpoints in this queue."
  ),
  open: roadmapPair("Abrir requisito", "Open checkpoint"),
  owner: roadmapPair("Responsável", "Owner"),
  noOwner: roadmapPair("Sem responsável registado", "No recorded owner"),
  gap: roadmapPair("Pendência registada", "Recorded gap"),
  noGap: roadmapPair(
    "Rever evidência e definir a ação de fecho deste requisito.",
    "Review evidence and define this checkpoint's closure action."
  ),
  deadline: roadmapPair("Prazo de fecho", "Closure deadline"),
  afterTarget: roadmapPair(
    "{count} prazos posteriores à meta — rever calendário",
    "{count} deadlines after the goal — review the schedule"
  ),
  beforeStart: roadmapPair(
    "{count} prazos anteriores ao início — rever calendário",
    "{count} deadlines before start — review the schedule"
  ),
  noApplicable: roadmapPair(
    "Sem requisitos aplicáveis — rever âmbito e exclusões.",
    "No applicable checkpoints — review scope and exclusions."
  ),
  overdue: roadmapPair("Prazo ultrapassado", "Overdue"),
  renewal: roadmapPair("Verificação a renovar", "Verification needs renewal"),
  needsReview: roadmapPair("Revisão pendente", "Review pending"),
  guidance: roadmapPair(
    "Orientação · não certificável",
    "Guidance · not certifiable"
  ),
  verification: roadmapPair(
    "Verificação · não é certificação do sistema",
    "Verification · not system certification"
  ),
  technical: roadmapPair("Norma técnica", "Technical standard"),
  certifiable: roadmapPair(
    "Norma certificável · certificação não registada aqui",
    "Certifiable standard · certification not recorded here"
  ),
} as const;

export function standardsRoadmapText(language: "pt" | "en") {
  return (
    key: keyof typeof standardsRoadmapUIText,
    values?: Record<string, string | number>
  ): string => {
    let value: string =
      standardsRoadmapUIText[key][language === "en" ? "en" : "pt"];
    for (const [name, replacement] of Object.entries(values || {}))
      value = value.replaceAll(`{${name}}`, String(replacement));
    return value;
  };
}
export function standardRoadmapTargetText(
  standard: StandardDefinition,
  language: "pt" | "en"
): string {
  const text = standardsRoadmapText(language);
  return text(
    standard.kind === "certifiable"
      ? "auditTarget"
      : standard.kind === "verification"
        ? "verificationTarget"
        : standard.kind === "guidance"
          ? "guidanceTarget"
          : "technicalTarget"
  );
}
