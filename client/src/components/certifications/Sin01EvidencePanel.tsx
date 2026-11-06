import React from "react";
import { useEffect, useRef, useState } from "react";
import type { Sin01Evidence } from "@shared/sin01-certifications";
import { sin01T, type Sin01Language } from "@/lib/sin01-certifications-text";
import { privateDocumentUrl } from "@/components/leed/leed-material-analysis-view";
import { Button } from "@/components/ui/button";
import { Upload, FileText, ExternalLink } from "lucide-react";
import { Sin01Panel, Sin01Field, Sin01Notice } from "./Sin01Common";
export const SIN01_UI_MAX_FILE_BYTES = 5 * 1024 * 1024;
export function sin01EvidenceFileValid(
  file: Pick<File, "size" | "type">
): boolean {
  return (
    file.size > 0 &&
    file.size <= SIN01_UI_MAX_FILE_BYTES &&
    ["application/pdf", "image/png", "image/jpeg", "image/webp"].includes(
      file.type
    )
  );
}
export function sin01ReadFileBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result);
      resolve(result.slice(result.indexOf(",") + 1));
    };
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
}
export function Sin01EvidencePanel({
  evidence,
  language,
  disabled,
  uploading,
  onUpload,
  onTransientDirty,
}: {
  evidence: Sin01Evidence[];
  language: Sin01Language;
  disabled: boolean;
  uploading: boolean;
  onUpload: (file: File, title: string) => Promise<void>;
  onTransientDirty?: (dirty: boolean) => void;
}) {
  const t = sin01T(language);
  const [title, setTitle] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [error, setError] = useState<string | null>(null);
  const ref = useRef<HTMLInputElement>(null);
  useEffect(() => {
    onTransientDirty?.(!!file || title !== "");
  }, [file, title, onTransientDirty]);
  return (
    <Sin01Panel title={t("evidence")} description={t("evidenceHelp")}>
      <fieldset disabled={disabled || uploading} className="sin01-upload-form">
        <Sin01Field
          label={t("evidenceTitle")}
          value={title}
          onChange={setTitle}
        />
        <label className="sin01-field">
          <span>{t("chooseFile")}</span>
          <input
            ref={ref}
            type="file"
            accept="application/pdf,image/png,image/jpeg,image/webp"
            onChange={e => {
              setFile(e.target.files?.[0] ?? null);
              setError(null);
            }}
          />
        </label>
        <Button
          disabled={disabled || uploading || !file || !title.trim()}
          onClick={async () => {
            if (!file || !title.trim() || !sin01EvidenceFileValid(file)) {
              setError(t("fileInvalid"));
              return;
            }
            setError(null);
            try {
              await onUpload(file, title.trim());
              setFile(null);
              setTitle("");
              if (ref.current) ref.current.value = "";
            } catch {
              setError(t("uploadError"));
            }
          }}
        >
          <Upload size={16} />
          {t(uploading ? "uploading" : "upload")}
        </Button>
      </fieldset>
      <p className="sin01-muted">{t("uploadHelp")}</p>
      {error && (
        <div role="alert">
          <Sin01Notice danger>{error}</Sin01Notice>
        </div>
      )}
      {!evidence.length && <p className="sin01-muted">{t("noEvidence")}</p>}
      <div className="sin01-evidence-list">
        {evidence.map(item => {
          const url = privateDocumentUrl(item.fileKey);
          return (
            <article key={item.id}>
              <FileText size={20} />
              <div>
                <strong>{item.title}</strong>
                <p className="sin01-muted">
                  {item.filename} ·{" "}
                  {new Date(item.createdAt).toLocaleDateString(
                    language === "en" ? "en-GB" : "pt-PT"
                  )}
                </p>
              </div>
              {url && (
                <a
                  href={url}
                  target="_blank"
                  rel="noopener noreferrer"
                  data-sin01-download="true"
                >
                  <ExternalLink size={16} />
                  {t("openFile")}
                </a>
              )}
            </article>
          );
        })}
      </div>
    </Sin01Panel>
  );
}
