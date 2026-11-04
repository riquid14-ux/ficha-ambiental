import type {
  LeedDeliveryStage,
  LeedDeliveryText,
} from "@shared/leed-delivery-checklists";
export const DELIVERY_PHASE_NAMES: Record<LeedDeliveryStage, LeedDeliveryText> =
  {
    design: { pt: "Design · entrega de projeto", en: "Design handover" },
    construction: { pt: "Final de construção", en: "End of construction" },
    commissioning: { pt: "Commissioning", en: "Commissioning" },
  };
export const DELIVERY_STATUS_TEXT: Record<string, LeedDeliveryText> = {
  not_started: { pt: "Não iniciado", en: "Not started" },
  in_progress: { pt: "Em curso", en: "In progress" },
  blocked: { pt: "Bloqueado", en: "Blocked" },
  done: { pt: "Concluído documentalmente", en: "Documentarily completed" },
  not_applicable: {
    pt: "Não aplicável — justificar",
    en: "Not applicable — justify",
  },
};
