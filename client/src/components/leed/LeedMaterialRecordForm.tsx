import { useRef, useState, type FormEvent, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { trpc } from "@/lib/trpc";
import { toast } from "sonner";
import { leedMaterialMetadataSchema, readLeedMaterialMetadata } from "@shared/leed-material-record";
import type { LeedMaterialTemplate } from "@shared/leed-material-library";
import { materialCreditIds, safeHttps, templateLabel, workbenchAreas, workbenchText as text, type WorkbenchLanguage } from "./leed-material-workbench-text";
import { submissionText } from "./leed-material-submission-text";
import { MaterialIdentityCard, MaterialSubmissionSteps } from "./LeedMaterialSubmission";
import { LeedAsBuiltRequirementsEditor } from "./LeedAsBuiltRequirementsEditor";
import { asBuiltText } from "./leed-as-built-text";
import type { AsBuiltRequirement } from "@shared/leed-as-built";
import { leedUsedMaterialComplete, leedUsedQuantitiesSchema } from "@shared/leed-material-procurement";
import { procurementText } from "./leed-material-procurement-text";
import { LeedMaterialProcurementRequirements } from "./LeedMaterialProcurement";
import type { LeedMaterialAssembly } from "@shared/leed-material-assembly";
import { LeedMaterialAssemblyEditor } from "./LeedMaterialAssemblyEditor";

type RecordStatus = "installed" | "proposed" | "to_verify";
type Draft = { buildingArea: string; elementName: string; materialFamily: string; productName: string; manufacturer: string; supplier: string; recordStatus: RecordStatus; quantity: string; quantityUnit: string; sourceSystem: string; sourceReferenceUrl: string; creditIds: number[] };
const metadataSections = [
  { title: "traceability", help: "statusHelp", keys: ["installationDate", "location", "batchReference", "productGrade"] },
  { title: "carbon", help: "carbonHelp", keys: ["epdNumber", "epdValidUntil", "declaredUnit", "gwpA1A3", "gwpIndicator", "epdSourceUrl", "serviceLifeYears", "verificationNote"] },
  { title: "voc", help: "vocHelp", keys: ["vocContentGL", "vocCategory", "vocStandard", "emissionsTestReference"] },
] as const;
type MetadataKey = typeof metadataSections[number]["keys"][number];
const metadataFields: MetadataKey[] = metadataSections.flatMap(section => [...section.keys]);
export function WorkbenchField({ label, children }: { label: string; children: ReactNode }) {
  return <label className="lmw-field"><span>{label}</span>{children}</label>;
}
export function LeedMaterialRecordForm({ certificationId, leedSystem = "", saveUsed = false, activeArea, material, seed, requireProductIdentity = false, credits, language, onClose, onSaved }: {
  certificationId: number; leedSystem?: string; saveUsed?: boolean; activeArea: string; material?: any; seed?: LeedMaterialTemplate | null; requireProductIdentity?: boolean; credits: any[]; language: WorkbenchLanguage; onClose: () => void; onSaved: (id: number) => void;
}) {
  const t = (key: keyof typeof text) => text[key][language];
  const baseMetadata = readLeedMaterialMetadata(material?.metadataJson) ?? material?.metadata ?? (seed ? { procurementCategoryId: seed.id } : {});
  const [draft, setDraft] = useState<Draft>(() => ({
    buildingArea: material?.buildingArea ?? seed?.area ?? (activeArea === "all" ? "estrutura" : activeArea),
    elementName: material?.elementName ?? (seed ? templateLabel(seed, language) : ""),
    materialFamily: material?.materialFamily ?? (language === "en" ? seed?.materialFamilyEn ?? seed?.materialFamily : seed?.materialFamily) ?? "", productName: material?.productName ?? "",
    manufacturer: material?.manufacturer ?? "", supplier: material?.supplier ?? "", recordStatus: saveUsed ? "installed" : material?.recordStatus ?? "to_verify",
    quantity: String(material?.quantity ?? ""), quantityUnit: material?.quantityUnit ?? "", sourceSystem: material?.sourceSystem ?? "",
    sourceReferenceUrl: material?.sourceReferenceUrl ?? "", creditIds: material ? materialCreditIds(material) : [],
  }));
  const [metadata, setMetadata] = useState<Record<MetadataKey, string>>(() => Object.fromEntries(metadataFields.map(key => [key, String(baseMetadata[key] ?? "")])) as Record<MetadataKey, string>);
  const [asBuiltRequirements, setAsBuiltRequirements] = useState<AsBuiltRequirement[]>(baseMetadata.asBuiltRequirements ?? []);
  const [assembly, setAssembly] = useState<LeedMaterialAssembly | undefined>(baseMetadata.assembly);
  const [scopeMetadata, setScopeMetadata] = useState({ installationReference: baseMetadata.installationReference ?? "", installationResponsible: baseMetadata.installationResponsible ?? "", documentRevision: baseMetadata.documentRevision ?? "", identityConfirmed: baseMetadata.identityConfirmed === true });
  const [used, setUsed] = useState({ weight: String(baseMetadata.usedQuantities?.weight ?? ""), weightUnit: baseMetadata.usedQuantities?.weightUnit ?? "kg", areaM2: String(baseMetadata.usedQuantities?.areaM2 ?? ""), confirmed: false });
  const p = (key: keyof typeof procurementText) => procurementText[key][language];
  const a = (key: keyof typeof asBuiltText) => asBuiltText[key][language];
  const [validation, setValidation] = useState("");
  const submitting = useRef(false);
  const [busy, setBusy] = useState(false);
  const utils = trpc.useUtils();
  const completed = (id: number) => { toast.success(t("saved")); void utils.leed.workspace.invalidate(); void utils.leed.materialHistory.invalidate({ materialId: id }); onSaved(id); };
  const failed = (error: { message: string }) => { submitting.current = false; setBusy(false); setValidation(error.message); };
  const create = trpc.leed.createMaterial.useMutation({ onSuccess: result => {
    if (!Number.isInteger(result.id) || result.id <= 0) { failed({ message: submissionText.destinationMissing[language] }); return; }
    completed(result.id);
  }, onError: failed });
  const update = trpc.leed.updateMaterial.useMutation({ onSuccess: () => completed(material.id), onError: failed });
  const pending = busy || create.isPending || update.isPending;
  const set = <K extends keyof Draft>(key: K, value: Draft[K]) => { setDraft(current => ({ ...current, [key]: value })); if (key === "productName" || key === "manufacturer") setScopeMetadata(current => ({ ...current, identityConfirmed: false })); };
  const inputFields: { key: Exclude<keyof Draft, "recordStatus" | "creditIds" | "buildingArea">; max: number; type?: string }[] = [
    { key: "elementName", max: 255 }, { key: "materialFamily", max: 255 }, { key: "productName", max: 500 },
    { key: "manufacturer", max: 255 }, { key: "supplier", max: 255 }, { key: "quantity", max: 100 }, { key: "quantityUnit", max: 40 },
    { key: "sourceSystem", max: 80 }, { key: "sourceReferenceUrl", max: 2000, type: "url" },
  ];
  const identityKeys = ["elementName", "materialFamily", "productName", "manufacturer", "sourceReferenceUrl"];
  const renderInput = (field: typeof inputFields[number]) => <WorkbenchField key={field.key} label={t(field.key)}><Input value={draft[field.key]} type={field.type ?? "text"} maxLength={field.max}
    required={field.key === "elementName" || (requireProductIdentity && ["productName", "manufacturer"].includes(field.key))} minLength={field.key === "elementName" ? 2 : undefined} onChange={event => set(field.key, event.target.value)} /></WorkbenchField>;
  function submit(event: FormEvent) {
    event.preventDefault(); if (submitting.current || pending) return; setValidation("");
    if (requireProductIdentity && (!draft.productName.trim() || !draft.manufacturer.trim())) { setValidation(submissionText.actualProduct[language]); return; }
    if (draft.sourceReferenceUrl.trim() && !safeHttps(draft.sourceReferenceUrl)) { setValidation(t("invalidUrl")); return; }
    const fields = { ...draft, elementName: draft.elementName.trim(), sourceReferenceUrl: draft.sourceReferenceUrl.trim() || null };
    const raw: Record<string, unknown> = { ...baseMetadata, ...scopeMetadata, asBuiltRequirements };
    delete raw.assembly;
    if (assembly?.layers.length) raw.assembly = assembly;
    metadataFields.forEach(key => {
      delete raw[key]; const value = metadata[key].trim();
      if (value) raw[key] = ["gwpA1A3", "serviceLifeYears", "vocContentGL"].includes(key) ? Number(value) : value;
    });
    if (draft.recordStatus === "installed") {
      const amounts = leedUsedQuantitiesSchema.safeParse({ ...(used.weight.trim() ? { weight: Number(used.weight), weightUnit: used.weightUnit } : {}), ...(used.areaM2.trim() ? { areaM2: Number(used.areaM2) } : {}) });
      if (!amounts.success || !used.confirmed) { setValidation(p("usedInvalid")); return; }
      raw.usedQuantities = amounts.data; raw.usedConfirmed = true;
      if (!leedUsedMaterialComplete({ ...fields, metadata: raw })) { setValidation(p("usedInvalid")); return; }
      // One primary inventory amount for legacy consumers; both explicit amounts
      // remain in metadata. No conversion or multiplication is performed.
      fields.quantity = String(amounts.data.weight ?? amounts.data.areaM2);
      fields.quantityUnit = amounts.data.weight !== undefined ? amounts.data.weightUnit! : "m²";
    } else if (baseMetadata.usedConfirmed) raw.usedConfirmed = false;
    const hasFactor = metadata.gwpA1A3.trim() !== "";
    if (hasFactor && (!safeHttps(metadata.epdSourceUrl) || !metadata.verificationNote.trim() || !metadata.declaredUnit.trim())) { setValidation(t("invalidCarbon")); return; }
    const parsed = leedMaterialMetadataSchema.safeParse(raw);
    if (!parsed.success) { setValidation(t("invalidMetadata")); return; }
    submitting.current = true; setBusy(true);
    if (!material) { create.mutate({ ...fields, sourceReferenceUrl: fields.sourceReferenceUrl || undefined, certificationId, metadata: parsed.data }); return; }
    update.mutate({ ...fields, materialId: material.id, metadata: parsed.data });
  }
  return <Dialog open onOpenChange={open => { if (!open && !pending) onClose(); }}><DialogContent className="lmw-form-dialog max-h-[90vh] overflow-y-auto sm:max-w-3xl" showCloseButton={false}><DialogHeader>
    <DialogTitle>{t(material ? "edit" : "new")}</DialogTitle><DialogDescription>{t(material ? "editHelp" : "newHelp")}</DialogDescription>
  </DialogHeader><form onSubmit={submit} className="lmw space-y-5">
    <MaterialSubmissionSteps language={language} current={2} />
    {material ? <MaterialIdentityCard material={material} certificationId={certificationId} language={language} /> : <p className="lmw-muted">{submissionText.destination[language]} #{certificationId}. {submissionText.unsavedIdentity[language]}</p>}
    <section className="lmw-panel"><h3>2 · {submissionText.stepIdentify[language]}</h3><p className="lmw-muted">{submissionText.actualProduct[language]}</p>
    <div className="lmw-form-grid"><WorkbenchField label={t("area")}><select value={draft.buildingArea} onChange={event => set("buildingArea", event.target.value)}>
      {!workbenchAreas[draft.buildingArea] && <option value={draft.buildingArea}>{draft.buildingArea}</option>}
      {Object.entries(workbenchAreas).map(([id, label]) => <option key={id} value={id}>{label[language]}</option>)}
    </select></WorkbenchField>{inputFields.filter(field => identityKeys.includes(field.key)).map(renderInput)}</div></section>
    <section className="lmw-panel"><h3>{a("scope")}</h3><p className="lmw-muted">{a("scopeHelp")}</p><label className="lmw-confirm"><input type="checkbox" checked={scopeMetadata.identityConfirmed} onChange={e => setScopeMetadata(current => ({ ...current, identityConfirmed: e.target.checked }))} /><span>{a("identityConfirmed")}</span></label><div className="lmw-form-grid">{(["installationReference", "installationResponsible", "documentRevision"] as const).map(key => <WorkbenchField key={key} label={a(key)}><Input maxLength={key === "installationReference" ? 1000 : key === "installationResponsible" ? 255 : 120} value={scopeMetadata[key]} onChange={e => setScopeMetadata(current => ({ ...current, [key]: e.target.value }))} /></WorkbenchField>)}</div></section>
    {baseMetadata.procurementCategoryId && <LeedMaterialProcurementRequirements categoryId={baseMetadata.procurementCategoryId} certificationId={certificationId} version={leedSystem} credits={credits} language={language} />}
    <LeedMaterialAssemblyEditor value={assembly} onChange={next => { setAssembly(next); setScopeMetadata(current => ({ ...current, identityConfirmed: false })); }} language={language} disabled={pending} />
    <details className="lmw-panel"><summary>{p("optionalRules")}</summary><p className="lmw-muted">{p("optionalHelp")}</p><LeedAsBuiltRequirementsEditor value={asBuiltRequirements} onChange={setAsBuiltRequirements} language={language} /></details>
    <details className="lmw-panel" open={saveUsed || undefined}><summary>{p("saveUsed")}</summary><p className="lmw-muted">{p("usedHelp")}</p><Button type="button" variant="outline" onClick={() => set("recordStatus", draft.recordStatus === "installed" ? "to_verify" : "installed")}>{t(draft.recordStatus === "installed" ? "installed" : "to_verify")}</Button>
      {draft.recordStatus === "installed" && <><div className="lmw-form-grid"><WorkbenchField label={p("weight")}><Input type="number" min="0.000001" max="1000000000000" step="any" value={used.weight} onChange={e => setUsed(current => ({ ...current, weight: e.target.value, confirmed: false }))} /></WorkbenchField><WorkbenchField label={p("weightUnit")}><select value={used.weightUnit} onChange={e => setUsed(current => ({ ...current, weightUnit: e.target.value, confirmed: false }))}><option value="kg">kg</option><option value="t">t</option></select></WorkbenchField><WorkbenchField label={p("area")}><Input type="number" min="0.000001" max="1000000000000" step="any" value={used.areaM2} onChange={e => setUsed(current => ({ ...current, areaM2: e.target.value, confirmed: false }))} /></WorkbenchField></div><label className="lmw-confirm"><input type="checkbox" checked={used.confirmed} onChange={e => setUsed(current => ({ ...current, confirmed: e.target.checked }))} /><span>{p("usedConfirm")}</span></label></>}
    </details>
    <details className="lmw-panel"><summary>{submissionText.additionalFields[language]}</summary>
    <div className="lmw-form-grid"><WorkbenchField label={t("recordStatus")}><select value={draft.recordStatus} onChange={event => set("recordStatus", event.target.value as RecordStatus)}>
      {(["to_verify", "proposed", "installed"] as const).map(status => <option key={status} value={status}>{t(status)}</option>)}
    </select></WorkbenchField>{inputFields.filter(field => !identityKeys.includes(field.key)).map(renderInput)}</div>
    <p className="lmw-muted">{t("statusHelp")}</p>
    <fieldset className="lmw-credit-options"><legend>{t("creditLinks")}</legend>{!credits.length ? <p className="lmw-muted">{t("noCredits")}</p> : credits.map(credit => <label key={credit.id}>
      <input type="checkbox" checked={draft.creditIds.includes(credit.id)} disabled={!draft.creditIds.includes(credit.id) && draft.creditIds.length >= 20}
        onChange={event => set("creditIds", event.target.checked ? [...draft.creditIds, credit.id] : draft.creditIds.filter(id => id !== credit.id))} />
      <span>{credit.itemCode} {credit.title}</span>
    </label>)}</fieldset>
    </details>
    {metadataSections.map(section => <details key={section.title} className="lmw-panel" open={saveUsed && section.title === "traceability" || undefined}><summary>{t(section.title)}</summary><p className="lmw-muted">{t(section.help)}</p><div className="lmw-form-grid">
      {section.keys.map(key => <WorkbenchField key={key} label={t(key)}>{key === "verificationNote" ? <Textarea value={metadata[key]} maxLength={4000} onChange={event => setMetadata(current => ({ ...current, [key]: event.target.value }))} /> :
        <Input type={key === "installationDate" || key === "epdValidUntil" ? "date" : ["gwpA1A3", "serviceLifeYears", "vocContentGL"].includes(key) ? "number" : key === "epdSourceUrl" ? "url" : "text"}
          step={["gwpA1A3", "serviceLifeYears", "vocContentGL"].includes(key) ? "any" : undefined} min={key === "gwpA1A3" ? -1e12 : key === "vocContentGL" ? 0 : key === "serviceLifeYears" ? 0.001 : undefined}
          max={key === "gwpA1A3" ? 1e12 : key === "serviceLifeYears" ? 1000 : undefined} maxLength={key === "epdSourceUrl" ? 2000 : key === "declaredUnit" ? 100 : key === "emissionsTestReference" ? 1000 : 255}
          value={metadata[key]} onChange={event => setMetadata(current => ({ ...current, [key]: event.target.value }))} />}</WorkbenchField>)}
    </div></details>)}
    {validation && <p role="alert" className="lmw-warning">{validation}</p>}<div className="lmw-actions"><Button type="button" variant="outline" disabled={pending} onClick={onClose}>{t("cancel")}</Button><Button type="submit" disabled={pending || draft.elementName.trim().length < 2 || (requireProductIdentity && (!draft.productName.trim() || !draft.manufacturer.trim()))}>{t(pending ? "saving" : "save")}</Button></div>
  </form></DialogContent></Dialog>;
}
