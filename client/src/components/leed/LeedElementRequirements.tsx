import React, { useMemo, useState } from "react";
import { Settings2, Plus, Pencil, Trash2, Loader2 } from "lucide-react";
import { trpc } from "@/lib/trpc";
import { useAuth } from "@/_core/hooks/useAuth";
import { useProject } from "@/contexts/ProjectContext";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { toast } from "sonner";
import type { LeedBuildingArea } from "@shared/leed-material-library";
import type { AsBuiltRequirement } from "@shared/leed-as-built";
import type { ConfirmedElementRequirement } from "@shared/leed-element-requirements";
import type { WorkbenchLanguage } from "./leed-material-workbench-text";
import { LeedMaterialScanPreview } from "./LeedMaterialScanPreview";

type Draft = {
  id: string;
  requirement: string;
  source: string;
  revision: string;
  operator: AsBuiltRequirement["operator"];
  value: string;
  unit: string;
  creditId: string;
  creditOption: string;
  seedId?: string;
  note: string;
  checked: boolean;
};
export function LeedElementRequirements({
  certificationId,
  version,
  area,
  elementId,
  language,
  credits = [],
}: {
  certificationId: number;
  version: string;
  area: LeedBuildingArea;
  elementId: string;
  language: WorkbenchLanguage;
  credits?: any[];
}) {
  const { activeProject } = useProject();
  const { user } = useAuth();
  const admin = ["admin", "dono_obra", "pm"].includes(user?.role ?? "");
  const tx = (pt: string, en: string) => (language === "en" ? en : pt);
  const input = useMemo(
    () => ({
      projectId: activeProject?.id ?? 0,
      certificationId,
      area,
      elementId,
    }),
    [activeProject?.id, certificationId, area, elementId]
  );
  const workspace = trpc.leed.elementRequirementsWorkspace.useQuery(input, {
    enabled: !!activeProject?.id,
  });
  const utils = trpc.useUtils();
  const [settings, setSettings] = useState(false);
  const [draft, setDraft] = useState<Draft | null>(null);
  const refreshed = () => {
    void utils.leed.elementRequirementsWorkspace.invalidate(input);
    void utils.leed.requirementsForElement.invalidate(input);
    void utils.leed.workspace.invalidate();
  };
  const confirm = trpc.leed.confirmElementRequirement.useMutation({
    onSuccess: () => {
      setDraft(null);
      refreshed();
      toast.success(
        tx(
          "Requisito confirmado e auditado",
          "Requirement confirmed and audited"
        )
      );
    },
    onError: error => toast.error(error.message),
  });
  const remove = trpc.leed.removeElementRequirement.useMutation({
    onSuccess: () => {
      refreshed();
      toast.success(
        tx(
          "Requisito retirado do âmbito ativo",
          "Requirement removed from active scope"
        )
      );
    },
    onError: error => toast.error(error.message),
  });
  const data = workspace.data;
  const confirmed = data?.confirmed ?? [];
  function edit(value?: any, seed = false) {
    setDraft({
      id: value?.id ?? `req-${Date.now()}`,
      requirement:
        typeof value?.requirement === "string"
          ? value.requirement
          : (value?.requirement?.[language] ?? ""),
      source: value?.source ?? "",
      revision: value?.revision ?? "",
      operator: value?.operator ?? "documentary",
      value: value?.value == null ? "" : String(value.value),
      unit: value?.unit ?? "",
      creditId: value?.creditId ? String(value.creditId) : "",
      creditOption: value?.creditOption ?? "",
      seedId: seed ? value.id : value?.seedId,
      note: seed ? (value.note?.[language] ?? "") : "",
      checked: false,
    });
  }
  const numeric = draft?.operator !== "documentary";
  const valid =
    draft &&
    draft.checked &&
    draft.requirement.trim().length >= 3 &&
    draft.source.trim().length >= 3 &&
    draft.revision.trim() &&
    draft.creditId &&
    draft.creditOption.trim() &&
    (!numeric ||
      (!!draft.value.trim() &&
        Number.isFinite(Number(draft.value)) &&
        !!draft.unit.trim()));
  function save() {
    if (!draft || !valid || !data || data.version !== version) return;
    confirm.mutate({
      ...input,
      version,
      expectedRevision: data.revision,
      confirmed: true,
      creditId: Number(draft.creditId),
      creditOption: draft.creditOption.trim(),
      seedId: draft.seedId,
      requirement: {
        id: draft.id,
        requirement: draft.requirement.trim(),
        source: draft.source.trim(),
        revision: draft.revision.trim(),
        operator: draft.operator,
        value: numeric ? Number(draft.value) : null,
        unit: numeric ? draft.unit.trim() : "",
      },
    });
  }
  const limit = (r: AsBuiltRequirement) =>
    r.operator === "documentary"
      ? tx("Evidência documental", "Documentary evidence")
      : `${r.operator === "max" ? "≤" : r.operator === "min" ? "≥" : "="} ${r.value} ${r.unit}`;
  return (
    <section
      className="leed-element-requirements"
      aria-label={tx(
        "Requisitos ativos do elemento",
        "Active component requirements"
      )}
    >
      <header>
        <div>
          <h3>{tx("O que será comparado", "What will be compared")}</h3>
          <p className="lmw-muted">
            {version} ·{" "}
            {tx(
              "Só requisitos confirmados nesta certificação",
              "Only requirements confirmed in this certification"
            )}
          </p>
        </div>
        {admin && (
          <Button
            type="button"
            variant="outline"
            onClick={() => setSettings(true)}
          >
            <Settings2 size={16} />
            {tx("Definir requisitos", "Define requirements")}
          </Button>
        )}
      </header>
      {workspace.isLoading ? (
        <p role="status">
          <Loader2 className="animate-spin inline" size={16} />{" "}
          {tx("A carregar requisitos…", "Loading requirements…")}
        </p>
      ) : workspace.error ? (
        <div role="alert">
          <p>{workspace.error.message}</p>
          <Button variant="outline" onClick={() => void workspace.refetch()}>
            {tx("Tentar novamente", "Retry")}
          </Button>
        </div>
      ) : !confirmed.length ? (
        <div className="lmw-warning">
          <strong>
            {tx(
              "Ainda não há requisitos confirmados para este elemento.",
              "No confirmed requirements for this component yet."
            )}
          </strong>
          <p>
            {tx(
              "A Administração confirma a versão, a opção de crédito e os limites antes da comparação. Pode identificar o produto e guardar a ficha; não será dado um resultado positivo sem requisitos ativos.",
              "Administration confirms the version, credit option and limits before comparison. You may identify the product and save its document; no positive result is given without active requirements."
            )}
          </p>
        </div>
      ) : (
        <table>
          <thead>
            <tr>
              <th>{tx("Requisito", "Requirement")}</th>
              <th>{tx("Condição / limite", "Condition / limit")}</th>
              <th>{tx("Fonte e opção", "Source and option")}</th>
            </tr>
          </thead>
          <tbody>
            {confirmed.map((r: ConfirmedElementRequirement) => (
              <tr key={r.id}>
                <td>{r.requirement}</td>
                <td className="active-limit">{limit(r)}</td>
                <td>
                  {r.source}
                  <small>
                    {r.revision} · {r.creditOption}
                  </small>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      <LeedMaterialScanPreview
        categoryId={elementId}
        version={version}
        credits={credits}
        certificationId={certificationId}
        language={language}
      />
      <Dialog open={settings} onOpenChange={setSettings}>
        <DialogContent className="max-w-3xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>
              {tx("Requisitos do elemento", "Component requirements")}
            </DialogTitle>
            <DialogDescription>
              {tx(
                "A confirmação é humana e fica auditada. Alterar o âmbito desatualiza análises anteriores.",
                "Confirmation is human and audited. Scope changes make earlier analyses stale."
              )}
            </DialogDescription>
          </DialogHeader>
          <div className="leed-element-requirements">
            <Button variant="outline" disabled={!data} onClick={() => edit()}>
              <Plus size={16} />
              {tx("Adicionar requisito", "Add requirement")}
            </Button>
            {confirmed.map((r: ConfirmedElementRequirement) => (
              <div className="seed-row" key={r.id}>
                <strong>
                  {r.requirement} · {limit(r)}
                </strong>
                <small>
                  {r.source} · {r.revision} · {r.creditOption}
                </small>
                <div className="flex gap-2">
                  <Button variant="outline" size="sm" onClick={() => edit(r)}>
                    <Pencil size={14} />
                    {tx("Editar", "Edit")}
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={remove.isPending || !data}
                    onClick={() =>
                      data &&
                      remove.mutate({
                        ...input,
                        version,
                        expectedRevision: data.revision,
                        requirementId: r.id,
                      })
                    }
                  >
                    <Trash2 size={14} />
                    {tx("Desativar", "Deactivate")}
                  </Button>
                </div>
              </div>
            ))}
            <details>
              <summary>
                {tx(
                  "Sugestões da biblioteca — não entram no match",
                  "Library suggestions — not used in matching"
                )}{" "}
                ({data?.suggestions.length ?? 0})
              </summary>
              <div className="seed-list">
                {data?.suggestions.map((s: any) => (
                  <div key={s.id} className="seed-row">
                    <strong>{s.requirement?.[language] ?? s.id}</strong>
                    <p>{s.note?.[language]}</p>
                    <small>
                      {s.source} · {s.revision} ·{" "}
                      {tx("Versão assumida", "Assumed version")}:{" "}
                      {s.assumedVersion}
                    </small>
                    <Button variant="outline" onClick={() => edit(s, true)}>
                      {tx("Rever e confirmar", "Review and confirm")}
                    </Button>
                  </div>
                ))}
              </div>
            </details>
          </div>
        </DialogContent>
      </Dialog>
      <Dialog
        open={!!draft}
        onOpenChange={open => {
          if (!open) setDraft(null);
        }}
      >
        <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>
              {tx(
                "Confirmar requisito para este projeto",
                "Confirm requirement for this project"
              )}
            </DialogTitle>
            <DialogDescription>
              {version} · {area} · {elementId}
            </DialogDescription>
          </DialogHeader>
          {draft && (
            <div className="leed-requirement-confirm-form">
              {draft.note && (
                <div className="seed-notice">
                  {draft.note}
                  <p>
                    {tx(
                      "Confirme o valor e a subcategoria contra a versão LEED registada antes de ativar.",
                      "Confirm value and product subcategory against the registered LEED version before activating."
                    )}
                  </p>
                </div>
              )}
              <label>
                {tx("Requisito", "Requirement")}
                <Textarea
                  value={draft.requirement}
                  maxLength={1500}
                  onChange={e =>
                    setDraft({
                      ...draft,
                      requirement: e.target.value,
                      checked: false,
                    })
                  }
                />
              </label>
              <div className="field-grid">
                <label>
                  {tx("Condição", "Condition")}
                  <select
                    value={draft.operator}
                    onChange={e =>
                      setDraft({
                        ...draft,
                        operator: e.target.value as Draft["operator"],
                        checked: false,
                      })
                    }
                  >
                    <option value="documentary">
                      {tx("Documental", "Documentary")}
                    </option>
                    <option value="max">
                      {tx("Máximo (≤)", "Maximum (≤)")}
                    </option>
                    <option value="min">
                      {tx("Mínimo (≥)", "Minimum (≥)")}
                    </option>
                    <option value="equal">
                      {tx("Igual (=)", "Equal (=)")}
                    </option>
                  </select>
                </label>
                <label>
                  {tx("Revisão / edição", "Revision / edition")}
                  <Input
                    value={draft.revision}
                    maxLength={120}
                    onChange={e =>
                      setDraft({
                        ...draft,
                        revision: e.target.value,
                        checked: false,
                      })
                    }
                  />
                </label>
              </div>
              {numeric && (
                <div className="field-grid">
                  <label>
                    {tx("Valor final confirmado", "Confirmed final value")}
                    <Input
                      type="number"
                      step="any"
                      value={draft.value}
                      onChange={e =>
                        setDraft({
                          ...draft,
                          value: e.target.value,
                          checked: false,
                        })
                      }
                    />
                  </label>
                  <label>
                    {tx("Unidade", "Unit")}
                    <Input
                      value={draft.unit}
                      maxLength={100}
                      onChange={e =>
                        setDraft({
                          ...draft,
                          unit: e.target.value,
                          checked: false,
                        })
                      }
                    />
                  </label>
                </div>
              )}
              <label>
                {tx("Fonte exata", "Exact source")}
                <Input
                  value={draft.source}
                  maxLength={1000}
                  onChange={e =>
                    setDraft({
                      ...draft,
                      source: e.target.value,
                      checked: false,
                    })
                  }
                />
              </label>
              <label>
                {tx("Crédito da certificação", "Certification credit")}
                <select
                  value={draft.creditId}
                  onChange={e =>
                    setDraft({
                      ...draft,
                      creditId: e.target.value,
                      checked: false,
                    })
                  }
                >
                  <option value="">
                    {tx("Selecionar crédito", "Select credit")}
                  </option>
                  {credits
                    .filter(c => c.creditType !== "project_information")
                    .map(c => (
                      <option key={c.id} value={c.id}>
                        {c.itemCode || c.title} · {c.title}
                      </option>
                    ))}
                </select>
              </label>
              <label>
                {tx("Opção / âmbito do crédito", "Credit option / scope")}
                <Input
                  value={draft.creditOption}
                  maxLength={500}
                  onChange={e =>
                    setDraft({
                      ...draft,
                      creditOption: e.target.value,
                      checked: false,
                    })
                  }
                />
              </label>
              <label className="confirm-check">
                <input
                  type="checkbox"
                  checked={draft.checked}
                  onChange={e =>
                    setDraft({ ...draft, checked: e.target.checked })
                  }
                />
                <span>
                  {tx(
                    "Confirmei a fonte, revisão, opção de crédito e o limite aplicável ao projeto. Não estou a aceitar o seed como prova.",
                    "I verified source, revision, credit option and the project-specific limit. I am not accepting the seed as evidence."
                  )}
                </span>
              </label>
              <Button
                disabled={
                  !valid ||
                  confirm.isPending ||
                  !data ||
                  data.version !== version
                }
                onClick={save}
              >
                {confirm.isPending && (
                  <Loader2 size={16} className="animate-spin" />
                )}
                {tx(
                  "Confirmar e guardar no projeto",
                  "Confirm and save to project"
                )}
              </Button>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </section>
  );
}
