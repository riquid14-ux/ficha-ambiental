import { z } from "zod";
import { getStandard } from "./standards-catalog";

export const TRAINING_LIMITS = {
  bytes: 12 * 1024 * 1024,
  topics: 100,
  topicLength: 1000,
  pages: 150,
  zipEntries: 1000,
  zipEntryBytes: 8 * 1024 * 1024,
  zipBytes: 40 * 1024 * 1024,
} as const;
export const TRAINING_ACKNOWLEDGEMENTS = {
  pt: "Li e confirmo que recebi toda a informação desta formação. Esta confirmação não comprova compreensão nem constitui certificação ISO.",
  en: "I have read and confirm receipt of all information in this training. This acknowledgement does not prove understanding or constitute ISO certification.",
} as const;
export const trainingId = z.number().int().positive().max(2147483647);
export const trainingTopicSchema = z.strictObject({
  text: z.string().trim().min(1).max(TRAINING_LIMITS.topicLength),
  source: z.enum(["required", "page", "slide"]),
  position: z.number().int().min(1).max(TRAINING_LIMITS.pages),
});
export type TrainingTopic = z.infer<typeof trainingTopicSchema>;
export type TrainingReaderTopic = TrainingTopic & { id: string };
export const trainingRequirementRefSchema = z.strictObject({
  standardId: z.string().min(1).max(80),
  requirementId: z.string().min(1).max(120),
});
export type TrainingRequirementRef = z.infer<
  typeof trainingRequirementRefSchema
>;
export const trainingUploadSchema = z.strictObject({
  fileName: z
    .string()
    .trim()
    .min(1)
    .max(255)
    .refine(
      value => !/[\\/\x00-\x1f\x7f]/.test(value),
      "Nome de ficheiro inválido / Invalid filename."
    ),
  mimeType: z.enum([
    "application/pdf",
    "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  ]),
  base64: z
    .string()
    .min(4)
    .max(Math.ceil(TRAINING_LIMITS.bytes / 3) * 4),
});
export const trainingCourseInputSchema = z
  .strictObject({
    id: trainingId.optional(),
    expectedVersion: trainingId.optional(),
    title: z.string().trim().min(1).max(255),
    description: z.string().trim().max(4000),
    standardIds: z.array(z.string().min(1).max(80)).min(1).max(30),
    requirementRefs: z.array(trainingRequirementRefSchema).min(1).max(100),
    requiredTopics: z
      .array(z.string().trim().min(1).max(TRAINING_LIMITS.topicLength))
      .min(1)
      .max(TRAINING_LIMITS.topics),
    extractedTopics: z
      .array(trainingTopicSchema)
      .max(TRAINING_LIMITS.topics)
      .optional(),
    presentation: trainingUploadSchema.optional(),
  })
  .superRefine((input, ctx) => {
    const issue = (message: string) =>
      ctx.addIssue({ code: "custom", message });
    if (Boolean(input.id) !== Boolean(input.expectedVersion))
      issue("Versão esperada obrigatória / Expected version required.");
    if (!input.id && !input.presentation)
      issue("Carregue uma apresentação / Upload a presentation.");
    if (
      new Set(input.standardIds).size !== input.standardIds.length ||
      input.standardIds.some(id => !getStandard(id))
    )
      issue(
        "Selecione normas reais do catálogo / Select actual catalog standards."
      );
    if (
      new Set(
        input.requirementRefs.map(
          ref => `${ref.standardId}:${ref.requirementId}`
        )
      ).size !== input.requirementRefs.length ||
      input.requirementRefs.some(
        ref =>
          !input.standardIds.includes(ref.standardId) ||
          !getStandard(ref.standardId)?.requirements.some(
            item => item.id === ref.requirementId
          )
      )
    )
      issue(
        "Selecione requisitos reais das normas associadas / Select actual requirements of linked standards."
      );
    if (input.extractedTopics?.some(topic => topic.source === "required"))
      issue(
        "Tópicos extraídos requerem página ou slide / Extracted topics require a page or slide."
      );
    if (input.presentation && input.extractedTopics !== undefined)
      issue(
        "A extração do upload é feita pelo servidor / Upload extraction is server-owned."
      );
    if (
      input.requiredTopics.length + (input.extractedTopics?.length ?? 0) >
      TRAINING_LIMITS.topics
    )
      issue("Máximo de 100 tópicos no total / Maximum 100 topics in total.");
    if (
      new TextEncoder().encode(JSON.stringify(input.requiredTopics)).length >
      60000
    )
      issue(
        "Tópicos obrigatórios excedem 60 KB UTF-8; divida a formação / Required topics exceed 60 KB UTF-8; split the training."
      );
  });
export type TrainingCourseInput = z.infer<typeof trainingCourseInputSchema>;
export type TrainingCourse = {
  id: number;
  title: string;
  description: string;
  standardIds: string[];
  requirementRefs: TrainingRequirementRef[];
  requiredTopics: string[];
  extractedTopics: TrainingTopic[];
  topics: TrainingReaderTopic[];
  fileName: string;
  mimeType: string;
  version: number;
  digest: string;
  published: boolean;
  updatedAt: Date;
};
export type TrainingProgress = {
  courseId: number;
  version: number;
  topicsRead: string[];
  acknowledgedAt: number | null;
};
export type TrainingCompletion = {
  id: number;
  courseId: number;
  userId: number;
  courseVersion: number;
  titleSnapshot: string;
  nameSnapshot: string | null;
  emailSnapshot: string | null;
  ackStatement: string;
  completedAt: number;
};
export function buildTrainingTopics(
  required: string[],
  extracted: TrainingTopic[]
): TrainingReaderTopic[] {
  return [
    ...extracted.map((topic, index) => ({ ...topic, id: `source:${index}` })),
    ...required.map((text, index) => ({
      text,
      source: "required" as const,
      position: index + 1,
      id: `required:${index}`,
    })),
  ];
}
