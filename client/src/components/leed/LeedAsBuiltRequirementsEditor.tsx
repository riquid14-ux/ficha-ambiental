import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import type { AsBuiltRequirement } from "@shared/leed-as-built";
import { asBuiltText } from "./leed-as-built-text";
import type { WorkbenchLanguage } from "./leed-material-workbench-text";

export function LeedAsBuiltRequirementsEditor({ value, onChange, language }: { value: AsBuiltRequirement[]; onChange: (value: AsBuiltRequirement[]) => void; language: WorkbenchLanguage }) {
  const t = (key: keyof typeof asBuiltText) => asBuiltText[key][language];
  const update = (index: number, patch: Partial<AsBuiltRequirement>) => onChange(value.map((r, i) => i === index ? { ...r, ...patch } : r));
  return <section className="lmw-panel lmw-asbuilt-editor"><div className="lmw-actions"><h3>{t("requirements")}</h3><Button type="button" variant="outline" disabled={value.length >= 20} onClick={() => onChange([...value, { id: crypto.randomUUID(), requirement: "", source: "", revision: "", operator: "documentary", value: null, unit: "" }])}>{t("add")}</Button></div>
    <p className="lmw-muted">{t("requirementsHelp")}</p>
    {!value.length && <p className="lmw-muted">{t("noRequirements")}</p>}
    {value.map((r, index) => <fieldset key={r.id} className="lmw-asbuilt-requirement"><legend>{index + 1}</legend><label className="lmw-field"><span>{t("requirement")}</span><Textarea required minLength={3} maxLength={1500} value={r.requirement} onChange={e => update(index, { requirement: e.target.value })} /></label>
      <div className="lmw-form-grid"><label className="lmw-field"><span>{t("source")}</span><Input required minLength={3} maxLength={1000} value={r.source} onChange={e => update(index, { source: e.target.value })} /></label>
        <label className="lmw-field"><span>{t("revision")}</span><Input required maxLength={120} value={r.revision} onChange={e => update(index, { revision: e.target.value })} /></label>
        <label className="lmw-field"><span>{t("comparison")}</span><select value={r.operator} onChange={e => update(index, { operator: e.target.value as AsBuiltRequirement["operator"], value: null, unit: "" })}>{(["documentary", "min", "max", "equal"] as const).map(op => <option key={op} value={op}>{t(op)}</option>)}</select></label>
        {r.operator !== "documentary" && <><label className="lmw-field"><span>{t("value")}</span><Input required type="number" step="any" min={-1e12} max={1e12} value={r.value ?? ""} onChange={e => update(index, { value: e.target.value === "" ? null : Number(e.target.value) })} /></label><label className="lmw-field"><span>{t("unit")}</span><Input required maxLength={100} value={r.unit} onChange={e => update(index, { unit: e.target.value })} /></label></>}
      </div><Button type="button" variant="ghost" onClick={() => onChange(value.filter((_,i) => i !== index))}>{t("remove")}</Button></fieldset>)}
    {value.some(r => r.operator !== "documentary") && <p className="lmw-muted">{t("numericHelp")}</p>}
  </section>;
}
