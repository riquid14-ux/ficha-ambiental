import { useEffect, useState } from "react";
import { useLanguage } from "@/contexts/LanguageContext";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { trpc } from "@/lib/trpc";
import { toast } from "sonner";
import { AlertTriangle, LoaderCircle, Save } from "lucide-react";

const statuses = [
  ["not_assessed", "Não avaliado", "Not assessed"],
  ["evidence_pending", "Evidência pendente", "Evidence pending"],
  ["under_review", "Em revisão", "Under review"],
  ["conform", "Verificado pela equipa", "Team verified"],
  ["non_conform", "Não conforme", "Non-conforming"],
  ["not_applicable", "Não aplicável", "Not applicable"],
] as const;
type CreditStatus = (typeof statuses)[number][0];

export function LeedCreditReview({ credit }: { credit: any }) {
  const { language } = useLanguage();
  const tx = (pt: string, en: string) => language === "en" ? en : pt;
  const [status, setStatus] = useState<CreditStatus>(credit.technicalStatus || "not_assessed");
  const [note, setNote] = useState(credit.projectComments || "");
  useEffect(() => {
    setStatus(credit.technicalStatus || "not_assessed");
    setNote(credit.projectComments || "");
  }, [credit.id, credit.technicalStatus, credit.projectComments]);
  const utils = trpc.useUtils();
  const mutation = trpc.leed.updateCredit.useMutation({
    onSuccess: () => { utils.leed.workspace.invalidate(); toast.success(tx("Revisão de crédito registada", "Credit review recorded")); },
    onError: error => toast.error(error.message),
  });
  const needsEvidence = status === "conform" && !credit.sourceEvidenceUrl;
  return <section className="space-y-3 rounded-xl border border-border bg-muted/20 p-4">
    <h3 className="text-sm font-semibold text-foreground">{tx("Revisão documental pela equipa", "Team documentary review")}</h3>
    <p className="text-xs leading-5 text-muted-foreground">{tx("Regista a avaliação interna deste crédito. A inclusão no cenário é independente e a certificação continua a depender da revisão GBCI.", "Records the internal assessment of this credit. Inclusion in the scenario is separate; certification remains subject to GBCI review.")}</p>
    <label className="block text-xs font-medium">{tx("Estado técnico", "Technical status")}
      <Select value={status} onValueChange={value => setStatus(value as CreditStatus)}><SelectTrigger className="mt-1"><SelectValue /></SelectTrigger><SelectContent>{statuses.map(([id, pt, en]) => <SelectItem key={id} value={id}>{tx(pt, en)}</SelectItem>)}</SelectContent></Select>
    </label>
    <label className="block text-xs font-medium">{tx("Conclusão e referências", "Conclusion and references")}
      <Textarea className="mt-1 min-h-24" value={note} onChange={event => setNote(event.target.value)} placeholder={tx("O que foi verificado, por quem, condições e documento/página que suportam a decisão.", "What was verified, by whom, conditions, and document/page supporting the decision.")} />
    </label>
    {needsEvidence && <p className="flex gap-2 text-xs text-amber-700 dark:text-amber-300"><AlertTriangle className="h-4 w-4 shrink-0" />{tx("O crédito não tem evidência ligada no scorecard. Não pode ser marcado como verificado.", "This credit has no linked evidence in the scorecard. It cannot be marked as verified.")}</p>}
    <Button size="sm" disabled={mutation.isPending || needsEvidence || note.trim().length < 15} onClick={() => mutation.mutate({ creditId: credit.id, technicalStatus: status, projectComments: note.trim() })}>{mutation.isPending ? <LoaderCircle className="mr-2 h-4 w-4 animate-spin" /> : <Save className="mr-2 h-4 w-4" />}{tx("Guardar revisão", "Save review")}</Button>
  </section>;
}
