import type { GammaLabel, GammaRecord, GammaScalar } from "./gamma-workbook";
import { gammaReferencePair } from "./gamma-reference";

/** Presentation metadata only. Canonical stored values never change when the language changes. */
const options: Record<string, string> = {
  Yes: "Sim",
  No: "Não",
  "To be confirmed": "Por confirmar",
  "Not started": "Por iniciar",
  "In progress": "Em curso",
  Completed: "Concluído",
  Blocked: "Bloqueado",
  Late: "Em atraso",
  "Completed late": "Concluído com atraso",
  Open: "Em aberto",
  "Under review": "Em análise",
  Decided: "Decidido",
  Missing: "Em falta",
  "In preparation": "Em preparação",
  "Under revision": "Em revisão",
  Ready: "Pronto",
  High: "Alta",
  Medium: "Média",
  Low: "Baixa",
  Proposed: "Proposto",
  Approved: "Aprovado",
  "Awaiting approval": "A aguardar aprovação",
  Calculated: "Calculado",
  Implemented: "Implementado",
  Rejected: "Rejeitado",
  "To invite": "Por convidar",
  Invited: "Convidado",
  Confirmed: "Confirmado",
  Declined: "Recusado",
  "To contact": "Por contactar",
  Contacted: "Contactado",
  Mitigated: "Mitigado",
  Closed: "Encerrado",
  "On track": "Dentro do plano",
  "At risk": "Em risco",
  "Off track": "Fora do plano",
  Recover: "Recuperar",
  "ON TRACK": "DENTRO DO PLANO",
  "AT RISK": "EM RISCO",
  RECOVER: "RECUPERAR",
  Pending: "Pendente",
  "To be assessed": "Por avaliar",
  "por calcular": "Por calcular",
  "Full recusal": "Impedimento total",
  "Abstention from vote": "Abstenção na votação",
  "No impact — recorded": "Sem impacto — registado",
  "To contract": "Por contratar",
  "Contract signed": "Contrato assinado",
  "In delivery": "Em execução",
  Suspended: "Suspenso",
  ELIGIBLE: "ELEGÍVEL",
  "PENDING CONFIRMATION": "POR CONFIRMAR",
  "NOT ELIGIBLE — REVIEW": "NÃO ELEGÍVEL — REVER",
  "PRIORITY FOR SUPPORT": "PRIORIDADE DE APOIO",
  "CONDITIONAL SUPPORT": "APOIO CONDICIONAL",
  REWORK: "REFORMULAR",
  "NOT A PRIORITY": "SEM PRIORIDADE",
  "NO DECISION — ELIGIBILITY": "SEM DECISÃO — ELEGIBILIDADE",
  "NO DECISION — CONFLICTS": "SEM DECISÃO — CONFLITOS",
  "NO DECISION — MISSING RATIONALE": "SEM DECISÃO — FALTA DE FUNDAMENTAÇÃO",
  "REVIEW FINANCIAL RULES": "REVER REGRAS FINANCEIRAS",
  "Fill in budget and request": "Preencha o orçamento e o pedido",
  "REVIEW INVALID AMOUNTS": "REVER MONTANTES INVÁLIDOS",
  "Above the fund limit": "Acima do limite do fundo",
  "Below the minimum": "Abaixo do mínimo",
  "Above the maximum %": "Acima da percentagem máxima",
  "Duration above the maximum": "Duração acima do máximo",
  "REVIEW INVALID DATES": "REVER DATAS INVÁLIDAS",
  "Fits — advisory only": "Cabe no fundo — apenas indicativo",
  "Does not fit — advisory only": "Não cabe no fundo — apenas indicativo",
  "Fund exhausted": "Fundo esgotado",
  Overdue: "Prazo ultrapassado",
  "Should have started": "Já deveria ter iniciado",
  Fund: "Financiar",
  "Fund with conditions": "Financiar com condições",
  "Reserve list": "Lista de reserva",
  "Do not fund": "Não financiar",
  Education: "Educação",
  "Mental health and wellbeing": "Saúde mental e bem-estar",
  "Social inclusion and integration": "Inclusão e integração social",
  "Sustainability and animal welfare": "Sustentabilidade e bem-estar animal",
  "Environment and climate": "Ambiente e clima",
  "Sines and Santiago do Cacém": "Sines e Santiago do Cacém",
  Association: "Associação",
  "Charity (IPSS)": "IPSS",
  "School / school cluster": "Escola / agrupamento de escolas",
  Cooperative: "Cooperativa",
  "Public body": "Entidade pública",
  "Informal group (with host organisation)":
    "Grupo informal (com organização de acolhimento)",
  "Social enterprise": "Empresa social",
  Other: "Outro",
  "Pre-application": "Pré-candidatura",
  Design: "Conceção",
  Implementation: "Execução",
  Monitoring: "Monitorização",
  Continuity: "Continuidade",
  Monthly: "Mensal",
  Quarterly: "Trimestral",
  "Half-yearly": "Semestral",
  Application: "Candidatura",
  Interview: "Entrevista",
  "Follow-up": "Acompanhamento",
  Decision: "Decisão",
  Contracting: "Contratação",
  Everyone: "Todos os pilares",
  Pillars: "Pilares",
  Municipalities: "Municípios",
  YesNo: "Sim / Não",
  TaskStatus: "Estado da tarefa",
  DecisionStatus: "Estado da decisão",
  DocStatus: "Estado do documento",
  Priority: "Prioridade",
  OrganisationType: "Tipo de organização",
  SupportPhase: "Fase de apoio",
  Eligibility: "Elegibilidade",
  Scale: "Escala",
  InvitationStatus: "Estado do convite",
  ProjectStatus: "Estado do projeto",
};
export function gammaCatalogueLabel(
  value: string,
  language: "pt" | "en"
): string {
  if (language === "en")
    return value === "por calcular" ? "Pending calculation" : value;
  const score = /^(Activate support|No priority) — score (\d+(?:\.\d+)?)$/.exec(
    value
  );
  if (score)
    return `${score[1] === "Activate support" ? "Ativar apoio" : "Sem prioridade"} — pontuação ${Number(score[2]).toLocaleString("pt-PT")}`;
  return options[value] ?? value;
}
export const GAMMA_CATALOGUE_OPTIONS = options;

