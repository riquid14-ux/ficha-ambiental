const MONTHLY_RDCD_TEXT: Record<string, string> = {
  "A carregar relatórios mensais...": "Loading monthly reports...",
  "A compilar fiscalização mensal...": "Compiling monthly inspections...",
  "Anexo I · Ficha semestral compilada": "Annex I · Compiled six-month form",
  "CAPÍTULO 5 · FISCALIZAÇÃO MENSAL": "CHAPTER 5 · MONTHLY INSPECTION",
  "Comentário mensal": "Monthly comment",
  "Compilação dos relatórios mensais de fiscalização":
    "Compilation of monthly inspection reports",
  "Compilação mensal por medida": "Monthly compilation by measure",
  "Decisões da fiscalização mensal no período":
    "Monthly inspection decisions in the period",
  "Decisões e comentários são da fiscalização mensal; as evidências de GC não constituem decisão de conformidade. Revisão técnica humana obrigatória.":
    "Decisions and comments belong to the monthly inspection; GC evidence does not constitute a compliance decision. Human technical review is mandatory.",
  "Escolha um período válido entre 1 e 6 meses.":
    "Choose a valid period of 1 to 6 months.",
  "Estado da fiscalização": "Inspection status",
  "Evidência mensal": "Monthly evidence",
  "Ficha semestral — compilação da fiscalização mensal":
    "Six-month form — compilation of monthly inspections",
  "Mês / relatório": "Month / report",
  "Mês / relatório mensal": "Month / monthly report",
  "Mês de fim": "End month",
  "Mês de início": "Start month",
  Mês: "Month",
  Relatório: "Report",
  Estado: "Status",
  "Conclusão da fiscalização": "Inspection conclusion",
  Finalizado: "Finalized",
  "Finalizado em": "Finalized on",
  "Não foi possível carregar os relatórios mensais.":
    "Unable to load monthly reports.",
  "Não foi possível compilar os relatórios mensais selecionados.":
    "Unable to compile the selected monthly reports.",
  "O anexo permite no máximo 120 fotografias selecionadas.":
    "The annex allows a maximum of 120 selected photographs.",
  "O anexo permite no máximo 120 fotografias selecionadas. Reduza a seleção antes de emitir; os originais mantêm-se no histórico mensal.":
    "The annex allows up to 120 selected photographs. Reduce the selection before issuing; originals remain in monthly history.",
  "O conteúdo e as seleções do rascunho antigo foram preservados. Nenhuma semana foi convertida em origem mensal. Confirme explicitamente o novo período e os relatórios antes de emitir.":
    "The content and selections of the old draft have been preserved. No week has been converted into a monthly source. Explicitly confirm the new period and reports before issuing.",
  "Pode guardar este período como rascunho, mas a emissão semestral exige exatamente 6 meses.":
    "You can save this period as a draft, but six-month issue requires exactly 6 months.",
  "A emissão do RDCD semestral exige exatamente 6 meses. Pode guardar este período como rascunho.":
    "Issuing a six-month RDCD requires exactly 6 months. You can save this period as a draft.",
  "Rascunho — não pode ser compilado": "Draft — cannot be compiled",
  "Rascunho incompleto — meses em falta": "Incomplete draft — missing months",
  "Rascunho do fluxo anterior — rever origem antes de emitir":
    "Draft from the previous workflow — review sources before issuing",
  "Relatórios mensais de fiscalização": "Monthly inspection reports",
  "Relatórios mensais de fiscalização finalizados":
    "Finalized monthly inspection reports",
  "relatórios mensais finalizados": "finalized monthly reports",
  "Relatórios mensais finalizados": "Finalized monthly reports",
  "Relatórios mensais": "Monthly reports",
  "Rever e usar fiscalização mensal": "Review and use monthly inspection",
  "Selecionar todos os finalizados do período":
    "Select all finalized reports in the period",
  "Selecione um projeto e um período válido entre 1 e 6 meses antes de guardar o rascunho.":
    "Select a project and a valid period of 1 to 6 months before saving the draft.",
  "Sem medidas provenientes de relatórios mensais finalizados selecionados.":
    "No measures from selected finalized monthly reports.",
  "Sem relatório mensal — mês em falta": "No monthly report — missing month",
  "Sem resumo registado": "No summary recorded",
  "Sem conclusão registada": "No conclusion recorded",
  "Sem decisão registada": "No decision recorded",
  "Só relatórios mensais finalizados podem ser compilados. Os comentários e decisões pertencem à fiscalização; GC fornece apenas evidências através desses relatórios.":
    "Only finalized monthly reports can be compiled. Comments and decisions belong to the inspection; GC only provides evidence through those reports.",
  "Usar relatórios mensais": "Use monthly reports",
  "Medidas / meses compilados": "Measures / compiled months",
  "meses compilados": "compiled months",
  meses: "months",
  "Nota editorial opcional": "Optional editorial note",
  "Pode continuar a preparar e guardar o rascunho incompleto.":
    "You can continue preparing and saving the incomplete draft.",
  "A compilação mensal ainda está a carregar.":
    "The monthly compilation is still loading.",
  "Não foi possível validar a compilação mensal. Atualize as fontes antes de emitir.":
    "Unable to validate the monthly compilation. Refresh the sources before issuing.",
  "Reveja a seleção: todos os relatórios devem estar finalizados e pertencer ao projeto e período.":
    "Review the selection: all reports must be finalized and belong to the project and period.",
  "Não Conforme": "Non-compliant",
  Conforme: "Compliant",
  Implementada: "Implemented",
  "Não Aplicável": "Not applicable",
};
export function monthlyRdcdTranslator(
  language: "pt" | "en",
  fallback: (value: string) => string = value => value
) {
  return (value: string): string => {
    if (language !== "en") return fallback(value);
    if (MONTHLY_RDCD_TEXT[value]) return MONTHLY_RDCD_TEXT[value];
    if (value.startsWith("Faltam relatórios mensais finalizados selecionados:"))
      return value.replace(
        "Faltam relatórios mensais finalizados selecionados:",
        "Missing selected finalized monthly reports:"
      );
    return fallback(value);
  };
}
