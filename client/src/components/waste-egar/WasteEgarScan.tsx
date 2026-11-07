import React, { useEffect, useRef, useState } from "react";
import { useLanguage } from "@/contexts/LanguageContext";
import { Button } from "@/components/ui/button";
import type { WasteEgarExtraction, WasteEgarPrefill } from "@shared/waste-egar";
import { WasteEgarReview } from "./WasteEgarReview";

export interface WasteEgarScanInput { filename: string; data: string }
export interface WasteEgarScanResult {
  extraction: WasteEgarExtraction;
  prefill: WasteEgarPrefill | null;
  sourceMode: "pdf_text";
  requiresReview: true;
}

/** The parent binds onScan to its authorised tRPC preview mutation. No transport or persistence here. */
export function WasteEgarScan({ contextKey, onScan, onApply }: {
  contextKey: string | number;
  onScan: (input: WasteEgarScanInput) => Promise<WasteEgarScanResult>;
  onApply: (draft: WasteEgarPrefill) => void;
}) {
  const { language } = useLanguage();
  const en = language === "en";
  const copy = (pt: string, english: string) => en ? english : pt;
  const [extraction, setExtraction] = useState<WasteEgarExtraction | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const input = useRef<HTMLInputElement>(null);
  const request = useRef(0);
  useEffect(() => {
    request.current += 1;
    setExtraction(null);
    setBusy(false);
    setError("");
    if (input.current) input.current.value = "";
    return () => { request.current += 1; };
  }, [contextKey]);

  async function scan(file?: File) {
    const id = ++request.current;
    setExtraction(null);
    setError("");
    if (!file) return;
    if (!/\.pdf$/i.test(file.name) || !["", "application/pdf"].includes(file.type) || !file.size || file.size > 10 * 1024 * 1024) {
      setError(copy("Escolha um PDF válido até 10 MB.", "Choose a valid PDF up to 10 MB."));
      return;
    }
    setBusy(true);
    try {
      const pdfBase64 = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => {
          const result = typeof reader.result === "string" ? reader.result.split(",")[1] : null;
          if (result) resolve(result); else reject(new Error("Unreadable PDF"));
        };
        reader.onerror = () => reject(new Error("Unreadable PDF"));
        reader.readAsDataURL(file);
      });
      if (request.current !== id) return;
      const result = await onScan({ filename: file.name, data: pdfBase64 });
      if (request.current === id) setExtraction(result.extraction);
    } catch {
      if (request.current === id) setError(copy("Não foi possível analisar o PDF. Não foram aplicados valores nem usados serviços alternativos. Pode usar o registo manual.", "The PDF could not be analysed. No values were applied and no alternative services were used. You can use manual entry."));
    } finally {
      if (request.current === id) setBusy(false);
      if (input.current) input.current.value = "";
    }
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-col gap-3 rounded-xl border border-border bg-card p-4 text-card-foreground sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="font-semibold">{copy("Ler e-GAR PDF", "Read e-GAR PDF")}</p>
          <p className="mt-1 text-xs text-muted-foreground">{copy("Até 10 MB · pré-visualização para revisão · não cria registos", "Up to 10 MB · preview for review · does not create records")}</p>
        </div>
        <input ref={input} type="file" accept=".pdf,application/pdf" className="sr-only" aria-label={copy("Selecionar PDF e-GAR", "Select e-GAR PDF")} disabled={busy} onChange={event => { void scan(event.currentTarget.files?.[0]); }} />
        <Button type="button" variant="outline" disabled={busy} onClick={() => input.current?.click()}>{busy ? copy("A analisar…", "Analysing…") : copy("Selecionar PDF", "Select PDF")}</Button>
      </div>
      {busy && <p role="status" className="text-sm text-muted-foreground">{copy("A preparar a pré-visualização. Os dados exigem comparação com o PDF.", "Preparing the preview. Values must be compared with the PDF.")}</p>}
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      {extraction && <WasteEgarReview extraction={extraction} onCancel={() => { request.current += 1; setExtraction(null); }} onApply={draft => { onApply(draft); setExtraction(null); }} />}
    </div>
  );
}
