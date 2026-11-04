import {
  createHash,
  createHmac,
  randomUUID,
  timingSafeEqual,
} from "node:crypto";
import { TRPCError } from "@trpc/server";
import { and, asc, eq, gt } from "drizzle-orm";
import { z } from "zod";
import {
  standardsTrainingCourses as courses,
  standardsTrainingProgress as progress,
  standardsTrainingCompletions as completions,
  type User,
  type StandardsTrainingCourseRow,
} from "../drizzle/schema";
import { getDb } from "./db";
import { storagePut } from "./storage";
import { extractTrainingPresentation } from "./standards-training-extract";
import { requiresTwoFactorEnrollment } from "../shared/two-factor-policy";
import {
  TRAINING_ACKNOWLEDGEMENTS,
  TRAINING_LIMITS,
  buildTrainingTopics,
  trainingCourseInputSchema,
  trainingTopicSchema,
  trainingRequirementRefSchema,
  type TrainingCourse,
  type TrainingCourseInput,
  type TrainingProgress,
} from "../shared/standards-training";

export type TrainingActor = Pick<
  User,
  "id" | "role" | "accountStatus" | "name" | "fullName" | "email"
>;
const fail = (
  code:
    | "BAD_REQUEST"
    | "FORBIDDEN"
    | "NOT_FOUND"
    | "CONFLICT"
    | "SERVICE_UNAVAILABLE",
  message: string
): never => {
  throw new TRPCError({ code, message });
};
export function assertTrainingActor(actor: TrainingActor, admin = false) {
  if (
    !Number.isSafeInteger(actor.id) ||
    actor.id < 1 ||
    actor.accountStatus !== "active" ||
    (admin && actor.role !== "admin")
  )
    fail("FORBIDDEN", "Sem acesso à formação / Training access forbidden.");
}
async function database() {
  const db = await getDb();
  if (!db)
    return fail(
      "SERVICE_UNAVAILABLE",
      "Base de dados indisponível / Database unavailable."
    );
  return db;
}
function parseCourse(row: StandardsTrainingCourseRow): TrainingCourse {
  const requiredTopics = z
    .array(z.string().min(1).max(1000))
    .min(1)
    .max(100)
    .parse(JSON.parse(row.requiredTopicsJson));
  const extractedTopics = z
    .array(trainingTopicSchema)
    .max(100)
    .parse(JSON.parse(row.extractedTopicsJson));
  if (requiredTopics.length + extractedTopics.length > TRAINING_LIMITS.topics)
    fail(
      "SERVICE_UNAVAILABLE",
      "Conteúdo da formação inválido / Invalid training content."
    );
  return {
    id: row.id,
    title: row.title,
    description: row.description,
    standardIds: z.array(z.string()).parse(JSON.parse(row.standardIdsJson)),
    requirementRefs: z
      .array(trainingRequirementRefSchema)
      .parse(JSON.parse(row.requirementRefsJson)),
    requiredTopics,
    extractedTopics,
    topics: buildTrainingTopics(requiredTopics, extractedTopics),
    fileName: row.fileName,
    mimeType: row.mimeType,
    version: row.version,
    digest: row.digest,
    published: row.published,
    updatedAt: row.updatedAt,
  };
}
/** Publishing is deliberately not part of the immutable content digest. */
export function trainingContentDigest(fields: {
  title: string;
  description: string;
  standardIdsJson: string;
  requirementRefsJson: string;
  requiredTopicsJson: string;
  extractedTopicsJson: string;
  presentationFileKey: string;
  fileName: string;
  mimeType: string;
}) {
  return createHash("sha256")
    .update(
      JSON.stringify([
        fields.title,
        fields.description,
        fields.standardIdsJson,
        fields.requirementRefsJson,
        fields.requiredTopicsJson,
        fields.extractedTopicsJson,
        fields.presentationFileKey,
        fields.fileName,
        fields.mimeType,
      ])
    )
    .digest("hex");
}
export function trainingNextVersion(
  previous: { digest: string; version: number } | undefined,
  digest: string
) {
  return previous ? previous.version + Number(previous.digest !== digest) : 1;
}
export async function saveTrainingCourse(
  actor: TrainingActor,
  input: TrainingCourseInput
) {
  assertTrainingActor(actor, true);
  const fields = trainingCourseInputSchema.parse(input);
  const db = await database();
  // Validate before contacting storage. Keys and extracted default topics never come from a submitted URL.
  const presentation = fields.presentation
    ? await extractTrainingPresentation(fields.presentation)
    : null;
  const extracted = presentation?.topics ?? fields.extractedTopics;
  if (
    fields.requiredTopics.length + (extracted?.length ?? 0) >
    TRAINING_LIMITS.topics
  )
    fail(
      "BAD_REQUEST",
      "Máximo de 100 tópicos no total; divida a formação / Maximum 100 topics in total; split the training."
    );
  let stored: { key: string } | null = null;
  if (presentation)
    stored = await storagePut(
      `standards-training/${randomUUID()}/${presentation.fileDigest}.${presentation.mimeType === "application/pdf" ? "pdf" : "pptx"}`,
      presentation.bytes,
      presentation.mimeType
    );
  return db.transaction(async tx => {
    const [previous] = fields.id
      ? await tx
          .select()
          .from(courses)
          .where(eq(courses.id, fields.id))
          .for("update")
      : [];
    if (fields.id && !previous)
      fail("NOT_FOUND", "Formação não encontrada / Training not found.");
    if (previous && previous.version !== fields.expectedVersion)
      fail(
        "CONFLICT",
        "A formação foi alterada; atualize a página / Training changed; refresh the page."
      );
    const oldTopics = previous ? parseCourse(previous).extractedTopics : [];
    const next = {
      title: fields.title,
      description: fields.description,
      standardIdsJson: JSON.stringify(fields.standardIds),
      requirementRefsJson: JSON.stringify(fields.requirementRefs),
      requiredTopicsJson: JSON.stringify(fields.requiredTopics),
      extractedTopicsJson: JSON.stringify(extracted ?? oldTopics),
      presentationFileKey: stored?.key ?? previous!.presentationFileKey,
      fileName: presentation?.fileName ?? previous!.fileName,
      mimeType: presentation?.mimeType ?? previous!.mimeType,
    };
    if (
      fields.requiredTopics.length + (extracted ?? oldTopics).length >
      TRAINING_LIMITS.topics
    )
      fail("BAD_REQUEST", "Máximo de 100 tópicos / Maximum 100 topics.");
    const digest = trainingContentDigest(next),
      version = trainingNextVersion(previous, digest);
    if (version > 2147483647)
      fail("CONFLICT", "Limite de versões atingido / Version limit reached.");
    const values = {
      ...next,
      digest,
      version,
      published: previous?.digest === digest ? previous.published : false,
      updatedAt: new Date(),
    };
    let id = fields.id;
    if (previous)
      await tx.update(courses).set(values).where(eq(courses.id, previous.id));
    else {
      const result = await tx
        .insert(courses)
        .values({ ...values, createdBy: actor.id });
      id = result[0].insertId;
    }
    const [saved] = await tx
      .select()
      .from(courses)
      .where(eq(courses.id, id!))
      .limit(1);
    return parseCourse(saved);
  });
}
export async function publishTrainingCourse(
  actor: TrainingActor,
  courseId: number,
  version: number,
  published: boolean
) {
  assertTrainingActor(actor, true);
  const db = await database();
  return db.transaction(async tx => {
    const [row] = await tx
      .select()
      .from(courses)
      .where(eq(courses.id, courseId))
      .for("update");
    if (!row)
      fail("NOT_FOUND", "Formação não encontrada / Training not found.");
    if (row.version !== version)
      fail("CONFLICT", "Versão desatualizada / Outdated version.");
    parseCourse(row);
    await tx
      .update(courses)
      .set({ published, updatedAt: new Date() })
      .where(eq(courses.id, courseId));
    return { courseId, version, published };
  });
}
export async function listTrainingCourses(
  actor: TrainingActor,
  admin: boolean,
  afterId = 0
) {
  assertTrainingActor(actor, admin);
  const db = await database();
  const rows = await db
    .select()
    .from(courses)
    .where(
      and(
        gt(courses.id, afterId),
        admin ? undefined : eq(courses.published, true)
      )
    )
    .orderBy(asc(courses.id))
    .limit(51);
  return {
    items: rows.slice(0, 50).map(parseCourse),
    nextCursor: rows.length > 50 ? rows[49].id : null,
  };
}
const stageSecret = process.env.JWT_SECRET || randomUUID(); // Ephemeral fallback invalidates tokens on restart, not authentication.
type Stage = {
  user: number;
  course: number;
  version: number;
  topic: string;
  expires: number;
};
export function createTrainingStage(stage: Stage) {
  const payload = Buffer.from(JSON.stringify(stage)).toString("base64url");
  return `${payload}.${createHmac("sha256", stageSecret).update(payload).digest("base64url")}`;
}
export function verifyTrainingStage(
  token: string,
  userId: number,
  courseId: number,
  version: number,
  topicId: string,
  now = Date.now()
) {
  try {
    const [payload, signature, extra] = token.split(".");
    if (!payload || !signature || extra) throw new Error();
    const actual = Buffer.from(signature, "base64url"),
      expected = createHmac("sha256", stageSecret).update(payload).digest();
    if (actual.length !== expected.length || !timingSafeEqual(actual, expected))
      throw new Error();
    const stage: Stage = JSON.parse(
      Buffer.from(payload, "base64url").toString()
    );
    if (
      stage.user !== userId ||
      stage.course !== courseId ||
      stage.version !== version ||
      stage.topic !== topicId ||
      stage.expires <= now ||
      stage.expires > now + 30 * 60 * 1000
    )
      throw new Error();
  } catch {
    fail(
      "CONFLICT",
      "Etapa inválida ou expirada; reabra a formação / Invalid or expired stage; reopen training."
    );
  }
}
export function validateTrainingReadSequence(
  topics: { id: string }[],
  read: string[]
) {
  if (
    read.length > topics.length ||
    read.some((id, index) => id !== topics[index].id)
  )
    fail(
      "CONFLICT",
      "Progresso de leitura inválido / Invalid reading progress."
    );
  return topics[read.length]?.id ?? null;
}
function progressState(
  courseId: number,
  version: number,
  row?: typeof progress.$inferSelect
): TrainingProgress {
  return {
    courseId,
    version,
    topicsRead: row
      ? z.array(z.string()).max(100).parse(JSON.parse(row.topicsReadJson))
      : [],
    acknowledgedAt: row?.acknowledgedAt ?? null,
  };
}
function stageFor(
  userId: number,
  course: TrainingCourse,
  state: TrainingProgress
) {
  const next = validateTrainingReadSequence(course.topics, state.topicsRead);
  return next
    ? createTrainingStage({
        user: userId,
        course: course.id,
        version: course.version,
        topic: next,
        expires: Date.now() + 30 * 60 * 1000,
      })
    : null;
}
export async function readTrainingCourse(
  actor: TrainingActor,
  courseId: number,
  admin = false
) {
  assertTrainingActor(actor, admin);
  const db = await database();
  return db.transaction(async tx => {
    const [row] = await tx
      .select()
      .from(courses)
      .where(eq(courses.id, courseId))
      .for("share");
    if (!row || (!admin && !row.published))
      fail(
        "NOT_FOUND",
        "Formação publicada não encontrada / Published training not found."
      );
    const course = parseCourse(row);
    const [saved] = await tx
      .select()
      .from(progress)
      .where(
        and(
          eq(progress.courseId, courseId),
          eq(progress.userId, actor.id),
          eq(progress.version, course.version)
        )
      )
      .limit(1);
    const state = progressState(courseId, course.version, saved);
    return {
      course,
      progress: state,
      stageToken: stageFor(actor.id, course, state),
      downloadUrl: `/api/storage/object/${row.presentationFileKey}`,
    };
  });
}
export async function advanceTrainingTopic(
  actor: TrainingActor,
  input: {
    courseId: number;
    version: number;
    topicId: string;
    stageToken: string;
  }
) {
  assertTrainingActor(actor);
  verifyTrainingStage(
    input.stageToken,
    actor.id,
    input.courseId,
    input.version,
    input.topicId
  );
  const db = await database();
  return db.transaction(async tx => {
    const [row] = await tx
      .select()
      .from(courses)
      .where(eq(courses.id, input.courseId))
      .for("update");
    if (!row?.published)
      fail(
        "NOT_FOUND",
        "Formação publicada não encontrada / Published training not found."
      );
    if (row.version !== input.version)
      fail(
        "CONFLICT",
        "Nova versão disponível; reabra a formação / New version available; reopen training."
      );
    const course = parseCourse(row),
      key = and(
        eq(progress.courseId, row.id),
        eq(progress.userId, actor.id),
        eq(progress.version, row.version)
      );
    const [saved] = await tx.select().from(progress).where(key).limit(1);
    const state = progressState(row.id, row.version, saved),
      next = validateTrainingReadSequence(course.topics, state.topicsRead);
    if (next === input.topicId) {
      state.topicsRead.push(input.topicId);
      const value = {
        courseId: row.id,
        userId: actor.id,
        version: row.version,
        topicsReadJson: JSON.stringify(state.topicsRead),
        updatedAt: new Date(),
      };
      await tx
        .insert(progress)
        .values(value)
        .onDuplicateKeyUpdate({
          set: {
            topicsReadJson: value.topicsReadJson,
            updatedAt: value.updatedAt,
          },
        });
    } else if (state.topicsRead.at(-1) !== input.topicId)
      fail(
        "CONFLICT",
        "Leia os tópicos pela ordem apresentada / Read topics in the displayed order."
      );
    return { progress: state, stageToken: stageFor(actor.id, course, state) };
  });
}
export async function completeTrainingCourse(
  actor: TrainingActor,
  input: {
    courseId: number;
    version: number;
    language: "pt" | "en";
    acknowledgement: string;
  }
) {
  assertTrainingActor(actor);
  if (input.acknowledgement !== TRAINING_ACKNOWLEDGEMENTS[input.language])
    fail(
      "BAD_REQUEST",
      "Confirmação explícita obrigatória / Explicit acknowledgement required."
    );
  const db = await database();
  return db.transaction(async tx => {
    // Same lock used by edits and NEXT: no outdated finish, races or on-behalf writes.
    const [row] = await tx
      .select()
      .from(courses)
      .where(eq(courses.id, input.courseId))
      .for("update");
    if (!row?.published)
      fail(
        "NOT_FOUND",
        "Formação publicada não encontrada / Published training not found."
      );
    if (row.version !== input.version)
      fail(
        "CONFLICT",
        "Versão desatualizada; reabra a formação / Outdated version; reopen training."
      );
    const key = and(
      eq(progress.courseId, row.id),
      eq(progress.userId, actor.id),
      eq(progress.version, row.version)
    );
    const [saved] = await tx.select().from(progress).where(key).limit(1);
    const course = parseCourse(row),
      state = progressState(row.id, row.version, saved);
    if (
      !saved ||
      validateTrainingReadSequence(course.topics, state.topicsRead) !== null
    )
      fail(
        "CONFLICT",
        "Leia e confirme todos os tópicos antes de concluir / Read and confirm every topic before completion."
      );
    const completionKey = and(
      eq(completions.courseId, row.id),
      eq(completions.userId, actor.id),
      eq(completions.courseVersion, row.version)
    );
    const [existing] = await tx
      .select()
      .from(completions)
      .where(completionKey)
      .limit(1);
    if (existing) return existing;
    const completedAt = Date.now();
    await tx.insert(completions).values({
      courseId: row.id,
      userId: actor.id,
      courseVersion: row.version,
      titleSnapshot: row.title,
      nameSnapshot: actor.fullName || actor.name || null,
      emailSnapshot: actor.email || null,
      ackStatement: input.acknowledgement,
      completedAt,
    });
    await tx
      .update(progress)
      .set({ acknowledgedAt: completedAt, updatedAt: new Date(completedAt) })
      .where(key);
    const [completion] = await tx
      .select()
      .from(completions)
      .where(completionKey)
      .limit(1);
    return completion;
  });
}
export async function listTrainingCompletions(
  actor: TrainingActor,
  admin: boolean,
  afterId = 0,
  courseId?: number
) {
  assertTrainingActor(actor, admin);
  const db = await database();
  const rows = await db
    .select()
    .from(completions)
    .where(
      and(
        gt(completions.id, afterId),
        admin ? undefined : eq(completions.userId, actor.id),
        courseId ? eq(completions.courseId, courseId) : undefined
      )
    )
    .orderBy(asc(completions.id))
    .limit(201);
  return {
    items: rows.slice(0, 200),
    nextCursor: rows.length > 200 ? rows[199].id : null,
  };
}
export function trainingCsvCell(value: unknown) {
  let text = String(value ?? "");
  if (/^[\s\u0000-\u001f]*[=+\-@]/.test(text) || /^[\t\r\n]/.test(text))
    text = `'${text}`;
  return `"${text.replace(/"/g, '""')}"`;
}
export function trainingCompletionsCsv(
  rows: (typeof completions.$inferSelect)[]
) {
  return (
    "\uFEFF" +
    [
      [
        "ID",
        "Course ID",
        "User ID",
        "Course",
        "Name",
        "Email",
        "Version",
        "Completed UTC",
        "Acknowledgement",
      ],
      ...rows.map(row => [
        row.id,
        row.courseId,
        row.userId,
        row.titleSnapshot,
        row.nameSnapshot,
        row.emailSnapshot,
        row.courseVersion,
        new Date(row.completedAt).toISOString(),
        row.ackStatement,
      ]),
    ]
      .map(row => row.map(trainingCsvCell).join(","))
      .join("\r\n") +
    "\r\n"
  );
}
/** Parent must dispatch standards-training/ keys here BEFORE any generic grants. */
export async function canReadStandardsTrainingObject(
  user: User,
  key: string
): Promise<boolean> {
  if (
    user.accountStatus !== "active" ||
    user.mustChangePassword ||
    requiresTwoFactorEnrollment(user) ||
    !Number.isSafeInteger(user.id) ||
    user.id < 1 ||
    !key.startsWith("standards-training/") ||
    key.length > 500 ||
    !/^[A-Za-z0-9][A-Za-z0-9._/-]*$/.test(key) ||
    key.split("/").some(part => part === "." || part === "..")
  )
    return false;
  const db = await getDb();
  if (!db) return false;
  const rows = await db
    .select({
      published: courses.published,
      fileKey: courses.presentationFileKey,
    })
    .from(courses)
    .where(eq(courses.presentationFileKey, key))
    .limit(2);
  return (
    rows.length === 1 &&
    rows[0].fileKey === key &&
    (user.role === "admin" || rows[0].published)
  );
}
