import { writeFileSync } from "node:fs";
import { LEED_MATERIAL_GUIDES } from "../shared/leed-material-guides";
import { LEED_MATERIAL_LIBRARY } from "../shared/leed-material-library";
import { getLeedDeliveryChecklistTemplates } from "../shared/leed-delivery-checklists";

const out: string[] = [
  "# LEED — estratégia, requisitos de materiais e entregas",
  "**STAND / Start Campus · levantamento atualizado em 4 de novembro de 2026**",
  "## 1. Como utilizar a central",
  "Em cada projeto SIN02–SIN07, abra LEED e selecione a certificação. A estratégia pertence ao edifício; as ISO corporativas continuam separadas. O scorecard importado é a referência inicial, não uma certificação nem uma confirmação automática de pontos.",
  "A estratégia distingue os pontos do cenário inicial, os pontos atualmente selecionados, os sustentados por revisão humana e as oportunidades ainda fora do cenário. Um pré-requisito não acrescenta pontos. Um valor zero não é substituído pelo máximo do crédito. Os pontos de Gold não são os de Platinum. As oportunidades exigem decisão e evidência: não são pontos garantidos.",
  "Em Materiais, a biblioteca de referência ajuda a identificar o que procurar, mas não representa o que está instalado. Registe os produtos efetivamente propostos, aprovados ou aplicados, incluindo fabricante, referência, quantidade, unidade, lote, localização e data quando conhecidos. Pode acrescentar outros materiais: a biblioteca não limita o inventário.",
  "Ligue os créditos relevantes ao material, anexe o PDF privado e peça a análise. O resultado compara o documento com os requisitos atualmente ligados e com o sistema configurado. Mostra o que o documento suporta, o que contraria e o que não permite concluir, com páginas e excertos. Uma ficha técnica não comprova todos os requisitos do edifício; uma EPD não substitui ensaios de emissões, cálculos energéticos ou documentação de commissioning.",
  "A decisão humana continua separada da IA. Alterar produto, quantidade, créditos ou dados técnicos reabre a avaliação corrente e conserva a conclusão anterior no histórico. O histórico identifica o autor, a data e a alteração. Os documentos originais permanecem em storage privado; a base de dados guarda referências e metadados.",
  "Para um futuro carbon model, guarde a EPD exata, a validade, a unidade declarada, o indicador GWP, o módulo A1–A3 e a origem do fator. Os valores zero ou negativos não são descartados; podem ter significado específico, por exemplo em materiais biogénicos. Não há nesta entrega conversão automática de unidades nem cálculo integral do carbono do edifício. A quantidade instalada e a unidade do fator precisam de ser compatibilizadas antes de qualquer cálculo.",
  "Na aba Ciclo LEED, as checklists de design, fim de construção e commissioning estão separadas das tarefas gerais. A criação do plano é explícita. Concluir um ponto exige referência documental HTTPS e nota justificativa; marcar não aplicável exige motivo e não equivale a entrega concluída. Os pontos são gates internos de documentação, não novos pré-requisitos oficiais.",
  "## 2. Cobertura e limites",
  `A biblioteca contém ${LEED_MATERIAL_LIBRARY.length} famílias/componentes em dez sistemas. Os ${LEED_MATERIAL_GUIDES.length} guias seguintes são orientações de preparação, baseadas nas fontes indicadas; não reproduzem uma norma licenciada nem esgotam as possíveis configurações do edifício. A versão registada, opções, interpretações, data e adendas aplicáveis têm de ser confirmadas pelo responsável LEED. Nenhum produto instalado ou ponto concedido foi inventado neste levantamento.`,
  "PDFs digitalizados sem texto necessitam de OCR antes da análise. O fluxo atual não realiza OCR. Existem limites de tamanho e páginas para proteger a aplicação; os ficheiros e análises anteriores são preservados quando uma reanálise falha.",
  "## 3. Biblioteca de referência por sistema",
];
for (const area of [...new Set(LEED_MATERIAL_LIBRARY.map((item) => item.area))]) {
  out.push(`### ${area.replaceAll("_", " ")}`);
  for (const item of LEED_MATERIAL_LIBRARY.filter((entry) => entry.area === area)) {
    out.push(`- **${item.elementName}** — ${item.description}\n  - Documentação a procurar: ${item.evidence}`);
  }
}
for (const [index, guide] of LEED_MATERIAL_GUIDES.entries()) {
  out.push(`## ${index + 4}. ${guide.title.pt}`, `**Âmbito:** ${guide.scope.pt}`, guide.why.pt);
  for (const check of guide.checks) out.push(`### ${check.title.pt}`, check.detail.pt, `**Documentação:** ${check.documents.join("; ")}.`);
  if (guide.pitfalls.length) out.push("### Erros a evitar", ...guide.pitfalls.map((item) => `- ${item.pt}`));
  if (guide.profiles?.length) {
    out.push("### Exemplos VOC por categoria e edição", "Estes valores não são limites universais. Escolher a categoria, edição e método errados pode invalidar a comparação; teor VOC e emissões interiores são avaliações diferentes.");
    for (const profile of guide.profiles) out.push(`- **${profile.title.pt}: ${profile.value} ${profile.unit}.** ${profile.scope.pt} [Fonte](${profile.sourceUrl}).`);
  }
  out.push("### Fontes", ...guide.sources.map((source) => `- [${source.title}](${source.url})`), `Verificação das fontes: ${guide.checkedAt}.`);
}
const templates = getLeedDeliveryChecklistTemplates();
out.push("## Checklists de entrega por fase", "As sugestões de créditos não atribuem pontos nem associam requisitos automaticamente. Cada ponto precisa da evidência correspondente ao projeto e às opções escolhidas.");
for (const [stage, label] of [["design", "Entrega de design"], ["construction", "Fim de construção"], ["commissioning", "Commissioning e handover"]] as const) {
  out.push(`### ${label}`);
  for (const item of templates.filter((entry) => entry.stage === stage)) out.push(`- [ ] **${item.title.pt}**\n  - Evidência: ${item.evidence.pt}\n  - Responsável recomendado: ${item.responsible.pt}.`);
}
writeFileSync("docs/LEED_GUIA_MATERIAIS_E_ENTREGAS.md", out.join("\n\n") + "\n");
console.log(JSON.stringify({ materials: LEED_MATERIAL_LIBRARY.length, guides: LEED_MATERIAL_GUIDES.length, checks: LEED_MATERIAL_GUIDES.reduce((sum, item) => sum + item.checks.length, 0), deliveryChecklist: templates.length }));
