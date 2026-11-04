export type LeedDeliveryStage = "design" | "construction" | "commissioning";
export type LeedDeliveryText = { pt: string; en: string };
export type LeedDeliveryChecklistTemplate = {
  id: string;
  stage: LeedDeliveryStage;
  title: LeedDeliveryText;
  evidence: LeedDeliveryText;
  responsible: LeedDeliveryText;
  creditKeywords: string[];
  /** Internal evidence gate, not a declaration of a mandatory LEED requirement. */
  required: boolean;
};

export const LEED_DELIVERY_STAGE_LABELS: Record<LeedDeliveryStage, LeedDeliveryText> = {
  design: { pt: "Entrega de projeto", en: "Design handover" },
  construction: { pt: "Fim de construção", en: "End of construction" },
  commissioning: { pt: "Commissioning e operação", en: "Commissioning and operations" },
};

function item(
  id: string,
  stage: LeedDeliveryStage,
  title: [string, string],
  evidence: [string, string],
  responsible: [string, string],
  creditKeywords: string[],
  required = true,
): LeedDeliveryChecklistTemplate {
  return { id, stage, title: { pt: title[0], en: title[1] }, evidence: { pt: evidence[0], en: evidence[1] }, responsible: { pt: responsible[0], en: responsible[1] }, creditKeywords, required };
}

/**
 * Practical documentary handover gates, not rating-system text. Applicability,
 * prerequisite status, thresholds and credit options must be reviewed against
 * the project's imported scorecard and official registered version. Seeding
 * does not assert credit links, compliance, installation or points.
 */
