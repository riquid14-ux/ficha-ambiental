import { z } from "zod";
import { isMatrixNumericSourceUrl } from "./project-standards-constraints";

const text = (max: number) => z.string().trim().max(max);
export const projectReferenceContentSchema = z.strictObject({
  scope: text(2000),
  reference: text(1000),
  checks: z
    .array(
      z.strictObject({
        id: z.string().trim().min(1).max(120),
        title: z.string().trim().min(1).max(200),
        detail: z.string().trim().min(1).max(5000),
        reference: text(1000),
        documents: z.array(z.string().trim().min(1).max(1000)).max(30),
      })
    )
    .max(30)
    .refine(
      checks => new Set(checks.map(check => check.id)).size === checks.length,
      {
        message: "IDs de requisito repetidos / Duplicate requirement IDs.",
      }
    ),
  sources: z
    .array(
      z.strictObject({
        title: z.string().trim().min(1).max(200),
        url: z.string().trim().max(2048).refine(isMatrixNumericSourceUrl),
      })
    )
    .max(30),
  documents: z.array(z.string().trim().min(1).max(1000)).max(30),
});
export const projectReferenceDefinitionSchema = z
  .strictObject({
    pt: projectReferenceContentSchema.optional(),
    en: projectReferenceContentSchema.optional(),
  })
  .refine(value => !!value.pt || !!value.en, {
    message: "Defina pelo menos um idioma / Define at least one language.",
  });
export type ProjectReferenceContent = z.infer<
  typeof projectReferenceContentSchema
>;
export type ProjectReferenceDefinition = z.infer<
  typeof projectReferenceDefinitionSchema
>;

const labels = {
  settings: ["Definições do projeto", "Project settings"],
  settingsHelp: [
    "Apenas Admin define linhas, colunas e informação de referência. As alterações ficam só neste projeto; não modificam o catálogo corporativo nem os ficheiros de evidência.",
    "Only Admin defines rows, columns and reference information. Changes stay in this project; the corporate catalogue and evidence files are not modified.",
  ],
  referenceEditor: [
    "Editar informação de referência",
    "Edit reference information",
  ],
  referenceHelp: [
    "Edite a informação carregada para este cruzamento. Indique a origem e revisão; não introduza limites sem uma fonte. Guardar substitui apenas o idioma selecionado neste projeto, não o documento original. A avaliação terá de ser revista novamente.",
    "Edit the loaded information for this intersection. Record the source and revision; do not enter limits without a source. Saving replaces only the selected language in this project, not the original document. The assessment will need a new review.",
  ],
  scope: ["Âmbito e ressalvas", "Scope and caveats"],
  checks: ["Requisitos de referência", "Reference requirements"],
  title: ["Título do requisito", "Requirement title"],
  detail: ["Informação / requisito integral", "Full information / requirement"],
  documents: ["Documentos (um por linha)", "Documents (one per line)"],
  sources: ["Fontes de referência", "Reference sources"],
  sourceTitle: ["Nome da fonte", "Source name"],
  addCheck: ["Adicionar requisito", "Add requirement"],
  addSource: ["Adicionar fonte", "Add source"],
  remove: ["Remover", "Remove"],
  reset: ["Repor informação do catálogo", "Restore catalogue information"],
  resetConfirm: [
    "Repor o catálogo neste cruzamento? As avaliações e evidências registadas serão preservadas, mas terão de ser revistas.",
    "Restore the catalogue for this intersection? Recorded assessments and evidence will be preserved, but will need a new review.",
  ],
  invalid: [
    "Preencha os títulos, requisitos e fontes HTTPS válidas. Não podem existir IDs repetidos.",
    "Fill in titles, requirements and valid HTTPS sources. IDs cannot be duplicated.",
  ],
  projectOverride: [
    "Informação definida pelo Admin neste projeto",
    "Information defined by Admin for this project",
  ],
  catalogue: [
    "Informação do catálogo · confirmar aplicabilidade",
    "Catalogue information · confirm applicability",
  ],
  clientLocked: [
    "Cliente fixo do projeto; não transferível",
    "Fixed project customer; not transferable",
  ],
  consolidated: ["Requisitos consolidados", "Consolidated requirements"],
  concrete: ["O que cumprir / demonstrar", "What to meet / demonstrate"],
  allDetails: [
    "Todos os requisitos e ressalvas no compilado abaixo",
    "All requirements and caveats in the compilation below",
  ],
  bindingSources: [
    "Fontes do requisito consolidado",
    "Consolidated requirement sources",
  ],
  language: ["Idioma da informação", "Information language"],
  save: ["Guardar referência neste projeto", "Save reference in this project"],
  cancel: ["Cancelar", "Cancel"],
  saving: ["A guardar…", "Saving…"],
  saved: [
    "Referência guardada apenas neste projeto.",
    "Reference saved only in this project.",
  ],
} as const;
export type ProjectDefinitionTextKey = keyof typeof labels;
export function projectDefinitionText(
  language: "pt" | "en",
  key: ProjectDefinitionTextKey
) {
  return labels[key][language === "en" ? 1 : 0];
}

/** Definition changes do not rewrite evidence; they invalidate the earlier review. */
export function matrixDefinitionReviewInvalidation<
  T extends {
    status: string;
    humanReviewed: boolean;
    numericRequirements?: { confirmed: boolean }[];
  },
>(cell: T): T {
  return {
    ...cell,
    humanReviewed: false,
    status:
      cell.status === "verified"
        ? "under_review"
        : cell.status === "not_applicable"
          ? "to_define"
          : cell.status,
    ...(cell.numericRequirements !== undefined
      ? {
          numericRequirements: cell.numericRequirements.map(requirement => ({
            ...requirement,
            confirmed: false,
          })),
        }
      : {}),
  };
}
