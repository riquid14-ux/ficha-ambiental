import { beforeEach, describe, expect, it, vi } from "vitest";
import { MySqlDialect } from "drizzle-orm/mysql-core";
import {
  TRAINING_ACKNOWLEDGEMENTS,
  buildTrainingTopics,
  trainingCourseInputSchema,
} from "../shared/standards-training";
import { STANDARD_CATALOG } from "../shared/standards-catalog";
const mocks = vi.hoisted(() => ({
  getDb: vi.fn(),
  put: vi.fn(),
  extract: vi.fn(),
}));
vi.mock("./db", () => ({ getDb: mocks.getDb }));
vi.mock("./storage", () => ({ storagePut: mocks.put }));
vi.mock("./standards-training-extract", () => ({
  extractTrainingPresentation: mocks.extract,
}));
import {
  advanceTrainingTopic,
  assertTrainingActor,
  canReadStandardsTrainingObject,
  completeTrainingCourse,
  createTrainingStage,
  listTrainingCompletions,
  publishTrainingCourse,
  readTrainingCourse,
  saveTrainingCourse,
  trainingCompletionsCsv,
  trainingContentDigest,
  trainingCsvCell,
  trainingNextVersion,
  validateTrainingReadSequence,
  verifyTrainingStage,
} from "./standards-training-data";
import {
  standardsTrainingCourses,
  standardsTrainingProgress,
  standardsTrainingCompletions,
  type User,
} from "../drizzle/schema";
const actor = {
  id: 778,
  role: "ee" as const,
  accountStatus: "active",
  name: "Synthetic learner",
  fullName: null,
  email: "synthetic@example.invalid",
};
const admin = { ...actor, id: 779, role: "admin" as const };
const input = {
  title: "Synthetic training",
  description: "Synthetic source",
  standardIds: [STANDARD_CATALOG[0].id],
  requirementRefs: [
    {
      standardId: STANDARD_CATALOG[0].id,
      requirementId: STANDARD_CATALOG[0].requirements[0].id,
    },
  ],
  requiredTopics: ["Required synthetic bullet"],
};
const row = () => ({
  id: 881,
  ...input,
  standardIdsJson: JSON.stringify(input.standardIds),
  requirementRefsJson: JSON.stringify(input.requirementRefs),
  requiredTopicsJson: JSON.stringify(input.requiredTopics),
  extractedTopicsJson: JSON.stringify([
    { text: "Synthetic slide paragraph", source: "slide", position: 1 },
  ]),
  presentationFileKey: "standards-training/synthetic/source.pdf",
  fileName: "source.pdf",
  mimeType: "application/pdf",
  version: 2,
  digest: "a".repeat(64),
  published: true,
  createdBy: admin.id,
  createdAt: new Date(),
  updatedAt: new Date(),
});
function fakeDatabase(replies: unknown[][]) {
  const selections: { table: unknown; where: any; lock?: string }[] = [],
    writes: { table: unknown; value: any; where?: any }[] = [];
  const db: any = {
    select: vi.fn(() => {
      const selection: any = {};
      selections.push(selection);
      const chain: any = {
        from: (table: unknown) => {
          selection.table = table;
          return chain;
        },
        where: (where: any) => {
          selection.where = where;
          return chain;
        },
        for: (lock: string) => {
          selection.lock = lock;
          return chain;
        },
        orderBy: () => chain,
        limit: () => chain,
        then: (resolve: any, reject: any) =>
          Promise.resolve(replies.shift() ?? []).then(resolve, reject),
      };
      return chain;
    }),
    insert: (table: unknown) => ({
      values: (value: unknown) => {
        writes.push({ table, value });
        const promise: any = Promise.resolve([{ insertId: 881 }]);
        promise.onDuplicateKeyUpdate = () => promise;
        return promise;
      },
    }),
    update: (table: unknown) => ({
      set: (value: unknown) => ({
        where: (where: unknown) => {
          writes.push({ table, value, where });
          return Promise.resolve();
        },
      }),
    }),
    transaction: vi.fn((fn: any) => fn(db)),
  };
  mocks.getDb.mockResolvedValue(db);
  return { db, selections, writes };
}
const progress = (ids: string[]) => ({
  courseId: 881,
  userId: actor.id,
  version: 2,
  topicsReadJson: JSON.stringify(ids),
  acknowledgedAt: null,
  updatedAt: new Date(),
});
const completion = () => ({
  id: 996,
  courseId: 881,
  userId: actor.id,
  courseVersion: 2,
  titleSnapshot: input.title,
  nameSnapshot: actor.name,
  emailSnapshot: actor.email,
  ackStatement: TRAINING_ACKNOWLEDGEMENTS.pt,
  completedAt: 2000000000000,
});
beforeEach(() => vi.clearAllMocks());
describe("training catalog contract", () => {
  it("requires real catalog mappings, presentation on create, mandatory topics and limits", () => {
    const editing = {
      ...input,
      id: 881,
      expectedVersion: 2,
      extractedTopics: [],
    };
    expect(trainingCourseInputSchema.safeParse(editing).success).toBe(true);
    expect(trainingCourseInputSchema.safeParse({ ...input }).success).toBe(
      false
    );
    expect(
      trainingCourseInputSchema.safeParse({
        ...editing,
        standardIds: ["invented"],
      }).success
    ).toBe(false);
    expect(
      trainingCourseInputSchema.safeParse({
        ...editing,
        requirementRefs: [
          { ...input.requirementRefs[0], requirementId: "invented" },
        ],
      }).success
    ).toBe(false);
    expect(
      trainingCourseInputSchema.safeParse({ ...editing, requiredTopics: [] })
        .success
    ).toBe(false);
    expect(
      trainingCourseInputSchema.safeParse({
        ...editing,
        requiredTopics: ["x".repeat(1001)],
      }).success
    ).toBe(false);
    expect(
      trainingCourseInputSchema.safeParse({
        ...editing,
        requiredTopics: Array(101).fill("bullet"),
      }).success
    ).toBe(false);
    expect(
      trainingCourseInputSchema.safeParse({ ...editing, userId: 99 }).success
    ).toBe(false);
  });
  it("orders source content before required bullets and validates exact read prefix", () => {
    const topics = buildTrainingTopics(
      ["Required"],
      [{ text: "Source", source: "page", position: 3 }]
    );
    expect(topics.map(topic => topic.id)).toEqual(["source:0", "required:0"]);
    expect(validateTrainingReadSequence(topics, [])).toBe("source:0");
    expect(validateTrainingReadSequence(topics, ["source:0"])).toBe(
      "required:0"
    );
    expect(
      validateTrainingReadSequence(topics, ["source:0", "required:0"])
    ).toBeNull();
    expect(() =>
      validateTrainingReadSequence(topics, ["required:0"])
    ).toThrow();
    expect(() =>
      validateTrainingReadSequence(topics, ["source:0", "source:0"])
    ).toThrow();
  });
  it("only exact admin role writes and active accounts access", () => {
    expect(() => assertTrainingActor(actor)).not.toThrow();
    expect(() =>
      assertTrainingActor({ ...actor, role: "ee_partner" })
    ).not.toThrow();
    for (const role of ["dono_obra", "ee", "pm", "raa"])
      expect(() =>
        assertTrainingActor({ ...actor, role: role as User["role"] }, true)
      ).toThrow();
    expect(() =>
      assertTrainingActor({ ...admin, accountStatus: "pending" }, true)
    ).toThrow();
    expect(() => assertTrainingActor(admin, true)).not.toThrow();
  });
  it("digest changes content, not published state; unchanged content keeps version", () => {
    const previous = row(),
      digest = trainingContentDigest(previous);
    expect(
      trainingContentDigest({ ...previous, published: false } as any)
    ).toBe(digest);
    expect(
      trainingContentDigest({ ...previous, requiredTopicsJson: '["changed"]' })
    ).not.toBe(digest);
    expect(trainingNextVersion({ digest, version: 2 }, digest)).toBe(2);
    expect(trainingNextVersion({ digest, version: 2 }, "changed")).toBe(3);
    expect(trainingNextVersion(undefined, digest)).toBe(1);
  });
});
describe("training stage authorization", () => {
  it("binds user, course, version, topic, expiration and signature", () => {
    const now = Date.now(),
      token = createTrainingStage({
        user: actor.id,
        course: 881,
        version: 2,
        topic: "source:0",
        expires: now + 60000,
      });
    expect(() =>
      verifyTrainingStage(token, actor.id, 881, 2, "source:0", now)
    ).not.toThrow();
    expect(() =>
      verifyTrainingStage(token, actor.id + 1, 881, 2, "source:0", now)
    ).toThrow();
    expect(() =>
      verifyTrainingStage(token, actor.id, 882, 2, "source:0", now)
    ).toThrow();
    expect(() =>
      verifyTrainingStage(token, actor.id, 881, 3, "source:0", now)
    ).toThrow();
    expect(() =>
      verifyTrainingStage(token, actor.id, 881, 2, "required:0", now)
    ).toThrow();
    expect(() =>
      verifyTrainingStage(`${token}x`, actor.id, 881, 2, "source:0", now)
    ).toThrow();
    expect(() =>
      verifyTrainingStage(token, actor.id, 881, 2, "source:0", now + 60000)
    ).toThrow();
  });
  it("file opening does not write progress or completion", async () => {
    const mock = fakeDatabase([[row()], []]);
    const result = await readTrainingCourse(actor, 881);
    expect(result.progress.topicsRead).toEqual([]);
    expect(result.stageToken).toBeTruthy();
    expect(mock.writes).toHaveLength(0);
    expect(mock.selections[0].lock).toBe("share");
    const sql = new MySqlDialect().sqlToQuery(mock.selections[1].where);
    expect(sql.sql).toContain("userId");
    expect(sql.params).toContain(actor.id);
  });
  it("does not expose unpublished training to learners", async () => {
    fakeDatabase([[{ ...row(), published: false }]]);
    await expect(readTrainingCourse(actor, 881)).rejects.toThrow();
  });
  it("NEXT advances only the current stage under course update lock", async () => {
    const mock = fakeDatabase([[row()], []]);
    const stageToken = createTrainingStage({
      user: actor.id,
      course: 881,
      version: 2,
      topic: "source:0",
      expires: Date.now() + 60000,
    });
    const result = await advanceTrainingTopic(actor, {
      courseId: 881,
      version: 2,
      topicId: "source:0",
      stageToken,
    });
    expect(result.progress.topicsRead).toEqual(["source:0"]);
    expect(mock.selections[0].lock).toBe("update");
    expect(mock.writes[0].table).toBe(standardsTrainingProgress);
    expect(mock.writes[0].value.userId).toBe(actor.id);
    expect(
      mock.writes.every(write => write.table !== standardsTrainingCompletions)
    ).toBe(true);
  });
  it("rejects outdated NEXT and incomplete completion", async () => {
    fakeDatabase([[{ ...row(), version: 3 }]]);
    const stageToken = createTrainingStage({
      user: actor.id,
      course: 881,
      version: 2,
      topic: "source:0",
      expires: Date.now() + 60000,
    });
    await expect(
      advanceTrainingTopic(actor, {
        courseId: 881,
        version: 2,
        topicId: "source:0",
        stageToken,
      })
    ).rejects.toThrow();
    fakeDatabase([[row()], [progress(["source:0"])]]);
    await expect(
      completeTrainingCourse(actor, {
        courseId: 881,
        version: 2,
        language: "pt",
        acknowledgement: TRAINING_ACKNOWLEDGEMENTS.pt,
      })
    ).rejects.toThrow();
  });
  it("requires explicit exact acknowledgement and current version", async () => {
    await expect(
      completeTrainingCourse(actor, {
        courseId: 881,
        version: 2,
        language: "pt",
        acknowledgement: "yes",
      })
    ).rejects.toThrow();
    fakeDatabase([[{ ...row(), version: 3 }]]);
    await expect(
      completeTrainingCourse(actor, {
        courseId: 881,
        version: 2,
        language: "pt",
        acknowledgement: TRAINING_ACKNOWLEDGEMENTS.pt,
      })
    ).rejects.toThrow();
  });
  it("is idempotent after full read and preserves original identity/time snapshot", async () => {
    const original = completion(),
      mock = fakeDatabase([
        [row()],
        [progress(["source:0", "required:0"])],
        [original],
      ]);
    const result = await completeTrainingCourse(
      { ...actor, name: "Later synthetic name" },
      {
        courseId: 881,
        version: 2,
        language: "pt",
        acknowledgement: TRAINING_ACKNOWLEDGEMENTS.pt,
      }
    );
    expect(result).toEqual(original);
    expect(mock.writes).toHaveLength(0);
  });
  it("creates only authenticated user's completion snapshot", async () => {
    const original = completion(),
      mock = fakeDatabase([
        [row()],
        [progress(["source:0", "required:0"])],
        [],
        [original],
      ]);
    await completeTrainingCourse(actor, {
      courseId: 881,
      version: 2,
      language: "pt",
      acknowledgement: TRAINING_ACKNOWLEDGEMENTS.pt,
    });
    expect(mock.writes[0].table).toBe(standardsTrainingCompletions);
    expect(mock.writes[0].value.userId).toBe(actor.id);
    expect(mock.writes[0].value.emailSnapshot).toBe(actor.email);
    expect(mock.writes[1].table).toBe(standardsTrainingProgress);
  });
  it("lists only own completion rows for non-admin and forbids all-user report", async () => {
    const mock = fakeDatabase([[completion()]]);
    await listTrainingCompletions(actor, false);
    expect(
      new MySqlDialect().sqlToQuery(mock.selections[0].where).params
    ).toContain(actor.id);
    await expect(listTrainingCompletions(actor, true)).rejects.toThrow();
  });
});
describe("immutable content writes", () => {
  it("content update increments version and unpublishes without deleting completion history", async () => {
    const before = row(),
      after = {
        ...before,
        title: "Updated training",
        version: 3,
        published: false,
      };
    const mock = fakeDatabase([[before], [after]]);
    const result = await saveTrainingCourse(admin, {
      ...input,
      id: 881,
      expectedVersion: 2,
      title: after.title,
      extractedTopics: [],
    });
    expect(result.version).toBe(3);
    expect(result.published).toBe(false);
    expect(mock.selections[0].lock).toBe("update");
    expect(mock.writes).toHaveLength(1);
    expect(mock.writes[0].table).toBe(standardsTrainingCourses);
  });
  it("publish refuses stale version and never changes version", async () => {
    fakeDatabase([[row()]]);
    await expect(publishTrainingCourse(admin, 881, 1, true)).rejects.toThrow();
    const mock = fakeDatabase([[row()]]);
    await publishTrainingCourse(admin, 881, 2, false);
    expect(mock.writes[0].value.version).toBeUndefined();
    expect(mock.writes[0].value.published).toBe(false);
  });
});
describe("storage confidentiality and CSV safety", () => {
  const user = {
    ...actor,
    createdAt: new Date(),
    totpEnabled: 1,
    mustChangePassword: 0,
  } as User;
  it("requires exact single persisted key and learner published state", async () => {
    const mock = fakeDatabase([
      [{ published: true, fileKey: row().presentationFileKey }],
    ]);
    expect(
      await canReadStandardsTrainingObject(user, row().presentationFileKey)
    ).toBe(true);
    expect(
      new MySqlDialect().sqlToQuery(mock.selections[0].where).params
    ).toEqual([row().presentationFileKey]);
    fakeDatabase([[{ published: false, fileKey: row().presentationFileKey }]]);
    expect(
      await canReadStandardsTrainingObject(user, row().presentationFileKey)
    ).toBe(false);
    fakeDatabase([
      [{ published: true, fileKey: row().presentationFileKey.toUpperCase() }],
    ]);
    expect(
      await canReadStandardsTrainingObject(user, row().presentationFileKey)
    ).toBe(false);
    fakeDatabase([[]]);
    expect(
      await canReadStandardsTrainingObject(
        user,
        "standards-training/guessed/source.pdf"
      )
    ).toBe(false);
    fakeDatabase([
      [
        { published: true, fileKey: row().presentationFileKey },
        { published: true, fileKey: row().presentationFileKey },
      ],
    ]);
    expect(
      await canReadStandardsTrainingObject(user, row().presentationFileKey)
    ).toBe(false);
  });
  it("admin may access persisted draft; inactive, unsafe and password-restricted accounts cannot", async () => {
    fakeDatabase([[{ published: false, fileKey: row().presentationFileKey }]]);
    expect(
      await canReadStandardsTrainingObject(
        { ...user, role: "admin" },
        row().presentationFileKey
      )
    ).toBe(true);
    expect(
      await canReadStandardsTrainingObject(
        { ...user, accountStatus: "pending" },
        row().presentationFileKey
      )
    ).toBe(false);
    expect(
      await canReadStandardsTrainingObject(
        { ...user, mustChangePassword: 1 },
        row().presentationFileKey
      )
    ).toBe(false);
    expect(
      await canReadStandardsTrainingObject(
        user,
        "standards-training/../secret.pdf"
      )
    ).toBe(false);
    expect(await canReadStandardsTrainingObject(user, "other/key.pdf")).toBe(
      false
    );
  });
  it("escapes CSV formula injection, delimiters, quotes and includes true snapshots", () => {
    for (const value of ["=1+1", "+cmd", "-1", "@SUM(1)", "  =1", "\tformula"])
      expect(trainingCsvCell(value)).toMatch(/^"'/);
    expect(trainingCsvCell('A,"B"')).toBe('"A,""B"""');
    const csv = trainingCompletionsCsv([
      { ...completion(), nameSnapshot: "=MALICIOUS()" },
    ]);
    expect(csv).toContain("'=MALICIOUS()");
    expect(csv).toContain(actor.email);
    expect(csv).toContain("Acknowledgement");
  });
});