const DELIVERY_TEMPLATES: LeedDeliveryChecklistTemplate[] = [
  item("design-scope", "design", ["Confirmar versão, fronteira e matriz de responsabilidades", "Confirm version, boundary and responsibility matrix"], ["Decisão aprovada sobre sistema/versão, fronteira SIN02–07, fases e exclusões; scorecard revisto e responsáveis por requisito.", "Approved system/version decision, SIN02–07 boundary, phases and exclusions; reviewed scorecard and requirement owners."], ["LEED AP / Dono de Obra", "LEED AP / Owner"], ["integrative process", "processo integrativo", "project information"]),
  item("design-opr", "design", ["Aprovar requisitos do Dono de Obra (OPR)", "Approve Owner's Project Requirements (OPR)"], ["OPR datado e aprovado: objetivos, disponibilidade, condições ambientais, eficiência, água, medição e fronteira dos sistemas a comissionar.", "Dated, approved OPR: objectives, availability, environmental conditions, efficiency, water, metering and commissioning systems boundary."], ["Dono de Obra / CxA", "Owner / CxA"], ["commissioning", "comissionamento"]),
  item("design-bod", "design", ["Aprovar bases de projeto (BOD)", "Approve Basis of Design (BOD)"], ["BOD coordenado com OPR, critérios por disciplina, tecnologias efetivamente propostas, sequências de operação e decisões de projeto.", "BOD coordinated with OPR, discipline criteria, actually proposed technologies, operating sequences and design decisions."], ["Projetistas / CxA", "Designers / CxA"], ["commissioning", "comissionamento"]),
  item("design-cx-review", "design", ["Fechar revisão de projeto e plano de commissioning", "Close design review and commissioning plan"], ["Revisão Cx do OPR/BOD e documentos de projeto, comentários/respostas, independência e âmbito do CxA, plano e especificações de testes.", "Cx review of OPR/BOD and design documents, comments/responses, CxA independence and scope, plan and test specifications."], ["CxA / Projetistas", "CxA / Designers"], ["commissioning", "comissionamento"]),
  item("design-energy", "design", ["Rever modelo energético e pressupostos de data center", "Review energy model and data-centre assumptions"], ["Relatório, ficheiros e revisão do modelo; baseline oficial aplicável, cargas IT/não IT, horários, redundância, arrefecimento, perdas e alterações de projeto rastreadas.", "Report, files and model review; applicable official baseline, IT/non-IT loads, schedules, redundancy, cooling, losses and traced design changes."], ["Modelador energético / MEP / LEED AP", "Energy modeller / MEP / LEED AP"], ["energy performance", "desempenho energético", "minimum energy", "optimize energy"]),
  item("design-water", "design", ["Fechar cálculos de água e mapa de aparelhos", "Close water calculations and fixture schedule"], ["População, usos, baseline da versão e mapa de torneiras, WC, urinóis e duches; caudais/descargas dos modelos propostos, rega e torres se existentes.", "Population, end uses, version baseline and faucet, toilet, urinal and shower schedule; proposed-model flow/flush data, irrigation and towers if present."], ["MEP hidráulica / Sustentabilidade", "Plumbing MEP / Sustainability"], ["water use", "water reduction", "consumo de água", "redução de água", "cooling tower"]),
  item("design-rainwater", "design", ["Coordenar aproveitamento pluvial e balanço hídrico", "Coordinate rainwater reuse and water balance"], ["Balanço de captação, armazenamento útil, usos não potáveis, overflow, tratamento, medição e proteção contra ligações cruzadas; justificar N/A quando não previsto.", "Collection balance, usable storage, nonpotable uses, overflow, treatment, metering and cross-connection protection; justify N/A when not designed."], ["MEP hidráulica / Civil", "Plumbing MEP / Civil"], ["rainwater", "águas pluviais", "water use", "stormwater"], false),
  item("design-mobility", "design", ["Validar EVSE, EV-ready e instalações para ciclistas", "Validate EVSE, EV-ready and cyclist facilities"], ["Planta e cálculos de lugares elegíveis, potência e capacidade elétrica, gestão de carga; distinguir carregador instalado de infraestrutura pronta; bicicletas, acesso, duches e população.", "Plan and calculations for eligible spaces, power and electrical capacity, load management; distinguish installed chargers from ready infrastructure; bicycles, access, showers and population."], ["Projetistas elétrico / Arquitetura / LEED AP", "Electrical designer / Architecture / LEED AP"], ["electric vehicles", "green vehicles", "veículos elétricos", "bicycle", "bicicleta"]),
  item("design-envelope-site", "design", ["Rever envolvente, implantação e desenhos coordenados", "Review envelope, site and coordinated drawings"], ["Desenhos aprovados, áreas e características térmicas/solares, continuidade de estanquidade, drenagem, pavimentos, paisagismo e fotometria exterior; opções SS apenas se aplicáveis.", "Approved drawings, areas and thermal/solar properties, airtightness continuity, drainage, paving, landscaping and exterior photometry; SS options only where applicable."], ["Arquitetura / Civil / MEP", "Architecture / Civil / MEP"], ["heat island", "ilha de calor", "light pollution", "poluição luminosa", "rainwater", "habitat"]),
  item("design-procurement", "design", ["Emitir plano de materiais e cláusulas de aquisição", "Issue material plan and procurement clauses"], ["Mapa de famílias/produtos a confirmar, submittals exigidos, rastreabilidade, responsabilidades e controlo de substituições; separar MR elegível de equipamento MEP/IT sem elegibilidade automática.", "Schedule of families/products to confirm, required submittals, traceability, responsibilities and substitution control; separate eligible MR from MEP/IT equipment without automatic eligibility."], ["LEED AP / Procurement / Empreiteiro", "LEED AP / Procurement / Contractor"], ["environmental product", "material ingredients", "sourcing", "declarações ambientais", "materiais"]),
  item("design-emissions", "design", ["Coordenar especificação de materiais de baixa emissão", "Coordinate low-emitting material specifications"], ["Categorias e aplicações interiores: tintas flat/nonflat, primers, colas, selantes, pavimentos, painéis e mobiliário conforme opção; distinguir teor VOC de emissões e definir documentos aceites.", "Interior categories and applications: flat/nonflat paints, primers, adhesives, sealants, flooring, panels and furniture according to option; distinguish VOC content from emissions and define accepted documents."], ["Arquitetura / LEED AP / Procurement", "Architecture / LEED AP / Procurement"], ["low-emitting", "low emitting", "baixa emissão", "indoor air quality"]),
  item("design-mr-calculation", "design", ["Definir avaliação MR, EPD e quantidades sem dupla contagem", "Define MR assessment, EPDs and quantities without double counting"], ["Opção MR da versão registada, produtos elegíveis, fabricantes e documentos válidos; método de contagem/custos/quantidades, fronteira LCA se perseguida e exclusões documentadas.", "Registered-version MR option, eligible products, manufacturers and valid documents; count/cost/quantity method, LCA boundary if pursued and documented exclusions."], ["LEED AP / Especialista LCA / Medições", "LEED AP / LCA specialist / Quantity surveyor"], ["environmental product", "life-cycle", "life cycle", "ciclo de vida", "material ingredients", "sourcing"]),

  item("construction-submittals", "construction", ["Fechar submittals e substituições realmente instaladas", "Close actually installed submittals and substitutions"], ["Lista aprovada de produto, fabricante/modelo, localização, datas e alterações; correspondência entre projeto, guias de entrega e instalação, sem importar catálogo como inventário.", "Approved product, manufacturer/model, location, dates and changes; match design, delivery records and installation, without importing a catalogue as inventory."], ["Empreiteiro / Procurement / Fiscalização", "Contractor / Procurement / Site supervision"], ["environmental product", "material ingredients", "sourcing", "low-emitting"]),
  item("construction-epd", "construction", ["Reconciliar EPD, fabricantes e contagens elegíveis", "Reconcile eligible EPDs, manufacturers and counts"], ["EPD correspondente ao produto/modelo, declaração válida, âmbito e tipo de verificação; relatório de contagens da opção aplicável, exclusões e duplicados revistos por pessoa responsável.", "EPD matching product/model, valid declaration, scope and verification type; applicable-option count report, exclusions and duplicates reviewed by the responsible person."], ["LEED AP / Procurement", "LEED AP / Procurement"], ["environmental product", "epd", "declarações ambientais"]),
  item("construction-quantities", "construction", ["Reconciliar quantidades, custos e cadeia de fornecimento", "Reconcile quantities, costs and supply chain"], ["Medições finais, massas/áreas/volumes ou custos conforme opção MR; faturas e guias, conteúdo/origem reclamados, cadeia de custódia de madeira e prevenção de dupla contagem.", "Final quantities, mass/area/volume or costs according to MR option; invoices and delivery records, claimed content/origin, timber chain of custody and double-counting prevention."], ["Medições / Procurement / LEED AP", "Quantity surveyor / Procurement / LEED AP"], ["sourcing", "life-cycle", "material ingredients", "origem", "ciclo de vida"]),
  item("construction-emissions", "construction", ["Verificar VOC e emissões dos produtos aplicados", "Verify VOC and emissions of applied products"], ["Fichas e ensaios correspondentes aos produtos aplicados, categorias de pintura/cola, localização interior e quantidade/área; alterações e produtos sem evidência registados como lacuna, não aprovados automaticamente.", "Datasheets and tests matching applied products, paint/adhesive categories, interior location and quantity/area; changes and products without evidence recorded as gaps, not automatically approved."], ["Empreiteiro / Arquitetura / LEED AP", "Contractor / Architecture / LEED AP"], ["low-emitting", "low emitting", "baixa emissão"]),
  item("construction-waste", "construction", ["Fechar resíduos e destinos com rastreabilidade", "Close waste records and traceable destinations"], ["Plano e relatório final, pesagens/guias, fluxos, transportadores e destinos; metodologia para instalações mistas, resíduos excluídos e reconciliação de totais conforme crédito aplicável.", "Plan and final report, weigh tickets/records, streams, carriers and destinations; mixed-facility methodology, excluded waste and total reconciliation according to applicable credit."], ["Empreiteiro / Ambiente", "Contractor / Environmental team"], ["construction and demolition", "waste management", "resíduos", "waste diversion"]),
  item("construction-iaq", "construction", ["Fechar proteção de IAQ e registos de obra", "Close IAQ protection and construction records"], ["Plano IAQ, fotografias datadas, armazenamento protegido, controlo de poeiras/fontes e proteção de condutas/filtros; procedimento e registos de flush-out ou ensaio apenas se a opção for adotada.", "IAQ plan, dated photos, protected storage, dust/source control and duct/filter protection; procedure and records for flush-out or testing only if that option is adopted."], ["Empreiteiro / MEP / Ambiente", "Contractor / MEP / Environmental team"], ["construction indoor air", "indoor air quality", "qualidade do ar"]),
  item("construction-pollution", "construction", ["Fechar prevenção de poluição e reposição exterior", "Close pollution prevention and external reinstatement"], ["Inspeções e correções de erosão/sedimentos, contenção de combustível, descargas e limpeza; as-built de drenagem, vegetação e superfícies com evidência de instalação.", "Erosion/sediment inspections and corrections, fuel containment, discharges and cleanup; drainage, vegetation and surface as-builts with installation evidence."], ["Civil / Ambiente / Empreiteiro", "Civil / Environmental team / Contractor"], ["construction activity pollution", "rainwater", "habitat", "poluição"]),
  item("construction-envelope", "construction", ["Verificar envolvente, isolamento e impermeabilização", "Verify envelope, insulation and waterproofing"], ["Checklists/fotografias por zona, materiais e espessuras, continuidade de barreiras, juntas e vãos; ensaios previstos, defeitos e reparações, com desenhos as-built.", "Checklists/photos by zone, materials and thicknesses, barrier continuity, joints and openings; planned tests, defects and repairs, with as-built drawings."], ["Fiscalização / Arquitetura / Empreiteiro", "Site supervision / Architecture / Contractor"], ["energy performance", "commissioning", "heat island", "desempenho energético"]),
  item("construction-ev", "construction", ["Confirmar capacidade e instalação EV e bicicletas", "Confirm EV capacity and bicycle installation"], ["Fotografias/as-built, contagem de lugares e equipamentos, circuito e capacidade elétrica disponível, proteções e sinalização; suportes de bicicletas, acesso e balneários efetivamente entregues.", "Photos/as-builts, space and equipment counts, circuit and available electrical capacity, protection and signs; actually delivered bicycle racks, access and changing facilities."], ["Elétrico / Arquitetura / Fiscalização", "Electrical team / Architecture / Site supervision"], ["electric vehicles", "green vehicles", "bicycle", "bicicleta", "veículos elétricos"]),
  item("construction-water", "construction", ["Verificar aparelhos, reservatórios e redes de água", "Verify fixtures, tanks and water networks"], ["Mapa as-built de torneiras/WC/urinóis/duches, modelos, quantidades e regulações; reservatórios, bombas, tratamento, medição e ausência de ligações cruzadas conforme projeto.", "As-built faucet/toilet/urinal/shower schedule, models, quantities and settings; tanks, pumps, treatment, metering and absence of cross-connections according to design."], ["MEP hidráulica / Fiscalização", "Plumbing MEP / Site supervision"], ["water use", "water reduction", "rainwater", "consumo de água"]),
  item("construction-mep", "construction", ["Fechar QA de MEP, equipamentos e pré-arranque", "Close MEP QA, equipment and pre-start checks"], ["Checklists de instalação, fabricante/modelo, tags, refrigerantes quando existentes, testes elétricos/hidráulicos, limpeza e readiness para Cx; sistemas MR não incluídos por defeito.", "Installation checklists, manufacturer/model, tags, refrigerants where present, electrical/hydraulic tests, cleaning and Cx readiness; systems not included in MR by default."], ["Empreiteiro MEP / CxA", "MEP contractor / CxA"], ["commissioning", "refrigerant", "energy performance", "comissionamento"]),
  item("construction-handover", "construction", ["Emitir dossier final de obra e lista de pendências", "Issue final construction dossier and punch list"], ["Índice de as-built/submittals/ensaios, alterações aprovadas, matriz de documentos por requisito, punch list com responsável e prazo e aceitação formal da entrega documental.", "As-built/submittal/test index, approved changes, document matrix by requirement, punch list with owner and due date and formal documentary-handover acceptance."], ["Empreiteiro / PM / LEED AP", "Contractor / PM / LEED AP"], ["commissioning", "environmental product", "low-emitting", "water use"]),

  item("cx-readiness", "commissioning", ["Confirmar readiness, calibração e plano de testes", "Confirm readiness, calibration and test plan"], ["Pré-funcionais assinados, instrumentos calibrados, TAB quando previsto, condições seguras, testemunhas, procedimentos e critérios de aceitação ligados ao OPR/BOD.", "Signed prefunctional checks, calibrated instruments, TAB where planned, safe conditions, witnesses, procedures and acceptance criteria linked to OPR/BOD."], ["CxA / Empreiteiro MEP", "CxA / MEP contractor"], ["commissioning", "comissionamento"]),
  item("cx-cooling", "commissioning", ["Testar funcionamento térmico e sequências de arrefecimento", "Test thermal operation and cooling sequences"], ["Testes funcionais de chillers/CRAH/CRAC, dry coolers/torres e bombas conforme instalação; carga parcial, redundância, free cooling se previsto e tendências com resultados/critério.", "Functional tests of chillers/CRAH/CRAC, dry coolers/towers and pumps according to installation; part load, redundancy, free cooling if designed and trends with results/criteria."], ["CxA / MEP / Operação", "CxA / MEP / Operations"], ["commissioning", "energy performance", "desempenho energético"]),
  item("cx-power", "commissioning", ["Testar UPS, distribuição e energia de reserva", "Test UPS, distribution and backup power"], ["Ensaios aprovados dos sistemas elétricos no âmbito Cx, transferência de fontes, UPS/baterias, geradores efetivos, alarmes e recuperação; aceitação de segurança independente de pontos LEED.", "Approved tests of electrical systems within Cx scope, source transfer, UPS/batteries, actual generators, alarms and recovery; safety acceptance independent of LEED points."], ["CxA / Elétrico / Operação", "CxA / Electrical team / Operations"], ["commissioning", "energy performance", "comissionamento"]),
  item("cx-bms-metering", "commissioning", ["Validar BMS, sensores, medição e tendências", "Validate BMS, sensors, metering and trends"], ["Verificação ponto-a-ponto, calibração, unidades, fronteiras IT/não IT, contadores de energia/água, alarmes e retenção/exportação para fonte operacional autorizada; sem dados demonstrativos.", "Point-to-point verification, calibration, units, IT/non-IT boundaries, energy/water meters, alarms and retention/export to authorised operational source; no demonstration data."], ["CxA / BMS / Operação", "CxA / BMS / Operations"], ["metering", "medição", "commissioning", "energy monitoring"]),
  item("cx-water", "commissioning", ["Testar caudais, descargas e reutilização de água", "Test flows, flushes and water reuse"], ["Ensaios de caudal/pressão ou volume por descarga por amostragem aprovada, modelos/regulações instalados, reservatórios, bombas e tratamento; purga/reposição de torres se existentes e proteção de redes.", "Flow/pressure or flush-volume tests using approved sampling, installed models/settings, tanks, pumps and treatment; tower blowdown/makeup if present and network protection."], ["CxA / Hidráulica / Operação", "CxA / Plumbing team / Operations"], ["water use", "water reduction", "cooling tower", "commissioning"]),
  item("cx-ev-pv", "commissioning", ["Testar EVSE e geração renovável quando instalados", "Test EVSE and renewable generation where installed"], ["Testes de carregamento e gestão de carga dos EVSE; inversores/PV, proteção, produção e medição se previstos; infraestrutura EV-ready verificada sem declarar carregador instalado.", "EVSE charging and load-management tests; inverters/PV, protection, generation and metering if designed; EV-ready infrastructure verified without declaring installed chargers."], ["CxA / Elétrico / Operação", "CxA / Electrical team / Operations"], ["electric vehicles", "renewable energy", "energia renovável", "green vehicles"], false),
  item("cx-ventilation-iaq", "commissioning", ["Validar ventilação, filtragem e IAQ de entrega", "Validate ventilation, filtration and handover IAQ"], ["Relatório de caudais, ar exterior, filtros e controlo das áreas no âmbito; evidência de flush-out ou ensaio de qualidade do ar se opção selecionada, condições e resultados sem presumir conformidade.", "Airflow, outdoor-air, filter and area-control report within scope; flush-out or air-quality test evidence if the option is selected, conditions and results without assuming compliance."], ["CxA / MEP / Especialista IAQ", "CxA / MEP / IAQ specialist"], ["indoor air quality", "ventilation", "qualidade do ar", "commissioning"]),
  item("cx-issues", "commissioning", ["Resolver issues, retestar e documentar exceções", "Resolve issues, retest and document exceptions"], ["Issues log com causa, responsável, prioridade, evidência de correção/reteste, data e aceitação; pendências explicitamente atribuídas sem as converter em verificação verde.", "Issues log with cause, owner, priority, correction/retest evidence, date and acceptance; outstanding items explicitly assigned without turning them into green verification."], ["CxA / PM / Empreiteiro", "CxA / PM / Contractor"], ["commissioning", "comissionamento"]),
  item("cx-om", "commissioning", ["Entregar O&M, manual de sistemas e planos de manutenção", "Deliver O&M, systems manual and maintenance plans"], ["Manuais por equipamento, sequências as-built, desenhos, garantias, consumíveis, registos de manutenção/medição e procedimentos de água/refrigerantes/combustível conforme sistemas presentes.", "Equipment manuals, as-built sequences, drawings, warranties, consumables, maintenance/metering records and water/refrigerant/fuel procedures according to present systems."], ["Empreiteiro / CxA / Operação", "Contractor / CxA / Operations"], ["commissioning", "refrigerant", "metering"]),
  item("cx-training", "commissioning", ["Concluir formação e aceitação pela operação", "Complete training and operations acceptance"], ["Programa, conteúdos, presenças, demonstrações e registo de formação para equipas de operação/manutenção; responsáveis e aceitação formal, com lacunas e ações registadas.", "Programme, content, attendance, demonstrations and training record for operation/maintenance teams; owners and formal acceptance, with gaps and actions recorded."], ["Operação / CxA / Fornecedores", "Operations / CxA / Suppliers"], ["commissioning", "comissionamento"]),
  item("cx-seasonal", "commissioning", ["Agendar testes sazonais e revisão pós-ocupação", "Schedule seasonal tests and post-occupancy review"], ["Plano de testes diferidos/sazonais e revisão de operação conforme opção perseguida, responsável, prazo, condições de carga/estação e critério de fecho; registar execução quando disponível.", "Deferred/seasonal test and operations-review plan according to pursued option, owner, due date, load/season conditions and closure criterion; record execution when available."], ["CxA / Operação / Dono de Obra", "CxA / Operations / Owner"], ["enhanced commissioning", "commissioning", "comissionamento"], false),
  item("cx-final-dossier", "commissioning", ["Emitir relatório Cx e revisão documental de submissão", "Issue Cx report and documentary submission review"], ["Relatório Cx assinado, resultados/pendências, aceitação, índice de evidência por requisito e revisão humana do scorecard; conclusão de checklist não equivale à revisão ou certificação GBCI.", "Signed Cx report, results/outstanding issues, acceptance, evidence index by requirement and human scorecard review; checklist completion is not GBCI review or certification."], ["CxA / LEED AP / Dono de Obra", "CxA / LEED AP / Owner"], ["commissioning", "comissionamento"]),
];

