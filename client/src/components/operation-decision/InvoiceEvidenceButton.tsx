import React, { useState } from "react";
import { FileText } from "lucide-react";
import { Button } from "@/components/ui/button";
import { trpc } from "@/lib/trpc";
import { toast } from "sonner";

export function InvoiceEvidenceButton({ projectId, invoiceId }: { projectId: number; invoiceId: number }) {
  const [opening, setOpening] = useState(false);
  const evidence = trpc.operation.invoiceDownload.useQuery({ projectId, invoiceId }, { enabled: false });
  async function openEvidence() {
    setOpening(true);
    try {
      const result = await evidence.refetch({ throwOnError: true });
      if (!result.data?.url) throw new Error("O comprovativo não está disponível.");
      window.open(result.data.url, "_blank", "noopener,noreferrer");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Não foi possível abrir o comprovativo.");
    } finally { setOpening(false); }
  }
  return <Button size="sm" variant="outline" className="mt-3" onClick={openEvidence} disabled={opening}><FileText className="mr-2 size-4" />{opening ? "A abrir…" : "Ver comprovativo"}</Button>;
}
