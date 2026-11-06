import { TRPCError } from "@trpc/server";

const editableStatuses = new Set(["draft", "rejected"]);
const correctableStatuses = new Set(["submitted", "under_review", "approved"]);

export function assertWeeklyEvidenceEditable(
  role: string,
  status: string,
  reason?: string | null,
): void {
  if (!["admin", "dono_obra", "ee", "rap"].includes(role)) {
    throw new TRPCError({ code: "FORBIDDEN", message: "Este papel não pode alterar evidências da ficha semanal." });
  }
  if (editableStatuses.has(status)) return;
  if (correctableStatuses.has(status) && ["admin", "dono_obra"].includes(role) &&
      reason && reason.trim().length >= 10 && reason.trim().length <= 500) return;
  throw new TRPCError({
    code: "BAD_REQUEST",
    message: "As evidências desta ficha estão fechadas. Uma correção administrativa exige motivo; fichas eliminadas não podem ser alteradas.",
  });
}

/** Temporary fail-closed state until DBA migration + audited soft-removal are released. */
export function assertWeeklyEvidenceRemovalAvailable(): never {
  throw new TRPCError({
    code: "PRECONDITION_FAILED",
    message: "A retirada de evidências está suspensa até à ativação do histórico de retirada lógica pela equipa IT/DBA. O original é preservado.",
  });
}