export function getLeedDeliveryChecklistTemplates(): LeedDeliveryChecklistTemplate[] {
  return DELIVERY_TEMPLATES.map((entry) => ({
    ...entry, title: { ...entry.title }, evidence: { ...entry.evidence },
    responsible: { ...entry.responsible }, creditKeywords: [...entry.creditKeywords],
  }));
}

export function leedDeliveryTaskPrefix(id: string): string {
  return `[LEED-CHECK:${id}]`;
}

export function leedDeliveryTaskTitle(entry: LeedDeliveryChecklistTemplate): string {
  return `${leedDeliveryTaskPrefix(entry.id)} ${entry.title.pt}`;
}

export function leedDeliveryTaskDescription(entry: LeedDeliveryChecklistTemplate): string {
  return `PT: ${entry.evidence.pt}\n\nEN: ${entry.evidence.en}`;
}

export type LeedDeliveryTaskRecord = {
  id?: number;
  certificationId?: number;
  title?: string | null;
  status?: string | null;
  externalReferenceUrl?: string | null;
  completionNote?: string | null;
};

export function findLeedDeliveryTasks(
  tasks: LeedDeliveryTaskRecord[],
  entry: LeedDeliveryChecklistTemplate,
  certificationId?: number,
): LeedDeliveryTaskRecord[] {
  const prefix = leedDeliveryTaskPrefix(entry.id);
  return tasks.filter((task) =>
    (certificationId === undefined || task.certificationId === undefined || task.certificationId === certificationId) &&
    (task.title === prefix || task.title?.startsWith(`${prefix} `)),
  );
}

