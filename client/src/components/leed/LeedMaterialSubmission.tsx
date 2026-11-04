import { useState } from "react";
import { FileUp, FileSearch, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { WorkbenchField } from "./LeedMaterialRecordForm";
import { submissionText as text } from "./leed-material-submission-text";
import { workbenchAreas, workbenchText, type WorkbenchLanguage } from "./leed-material-workbench-text";

export function LeedMaterialSubmission({ materials, activeArea, language, onAreaChange, onOpen, onCreate }: {
  materials: any[]; activeArea: string; language: WorkbenchLanguage; onAreaChange: (area: string) => void;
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
    <p className="lmw-muted">{t("steps")}</p>
    {mode && <div className="lmw-submission-picker"><h4>{t("choose")}</h4><p className="lmw-muted">{t("chooseHelp")}</p>
      <div className="lmw-form-grid"><WorkbenchField label={workbenchText.area[language]}><select value={area} onChange={event => { setArea(event.target.value); setRecordId(""); if (event.target.value !== "all") onAreaChange(event.target.value); }}>
        <option value="all">{workbenchText.allAreas[language]}</option>{areas.map(id => <option key={id} value={id}>{workbenchAreas[id]?.[language] ?? id}</option>)}
      </select></WorkbenchField><WorkbenchField label={t("existing")}><select value={selected ? recordId : ""} onChange={event => setRecordId(event.target.value)}>
        <option value="">{t("select")}</option>{rows.map(material => <option key={material.id} value={material.id}>{material.elementName} · {material.productName || workbenchText.unset[language]} · {material.manufacturer || workbenchText.unset[language]} · #{material.id}</option>)}
      </select></WorkbenchField></div>
      {!rows.length && <p role="status" className="lmw-muted">{t("noRecords")}</p>}
      {selected && <div className="lmw-record-facts"><p><strong>{workbenchText.productName[language]}: </strong>{selected.productName || workbenchText.unset[language]}</p><p><strong>{workbenchText.manufacturer[language]}: </strong>{selected.manufacturer || workbenchText.unset[language]}</p><p><strong>{workbenchText.area[language]}: </strong>{workbenchAreas[selected.buildingArea]?.[language] ?? selected.buildingArea}</p></div>}
      <p className="lmw-warning">{t("beforeUpload")}</p><p className="lmw-muted">{t("actualProduct")}</p>
      <div className="lmw-actions"><Button type="button" variant="outline" onClick={() => { setMode(null); onCreate(area === "all" ? activeArea : area); }}><Plus size={16} aria-hidden="true" />{t("create")}</Button>
        {selected && <Button type="button" onClick={() => { setMode(null); onOpen(selected.id); }}>{t(mode === "submit" ? "openUpload" : "openVerify")}</Button>}</div>
    </div>}
  </section>;
}
