import { useEffect, useId, useState } from "react";
import {
  BookOpen,
  CheckCircle2,
  Download,
  FileUp,
  GraduationCap,
  Loader2,
  Plus,
  ShieldCheck,
} from "lucide-react";
import { toast } from "sonner";
import { trpc } from "@/lib/trpc";
import { useLanguage } from "@/contexts/LanguageContext";
import { standardsTrainingText } from "@/lib/standards-training-text";
import { STANDARD_CATALOG } from "@shared/standards-catalog";
import {
  TRAINING_ACKNOWLEDGEMENTS,
  TRAINING_LIMITS,
  trainingCourseInputSchema,
  type TrainingCourse,
  type TrainingTopic,
  type TrainingRequirementRef,
} from "@shared/standards-training";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import "./standards-training.css";

type TrainingTab = "learn" | "manage" | "history" | "report";
function ErrorMessage({ error }: { error: unknown }) {
  const { language } = useLanguage();
  return (
    <p className="std-training-error" role="alert">
      {error instanceof Error
        ? error.message
        : standardsTrainingText(language)("error")}
    </p>
  );
}
export async function trainingBrowserUpload(file: File) {
  const isPdf = file.name.toLowerCase().endsWith(".pdf"),
    isPptx = file.name.toLowerCase().endsWith(".pptx");
  if ((!isPdf && !isPptx) || file.size > TRAINING_LIMITS.bytes || !file.size)
    throw new Error("PDF/PPTX: ≤12 MB");
  const base64 = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("PDF/PPTX"));
    reader.onload = () => {
      const result = String(reader.result);
      resolve(result.slice(result.indexOf(",") + 1));
    };
    reader.readAsDataURL(file);
  });
  return {
    fileName: file.name,
    mimeType: isPdf
      ? ("application/pdf" as const)
      : ("application/vnd.openxmlformats-officedocument.presentationml.presentation" as const),
    base64,
  };
}
function TrainingEditor({
  course,
  onClose,
  onSaved,
}: {
  course?: TrainingCourse;
  onClose: () => void;
  onSaved: () => Promise<unknown>;
}) {
  const { language } = useLanguage(),
    t = standardsTrainingText(language),
    id = useId();
  const [title, setTitle] = useState(course?.title ?? ""),
    [description, setDescription] = useState(course?.description ?? "");
  const [standardIds, setStandardIds] = useState(course?.standardIds ?? []),
    [refs, setRefs] = useState<TrainingRequirementRef[]>(
      course?.requirementRefs ?? []
    );
  const [required, setRequired] = useState(
      course?.requiredTopics.join("\n") ?? ""
    ),
    [topics, setTopics] = useState<TrainingTopic[]>(
      course?.extractedTopics ?? []
    );
  const [upload, setUpload] =
      useState<Awaited<ReturnType<typeof trainingBrowserUpload>>>(),
    [busy, setBusy] = useState(false),
    [error, setError] = useState<unknown>();
  const save = trpc.standardsTraining.save.useMutation(),
    extract = trpc.standardsTraining.extract.useMutation();
  async function chooseFile(file?: File) {
    if (!file) return;
    setBusy(true);
    setError(undefined);
    setUpload(undefined);
    try {
      const input = await trainingBrowserUpload(file);
      const result = await extract.mutateAsync(input);
      setUpload(input);
      setTopics(result.topics);
    } catch (cause) {
      setError(cause instanceof Error ? cause : new Error(t("fileError")));
    } finally {
      setBusy(false);
    }
  }
  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (busy) return;
    const input = {
      ...(course ? { id: course.id, expectedVersion: course.version } : {}),
      title,
      description,
      standardIds,
      requirementRefs: refs,
      requiredTopics: required
        .split("\n")
        .map(text => text.trim())
        .filter(Boolean),
      ...(upload ? { presentation: upload } : { extractedTopics: topics }),
    };
    const valid = trainingCourseInputSchema.safeParse(input);
    if (
      !valid.success ||
      input.requiredTopics.length + topics.length > TRAINING_LIMITS.topics
    ) {
      setError(
        new Error(
          valid.success
            ? t("validation")
            : valid.error.issues[0]?.message || t("validation")
        )
      );
      return;
    }
    setBusy(true);
    setError(undefined);
    try {
      await save.mutateAsync(valid.data);
      await onSaved();
      toast.success(t("saved"));
      onClose();
    } catch (cause) {
      setError(cause);
    } finally {
      setBusy(false);
    }
  }
  function toggleStandard(standardId: string, checked: boolean) {
    setStandardIds(ids =>
      checked ? [...ids, standardId] : ids.filter(item => item !== standardId)
    );
    if (!checked)
      setRefs(value => value.filter(ref => ref.standardId !== standardId));
  }
  return (
    <form
      className="std-training-editor"
      onSubmit={event => void submit(event)}
    >
      <h3>{t(course ? "edit" : "new")}</h3>
      <p className="std-training-muted">{t("immutable")}</p>
      <fieldset disabled={busy} className="std-training-fields">
        <label htmlFor={`${id}-title`}>
          {t("courseTitle")}
          <Input
            id={`${id}-title`}
            value={title}
            onChange={event => setTitle(event.target.value)}
            maxLength={255}
            required
          />
        </label>
        <label htmlFor={`${id}-description`}>
          {t("description")}
          <Textarea
            id={`${id}-description`}
            value={description}
            onChange={event => setDescription(event.target.value)}
            maxLength={4000}
            rows={3}
          />
        </label>
        <div>
          <label htmlFor={`${id}-file`}>{t("file")}</label>
          <Input
            id={`${id}-file`}
            type="file"
            accept=".pdf,.pptx,application/pdf,application/vnd.openxmlformats-officedocument.presentationml.presentation"
            onChange={event => void chooseFile(event.target.files?.[0])}
          />
          <p className="std-training-muted">{t("fileHint")}</p>
          {course && (
            <p>
              {t("currentFile")}: {course.fileName}
            </p>
          )}
          {upload && (
            <p>
              <FileUp aria-hidden className="size-4 inline" /> {upload.fileName}
            </p>
          )}
        </div>
        <fieldset>
          <legend>{t("standards")}</legend>
          <div className="std-training-options">
            {STANDARD_CATALOG.map(standard => (
              <label key={standard.id}>
                <input
                  type="checkbox"
                  checked={standardIds.includes(standard.id)}
                  onChange={event =>
                    toggleStandard(standard.id, event.target.checked)
                  }
                />
                <span>
                  {standard.code} — {standard.title[language]}
                </span>
              </label>
            ))}
          </div>
        </fieldset>
        <fieldset>
          <legend>{t("requirements")}</legend>
          <p className="std-training-muted">{t("mappingHint")}</p>
          <div className="std-training-options std-training-references">
            {STANDARD_CATALOG.filter(standard =>
              standardIds.includes(standard.id)
            ).flatMap(standard =>
              standard.requirements.map(requirement => {
                const selected = refs.some(
                  ref =>
                    ref.standardId === standard.id &&
                    ref.requirementId === requirement.id
                );
                return (
                  <label key={`${standard.id}:${requirement.id}`}>
                    <input
                      type="checkbox"
                      checked={selected}
                      onChange={event =>
                        setRefs(value =>
                          event.target.checked
                            ? [
                                ...value,
                                {
                                  standardId: standard.id,
                                  requirementId: requirement.id,
                                },
                              ]
                            : value.filter(
                                ref =>
                                  ref.standardId !== standard.id ||
                                  ref.requirementId !== requirement.id
                              )
                        )
                      }
                    />
                    <span>
                      {standard.code} · {requirement.clause} —{" "}
                      {requirement.title[language]}
                    </span>
                  </label>
                );
              })
            )}
          </div>
        </fieldset>
        <label htmlFor={`${id}-required`}>
          {t("required")}
          <Textarea
            id={`${id}-required`}
            value={required}
            onChange={event => setRequired(event.target.value)}
            rows={5}
            maxLength={101000}
            required
          />
          <span className="std-training-muted">{t("bulletsHint")}</span>
        </label>
        <fieldset>
          <legend>
            {t("extracted")} ({topics.length})
          </legend>
          <p className="std-training-muted">{t("extractHint")}</p>
          <div className="std-training-extracted">
            {topics.map((topic, index) => (
              <div className="std-training-extracted-row" key={index}>
                <label htmlFor={`${id}-topic-${index}`}>
                  {t(topic.source === "page" ? "page" : "slide")}{" "}
                  {topic.position}
                  <Textarea
                    id={`${id}-topic-${index}`}
                    value={topic.text}
                    maxLength={1000}
                    rows={2}
                    readOnly={!!upload}
                    onChange={event =>
                      setTopics(value =>
                        value.map((item, i) =>
                          i === index
                            ? { ...item, text: event.target.value }
                            : item
                        )
                      )
                    }
                  />
                </label>
                {!upload && (
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() =>
                      setTopics(value => value.filter((_, i) => i !== index))
                    }
                  >
                    {t("remove")}
                  </Button>
                )}
              </div>
            ))}
          </div>
        </fieldset>
      </fieldset>
      {!!error && <ErrorMessage error={error} />}
      <div className="std-training-actions">
        <Button
          type="button"
          variant="outline"
          disabled={busy}
          onClick={onClose}
        >
          {t("cancel")}
        </Button>
        <Button type="submit" disabled={busy}>
          {busy && <Loader2 className="size-4 animate-spin" aria-hidden />}
          {t(busy ? "loading" : "save")}
        </Button>
      </div>
    </form>
  );
}
function TrainingReader({
  courseId,
  onClose,
}: {
  courseId: number;
  onClose: () => void;
}) {
  const { language } = useLanguage(),
    t = standardsTrainingText(language);
  const reader = trpc.standardsTraining.read.useQuery(
    { courseId },
    { retry: false, refetchOnWindowFocus: true }
  );
  const next = trpc.standardsTraining.next.useMutation(),
    complete = trpc.standardsTraining.complete.useMutation();
  const [ack, setAck] = useState(false),
    [error, setError] = useState<unknown>(),
    [busy, setBusy] = useState(false);
  const data = reader.data,
    topic = data?.course.topics[data.progress.topicsRead.length];
  useEffect(() => {
    setAck(false);
  }, [data?.course.version]);
  async function advance() {
    if (!data || !topic || !data.stageToken || busy) return;
    setBusy(true);
    setError(undefined);
    try {
      await next.mutateAsync({
        courseId,
        version: data.course.version,
        topicId: topic.id,
        stageToken: data.stageToken,
      });
      await reader.refetch({ throwOnError: true });
      setAck(false);
    } catch (cause) {
      setError(cause);
    } finally {
      setBusy(false);
    }
  }
  async function finish() {
    if (!data || !ack || topic || busy) return;
    setBusy(true);
    setError(undefined);
    try {
      await complete.mutateAsync({
        courseId,
        version: data.course.version,
        language,
        acknowledgement: TRAINING_ACKNOWLEDGEMENTS[language],
      });
      await reader.refetch({ throwOnError: true });
      setAck(false);
    } catch (cause) {
      setError(cause);
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="std-training-reader">
      <Button variant="outline" onClick={onClose}>
        {t("back")}
      </Button>
      {reader.isLoading && <p role="status">{t("loading")}</p>}
      {reader.error && (
        <>
          <ErrorMessage error={reader.error} />
          <Button onClick={() => void reader.refetch()}>{t("retry")}</Button>
        </>
      )}
      {data && (
        <>
          <header className="std-training-reader-heading">
            <div>
              <h3>{data.course.title}</h3>
              <p className="std-training-muted">
                {t("version")} {data.course.version} · {data.course.fileName}
              </p>
            </div>
            <Button asChild variant="outline">
              <a
                href={data.downloadUrl}
                target="_blank"
                rel="noopener noreferrer"
                download
              >
                <Download aria-hidden className="size-4" />
                {t("download")}
              </a>
            </Button>
          </header>
          <p className="whitespace-pre-wrap">{data.course.description}</p>
          <div className="std-training-progress">
            <span>
              {t("progress")}: {data.progress.topicsRead.length} /{" "}
              {data.course.topics.length}
            </span>
            <progress
              value={data.progress.topicsRead.length}
              max={data.course.topics.length}
              aria-label={t("progress")}
            />
          </div>
          {topic ? (
            <article
              className="std-training-topic"
              aria-live="polite"
              key={`${data.course.version}:${topic.id}`}
            >
              <span className="std-training-source">
                {t(topic.source === "required" ? "required" : topic.source)}{" "}
                {topic.position}
              </span>
              <h4>
                {t("topic")} {data.progress.topicsRead.length + 1} /{" "}
                {data.course.topics.length}
              </h4>
              <p>{topic.text}</p>
              <Button
                disabled={busy || !data.stageToken}
                onClick={() => void advance()}
              >
                {busy && (
                  <Loader2 aria-hidden className="size-4 animate-spin" />
                )}
                {t("next")}
              </Button>
            </article>
          ) : data.progress.acknowledgedAt ? (
            <p className="std-training-completed" role="status">
              <CheckCircle2 aria-hidden className="size-5" />
              {t("completed")} ·{" "}
              {new Date(data.progress.acknowledgedAt).toLocaleString(
                language === "pt" ? "pt-PT" : "en-GB"
              )}
            </p>
          ) : (
            <div className="std-training-ack">
              <label>
                <input
                  type="checkbox"
                  checked={ack}
                  onChange={event => setAck(event.target.checked)}
                  disabled={busy}
                />
                {TRAINING_ACKNOWLEDGEMENTS[language]}
              </label>
              <Button disabled={!ack || busy} onClick={() => void finish()}>
                {t("complete")}
              </Button>
            </div>
          )}
          <details className="std-training-all">
            <summary>
              {t("extracted")} / {t("required")}
            </summary>
            {data.course.topics.map(item => (
              <div key={item.id}>
                <strong>
                  {t(item.source === "required" ? "required" : item.source)}{" "}
                  {item.position}
                </strong>
                <p>{item.text}</p>
              </div>
            ))}
          </details>
        </>
      )}
      {!!error && <ErrorMessage error={error} />}
    </section>
  );
}
function TrainingCatalog({ admin }: { admin: boolean }) {
  const { language } = useLanguage(),
    t = standardsTrainingText(language);
  const [afterId, setAfterId] = useState(0),
    [editor, setEditor] = useState<TrainingCourse | "new" | null>(null),
    [reading, setReading] = useState<number | null>(null),
    [error, setError] = useState<unknown>(),
    [busy, setBusy] = useState(false);
  const list = trpc.standardsTraining.list.useQuery(
      { afterId },
      { enabled: !admin, retry: false }
    ),
    adminList = trpc.standardsTraining.adminList.useQuery(
      { afterId },
      { enabled: admin, retry: false }
    );
  const query = admin ? adminList : list,
    publish = trpc.standardsTraining.publish.useMutation();
  async function toggle(course: TrainingCourse) {
    if (busy) return;
    setBusy(true);
    setError(undefined);
    try {
      await publish.mutateAsync({
        courseId: course.id,
        version: course.version,
        published: !course.published,
      });
      await query.refetch({ throwOnError: true });
    } catch (cause) {
      setError(cause);
    } finally {
      setBusy(false);
    }
  }
  if (reading !== null)
    return (
      <TrainingReader
        key={reading}
        courseId={reading}
        onClose={() => setReading(null)}
      />
    );
  if (editor)
    return (
      <TrainingEditor
        key={editor === "new" ? "new" : `${editor.id}:${editor.version}`}
        course={editor === "new" ? undefined : editor}
        onClose={() => setEditor(null)}
        onSaved={() => query.refetch({ throwOnError: true })}
      />
    );
  return (
    <div>
      {admin && (
        <div className="std-training-actions">
          <Button onClick={() => setEditor("new")}>
            <Plus className="size-4" aria-hidden />
            {t("new")}
          </Button>
        </div>
      )}
      {query.isLoading && <p role="status">{t("loading")}</p>}
      {query.error && (
        <>
          <ErrorMessage error={query.error} />
          <Button onClick={() => void query.refetch()}>{t("retry")}</Button>
        </>
      )}
      {query.data?.items.length === 0 && (
        <div className="std-training-empty">
          <BookOpen aria-hidden className="size-8" />
          <p>{t(admin ? "emptyAdmin" : "empty")}</p>
        </div>
      )}
      <div className="std-training-grid">
        {query.data?.items.map(course => (
          <article className="std-training-card" key={course.id}>
            <div className="std-training-card-top">
              <GraduationCap aria-hidden className="size-5" />
              <span
                className={
                  course.published
                    ? "std-training-badge"
                    : "std-training-badge is-draft"
                }
              >
                {t(course.published ? "published" : "draft")}
              </span>
            </div>
            <h3>{course.title}</h3>
            <p className="std-training-muted whitespace-pre-wrap">
              {course.description}
            </p>
            <p>
              {t("version")} {course.version} · {course.topics.length}{" "}
              {t("topic").toLowerCase()}
            </p>
            <div className="std-training-tags">
              {course.standardIds.map(id => (
                <span key={id}>
                  {STANDARD_CATALOG.find(item => item.id === id)?.code ?? id}
                </span>
              ))}
            </div>
            <div className="std-training-actions">
              {admin ? (
                <>
                  <Button
                    variant="outline"
                    disabled={busy}
                    onClick={() => setEditor(course)}
                  >
                    {t("edit")}
                  </Button>
                  <Button disabled={busy} onClick={() => void toggle(course)}>
                    {t(course.published ? "unpublish" : "publish")}
                  </Button>
                </>
              ) : (
                <Button onClick={() => setReading(course.id)}>
                  <BookOpen className="size-4" aria-hidden />
                  {t("open")}
                </Button>
              )}
            </div>
          </article>
        ))}
      </div>
      {!!error && <ErrorMessage error={error} />}
      <div className="std-training-actions">
        {afterId > 0 && (
          <Button variant="outline" onClick={() => setAfterId(0)}>
            {t("back")}
          </Button>
        )}
        {query.data?.nextCursor != null && (
          <Button
            variant="outline"
            onClick={() => setAfterId(query.data!.nextCursor!)}
          >
            {t("more")}
          </Button>
        )}
      </div>
    </div>
  );
}
function TrainingHistory({ admin }: { admin: boolean }) {
  const { language } = useLanguage(),
    t = standardsTrainingText(language);
  const [afterId, setAfterId] = useState(0),
    [busy, setBusy] = useState(false),
    [error, setError] = useState<unknown>();
  const own = trpc.standardsTraining.myCompletions.useQuery(
      { afterId },
      { enabled: !admin, retry: false }
    ),
    report = trpc.standardsTraining.report.useQuery(
      { afterId },
      { enabled: admin, retry: false }
    );
  const query = admin ? report : own,
    exporter = trpc.standardsTraining.exportCsv.useMutation();
  async function exportCsv() {
    if (busy) return;
    setBusy(true);
    setError(undefined);
    try {
      let cursor = afterId,
        count = 0,
        csv = "",
        remaining: number | null = null;
      do {
        const page = await exporter.mutateAsync({ afterId: cursor });
        csv += csv ? page.csv.replace(/^\uFEFF[^\r\n]*\r\n/, "") : page.csv;
        count += page.count;
        remaining = page.nextCursor;
        cursor = page.nextCursor ?? 0;
      } while (remaining !== null && count < 10000);
      const url = URL.createObjectURL(
        new Blob([csv], { type: "text/csv;charset=utf-8" })
      );
      const link = document.createElement("a");
      link.href = url;
      link.download = `training-completions-${new Date().toISOString().slice(0, 10)}.csv`;
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      if (remaining !== null) {
        setAfterId(remaining);
        toast.warning(t("exportLimit"));
      }
    } catch (cause) {
      setError(cause);
    } finally {
      setBusy(false);
    }
  }
  return (
    <section>
      {admin && (
        <div className="std-training-actions">
          <Button
            variant="outline"
            disabled={busy}
            onClick={() => void exportCsv()}
          >
            <Download aria-hidden className="size-4" />
            {t(busy ? "loading" : "export")}
          </Button>
        </div>
      )}
      {query.isLoading && <p role="status">{t("loading")}</p>}
      {query.error && (
        <>
          <ErrorMessage error={query.error} />
          <Button onClick={() => void query.refetch()}>{t("retry")}</Button>
        </>
      )}
      {query.data?.items.length === 0 && (
        <p className="std-training-empty">{t("emptyHistory")}</p>
      )}
      {query.data && query.data.items.length > 0 && (
        <div className="std-training-table-wrap">
          <table className="std-training-table">
            <thead>
              <tr>
                <th>{t("course")}</th>
                {admin && (
                  <>
                    <th>{t("name")}</th>
                    <th>{t("email")}</th>
                  </>
                )}
                <th>{t("version")}</th>
                <th>{t("date")}</th>
              </tr>
            </thead>
            <tbody>
              {query.data.items.map(row => (
                <tr key={row.id}>
                  <td>{row.titleSnapshot}</td>
                  {admin && (
                    <>
                      <td>{row.nameSnapshot ?? "—"}</td>
                      <td>{row.emailSnapshot ?? "—"}</td>
                    </>
                  )}
                  <td>{row.courseVersion}</td>
                  <td>
                    {new Date(row.completedAt).toLocaleString(
                      language === "pt" ? "pt-PT" : "en-GB"
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {!!error && <ErrorMessage error={error} />}
      <div className="std-training-actions">
        {afterId > 0 && (
          <Button variant="outline" onClick={() => setAfterId(0)}>
            {t("back")}
          </Button>
        )}
        {query.data?.nextCursor != null && (
          <Button
            variant="outline"
            onClick={() => setAfterId(query.data!.nextCursor!)}
          >
            {t("more")}
          </Button>
        )}
      </div>
    </section>
  );
}
/** Ready for both Standards' Training slot and /standards-training. No ISO workspace. */
export function StandardsTraining({
  className = "",
}: { className?: string } = {}) {
  const { language } = useLanguage(),
    t = standardsTrainingText(language),
    [tab, setTab] = useState<TrainingTab>("learn");
  const access = trpc.standardsTraining.access.useQuery(undefined, {
    retry: false,
  });
  const tabs: TrainingTab[] = access.data?.canManage
    ? ["learn", "manage", "history", "report"]
    : ["learn", "history"];
  return (
    <section className={`std-training ${className}`} aria-label={t("title")}>
      <header className="std-training-heading">
        <span className="std-training-icon">
          <GraduationCap aria-hidden />
        </span>
        <div>
          <h2>{t("title")}</h2>
          <p>{t("subtitle")}</p>
        </div>
      </header>
      <p className="std-training-boundary">
        <ShieldCheck aria-hidden className="size-4" />
        {t("boundary")}
      </p>
      {access.isLoading ? (
        <p role="status">{t("loading")}</p>
      ) : access.error ? (
        <>
          <ErrorMessage error={access.error} />
          <p>{t("noAccess")}</p>
          <Button onClick={() => void access.refetch()}>{t("retry")}</Button>
        </>
      ) : (
        <>
          <div
            className="std-training-tabs"
            role="group"
            aria-label={t("title")}
          >
            {tabs.map(item => (
              <Button
                key={item}
                variant={tab === item ? "default" : "outline"}
                aria-pressed={tab === item}
                onClick={() => setTab(item)}
              >
                {t(item)}
              </Button>
            ))}
          </div>
          {tab === "learn" && <TrainingCatalog key="learn" admin={false} />}
          {tab === "manage" && access.data?.canManage && (
            <TrainingCatalog key="manage" admin />
          )}
          {tab === "history" && <TrainingHistory key="history" admin={false} />}
          {tab === "report" && access.data?.canManage && (
            <TrainingHistory key="report" admin />
          )}
        </>
      )}
    </section>
  );
}
export default StandardsTraining;
