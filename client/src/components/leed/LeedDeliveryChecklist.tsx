import { useMemo, useState } from "react";
import {
  AlertTriangle,
  CheckSquare2,
  ChevronDown,
  ExternalLink,
  LoaderCircle,
  Pencil,
  Plus,
  Save,
} from "lucide-react";
import { useAuth } from "@/_core/hooks/useAuth";
import { useLanguage } from "@/contexts/LanguageContext";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { trpc } from "@/lib/trpc";
import { toast } from "sonner";
import {
  leedDeliveryCompletionGate,
  leedDeliveryDocumentedDone,
  leedDeliveryEvidenceUrl,
  LEED_DELIVERY_NOTE_MIN_LENGTH,
  suggestLeedDeliveryCredits,
  type LeedDeliveryStage,
} from "@shared/leed-delivery-checklists";
import {
  buildLeedDeliveryTimeline,
  leedDeliveryCheckboxAction,
  leedDeliveryLocalDateInput,
  type LeedDeliveryTimelineRow,
  type LeedDeliveryTimelineTask,
} from "@shared/leed-delivery-timeline";
import { LeedDeliveryTimeline } from "./LeedDeliveryTimeline";
import {
  DELIVERY_PHASE_NAMES,
  DELIVERY_STATUS_TEXT,
} from "./leed-delivery-text";
import "./leed-delivery.css";

export type LeedDeliveryChecklistProps = {
  certificationId: number;
  credits: any[];
  tasks: any[];
};
const STATUSES = [
  "not_started",
  "in_progress",
  "blocked",
  "done",
  "not_applicable",
] as const;
type TaskStatus = (typeof STATUSES)[number];
type EditorSelection = {
  task: LeedDeliveryTimelineTask;
  row?: LeedDeliveryTimelineRow;
  completing: boolean;
};