export const LEED_DELIVERY_NOTE_MIN_LENGTH = 15;

/** HTTPS documentary links, matching the task API; no script/data URLs or credentials. */
export function leedDeliveryEvidenceUrl(value: unknown): string | null {
  if (typeof value !== "string" || !value.trim()) return null;
  try {
    const url = new URL(value.trim());
    if (url.protocol !== "https:" || url.username || url.password) return null;
    return url.href;
  } catch { return null; }
}

export function leedDeliveryCompletionGate(task: LeedDeliveryTaskRecord): {
  valid: boolean; missingEvidence: boolean; missingNote: boolean;
} {
  const missingEvidence = !leedDeliveryEvidenceUrl(task.externalReferenceUrl);
  const missingNote = (task.completionNote || "").trim().length < LEED_DELIVERY_NOTE_MIN_LENGTH;
  return { valid: !missingEvidence && !missingNote, missingEvidence, missingNote };
}

export function leedDeliveryDocumentedDone(task: LeedDeliveryTaskRecord): boolean {
  return task.status === "done" && leedDeliveryCompletionGate(task).valid;
}

/** Keywords suggest a review target; they never establish or persist credit links. */
export function suggestLeedDeliveryCredits<T extends {
  title?: string | null; requirements?: string | null; deliverables?: string | null;
  itemCode?: string | null; creditType?: string | null;
}>(entry: LeedDeliveryChecklistTemplate, credits: T[]): T[] {
  const normalize = (text: string) => text.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  return credits.filter((credit) => {
    if (credit.creditType === "project_information") return false;
    const text = normalize([credit.title, credit.requirements, credit.deliverables, credit.itemCode].filter(Boolean).join(" "));
    return entry.creditKeywords.some((keyword) => text.includes(normalize(keyword)));
  });
}
