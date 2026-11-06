import { useState } from "react";
import { FileUp, FileSearch, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { submissionText as text } from "./leed-material-submission-text";
import { parseRecordJson, workbenchAreas, workbenchText, type WorkbenchLanguage } from "./leed-material-workbench-text";

export function MaterialSubmissionSteps({ language, current }: { language: WorkbenchLanguage; current: number }) {
  return <ol className="lmw-submission-steps" aria-label={text.steps[language]}>{(["stepChoose", "stepIdentify", "stepAttach", "stepVerify", "stepDecide"] as const).map((key, index) => <li key={key} aria-current={current === index + 1 ? "step" : undefined}><span aria-hidden="true">{index + 1}</span>{text[key][language]}</li>)}</ol>;
}

export function MaterialIdentityCard({ material, certificationId, leedSystem, language, association = false }: {
  material: any; certificationId?: number; leedSystem?: string; language: WorkbenchLanguage; association?: boolean;
}) {
  const t = (key: keyof typeof text) => text[key][language];
  const unset = workbenchText.unset[language];
  const metadata = parseRecordJson(material.metadataJson) ?? material.metadata ?? {};
  const savedId = Number.isInteger(material.id) && material.id > 0 ? material.id : null;
  const destination = certificationId ?? material.certificationId;
  const updated = material.updatedAt ? new Date(material.updatedAt) : null;
  return <section className="lmw-identity-card" aria-label={t(association ? "association" : "registeredIdentity")} data-material-id={savedId ?? undefined}>
    <p className="lmw-identity-caption">{t(association ? "association" : "registeredIdentity")}</p>
    <p className="lmw-identity-name"><strong>{material.elementName || unset} · {material.productName || unset} · {material.manufacturer || unset} / {t("dossier")} {savedId ? `#${savedId}` : unset}</strong></p>
    <dl className="lmw-identity-facts"><div><dt>{t("savedMaterialId")}</dt><dd>{savedId ? `#${savedId}` : unset}</dd></div>
      <div><dt>{workbenchText.materialFamily[language]}</dt><dd>{material.materialFamily || unset}</dd></div>
      <div><dt>{workbenchText.area[language]}</dt><dd>{workbenchAreas[material.buildingArea]?.[language] ?? material.buildingArea ?? unset}</dd></div>
      <div><dt>{t("reference")}</dt><dd>{metadata.reference || material.sourceReferenceUrl || unset}</dd></div>
      <div><dt>{t("destination")}</dt><dd>{Number.isInteger(destination) && destination > 0 ? `#${destination}` : unset}</dd></div>
      <div><dt>{t("currentVersion")}</dt><dd>{leedSystem || unset}</dd></div>
      {updated && Number.isFinite(updated.getTime()) && <div><dt>{t("recordVersion")}</dt><dd>{updated.toLocaleString(language === "en" ? "en-GB" : "pt-PT")}</dd></div>}
    </dl>
  </section>;
}

export function LeedMaterialSubmission({ materials, certificationId, leedSystem, activeArea, language, onAreaChange, onOpen, onCreate }: {
  materials: any[]; certificationId?: number; leedSystem?: string; activeArea: string; language: WorkbenchLanguage; onAreaChange: (area: string) => void;
  onOpen: (id: number) => void; onCreate: (area: string) => void;
}) {
  const t = (key: keyof typeof text) => text[key][language];
  const [mode, setMode] = useState<"submit" | "verify" | null>(null);
  const [area, setArea] = useState("all");
  const [recordId, setRecordId] = useState("");
  const rows = materials.filter(material => area === "all" || material.buildingArea === area);
  const selected = rows.find(material => String(material.id) === recordId);
  const areas = Array.from(new Set([...Object.keys(workbenchAreas), ...materials.map(material => String(material.buildingArea))]));
  function start(next: "submit" | "verify") { setMode(next); setArea("all"); setRecordId(""); }
  return <section className="lmw-submission lmw-panel" aria-labelledby="leed-material-submit-title">
    <div className="lmw-actions"><div><p className="lmw-eyebrow">PDF · LEED</p><h3 id="leed-material-submit-title">{t("title")}</h3><p className="lmw-muted">{t("intro")}</p></div>
      <div className="lmw-entry-actions"><Button type="button" aria-expanded={mode === "submit"} onClick={() => start("submit")}><FileUp size={16} aria-hidden="true" />{t("submit")}</Button>
        <Button type="button" variant="outline" aria-expanded={mode === "verify"} onClick={() => start("verify")}><FileSearch size={16} aria-hidden="true" />{t("verify")}</Button></div></div>
    <MaterialSubmissionSteps language={language} current={selected ? 2 : 1} />
    {mode && <div className="lmw-submission-picker"><h4>{t("choose")}</h4><p className="lmw-muted">{t("chooseHelp")}</p>
      <div className="lmw-form-grid"><label className="lmw-field"><span>{workbenchText.area[language]}</span><select value={area} onChange={event => { setArea(event.target.value); setRecordId(""); if (event.target.value !== "all") onAreaChange(event.target.value); }}>
        <option value="all">{workbenchText.allAreas[language]}</option>{areas.map(id => <option key={id} value={id}>{workbenchAreas[id]?.[language] ?? id}</option>)}
      </select></label><label className="lmw-field"><span>{t("existing")}</span><select value={selected ? recordId : ""} onChange={event => setRecordId(event.target.value)}>
        <option value="">{t("select")}</option>{rows.map(material => <option key={material.id} value={material.id}>{material.elementName} · {material.productName || workbenchText.unset[language]} · {material.manufacturer || workbenchText.unset[language]} · #{material.id}</option>)}
      </select></label></div>
      {!rows.length && <p role="status" className="lmw-muted">{t("noRecords")}</p>}
      {selected && <MaterialIdentityCard material={selected} certificationId={certificationId} leedSystem={leedSystem} language={language} />}
      <p className="lmw-muted">{t("beforeUpload")}</p>
      <div className="lmw-actions"><Button type="button" variant="outline" onClick={() => { setMode(null); onCreate(area === "all" ? activeArea : area); }}><Plus size={16} aria-hidden="true" />{t("create")}</Button>
        {selected && <Button type="button" onClick={() => { setMode(null); onOpen(selected.id); }}>{t(mode === "submit" ? "openUpload" : "openVerify")}</Button>}</div>
    </div>}
  </section>;
}