export const GAMMA_APPLICATION_PT_LABELS: Record<string, string> = {
  field_53: "Educação",
  field_54: "Saúde mental e bem-estar",
  field_55: "Inclusão e integração social",
  field_56: "Sustentabilidade e bem-estar animal",
  field_60: "A informação prestada é verdadeira e pode ser verificada.",
  field_61:
    "A organização declara quaisquer potenciais conflitos de interesses.",
  field_62: "A proteção de dados e os consentimentos foram considerados.",
  field_63:
    "Existem políticas e procedimentos adequados para crianças, pessoas vulneráveis e/ou animais, quando aplicável.",
  field_64:
    "Anexos recomendados: orçamento detalhado, cronograma, cartas de parceria, estatutos/identificação, evidências do diagnóstico e indicadores.",
  field_65:
    "A organização compromete-se a assinar o contrato em 30 dias e a comprovar o cofinanciamento antes da 1.ª tranche.",
  field_66:
    "A organização aceita comunicar indicadores e apresentar relatórios intermédios, finais e de impacto.",
  field_67:
    "Nenhum dirigente ou colaborador da organização integra o Comité GAMMA 2.0 (ou a relação é declarada).",
};
export const GAMMA_APPLICATION_PT_GUIDANCE: Record<string, string> = {
  field_8: "Atribuído pelo secretariado (por exemplo, G2-001).",
  field_10: "Denominação legal.",
  field_12: "Selecione uma opção da lista.",
  field_16: "Lista: Sines e/ou Santiago do Cacém.",
  field_18: "Selecione uma opção da lista.",
  field_19: "Opcional.",
  field_20: "Máximo: 12 meses (proposta WIP; confirme as regras do programa).",
  field_24: "Qualquer montante até 100 000 € (fundo total proposto).",
  field_25: "Calculado.",
  field_26: "Limite, percentagem máxima e duração (folha Programa).",
  field_27: "Indique se o mesmo custo recebe outro apoio.",
  field_31:
    "Explique em até 150 palavras o problema, a solução, os beneficiários e a mudança esperada.",
  field_32:
    "Que problema ou oportunidade concreta pretende abordar? Onde ocorre e para quem?",
  field_33:
    "Que dados, observações, pedidos da comunidade ou fontes sustentam o diagnóstico? Indique o ano e a origem.",
  field_34:
    "Quem beneficia direta e indiretamente? Indique o número estimado, as idades, a localização e os critérios de acesso.",
  field_35:
    "Como chegará às pessoas com maiores barreiras — crianças, jovens, pessoas idosas, migrantes, pessoas com deficiência, famílias vulneráveis ou cuidadores?",
  field_36: "Apresente um objetivo geral e objetivos específicos mensuráveis.",
  field_37:
    "O que deverá mudar nos conhecimentos, comportamentos, bem-estar, acesso, participação ou condições de vida?",
  field_38:
    "Descreva as atividades, a frequência, a metodologia e a sequência de execução.",
  field_39:
    "Como foram ou serão consultados os beneficiários? Participarão na conceção, execução ou avaliação?",
  field_40:
    "Que parceiros estão envolvidos? Como evita duplicar respostas existentes e cria valor acrescentado?",
  field_41:
    "Como assegurará a acessibilidade física, comunicacional, económica, cultural e linguística?",
  field_42:
    "Quem executa o projeto, com que competências, responsabilidades e disponibilidade?",
  field_43: "Indique fases, datas, responsáveis e principais entregáveis.",
  field_44:
    "Justifique as principais rubricas do orçamento e explique por que motivo o custo é proporcional ao alcance e ao impacto.",
  field_45:
    "Identifique riscos operacionais, financeiros, reputacionais e de segurança. Explique a mitigação, a proteção de dados e as salvaguardas.",
  field_46:
    "O que permanece após o apoio? Existem recursos, parceiros, receitas, voluntariado ou integração nos serviços regulares?",
  field_47:
    "Defina pelo menos três indicadores, com linha de base, meta, fonte, frequência e responsável.",
  field_48:
    "Que novas perspetivas, métodos ou soluções introduz e que valor acrescentam face à prática existente?",
  field_49:
    "Que mentoria, capacitação, ligações institucionais, comunicação, voluntariado ou apoio técnico aumentariam a probabilidade de sucesso?",
  field_50:
    "Como dará visibilidade ao apoio GAMMA (materiais, eventos, redes sociais)? Aceita partilhar fotografias, vídeo e histórias de impacto?",
  field_53:
    "Que competências, resultados educativos ou oportunidades serão melhorados?\nComo medirá o acesso, a participação, a progressão ou o sucesso?\nQue impacto tem o projeto no desenvolvimento de competências ou na aprendizagem?\nQue mudanças provoca nos participantes (conhecimentos, atitudes, motivação)?",
  field_54:
    "A intervenção é preventiva, de promoção ou especializada? Que profissionais, referenciação, confidencialidade e protocolo de crise estarão disponíveis?\nQue impacto tem no bem-estar físico, mental ou emocional?\nComo contribui para hábitos ou condições mais saudáveis?\nQue prevenção ou melhoria promove?",
  field_55:
    "Que barreiras específicas — linguísticas, físicas, económicas, culturais ou relacionais — serão removidas e como participarão os grupos envolvidos?\nComo promove a participação e a igualdade?\nQue grupos beneficia ou envolve em particular?\nComo ajuda a reduzir barreiras sociais?",
  field_56:
    "Que problema animal será prevenido ou resolvido? Indique espécies, número estimado, protocolos veterinários, bem-estar, adoção/esterilização e impacto na saúde pública.\nQue impacto duradouro poderá ter?\nExiste potencial de continuidade ou desenvolvimento?\nO que permanece após o fim do projeto?",
};

/** Exact-match translations of reference catalogue cells; edited/free content is never translated. */
export interface GammaCatalogueCell extends GammaLabel {}
export function gammaReferenceLabels(
  row: GammaRecord,
  keys: string[]
): Record<string, GammaLabel> {
  return Object.fromEntries(
    keys.flatMap(key => {
      const value = row.values[key];
      if (typeof value !== "string") return [];
      const pair = gammaReferencePair(value);
      return pair ? [[key, pair]] : [];
    })
  );
}
export function gammaDisplayValue(
  row: GammaRecord,
  key: string,
  language: "pt" | "en",
  value: GammaScalar
): GammaScalar {
  const pair = row.displayLabels?.[key];
  return pair && (value === pair.en || value === pair.pt)
    ? pair[language]
    : value;
}
