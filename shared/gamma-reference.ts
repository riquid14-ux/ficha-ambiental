import type { GammaLabel } from "./gamma-workbook";

/** Reference catalogue copy, not applicant/operational data. Exact matching protects edits. */
export const GAMMA_REFERENCE_TRANSLATIONS: Record<string, string> = {
  "Community participation": "Participação comunitária",
  "Territorial benefit": "Benefício territorial",
  Fit: "Enquadramento",
  "Eligible organisation": "Organização elegível",
  "Financial rules": "Regras financeiras",
  Completeness: "Completude",
  Accountability: "Responsabilização",
  Safeguards: "Salvaguardas",
  "Does the project directly and mainly benefit Sines and/or Santiago do Cacém?":
    "O projeto beneficia direta e principalmente Sines e/ou Santiago do Cacém?",
  "Does the project clearly fit at least one pillar and respond to a need in the radar (sheet 11)?":
    "O projeto enquadra-se claramente em pelo menos um pilar e responde a uma necessidade do radar (folha 11)?",
  "Is the organisation eligible (type, local activity, no exclusions under the regulations)?":
    "A organização é elegível (tipo, atividade local, sem exclusões previstas no regulamento)?",
  "Request within the fund limit, GAMMA ≤ 90% of the budget and duration ≤ maximum? (see automatic check in sheet 12)":
    "O pedido respeita o limite do fundo, GAMMA ≤ 90% do orçamento e duração ≤ máximo? (Verificação automática na folha 12.)",
  "Does it contain enough on the problem, activities, beneficiaries, budget and indicators?":
    "Contém informação suficiente sobre o problema, as atividades, os beneficiários, o orçamento e os indicadores?",
  "Are the organisation and contact person identified and available to be held accountable?":
    "A organização e a pessoa de contacto estão identificadas e disponíveis para prestar contas?",
  "Are there minimum conditions of legality, ethics, safety and safeguarding for the people/animals involved?":
    "Existem condições mínimas de legalidade, ética, segurança e salvaguarda das pessoas/animais envolvidos?",
  "Confirm area of intervention and beneficiaries.":
    "Confirmar a área de intervenção e os beneficiários.",
  "Clarify the pillar and the impact chain.":
    "Clarificar o pilar e a cadeia de impacto.",
  "Check articles and activity.": "Verificar estatutos e atividade.",
  "Adjust budget or request.": "Ajustar o orçamento ou o pedido.",
  "Request the missing items.": "Solicitar os elementos em falta.",
  "Formalise responsibilities.": "Formalizar responsabilidades.",
  "Define policies and protocols.": "Definir políticas e protocolos.",
  "Is the problem a priority, current and demonstrated by data and by the community?":
    "O problema é prioritário, atual e demonstrado por dados e pela comunidade?",
  "Does the solution respond directly and coherently to the pillar and a validated need?":
    "A solução responde direta e coerentemente ao pilar e a uma necessidade validada?",
  "Are beneficiaries well defined and does the project reduce access barriers?":
    "Os beneficiários estão bem definidos e o projeto reduz barreiras de acesso?",
  "Is the proposed change relevant, specific and plausible?":
    "A mudança proposta é relevante, específica e plausível?",
  "Are the activities appropriate, coherent and sufficient to achieve the results?":
    "As atividades são adequadas, coerentes e suficientes para alcançar os resultados?",
  "Does the community take part in design, delivery or evaluation?":
    "A comunidade participa na conceção, execução ou avaliação?",
  "Do the partnerships add capacity and avoid duplicating responses?":
    "As parcerias acrescentam capacidade e evitam duplicar respostas?",
  "Does the team have the right skills, time and governance?":
    "A equipa dispõe das competências, do tempo e da governança adequados?",
  "Is the timeline realistic, phased and does it contain verifiable milestones?":
    "O cronograma é realista, faseado e contém marcos verificáveis?",
  "Are the costs clear, eligible, proportionate and efficient?":
    "Os custos são claros, elegíveis, proporcionais e eficientes?",
  "Are there conditions to sustain benefits or replicate the solution?":
    "Existem condições para manter os benefícios ou replicar a solução?",
  "Are there indicators, targets, sources and owners to track results?":
    "Existem indicadores, metas, fontes e responsáveis para acompanhar os resultados?",
  "Are risks and safeguards identified and will they be managed?":
    "Os riscos e as salvaguardas estão identificados e serão geridos?",
  "Does it introduce new methods or solutions, or adapt good practice well to the territory?":
    "Introduz novos métodos ou soluções, ou adapta boas práticas ao território de forma adequada?",
  "What is the specific problem, where does it occur, who is affected and what recent evidence shows it?":
    "Qual é o problema concreto, onde ocorre, quem afeta e que evidências recentes o demonstram?",
  "What responses already exist and what is the project's added value?":
    "Que respostas já existem e qual é o valor acrescentado do projeto?",
  "Who are the direct and indirect beneficiaries and how will they be selected?":
    "Quem são os beneficiários diretos e indiretos e como serão selecionados?",
  "How did community members take part in designing the project?":
    "Como participaram os membros da comunidade na conceção do projeto?",
  "What specific change will be visible at the end of the project?":
    "Que mudança concreta será visível no final do projeto?",
  "What are the activities, intensity, frequency and owners?":
    "Quais são as atividades, a intensidade, a frequência e os responsáveis?",
  "Which resources are essential and how much does each relevant unit cost?":
    "Que recursos são essenciais e quanto custa cada unidade relevante?",
  "Which three indicators will show whether the project is working?":
    "Que três indicadores mostrarão se o projeto está a funcionar?",
  "What are the main risks and what will be done if they occur?":
    "Quais são os principais riscos e o que será feito se ocorrerem?",
  "What continues after the funding and who covers the costs?":
    "O que continua após o financiamento e quem suporta os custos?",
  "Which educational skill will be developed and how will it be measured before and after?":
    "Que competência educativa será desenvolvida e como será medida antes e depois?",
  "How will pupils with absenteeism, language barriers, disabilities or financial difficulties be involved?":
    "Como serão envolvidos os alunos com absentismo, barreiras linguísticas, deficiência ou dificuldades financeiras?",
  "What early signs will indicate a risk of dropping out of the programme?":
    "Que sinais precoces indicarão risco de abandono do programa?",
  "Is the intervention promotion, prevention, psychosocial support or clinical care? What are its limits?":
    "A intervenção é de promoção, prevenção, apoio psicossocial ou cuidados clínicos? Quais são os seus limites?",
  "What protocol exists for risk, crisis, confidentiality and referral?":
    "Que protocolo existe para risco, crise, confidencialidade e referenciação?",
  "How will dependence on a temporary response be avoided?":
    "Como será evitada a dependência de uma resposta temporária?",
  "Which specific barrier will be removed: language, mobility, cost, accessibility, information, discrimination or isolation?":
    "Que barreira específica será removida: língua, mobilidade, custo, acessibilidade, informação, discriminação ou isolamento?",
  "How will the groups involved be represented in project decisions?":
    "Como estarão os grupos envolvidos representados nas decisões do projeto?",
  "Who still lacks access and what will change?":
    "Quem continua sem acesso e o que mudará?",
  "Which animal need will be addressed, how many animals are involved and what is the baseline?":
    "Que necessidade animal será abordada, quantos animais estão envolvidos e qual é a linha de base?",
  "What veterinary supervision, biosecurity, identification and records will be in place?":
    "Que supervisão veterinária, biossegurança, identificação e registos estarão disponíveis?",
  "How does the project improve the animals' nutrition, health, environment, behaviour and mental state?":
    "Como melhora o projeto a nutrição, a saúde, o ambiente, o comportamento e o estado mental dos animais?",
  "How will new litters, abandonment, unsuitable adoptions or returns be avoided?":
    "Como serão evitadas novas ninhadas, abandono, adoções inadequadas ou devoluções?",
  "What capacity exists to care for the animals after the support ends?":
    "Que capacidade existe para cuidar dos animais após o fim do apoio?",
  "What specific improvement is mandatory before the grant is signed?":
    "Que melhoria concreta é obrigatória antes de assinar o contrato de apoio?",
  "What has been learnt, what has deviated from plan and what corrective decision will be taken?":
    "O que foi aprendido, o que se desviou do plano e que decisão corretiva será tomada?",
  "How and when will you prove the minimum co-funding?":
    "Como e quando comprovará o cofinanciamento mínimo?",
  "What is the spending schedule and when do you need each tranche?":
    "Qual é o calendário de despesas e quando necessita de cada tranche?",
  "How was GAMMA's support made visible?":
    "Como foi dada visibilidade ao apoio GAMMA?",
  "Text + source": "Texto + fonte",
  "Text + mapping": "Texto + mapeamento",
  "Number + description": "Número + descrição",
  "Text + evidence": "Texto + evidência",
  "Results + targets": "Resultados + metas",
  "Activity plan": "Plano de atividades",
  Budget: "Orçamento",
  "Indicator table": "Tabela de indicadores",
  "Risk matrix": "Matriz de riscos",
  "Continuity plan": "Plano de continuidade",
  "Target + instrument": "Meta + instrumento",
  "Inclusion plan": "Plano de inclusão",
  "Warning indicators": "Indicadores de alerta",
  "Technical description": "Descrição técnica",
  Protocol: "Protocolo",
  "Diagnosis by barrier": "Diagnóstico por barreira",
  "Participation model": "Modelo de participação",
  "Equity analysis": "Análise de equidade",
  "Data + profile": "Dados + perfil",
  "Technical protocol": "Protocolo técnico",
  "Welfare plan": "Plano de bem-estar",
  "Prevention plan": "Plano de prevenção",
  "Capacity plan": "Plano de capacidade",
  "Contractual condition": "Condição contratual",
  "Check-in": "Ponto de situação",
  "Declaration + statement": "Declaração + comprovativo",
  "Monthly table": "Tabela mensal",
  "Photos, links": "Fotografias, ligações",
  "Local data; records; consultation; requests received; source and year.":
    "Dados locais; registos; consulta; pedidos recebidos; fonte e ano.",
  "List of responses; gap; partner letters.":
    "Lista de respostas; lacuna; cartas de parceiros.",
  "Estimates; criteria; locations; demographic data.":
    "Estimativas; critérios; locais; dados demográficos.",
  "Minutes; interviews; surveys; focus groups; prototypes.":
    "Atas; entrevistas; inquéritos; grupos de discussão; protótipos.",
  "Theory of change; targets; indicators.":
    "Teoria da mudança; metas; indicadores.",
  "Timeline; activity sheets; responsibilities.":
    "Cronograma; fichas de atividades; responsabilidades.",
  "Quotes; unit costs; assumptions; co-funding.":
    "Orçamentos; custos unitários; pressupostos; cofinanciamento.",
  "Baseline; target; source; frequency; owner.":
    "Linha de base; meta; fonte; frequência; responsável.",
  "Probability; impact; mitigation; owner; contingency.":
    "Probabilidade; impacto; mitigação; responsável; contingência.",
  "Commitments; financial model; integration into services; volunteering.":
    "Compromissos; modelo financeiro; integração nos serviços; voluntariado.",
  "Test; rubric; attendance; portfolio; teacher assessment.":
    "Teste; grelha; assiduidade; portefólio; avaliação do docente.",
  "Partnerships; transport; translation; materials; grants; adaptations.":
    "Parcerias; transporte; tradução; materiais; apoios; adaptações.",
  "Attendance; contacts; satisfaction; incidents; referral.":
    "Assiduidade; contactos; satisfação; incidentes; referenciação.",
  "Intervention model; qualifications; criteria; referral.":
    "Modelo de intervenção; qualificações; critérios; referenciação.",
  "Flowchart; contacts; consent; supervision; data protection.":
    "Fluxograma; contactos; consentimento; supervisão; proteção de dados.",
  "Referral partnerships; integration; training; future resources.":
    "Parcerias de referenciação; integração; formação; recursos futuros.",
  "Journey mapping; testimonials; observation; access data.":
    "Mapeamento de percursos; testemunhos; observação; dados de acesso.",
  "Advisory board; mediators; compensation; minutes; feedback.":
    "Conselho consultivo; mediadores; compensação; atas; comentários.",
  "Disaggregated data; drop-outs; complaints; interviews.":
    "Dados desagregados; desistências; reclamações; entrevistas.",
  "Records; colonies; collections; adoptions; observation; veterinary validation.":
    "Registos; colónias; recolhas; adoções; observação; validação veterinária.",
  "Veterinary statement; procedures; forms; licences; consents.":
    "Declaração veterinária; procedimentos; formulários; licenças; consentimentos.",
  "Individual assessment; enrichment; housing; care; observation.":
    "Avaliação individual; enriquecimento; alojamento; cuidados; observação.",
  "TNR; neutering; identification; contract; screening; follow-up.":
    "CED; esterilização; identificação; contrato; seleção; acompanhamento.",
  "Recurring costs; volunteers; agreements; reserves; adoptions; clinical network.":
    "Custos recorrentes; voluntários; acordos; reservas; adoções; rede clínica.",
  "Deliverable, date, owner and acceptance criterion.":
    "Entregável, data, responsável e critério de aceitação.",
  "Indicators; evidence; variances; decision; owner; deadline.":
    "Indicadores; evidência; desvios; decisão; responsável; prazo.",
  "Board resolution; bank statement; letter from another funder":
    "Deliberação da direção; extrato bancário; carta de outro financiador",
  "Quotes; purchasing schedule": "Orçamentos; calendário de compras",
  "Posts; materials": "Publicações; materiais",
  "Avoids funding solutions in search of a problem.":
    "Evita financiar soluções à procura de um problema.",
  "Reduces duplication and improves complementarity.":
    "Reduz duplicações e melhora a complementaridade.",
  "Allows reach, equity and cost to be assessed.":
    "Permite avaliar alcance, equidade e custo.",
  "Increases relevance, uptake and legitimacy.":
    "Aumenta a relevância, a adesão e a legitimidade.",
  "Distinguishes activities from impact.": "Distingue atividades de impacto.",
  "Tests coherence and feasibility.": "Testa coerência e viabilidade.",
  "Improves transparency and cost-impact.":
    "Melhora a transparência e o custo-impacto.",
  "Builds capacity for follow-up and learning.":
    "Desenvolve capacidade de acompanhamento e aprendizagem.",
  "Protects people, animals, resources and reputation.":
    "Protege pessoas, animais, recursos e reputação.",
  "Avoids interrupting essential services.":
    "Evita interromper serviços essenciais.",
  "Links activities to demonstrable learning.":
    "Liga as atividades a aprendizagens demonstráveis.",
  "Tests equity of access.": "Testa a equidade de acesso.",
  "Allows rapid corrective action.": "Permite medidas corretivas rápidas.",
  "Avoids inappropriate clinical promises and clarifies safeguards.":
    "Evita promessas clínicas inadequadas e clarifica salvaguardas.",
  "Protects participants and staff.": "Protege participantes e equipas.",
  "Addresses the local risk of discontinuity.":
    "Responde ao risco local de descontinuidade.",
  "Makes the solution specific and verifiable.":
    "Torna a solução concreta e verificável.",
  "Avoids designing for the community without the community.":
    "Evita conceber para a comunidade sem a comunidade.",
  "Allows exclusions to be corrected during delivery.":
    "Permite corrigir exclusões durante a execução.",
  "Avoids vague estimates and allows the effect to be measured.":
    "Evita estimativas vagas e permite medir o efeito.",
  "Ensures safety, legality and quality.":
    "Assegura segurança, legalidade e qualidade.",
  "Keeps welfare as the central outcome.":
    "Mantém o bem-estar como resultado central.",
  "Prioritises prevention and lasting results.":
    "Prioriza a prevenção e os resultados duradouros.",
  "Avoids creating responsibilities without future resources.":
    "Evita criar responsabilidades sem recursos futuros.",
  "Turns the assessment into an actionable decision.":
    "Transforma a avaliação numa decisão executável.",
  "Creates adaptive management and accountability.":
    "Cria gestão adaptativa e prestação de contas.",
  "Ed. 1 lesson: proof of the 10% was only required late":
    "Lição da 1.ª edição: a comprovação dos 10% só foi exigida tardiamente",
  "Avoids rescheduling payments": "Evita reprogramar pagamentos",
  "Visible GAMMA branding (Ed. 1 lesson)":
    "Marca GAMMA visível (lição da 1.ª edição)",
  "Community diagnosis": "Diagnóstico comunitário",
  "Alignment and theory of change": "Alinhamento e teoria da mudança",
  "Beneficiaries and accessibility": "Beneficiários e acessibilidade",
  "Objectives and impact": "Objetivos e impacto",
  Methodology: "Metodologia",
  Partnerships: "Parcerias",
  "Team and governance": "Equipa e governança",
  Planning: "Planeamento",
  "Financial sustainability": "Sustentabilidade financeira",
  Indicators: "Indicadores",
  "Risk and safeguards": "Riscos e salvaguardas",
  Innovation: "Inovação",
  "Mental health": "Saúde mental",
  "Animal welfare": "Bem-estar animal",
  Volunteering: "Voluntariado",
  "GAMMA communication and visibility": "Comunicação e visibilidade GAMMA",
  "Learning and reporting": "Aprendizagem e reporte",
  "Short diagnosis session, validate local data and gather at least two signals from the community.":
    "Sessão breve de diagnóstico, validação de dados locais e recolha de pelo menos dois sinais da comunidade.",
  "Clarify problem, audiences, activities, results and impact; confirm the pillar.":
    "Clarificar problema, públicos, atividades, resultados e impacto; confirmar o pilar.",
  "Review access criteria, inclusive communication, language, costs, timetables, transport and accessibility.":
    "Rever critérios de acesso, comunicação inclusiva, língua, custos, horários, transporte e acessibilidade.",
  "Turn intentions into specific, measurable and achievable results.":
    "Transformar intenções em resultados específicos, mensuráveis e alcançáveis.",
  "Technical support to improve activities, sequence, intensity and fit with the audience.":
    "Apoio técnico para melhorar atividades, sequência, intensidade e adequação ao público.",
  "Organise consultation/co-design and a regular beneficiary feedback mechanism.":
    "Organizar consulta/cocriação e um mecanismo regular de comentários dos beneficiários.",
  "Map existing responses and broker introductions to complementary local partners.":
    "Mapear respostas existentes e facilitar ligações a parceiros locais complementares.",
  "Define roles, responsibilities, decisions, meetings and capacity building.":
    "Definir funções, responsabilidades, decisões, reuniões e capacitação.",
  "Phased timeline with milestones, owners, dependencies and contingency margin.":
    "Cronograma faseado com marcos, responsáveis, dependências e margem de contingência.",
  "Review budget lines, quotes, unit costs, eligibility, co-funding and cost-impact.":
    "Rever rubricas, orçamentos, custos unitários, elegibilidade, cofinanciamento e custo-impacto.",
  "Continuity plan, fundraising, integration into services and replication.":
    "Plano de continuidade, angariação de fundos, integração nos serviços e replicação.",
  "Baseline, targets, sources, frequency, owner and reporting template.":
    "Linha de base, metas, fontes, frequência, responsável e modelo de reporte.",
  "Risk register and protocols for data, safety, children, vulnerable people and animals.":
    "Registo de riscos e protocolos para dados, segurança, crianças, pessoas vulneráveis e animais.",
  "Good-practice benchmark and links to innovation partners (e.g. Sines Tecnopolo).":
    "Comparação com boas práticas e ligações a parceiros de inovação (por exemplo, Sines Tecnopolo).",
  "Validate professionals, referral, confidentiality, consent and crisis protocol.":
    "Validar profissionais, referenciação, confidencialidade, consentimento e protocolo de crise.",
  "Validate veterinary supervision, the five welfare domains, biosecurity, records and responsible adoption.":
    "Validar supervisão veterinária, os cinco domínios de bem-estar, biossegurança, registos e adoção responsável.",
  "Recruitment, training, insurance, supervision, code of conduct and recognition.":
    "Recrutamento, formação, seguro, supervisão, código de conduta e reconhecimento.",
  "GAMMA brand kit, communication plan and sharing of impact stories.":
    "Kit de marca GAMMA, plano de comunicação e partilha de histórias de impacto.",
  "Quarterly check-ins with evidence, variances and corrective decisions.":
    "Pontos de situação trimestrais com evidência, desvios e decisões corretivas.",
};
export function gammaReferencePair(value: string): GammaLabel | undefined {
  const pt = GAMMA_REFERENCE_TRANSLATIONS[value];
  return pt ? { pt, en: value } : undefined;
}
