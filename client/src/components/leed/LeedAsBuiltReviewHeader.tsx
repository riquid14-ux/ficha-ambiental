import { Button } from "@/components/ui/button";
import { asBuiltText } from "./leed-as-built-text";
import { workbenchText } from "./leed-material-workbench-text";
import type { WorkbenchLanguage } from "./leed-material-workbench-text";
import { readLeedMaterialMetadata } from "@shared/leed-material-record";
import { materialReviewSummary } from "./leed-as-built-view";
export function LeedAsBuiltReviewHeader({ material, documents, version, credits, certification, language, onEdit }: { material: any; documents: any[]; version: string; credits?: any[]; certification?: any; language: WorkbenchLanguage; onEdit?: () => void }) {
  const t = (key: keyof typeof asBuiltText) => asBuiltText[key][language];
  const summary = materialReviewSummary(material, documents, version, credits, certification);
  const metadata = readLeedMaterialMetadata(material.metadataJson) ?? {};
  return <section className="lmw-review-route lmw-panel" aria-label={t("title")}><div className="lmw-actions"><div><p className="lmw-eyebrow">AS-BUILT · LEED</p><h2>{t("title")}</h2></div><span className="lmw-route-state" data-stage={summary.stage}>{t(summary.stage)}</span></div>
    <p>{t("intro")}</p><ol className="lmw-review-steps" aria-label={t("title")}>{(language === "pt" ? ["Produto real", "Âmbito e requisitos", "Ficha técnica privada", "Scan e comparação", "Decisão humana"] : ["Actual product", "Scope and requirements", "Private datasheet", "Scan and comparison", "Human decision"]).map((name,i) => <li key={name}><span>{i+1}</span>{name}</li>)}</ol>
    <div className="lmw-route-counts"><span><strong>{summary.supports}</strong> {language === "pt" ? "com evidência" : "with evidence"}</span><span><strong>{summary.gaps}</strong> {language === "pt" ? "lacunas" : "gaps"}</span><span><strong>{summary.conflicts}</strong> {language === "pt" ? "conflitos" : "conflicts"}</span></div>
    <p className="lmw-muted">{t(material.recordStatus === "installed" ? "installed" : material.recordStatus === "proposed" ? "proposed" : "toVerify")}</p><dl className="lmw-review-scope"><div><dt>{workbenchText.location[language]}</dt><dd>{metadata.location || workbenchText.unset[language]}</dd></div>{(["installationReference", "documentRevision", "installationResponsible"] as const).map(key => <div key={key}><dt>{t(key)}</dt><dd>{metadata[key] || workbenchText.unset[language]}</dd></div>)}</dl>
    {onEdit && <Button type="button" variant="outline" onClick={onEdit}>{t("edit")}</Button>}
  </section>;
}
