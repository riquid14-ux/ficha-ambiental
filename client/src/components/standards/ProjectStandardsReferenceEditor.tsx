import React, { useState } from "react";
import { Plus, Settings2, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { trpc } from "@/lib/trpc";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { matrixGuidance } from "@shared/project-standards-guidance";
import {
  emptyMatrixCell,
  matrixCellKey,
  matrixLeedColumnKey,
  matrixRowLabel,
  type MatrixColumn,
  type MatrixRow,
  type MatrixWorkspace,
} from "@shared/project-standards-matrix";
import {
  projectDefinitionText,
  projectReferenceContentSchema,
  type ProjectReferenceContent,
} from "@shared/project-standards-definitions";
import { projectStandardsText } from "@/lib/project-standards-text";

type Props = {
  workspace: MatrixWorkspace;
  projectId: number;
  projectCode: string;
  row: MatrixRow;
  column: MatrixColumn;
  language: "pt" | "en";
  onSaved: () => Promise<unknown> | void;
  disabled?: boolean;
};

export default function ProjectStandardsReferenceEditor(props: Props) {
  const [open, setOpen] = useState(false);
  if (!props.workspace.canConfigure) return null;
  return (
    <>
      <Button
        type="button"
        variant="outline"
        disabled={
          props.disabled ||
          (props.column.kind === "leed" && !props.workspace.leed)
        }
        onClick={() => setOpen(true)}
      >
        <Settings2 size={16} />
        {projectDefinitionText(props.language, "referenceEditor")}
      </Button>
      {open && <ReferenceDialog {...props} onClose={() => setOpen(false)} />}
    </>
  );
}
function ReferenceDialog({
  workspace,
  projectId,
  projectCode,
  row,
  column,
  language,
  onSaved,
  onClose,
}: Props & { onClose: () => void }) {
  const tx = (key: Parameters<typeof projectDefinitionText>[1]) =>
    projectDefinitionText(language, key);
  const old = (key: Parameters<typeof projectStandardsText>[1]) =>
    projectStandardsText(language, key);
  const columnKey =
    column.kind === "leed"
      ? matrixLeedColumnKey(
          workspace.leed?.id ?? null,
          workspace.leed?.leedSystem ?? null
        )
      : column.id;
  const key = matrixCellKey(row.id, columnKey);
  const definition = workspace.config.referenceDefinitions?.[key];
  const [locale, setLocale] = useState(language);
  const loaded = (lang: "pt" | "en"): ProjectReferenceContent => {
    const { suggested: _suggested, ...content } = matrixGuidance(
      row,
      column,
      workspace.cells[key] || emptyMatrixCell(),
      projectCode,
      workspace.leed?.leedSystem ?? null,
      lang,
      definition
    );
    return structuredClone(content);
  };
  const [content, setContent] = useState(() => loaded(language));
  const [dirty, setDirty] = useState(false);
  const [error, setError] = useState("");
  const save = trpc.projectStandards.saveReference.useMutation({
    onError: error => setError(error.message),
  });
  const patch = (next: ProjectReferenceContent) => {
    if (!save.isPending) {
      setContent(next);
      setDirty(true);
      setError("");
    }
  };
  const lines = (value: string) => value.split(/\r?\n/);
  const close = () => {
    if (!save.isPending && (!dirty || window.confirm(old("dirtyConfirm"))))
      onClose();
  };
  async function persist(reset = false) {
    if (save.isPending) return;
    const clean = (documents: string[]) =>
      documents.map(document => document.trim()).filter(Boolean);
    const parsed = projectReferenceContentSchema.safeParse({
      ...content,
      documents: clean(content.documents),
      checks: content.checks.map(check => ({
        ...check,
        documents: clean(check.documents),
      })),
    });
    if (!reset && !parsed.success) {
      setError(tx("invalid"));
      return;
    }
    if (reset && !window.confirm(tx("resetConfirm"))) return;
    try {
      await save.mutateAsync({
        projectId,
        expectedRevision: workspace.revision,
        rowId: row.id,
        columnId: column.id,
        certificationId: workspace.leed?.id ?? null,
        certificationSystem: workspace.leed?.leedSystem ?? null,
        language: locale,
        content: reset ? null : parsed.success ? parsed.data : null,
      });
      await onSaved();
      onClose();
      toast.success(tx("saved"));
    } catch {
      /* Keep entered information and mutation error visible. */
    }
  }
  return (
    <Dialog
      open
      onOpenChange={open => {
        if (!open) close();
      }}
    >
      <DialogContent className="psm-dialog">
        <DialogHeader>
          <DialogTitle>
            {tx("referenceEditor")} · {matrixRowLabel(row, language)} ·{" "}
            {column.label}
          </DialogTitle>
          <DialogDescription>{tx("referenceHelp")}</DialogDescription>
        </DialogHeader>
        <fieldset disabled={save.isPending} className="psm-cell-form">
          <label>
            {tx("language")}
            <select
              value={locale}
              onChange={event => {
                if (dirty && !window.confirm(old("dirtyConfirm"))) return;
                const next = event.target.value as "pt" | "en";
                setLocale(next);
                setContent(loaded(next));
                setDirty(false);
                setError("");
              }}
            >
              <option value="pt">PT</option>
              <option value="en">EN</option>
            </select>
          </label>
          <p className="psm-note">
            {definition?.[locale] ? tx("projectOverride") : tx("catalogue")}
          </p>
          <label>
            {tx("scope")}
            <Textarea
              value={content.scope}
              maxLength={2000}
              onChange={event =>
                patch({ ...content, scope: event.target.value })
              }
            />
          </label>
          <label>
            {old("reference")}
            <Input
              value={content.reference}
              maxLength={1000}
              onChange={event =>
                patch({ ...content, reference: event.target.value })
              }
            />
          </label>
          <h3>{tx("checks")}</h3>
          {content.checks.map((check, index) => {
            const update = (value: Partial<typeof check>) =>
              patch({
                ...content,
                checks: content.checks.map((item, i) =>
                  i === index ? { ...item, ...value } : item
                ),
              });
            return (
              <section
                className="psm-numeric-record psm-cell-form"
                key={check.id}
              >
                <label>
                  {tx("title")}
                  <Input
                    value={check.title}
                    maxLength={200}
                    onChange={event => update({ title: event.target.value })}
                  />
                </label>
                <label>
                  {tx("detail")}
                  <Textarea
                    value={check.detail}
                    rows={5}
                    maxLength={5000}
                    onChange={event => update({ detail: event.target.value })}
                  />
                </label>
                <label>
                  {old("reference")}
                  <Input
                    value={check.reference}
                    maxLength={1000}
                    onChange={event =>
                      update({ reference: event.target.value })
                    }
                  />
                </label>
                <label>
                  {tx("documents")}
                  <Textarea
                    value={check.documents.join("\n")}
                    onChange={event =>
                      update({ documents: lines(event.target.value) })
                    }
                  />
                </label>
                <Button
                  type="button"
                  variant="ghost"
                  onClick={() =>
                    patch({
                      ...content,
                      checks: content.checks.filter((_, i) => i !== index),
                    })
                  }
                >
                  <Trash2 size={16} />
                  {tx("remove")}
                </Button>
              </section>
            );
          })}
          <Button
            type="button"
            variant="outline"
            disabled={content.checks.length >= 30}
            onClick={() =>
              patch({
                ...content,
                checks: [
                  ...content.checks,
                  {
                    id: `project-${crypto.randomUUID()}`,
                    title: "",
                    detail: "",
                    reference: "",
                    documents: [],
                  },
                ],
              })
            }
          >
            <Plus size={16} />
            {tx("addCheck")}
          </Button>
          <label>
            {tx("documents")}
            <Textarea
              value={content.documents.join("\n")}
              onChange={event =>
                patch({ ...content, documents: lines(event.target.value) })
              }
            />
          </label>
          <h3>{tx("sources")}</h3>
          {content.sources.map((source, index) => (
            <div key={index} className="psm-cell-form">
              <label>
                {tx("sourceTitle")}
                <Input
                  value={source.title}
                  maxLength={200}
                  onChange={event =>
                    patch({
                      ...content,
                      sources: content.sources.map((item, i) =>
                        i === index
                          ? { ...item, title: event.target.value }
                          : item
                      ),
                    })
                  }
                />
              </label>
              <label>
                {old("source")}
                <Input
                  type="url"
                  value={source.url}
                  maxLength={2048}
                  onChange={event =>
                    patch({
                      ...content,
                      sources: content.sources.map((item, i) =>
                        i === index
                          ? { ...item, url: event.target.value }
                          : item
                      ),
                    })
                  }
                />
              </label>
              <Button
                type="button"
                variant="ghost"
                onClick={() =>
                  patch({
                    ...content,
                    sources: content.sources.filter((_, i) => i !== index),
                  })
                }
              >
                {tx("remove")}
              </Button>
            </div>
          ))}
          <Button
            type="button"
            variant="outline"
            disabled={content.sources.length >= 30}
            onClick={() =>
              patch({
                ...content,
                sources: [...content.sources, { title: "", url: "" }],
              })
            }
          >
            <Plus size={16} />
            {tx("addSource")}
          </Button>
        </fieldset>
        {error && (
          <p role="alert" className="psm-error">
            {error}
          </p>
        )}
        <div className="psm-dialog-actions">
          {definition?.[locale] && (
            <Button
              type="button"
              variant="outline"
              disabled={save.isPending}
              onClick={() => void persist(true)}
            >
              {tx("reset")}
            </Button>
          )}
          <Button
            type="button"
            variant="outline"
            disabled={save.isPending}
            onClick={close}
          >
            {tx("cancel")}
          </Button>
          <Button
            type="button"
            disabled={save.isPending || !dirty}
            onClick={() => void persist()}
          >
            {tx(save.isPending ? "saving" : "save")}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
