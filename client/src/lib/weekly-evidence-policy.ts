export function canEditWeeklyEvidence(role: string | undefined, status: string | undefined, reason: string): boolean {
  if (!role || !status || !["admin", "dono_obra", "ee", "rap"].includes(role)) return false;
  if (["draft", "rejected"].includes(status)) return true;
  return ["admin", "dono_obra"].includes(role) && ["submitted", "under_review", "approved"].includes(status) &&
    reason.trim().length >= 10 && reason.trim().length <= 500;
}

export const weeklyEvidenceCopy = {
  pt: {
    correction: "Correção auditada de evidências",
    reason: "Motivo da correção (10–500 caracteres)",
    closed: "As evidências estão fechadas. Só Admin/DO podem anexar uma correção com motivo; a decisão e a resposta existentes são preservadas.",
    retained: "Originais preservados. A retirada de anexos está suspensa até à ativação do histórico de retirada lógica pela equipa IT/DBA.",
    uploadError: "Não foi possível anexar o ficheiro.",
  },
  en: {
    correction: "Audited evidence correction",
    reason: "Correction reason (10–500 characters)",
    closed: "Evidence is locked. Only Admin/Owner can attach a justified correction; the existing decision and answer are preserved.",
    retained: "Originals retained. Attachment withdrawal is suspended until IT/DBA enables the soft-removal history.",
    uploadError: "The file could not be attached.",
  },
} as const;