function DeliveryEditor({
  selection,
  credits,
  canEdit,
  onClose,
}: {
  selection: EditorSelection;
  credits: any[];
  canEdit: boolean;
  onClose: () => void;
}) {
  const { language } = useLanguage();
  const tx = (pt: string, en: string) => (language === "en" ? en : pt);
  const { task, row, completing } = selection;
  const entry = row?.entry;
  const [status, setStatus] = useState<TaskStatus>(
    completing ? "done" : (task.status as TaskStatus) || "not_started"
  );
  const [reference, setReference] = useState(task.externalReferenceUrl || "");
  const [note, setNote] = useState(task.completionNote || "");
  const [responsible, setResponsible] = useState(task.responsibleName || "");
  const [due, setDue] = useState(leedDeliveryLocalDateInput(task.dueAt));
  const utils = trpc.useUtils();
  const mutation = trpc.leed.updateTask.useMutation({
    onSuccess: async () => {
      await utils.leed.workspace.invalidate();
      toast.success(
        tx("Entrega documental registada", "Documentary handover recorded")
      );
      onClose();
    },
    onError: error => {
      toast.error(error.message);
    },
  });
  const suggestions = useMemo(
    () => (entry ? suggestLeedDeliveryCredits(entry, credits) : []),
    [entry, credits]
  );
  const linkedCredit = credits.find(
    credit => task.creditId && credit.id === task.creditId
  );
  const gate = leedDeliveryCompletionGate({
    externalReferenceUrl: reference,
    completionNote: note,
  });
  const invalidReference =
    Boolean(reference.trim()) && !leedDeliveryEvidenceUrl(reference);
  const naMissingReason =
    status === "not_applicable" &&
    note.trim().length < LEED_DELIVERY_NOTE_MIN_LENGTH;
  const doneMissingEvidence = status === "done" && !gate.valid;
  const disabled =
    !canEdit || !task.id || Boolean(row?.duplicate) || mutation.isPending;
  const save = () => {
    if (disabled || invalidReference || doneMissingEvidence || naMissingReason)
      return;
    const dueAt = due ? new Date(`${due}T23:59:59`).getTime() : null;
    if (
      dueAt !== null &&
      (!Number.isFinite(dueAt) ||
        dueAt <= 0 ||
        leedDeliveryLocalDateInput(dueAt) !== due)
    ) {
      toast.error(tx("Data inválida", "Invalid date"));
      return;
    }
    mutation.mutate({
      taskId: task.id!,
      status,
      externalReferenceUrl: reference.trim() || null,
      completionNote: note.trim() || null,
      responsibleName: responsible.trim() || null,
      dueAt,
    });
  };
  return (
    <Dialog
      open
      onOpenChange={open => {
        if (!open && !mutation.isPending) onClose();
      }}
    >
      <DialogContent className="max-h-[88vh] max-w-2xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle>
            {completing
              ? tx("Concluir ponto de entrega", "Complete handover point")
              : tx("Editar ponto de entrega", "Edit handover point")}
          </DialogTitle>
          <DialogDescription>
            {entry?.title[language] ||
              task.title?.replace(/^\[LEED-CHECK:[^\]]+\]\s*/, "")}
          </DialogDescription>
        </DialogHeader>
        {entry && (
          <p className="text-xs leading-6 text-muted-foreground">
            {entry.evidence[language]}
          </p>
        )}
        <fieldset disabled={disabled} className="space-y-4 disabled:opacity-60">
          <legend className="mb-2 text-xs font-semibold">
            {tx("Registo de entrega documental", "Documentary handover record")}
          </legend>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block text-xs font-medium">
              {tx("Estado", "Status")}
              <Select
                value={status}
                onValueChange={value => setStatus(value as TaskStatus)}
                disabled={disabled}
              >
                <SelectTrigger className="mt-1">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {STATUSES.map(id => (
                    <SelectItem key={id} value={id}>
                      {DELIVERY_STATUS_TEXT[id][language]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </label>
            <label className="block text-xs font-medium">
              {tx("Responsável atribuído", "Assigned owner")}
              <Input
                className="mt-1"
                value={responsible}
                maxLength={255}
                onChange={event => setResponsible(event.target.value)}
                placeholder={entry?.responsible[language]}
              />
            </label>
            <label className="block text-xs font-medium">
              {tx("Prazo de entrega", "Handover due date")}
              <Input
                className="mt-1"
                type="date"
                value={due}
                onChange={event => setDue(event.target.value)}
              />
              <span className="mt-1 block text-[10px] text-muted-foreground">
                {tx(
                  "Sem data quando vazio. Não é gerado um prazo automaticamente.",
                  "No date when empty. A due date is never generated automatically."
                )}
              </span>
            </label>
            <label className="block text-xs font-medium">
              {tx(
                "Referência de evidência (HTTPS)",
                "Evidence reference (HTTPS)"
              )}
              <Input
                className="mt-1"
                type="url"
                value={reference}
                maxLength={2000}
                onChange={event => setReference(event.target.value)}
                placeholder="https://…"
                aria-invalid={invalidReference}
              />
            </label>
          </div>
          <label className="block text-xs font-medium">
            {tx(
              "Nota de conclusão / motivo de não aplicabilidade",
              "Completion note / non-applicability reason"
            )}
            <Textarea
              className="mt-1 min-h-24"
              value={note}
              maxLength={10000}
              onChange={event => setNote(event.target.value)}
              placeholder={tx(
                "O que foi verificado, por quem, documento/página e pendências; para N/A, explicar o âmbito e a decisão.",
                "What was checked, by whom, document/page and outstanding items; for N/A, explain scope and decision."
              )}
            />
          </label>
          <p className="text-[11px] leading-5 text-muted-foreground">
            {tx(
              "Concluir exige referência documental HTTPS válida e nota com pelo menos 15 caracteres. N/A exige motivo e não conta como conclusão. O gate é documental: não prova adequação técnica nem certificação.",
              "Completion requires a valid HTTPS documentary reference and a note of at least 15 characters. N/A requires a reason and is not counted as completion. This documentary gate does not prove technical adequacy or certification."
            )}
          </p>
          {(invalidReference || doneMissingEvidence || naMissingReason) && (
            <p
              role="alert"
              className="flex gap-2 text-xs leading-5 text-destructive"
            >
              <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
              {invalidReference
                ? tx(
                    "Introduzir uma ligação HTTPS válida, sem credenciais.",
                    "Enter a valid HTTPS link without credentials."
                  )
                : naMissingReason
                  ? tx(
                      "Registar motivo de N/A com pelo menos 15 caracteres.",
                      "Record an N/A reason of at least 15 characters."
                    )
                  : tx(
                      "Falta referência de evidência válida ou nota de conclusão suficiente.",
                      "A valid evidence reference or sufficient completion note is missing."
                    )}
            </p>
          )}
          <Button
            size="sm"
            disabled={
              disabled ||
              invalidReference ||
              doneMissingEvidence ||
              naMissingReason
            }
            onClick={save}
          >
            {mutation.isPending ? (
              <LoaderCircle
                className="mr-2 h-4 w-4 animate-spin"
                aria-hidden="true"
              />
            ) : (
              <Save className="mr-2 h-4 w-4" aria-hidden="true" />
            )}
            {status === "done"
              ? tx("Guardar e concluir ponto", "Save and complete point")
              : tx("Guardar registo", "Save record")}
          </Button>
        </fieldset>
        {entry && (
          <details className="border-t border-border pt-3">
            <summary className="flex cursor-pointer items-center justify-between text-xs font-medium">
              {tx(
                "Requisitos sugeridos para revisão humana",
                "Suggested requirements for human review"
              )}
              <ChevronDown size={14} aria-hidden="true" />
            </summary>
            <div className="mt-3 space-y-3 text-xs leading-6">
              {linkedCredit && (
                <div>
                  <p className="font-medium">
                    {tx(
                      "Crédito associado manualmente à tarefa",
                      "Credit manually linked to the task"
                    )}
                  </p>
                  <p>
                    {linkedCredit.itemCode} · {linkedCredit.title}
                  </p>
                </div>
              )}
              <h4 className="font-semibold">
                {tx(
                  "Sugestões por palavras-chave — não são requisitos confirmados",
                  "Keyword suggestions — not confirmed requirements"
                )}
              </h4>
              <p className="text-muted-foreground">
                {tx(
                  "Correspondências no scorecard importado para revisão humana. Nenhum crédito é ligado, selecionado ou verificado automaticamente.",
                  "Matches in the imported scorecard for human review. No credit is automatically linked, selected or verified."
                )}
              </p>
              {suggestions.length ? (
                <ul className="space-y-2">
                  {suggestions.map((credit, index) => (
                    <li key={credit.id || index}>
                      <p className="font-medium">
                        {credit.itemCode} · {credit.title}
                      </p>
                      {credit.requirements && (
                        <p className="whitespace-pre-wrap text-muted-foreground">
                          {credit.requirements}
                        </p>
                      )}
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-muted-foreground">
                  {tx(
                    "Sem correspondência sugerida. Confirmar âmbito e requisito com o LEED AP.",
                    "No suggested match. Confirm scope and requirement with the LEED AP."
                  )}
                </p>
              )}
            </div>
          </details>
        )}
      </DialogContent>
    </Dialog>
  );
}

export function LeedDeliveryChecklist({
  certificationId,
  credits,
  tasks,
}: LeedDeliveryChecklistProps) {
  const { language } = useLanguage();
  const { user } = useAuth();
  const canEdit =
    user?.role === "admin" || user?.role === "dono_obra" || user?.role === "pm";
  const tx = (pt: string, en: string) => (language === "en" ? en : pt);
  const [stage, setStage] = useState<LeedDeliveryStage>("design");
  const [selection, setSelection] = useState<EditorSelection | null>(null);
  const [createPoint, setCreatePoint] =
    useState<LeedDeliveryTimelineRow | null>(null);
  const [reopen, setReopen] = useState<LeedDeliveryTimelineRow | null>(null);
  const timeline = useMemo(
    () => buildLeedDeliveryTimeline(tasks, certificationId),
    [tasks, certificationId]
  );
  const documented = timeline.phases.reduce(
    (sum, phase) => sum + phase.documented,
    0
  );
  const utils = trpc.useUtils();
  const seed = trpc.leed.seedDeliveryChecklist.useMutation({
    onSuccess: async (result: { created: number }) => {
      await utils.leed.workspace.invalidate();
      setCreatePoint(null);
      toast.success(
        tx(
          `${result.created} pontos de entrega criados`,
          `${result.created} handover points created`
        )
      );
    },
    onError: error => {
      toast.error(error.message);
    },
  });
  const update = trpc.leed.updateTask.useMutation({
    onSuccess: async () => {
      await utils.leed.workspace.invalidate();
      setReopen(null);
      toast.success(
        tx("Ponto de entrega atualizado", "Handover point updated")
      );
    },
    onError: error => {
      toast.error(error.message);
    },
  });
  const toggle = (row: LeedDeliveryTimelineRow) => {
    if (!canEdit || update.isPending || seed.isPending) return;
    const action = leedDeliveryCheckboxAction(row);
    if (action === "create") {
      setCreatePoint(row);
      return;
    }
    if (action === "disabled") return;
    if (action === "reopen") {
      setReopen(row);
      return;
    }
    if (action === "editor") {
      setSelection({ task: row.task!, row, completing: true });
      return;
    }
    update.mutate({ taskId: row.task!.id!, status: "done" });
  };
  const focused = timeline.phases.find(phase => phase.stage === stage)!;
  return (
    <section
      className="leed-delivery space-y-4"
      aria-label={tx("Plano de entregas LEED", "LEED handover plan")}
    >
      <div className="rounded-2xl border border-border bg-card p-4 text-card-foreground sm:p-5">
        <div className="mb-5 flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0 flex-1 basis-72">
            <h2 className="flex items-center gap-2 text-base font-semibold">
              <CheckSquare2
                className="h-5 w-5 text-primary"
                aria-hidden="true"
              />
              {tx("Plano de entregas", "Handover plan")}
            </h2>
            <p className="mt-2 max-w-3xl text-xs leading-6 text-muted-foreground">
              {tx(
                "Progresso de entrega documental: marque cada ponto, atribua responsável e prazo. Não equivale à revisão GBCI, conformidade ou percentagem de certificação.",
                "Documentary handover progress: tick each point, assign an owner and a due date. This is not GBCI review, compliance or a certification percentage."
              )}
            </p>
          </div>
          <Button
            variant="outline"
            size="sm"
            disabled={
              !canEdit ||
              seed.isPending ||
              timeline.missing === 0 ||
              certificationId <= 0
            }
            onClick={() => seed.mutate({ certificationId })}
          >
            {seed.isPending ? (
              <LoaderCircle
                className="mr-2 h-4 w-4 animate-spin"
                aria-hidden="true"
              />
            ) : (
              <Plus className="mr-2 h-4 w-4" aria-hidden="true" />
            )}
            {timeline.missing
              ? tx(
                  `Criar pontos em falta (${timeline.missing})`,
                  `Create missing points (${timeline.missing})`
                )
              : tx("Todos os pontos criados", "All points created")}
          </Button>
        </div>
        <div className="mb-5 flex flex-wrap gap-x-6 gap-y-2 text-xs">
          <span>
            <strong className="tabular-nums">
              {documented}/{timeline.rows.length}
            </strong>{" "}
            {tx(
              "pontos com conclusão documentada",
              "points with documented completion"
            )}
          </span>
          <span>
            <strong>{timeline.pending}</strong>{" "}
            {tx("tarefas pendentes", "pending tasks")}
          </span>
          <span
            className={
              timeline.overdue ? "text-destructive" : "text-muted-foreground"
            }
          >
            <strong>{timeline.overdue}</strong> {tx("em atraso", "overdue")}
          </span>
        </div>
        {!canEdit && (
          <p className="mb-4 text-xs text-muted-foreground">
            {tx(
              "Modo de consulta. Alterações disponíveis apenas para administrador, Dono de Obra ou PM autorizados.",
              "Read-only mode. Changes are available only to authorised administrators, owners or PMs."
            )}
          </p>
        )}
        <LeedDeliveryTimeline
          timeline={timeline}
          stage={stage}
          onStageChange={setStage}
          onSelectTask={item => {
            setStage(item.stage);
            const row = timeline.rows.find(
              row => row.entry.id === item.templateId
            );
            setSelection({ task: item.task, row, completing: false });
          }}
        />
      </div>
      <section
        id="delivery-focused-phase"
        role="tabpanel"
        aria-labelledby={`delivery-phase-${stage}`}
        className="space-y-3"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-semibold">
            {DELIVERY_PHASE_NAMES[stage][language]}{" "}
            <span className="ml-2 font-normal text-muted-foreground">
              {focused.documented}/{focused.total}
            </span>
          </h3>
          <p className="text-[11px] text-muted-foreground">
            {tx(
              "Marcar exige referência e nota; sem elas, abre o editor.",
              "Ticking requires evidence and a note; without them, the editor opens."
            )}
          </p>
        </div>
        <div className="leed-delivery-checklist-rows">
          {timeline.rows
            .filter(row => row.entry.stage === stage)
            .map(row => {
              const done = Boolean(
                row.task &&
                  !row.duplicate &&
                  leedDeliveryDocumentedDone(row.task)
              );
              const gap = row.task?.status === "done" && !done;
              const item = [...timeline.dated, ...timeline.undated].find(
                item => item.task.id === row.task?.id
              );
              const evidence = leedDeliveryEvidenceUrl(
                row.task?.externalReferenceUrl
              );
              const statusLabel = !row.task
                ? tx("Por criar", "Not created")
                : gap
                  ? tx(
                      "Concluído sem documentação suficiente",
                      "Completed without sufficient documentation"
                    )
                  : (DELIVERY_STATUS_TEXT[row.task.status || "not_started"] ||
                      DELIVERY_STATUS_TEXT.not_started)[language];
              return (
                <article
                  key={`${certificationId}:${row.entry.id}:${row.task?.id || "missing"}`}
                  className="leed-delivery-checklist-row"
                >
                  <div className="leed-delivery-row-main">
                    <Checkbox
                      id={`leed-delivery-check-${row.entry.id}`}
                      checked={done}
                      disabled={
                        !canEdit ||
                        row.duplicate ||
                        update.isPending ||
                        seed.isPending
                      }
                      onCheckedChange={() => toggle(row)}
                      aria-label={
                        done
                          ? tx(
                              `Reabrir ponto: ${row.entry.title.pt}`,
                              `Reopen point: ${row.entry.title.en}`
                            )
                          : tx(
                              `Concluir documentalmente: ${row.entry.title.pt}`,
                              `Documentarily complete: ${row.entry.title.en}`
                            )
                      }
                    />
                    <div className="min-w-0 flex-1">
                      <label
                        htmlFor={`leed-delivery-check-${row.entry.id}`}
                        className="leed-delivery-row-title cursor-pointer"
                      >
                        {row.entry.title[language]}
                      </label>
                      <div className="leed-delivery-row-meta">
                        <span>{statusLabel}</span>
                        <span
                          className={item?.overdue ? "text-destructive" : ""}
                        >
                          {item?.dueAt ? (
                            <>
                              {new Date(item.dueAt).toLocaleDateString(
                                language === "en" ? "en-GB" : "pt-PT"
                              )}
                              {item.overdue && (
                                <> · {tx("Em atraso", "Overdue")}</>
                              )}
                            </>
                          ) : (
                            tx("Sem data", "No date")
                          )}
                        </span>
                        <span>
                          {row.task?.responsibleName ||
                            tx(
                              "Sem responsável atribuído",
                              "No assigned owner"
                            )}
                        </span>
                        {evidence && (
                          <a
                            href={evidence}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 text-primary underline underline-offset-2"
                          >
                            <ExternalLink size={11} aria-hidden="true" />
                            {tx("Evidência", "Evidence")}
                          </a>
                        )}
                      </div>
                    </div>
                    <Button
                      variant="ghost"
                      size="sm"
                      className="h-8 shrink-0 px-2 text-[11px]"
                      disabled={row.duplicate || seed.isPending}
                      onClick={() =>
                        row.task
                          ? setSelection({
                              task: row.task,
                              row,
                              completing: false,
                            })
                          : setCreatePoint(row)
                      }
                    >
                      {row.task ? (
                        <Pencil size={12} className="mr-1" aria-hidden="true" />
                      ) : (
                        <Plus size={12} className="mr-1" aria-hidden="true" />
                      )}
                      {row.task
                        ? tx("Detalhes", "Details")
                        : tx("Criar", "Create")}
                    </Button>
                  </div>
                  {row.duplicate && (
                    <p role="alert" className="leed-delivery-row-alert">
                      {tx(
                        "Há tarefas duplicadas para este identificador. Rever no plano antes de fechar esta linha.",
                        "Duplicate tasks exist for this identifier. Review the plan before closing this row."
                      )}
                    </p>
                  )}
                </article>
              );
            })}
        </div>
      </section>
      {selection && (
        <DeliveryEditor
          key={`${certificationId}:${selection.task.id}:${selection.completing}`}
          selection={selection}
          credits={credits}
          canEdit={canEdit}
          onClose={() => setSelection(null)}
        />
      )}
      <Dialog
        open={!!createPoint}
        onOpenChange={open => {
          if (!open && !seed.isPending) setCreatePoint(null);
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {tx("Criar pontos de entrega", "Create handover points")}
            </DialogTitle>
            <DialogDescription>
              {createPoint?.entry.title[language]}
            </DialogDescription>
          </DialogHeader>
          <p className="text-sm leading-6 text-muted-foreground">
            {tx(
              "Este ponto é apenas um modelo por criar. Criar os pontos em falta grava tarefas pendentes, sem prazo, referência ou conclusão. Aguarde a confirmação antes de as marcar.",
              "This point is only an uncreated template. Creating missing points saves pending tasks without due dates, evidence or completion. Wait for confirmation before ticking them."
            )}
          </p>
          <Button
            disabled={
              !canEdit ||
              seed.isPending ||
              certificationId <= 0 ||
              !timeline.missing
            }
            onClick={() => seed.mutate({ certificationId })}
          >
            {seed.isPending && (
              <LoaderCircle
                className="mr-2 h-4 w-4 animate-spin"
                aria-hidden="true"
              />
            )}
            {tx("Criar pontos em falta", "Create missing points")}
          </Button>
        </DialogContent>
      </Dialog>
      <Dialog
        open={!!reopen}
        onOpenChange={open => {
          if (!open && !update.isPending) setReopen(null);
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {tx("Reabrir ponto de entrega", "Reopen handover point")}
            </DialogTitle>
            <DialogDescription>
              {reopen?.entry.title[language]}
            </DialogDescription>
          </DialogHeader>
          <p className="text-sm leading-6 text-muted-foreground">
            {tx(
              "O estado volta a Não iniciado. A referência, nota e histórico auditável não são apagados. A reabertura não altera o scorecard.",
              "Status returns to Not started. The reference, note and audit history are not deleted. Reopening does not change the scorecard."
            )}
          </p>
          <Button
            disabled={!canEdit || update.isPending || !reopen?.task?.id}
            onClick={() => {
              if (reopen?.task?.id)
                update.mutate({
                  taskId: reopen.task.id,
                  status: "not_started",
                });
            }}
          >
            {tx("Confirmar reabertura", "Confirm reopen")}
          </Button>
        </DialogContent>
      </Dialog>
    </section>
  );
}
