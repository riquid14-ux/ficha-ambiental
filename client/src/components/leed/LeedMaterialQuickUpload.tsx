import React, { useRef, useState } from "react";
import { FileUp, Loader2, ArrowRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { trpc } from "@/lib/trpc";
import {
  leedMaterialAssemblySchema,
  type LeedMaterialAssembly,
} from "@shared/leed-material-assembly";
import { LeedMaterialAssemblyEditor } from "./LeedMaterialAssemblyEditor";
import type { LeedMaterialTemplate } from "@shared/leed-material-library";
import {
  templateLabel,
  type WorkbenchLanguage,
} from "./leed-material-workbench-text";

function pdfData(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () =>
      reject(new Error("Não foi possível ler o PDF / PDF could not be read."));
    reader.onload = () =>
      typeof reader.result === "string"
        ? resolve(reader.result.split(",")[1] || "")
        : reject(new Error("PDF inválido / Invalid PDF."));
    reader.readAsDataURL(file);
  });
}

/** Draft identity is intentionally unconfirmed. No AI call and no technical approval on upload. */
export function LeedMaterialQuickUpload({
  template,
  certificationId,
  language,
  onOpen,
}: {
  template: LeedMaterialTemplate;
  certificationId: number;
  language: WorkbenchLanguage;
  onOpen: (id: number) => void;
}) {
  const tx = (pt: string, en: string) => (language === "en" ? en : pt);
  const [file, setFile] = useState<File | null>(null);
  const [name, setName] = useState("");
  const [assembly, setAssembly] = useState<LeedMaterialAssembly | undefined>();
  const validAssembly =
    !assembly || leedMaterialAssemblySchema.safeParse(assembly).success;
  const [maker, setMaker] = useState("");
  const [authorised, setAuthorised] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [dossierId, setDossierId] = useState<number | null>(null);
  const [uploaded, setUploaded] = useState(false);
  const lock = useRef(false);
  const savedId = useRef<number | null>(null);
  const create = trpc.leed.createMaterial.useMutation();
  const upload = trpc.leed.uploadMaterialDocument.useMutation();
  const utils = trpc.useUtils();
  async function submit() {
    if (lock.current || !file || !authorised || uploaded) return;
    lock.current = true;
    setBusy(true);
    setError("");
    try {
      const parsedAssembly = assembly
        ? leedMaterialAssemblySchema.parse(assembly)
        : undefined;
      const data = await pdfData(file);
      if (!savedId.current) {
        const result = await create.mutateAsync({
          certificationId,
          buildingArea: template.area,
          elementName: templateLabel(template, language),
          materialFamily:
            language === "en"
              ? template.materialFamilyEn || template.materialFamily
              : template.materialFamily,
          productName: name.trim() || null,
          manufacturer: maker.trim() || null,
          recordStatus: "to_verify",
          creditIds: [],
          metadata: {
            procurementCategoryId: template.id,
            identityConfirmed: false,
            ...(parsedAssembly ? { assembly: parsedAssembly } : {}),
          },
        });
        if (!Number.isInteger(result.id) || result.id <= 0)
          throw new Error(tx("Dossiê inválido.", "Invalid dossier."));
        savedId.current = result.id;
        setDossierId(result.id);
      }
      const id = savedId.current!;
      await upload.mutateAsync({
        materialId: id,
        documentType: "datasheet",
        filename: file.name,
        data,
      });
      setUploaded(true);
      void utils.leed.workspace.invalidate();
      void utils.leed.materialHistory.invalidate({ materialId: id });
      onOpen(id);
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : tx(
              "Não foi possível guardar. Tente novamente.",
              "Could not save. Please retry."
            )
      );
      void utils.leed.workspace.invalidate();
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  return (
    <aside
      className="leed-quick-upload"
      aria-labelledby="leed-quick-upload-title"
      aria-busy={busy}
    >
      <h3 id="leed-quick-upload-title">
        <FileUp size={20} />
        {tx("Submeter ficha do material", "Submit material technical sheet")}
      </h3>
      <p>
        {tx(
          "Só tem a ficha? Carregue-a aqui. O dossiê é criado nesta categoria; a identidade é confirmada depois.",
          "Only have the datasheet? Upload it here. A dossier is created in this category; identity is confirmed afterwards."
        )}
      </p>
      <label className="lmw-field">
        <span>
          {tx("Ficha técnica privada (PDF)", "Private technical sheet (PDF)")}
        </span>
        <Input
          type="file"
          accept="application/pdf,.pdf"
          disabled={busy || uploaded}
          onChange={event => {
            const next = event.target.files?.[0];
            setFile(null);
            setAuthorised(false);
            setError("");
            if (!next) return;
            if (
              !next.name.toLowerCase().endsWith(".pdf") ||
              (next.type && next.type !== "application/pdf") ||
              next.size < 1 ||
              next.size > 12 * 1024 * 1024
            ) {
              setError(
                tx(
                  "Carregue um PDF válido até 12 MB.",
                  "Upload a valid PDF up to 12 MB."
                )
              );
              return;
            }
            setFile(next);
          }}
        />
      </label>
      <details>
        <summary>
          {tx(
            "Já conhece o fabricante e modelo? (opcional)",
            "Already know manufacturer and model? (optional)"
          )}
        </summary>
        <label className="lmw-field">
          <span>{tx("Produto / modelo", "Product / model")}</span>
          <Input
            maxLength={500}
            value={name}
            disabled={busy || !!dossierId}
            onChange={e => setName(e.target.value)}
          />
        </label>
        <label className="lmw-field">
          <span>{tx("Fabricante", "Manufacturer")}</span>
          <Input
            maxLength={255}
            value={maker}
            disabled={busy || !!dossierId}
            onChange={e => setMaker(e.target.value)}
          />
        </label>
      </details>
      {["fachada", "cobertura"].includes(template.area) && (
        <details className="leed-quick-assembly">
          <summary>
            {tx(
              "É uma fachada ou conjunto com várias camadas?",
              "Is this a façade or multi-layer assembly?"
            )}
          </summary>
          <LeedMaterialAssemblyEditor
            value={assembly}
            disabled={busy || !!dossierId}
            language={language}
            onChange={next => {
              setAssembly(next);
              setAuthorised(false);
            }}
          />
          {!validAssembly && (
            <p role="alert" className="lmw-warning">
              {tx(
                "Escolha a categoria de cada camada e introduza espessuras/pesos positivos, quando conhecidos.",
                "Choose each layer category and enter positive thickness/weight values when known."
              )}
            </p>
          )}
        </details>
      )}
      <label className="lmw-confirm">
        <input
          type="checkbox"
          checked={authorised}
          disabled={busy || uploaded || !file}
          onChange={e => setAuthorised(e.target.checked)}
        />
        <span>
          {tx(
            "Confirmo a categoria, certificação e autorização para guardar esta ficha privada.",
            "I confirm the category, certification and permission to store this private datasheet."
          )}
        </span>
      </label>
      <Button
        type="button"
        disabled={busy || !file || !authorised || uploaded || !validAssembly}
        onClick={() => void submit()}
      >
        {busy ? (
          <Loader2 size={16} className="animate-spin" />
        ) : (
          <FileUp size={16} />
        )}
        {tx(
          busy
            ? "A guardar…"
            : dossierId
              ? "Tentar guardar ficha novamente"
              : "Guardar ficha e abrir comparação",
          busy
            ? "Saving…"
            : dossierId
              ? "Retry datasheet upload"
              : "Save sheet and open comparison"
        )}
      </Button>
      <small>
        {tx(
          "PDF até 12 MB. Guardar não chama IA nem aprova o material. No dossiê pode pedir análise ao gateway corporativo ou registar uma leitura manual com página/citação.",
          "PDF up to 12 MB. Saving does not call AI or approve the material. In the dossier, request corporate-gateway analysis or record a manual reading with page/quote."
        )}
      </small>
      {error && (
        <p role="alert" className="lmw-warning">
          {error}
        </p>
      )}
      {dossierId && (
        <p role="status">
          {tx("Dossiê", "Dossier")} #{dossierId} ·{" "}
          {tx(
            uploaded
              ? "ficha guardada"
              : "upload pendente; tentar novamente não cria outro dossiê",
            uploaded
              ? "datasheet saved"
              : "upload pending; retry does not create another dossier"
          )}
        </p>
      )}
      {dossierId && (
        <Button
          type="button"
          variant="outline"
          disabled={busy}
          onClick={() => onOpen(dossierId)}
        >
          {tx("Abrir dossiê", "Open dossier")}
          <ArrowRight size={16} />
        </Button>
      )}
    </aside>
  );
}
