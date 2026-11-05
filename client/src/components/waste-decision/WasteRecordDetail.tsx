import { useLanguage } from "@/contexts/LanguageContext";
import {
  formatTonnes,
  safeEgarUrl,
  wasteDate,
  wasteGaps,
  wasteHazard,
  wasteQuantity,
  type LerReference,
  type WasteRecord,
} from "./waste-model";

export function WasteRecordQuantity({ record }: { record: WasteRecord }) {
  const { t, language } = useLanguage();
  const quantity = wasteQuantity(record);
  return (
    <div>
      {quantity.value === null ? (
        <span className="text-destructive">{t("Não interpretável")}</span>
      ) : (
        formatTonnes(quantity.value)
      )}
      <p className="wd-row-detail">
        {quantity.corrected ? "Corrigida" : t("Original")} {t("· declarada")} </p>
      {quantity.corrected && (
        <p className="wd-row-detail"> {t("Original:")} {String(record.quantity ?? "—")}
        </p>
      )}
    </div>
  );
}

export function WasteRecordDetail({
  record,
  catalog,
  projectName,
}: {
  record: WasteRecord;
  catalog: LerReference[];
  projectName?: string;
}) {
  const { t, language } = useLanguage();
  const gaps = wasteGaps(record, catalog);
  const hazard = wasteHazard(record, catalog);
  const documentUrl = safeEgarUrl(record.egarLink);
  return (
    <details className="wd-row-detail">
      <summary>
        {gaps.length
          ? `${gaps.length} ${t("lacunas · ver rastreabilidade")}`
          : t("Campos disponíveis · ver rastreabilidade")}
      </summary>
      <p>
        <strong>{t("Projeto:")}</strong> {projectName || `#${record.projectId || "—"}`}
      </p>
      <p>
        <strong>{t("Subprojecto:")}</strong> {record.subProjectName || t("Não atribuído")}
      </p>
      <p>
        <strong>{t("Entidade contributora:")}</strong>{" "}
        {record.companyName || t("Não atribuída")}
      </p>
      {record.parentCompanyId && (
        <p>
          <strong>{t("EE de consolidação:")}</strong> #{record.parentCompanyId}
        </p>
      )}
      <p>
        <strong>{t("Perigosidade de referência:")}</strong>{" "}
        {hazard === "hazardous"
          ? t("Perigoso")
          : hazard === "nonhazardous"
            ? t("Não perigoso")
            : t("LER sem classificação no catálogo")}
      </p>
      <p>
        <strong>{t("Registo de origem:")}</strong> {t("e-GAR #")}{record.id}
        {record.createdBy ? ` · ${t("autor")} #${record.createdBy}` : ""}
      </p>
      {record.createdAt && (
        <p>
          <strong>{t("Registado em:")}</strong>{" "}
          {wasteDate(record.createdAt)?.toLocaleString(language === "en" ? "en-GB" : "pt-PT") ||
            t("Não disponível")}
        </p>
      )}
      <p>
        <strong>{t("Documento:")}</strong>{" "}
        {documentUrl ? (
          <a
            href={documentUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="text-primary underline underline-offset-4"
          > {t("Abrir ligação e-GAR")} </a>
        ) : (
          t("Não existe ligação válida nos campos consultados")
        )}
      </p>
      {gaps.length > 0 && (
        <ul>
          {gaps.map(gap => (
            <li key={gap}>{t(gap)}</li>
          ))}
        </ul>
      )}
      <p> {t("Estado e-GAR, prazo de validação e comprovativo de tratamento não disponíveis nesta fonte. Campos completos não significam validação documental.")} </p>
    </details>
  );
}
