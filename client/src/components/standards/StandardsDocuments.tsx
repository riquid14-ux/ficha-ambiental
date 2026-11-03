import { useState } from "react";
import {
  ExternalLink,
  FileSearch,
  FolderOpen,
  Link2,
  Loader2,
  Pencil,
  Plus,
  Save,
  X,
} from "lucide-react";
import { toast } from "sonner";
import type {
  StandardDefinition,
  StandardEvidence,
  StandardFamily,
  StandardRequirement,
} from "@shared/standards-types";
import { STANDARD_FAMILIES } from "@shared/standards-types";
import { relatedRequirements } from "@shared/standards-progress";
import { trpc } from "@/lib/trpc";
import { useLanguage } from "@/contexts/LanguageContext";
import { standardFamilyText, standardsText } from "@/lib/standards-ui-text";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  dateInput,
  dateTimestamp,
  DocumentLink,
  EmptyState,
  evidenceIsCurrent,
  isSafeHttps,
  localDate,
} from "./StandardsPrimitives";

type DocumentDraft = {
  id?: number;
  projectId: number | null;
  title: string;
  familyKey: StandardFamily;
  sourceUrl: string;
  sourceSystem: string;
  version: string;
  owner: string;
  expiry: string;
};
function DocumentEditor({
  projectId,
  document,
  onClose,
  onSaved,
}: {
  projectId: number | null;
  document?: StandardEvidence;
  onClose: () => void;
  onSaved: () => Promise<unknown>;
}) {
  const { language } = useLanguage();
  const text = standardsText(language);
  const [draft, setDraft] = useState<DocumentDraft>(() => ({
    id: document?.id,
    projectId,
    title: document?.title || "",
    familyKey: document?.familyKey || "document-control",
    sourceUrl: document?.sourceUrl || "",
    sourceSystem: document?.sourceSystem || "",
    version: document?.version || "",
    owner: document?.owner || "",
    expiry: dateInput(document?.validUntil),
  }));
  const [error, setError] = useState(false);
  const save = trpc.standards.saveEvidence.useMutation();
  const valid =
    draft.title.trim().length >= 3 &&
    draft.sourceSystem.trim().length > 0 &&
    isSafeHttps(draft.sourceUrl.trim());
  function update<K extends keyof DocumentDraft>(
    key: K,
    value: DocumentDraft[K]
  ) {
    setDraft(previous => ({ ...previous, [key]: value }));
    setError(false);
  }
  async function persist() {
    if (projectId !== null || !valid || save.isPending) return;
    setError(false);
    try {
      await save.mutateAsync({
        id: draft.id,
        projectId: null,
        title: draft.title.trim(),
        familyKey: draft.familyKey,
        sourceUrl: draft.sourceUrl.trim(),
        sourceSystem: draft.sourceSystem.trim(),
        version: draft.version.trim() || null,
        owner: draft.owner.trim() || null,
        validUntil: dateTimestamp(draft.expiry),
      });
      await onSaved();
      toast.success(text("documentSaved"));
      onClose();
    } catch {
      setError(true);
    }
  }
  return (
    <Dialog
      open
      onOpenChange={open => {
        if (!open && !save.isPending) onClose();
      }}
    >
      <DialogContent
        showCloseButton={false}
        className="standards-document-dialog sm:max-w-2xl"
        onInteractOutside={e => {
          if (save.isPending) e.preventDefault();
        }}
      >
        <DialogHeader>
          <div className="flex justify-between gap-4">
            <DialogTitle className="flex items-center gap-2 text-xl">
              <Link2 className="size-5 text-primary" />
              {text(document ? "editDocument" : "registerDocument")}
            </DialogTitle>
            <DialogClose asChild>
              <Button
                variant="ghost"
                size="icon"
                disabled={save.isPending}
                aria-label={text("close")}
              >
                <X className="size-4" />
              </Button>
            </DialogClose>
          </div>
          <DialogDescription className="leading-6">
            {text("corporateScope")} · {text("documentsIntro")}
          </DialogDescription>
        </DialogHeader>
        <form
          onSubmit={e => {
            e.preventDefault();
            void persist();
          }}
          className="space-y-5"
        >
          <fieldset
            disabled={save.isPending}
            className="grid gap-4 sm:grid-cols-2"
          >
            <div className="sm:col-span-2">
              <label
                className="standards-field-label"
                htmlFor="standards-doc-title"
              >
                {text("documentTitle")}
              </label>
              <Input
                id="standards-doc-title"
                required
                maxLength={255}
                value={draft.title}
                onChange={e => update("title", e.target.value)}
              />
            </div>
            <div className="sm:col-span-2">
              <label
                className="standards-field-label"
                htmlFor="standards-doc-family"
              >
                {text("family")}
              </label>
              <select
                id="standards-doc-family"
                className="standards-select w-full"
                value={draft.familyKey}
                onChange={e =>
                  update("familyKey", e.target.value as StandardFamily)
                }
              >
                {STANDARD_FAMILIES.map(family => (
                  <option key={family} value={family}>
                    {standardFamilyText[family][language]}
                  </option>
                ))}
              </select>
            </div>
            <div className="sm:col-span-2">
              <label
                className="standards-field-label"
                htmlFor="standards-doc-url"
              >
                {text("sourceUrl")}
              </label>
              <Input
                id="standards-doc-url"
                type="url"
                required
                maxLength={2000}
                placeholder={text("sourceUrlPlaceholder")}
                value={draft.sourceUrl}
                onChange={e => update("sourceUrl", e.target.value)}
              />
            </div>
            <div>
              <label
                className="standards-field-label"
                htmlFor="standards-doc-system"
              >
                {text("sourceSystem")}
              </label>
              <Input
                id="standards-doc-system"
                required
                maxLength={100}
                placeholder={text("sourceSystemPlaceholder")}
                value={draft.sourceSystem}
                onChange={e => update("sourceSystem", e.target.value)}
              />
            </div>
            <div>
              <label
                className="standards-field-label"
                htmlFor="standards-doc-version"
              >
                {text("version")}
              </label>
              <Input
                id="standards-doc-version"
                maxLength={100}
                value={draft.version}
                onChange={e => update("version", e.target.value)}
              />
            </div>
            <div>
              <label
                className="standards-field-label"
                htmlFor="standards-doc-owner"
              >
                {text("owner")}
              </label>
              <Input
                id="standards-doc-owner"
                maxLength={200}
                value={draft.owner}
                onChange={e => update("owner", e.target.value)}
              />
            </div>
            <div>
              <label
                className="standards-field-label"
                htmlFor="standards-doc-expiry"
              >
                {text("expiry")}
              </label>
              <Input
                id="standards-doc-expiry"
                type="date"
                value={draft.expiry}
                onChange={e => update("expiry", e.target.value)}
              />
            </div>
          </fieldset>
          {!valid && (
            <p className="text-xs leading-6 text-muted-foreground">
              {text("invalidDocument")}
            </p>
          )}
          {error && (
            <p role="alert" className="text-sm text-destructive">
              {text("saveError")}
            </p>
          )}
          <div className="flex justify-end gap-2 border-t pt-4">
            <Button
              type="button"
              variant="outline"
              onClick={onClose}
              disabled={save.isPending}
            >
              {text("cancel")}
            </Button>
            <Button type="submit" disabled={!valid || save.isPending}>
              {save.isPending ? (
                <Loader2 className="size-4 animate-spin" />
              ) : (
                <Save className="size-4" />
              )}
              {text(save.isPending ? "saving" : "documentSave")}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function StandardsDocuments({
  projectId,
  catalog,
  evidence,
  canWrite,
  onSaved,
  onRequirement,
}: {
  projectId: number | null;
  catalog: StandardDefinition[];
  evidence: StandardEvidence[];
  canWrite: boolean;
  onSaved: () => Promise<unknown>;
  onRequirement: (
    standard: StandardDefinition,
    requirement: StandardRequirement,
    tab?: "review" | "analysis"
  ) => void;
}) {
  const { language } = useLanguage();
  const text = standardsText(language);
  const [editor, setEditor] = useState<StandardEvidence | "new" | null>(null);
  const [expanded, setExpanded] = useState<number | null>(null);
  const [family, setFamily] = useState("all");
  const scopeEvidence = evidence.filter(item => item.projectId === projectId);
  const groups = STANDARD_FAMILIES.filter(
    key => family === "all" || family === key
  )
    .map(key => ({
      key,
      documents: scopeEvidence.filter(item => item.familyKey === key),
    }))
    .filter(group => group.documents.length);
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h2 className="text-xl font-semibold tracking-tight">
            {text("documents")}
          </h2>
          <p className="mt-2 max-w-3xl text-sm leading-6 text-muted-foreground">
            {text("documentsIntro")}
          </p>
        </div>
        {canWrite && (
          <Button onClick={() => setEditor("new")}>
            <Plus className="size-4" />
            {text("registerDocument")}
          </Button>
        )}
      </div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <label className="flex items-center gap-3 text-sm">
          <span className="text-muted-foreground">{text("family")}</span>
          <select
            className="standards-select"
            value={family}
            onChange={e => setFamily(e.target.value)}
          >
            <option value="all">{text("documents")}</option>
            {STANDARD_FAMILIES.map(key => (
              <option key={key} value={key}>
                {standardFamilyText[key][language]}
              </option>
            ))}
          </select>
        </label>
        <span className="text-xs text-muted-foreground">
          {scopeEvidence.length} {text("registeredDocs")}
        </span>
      </div>
      {!scopeEvidence.length ? (
        <EmptyState
          title={text("documentEmpty")}
          description={text("documentEmptyHint")}
        >
          {canWrite && (
            <Button variant="outline" onClick={() => setEditor("new")}>
              <Plus className="size-4" />
              {text("registerDocument")}
            </Button>
          )}
        </EmptyState>
      ) : !groups.length ? (
        <EmptyState title={text("documentEmpty")} />
      ) : (
        groups.map(group => {
          const related = relatedRequirements(catalog, group.key);
          return (
            <section key={group.key} className="standards-document-group">
              <header className="flex flex-wrap items-center justify-between gap-3 border-b p-5">
                <h3 className="flex items-center gap-3 font-semibold">
                  <FolderOpen aria-hidden className="size-5 text-primary" />
                  {standardFamilyText[group.key][language]}
                  <Badge variant="secondary">{group.documents.length}</Badge>
                </h3>
                <span className="text-xs text-muted-foreground">
                  {text("potentialReuse", { count: related.length })}
                </span>
              </header>
              <div>
                {group.documents.map(item => (
                  <article
                    key={item.id}
                    className="border-b p-5 last:border-b-0"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-4">
                      <div className="min-w-0 flex-1">
                        <DocumentLink evidence={item}>
                          <span className="font-semibold">{item.title}</span>
                          <ExternalLink aria-hidden className="size-3.5" />
                        </DocumentLink>
                        <p className="mt-1.5 break-all text-xs text-muted-foreground">
                          {item.sourceUrl}
                        </p>
                        <div className="mt-3 flex flex-wrap gap-x-5 gap-y-2 text-xs text-muted-foreground">
                          <span>{item.sourceSystem}</span>
                          <span>
                            {text("version")}:{" "}
                            <strong className="font-medium text-foreground">
                              {item.version || "—"}
                            </strong>
                          </span>
                          <span>
                            {text("owner")}:{" "}
                            <strong className="font-medium text-foreground">
                              {item.owner || text("unassigned")}
                            </strong>
                          </span>
                          <span
                            className={
                              !evidenceIsCurrent(item)
                                ? "text-amber-700 dark:text-amber-300"
                                : ""
                            }
                          >
                            {item.validUntil
                              ? `${text(evidenceIsCurrent(item) ? "expiry" : "expired")}: ${localDate(item.validUntil, language)}`
                              : text("noExpiry")}
                          </span>
                        </div>
                      </div>
                      <div className="flex gap-2">
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() =>
                            setExpanded(expanded === item.id ? null : item.id)
                          }
                          aria-expanded={expanded === item.id}
                        >
                          <FileSearch className="size-4" />
                          {text("relatedRequirements")}
                        </Button>
                        {canWrite && (
                          <Button
                            variant="ghost"
                            size="icon"
                            aria-label={text("editDocument")}
                            onClick={() => setEditor(item)}
                          >
                            <Pencil className="size-4" />
                          </Button>
                        )}
                      </div>
                    </div>
                    {expanded === item.id && (
                      <div className="mt-5 rounded-xl border bg-muted/15 p-4">
                        <p className="mb-3 text-xs leading-5 text-muted-foreground">
                          {text("reuseNote")}
                        </p>
                        <div className="grid gap-2 lg:grid-cols-2">
                          {related.map(({ standardId, code, requirement }) => {
                            const standard = catalog.find(
                              s => s.id === standardId
                            )!;
                            return (
                              <div
                                key={`${standardId}-${requirement.id}`}
                                className="rounded-lg border bg-card p-3"
                              >
                                <p className="standards-kicker text-primary">
                                  {code}
                                </p>
                                <button
                                  className="mt-1 text-left text-sm font-medium hover:text-primary hover:underline"
                                  onClick={() =>
                                    onRequirement(standard, requirement)
                                  }
                                >
                                  {requirement.title[language]}
                                </button>
                                {canWrite && (
                                  <Button
                                    variant="ghost"
                                    size="sm"
                                    className="mt-2 h-7 px-0 text-xs"
                                    onClick={() =>
                                      onRequirement(
                                        standard,
                                        requirement,
                                        "analysis"
                                      )
                                    }
                                  >
                                    <FileSearch className="size-3.5" />
                                    {text("analysis")}
                                  </Button>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    )}
                  </article>
                ))}
              </div>
            </section>
          );
        })
      )}
      {editor && canWrite && (
        <DocumentEditor
          key={editor === "new" ? "new" : editor.id}
          projectId={projectId}
          document={editor === "new" ? undefined : editor}
          onClose={() => setEditor(null)}
          onSaved={onSaved}
        />
      )}
    </div>
  );
}
