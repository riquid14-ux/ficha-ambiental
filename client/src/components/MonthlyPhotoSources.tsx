import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Camera, ZoomIn } from "lucide-react";
import { monthlyText, monthlySourceText, type MonthlyLanguage } from "@/lib/monthly-inspection-text";
import { candidateSourceKey, isCandidateSelected } from "@shared/monthly-inspection";
import type { MonthlyCandidate } from "@shared/monthly-inspection";
import type { MonthlyInspectionEvidence } from "../../../drizzle/schema";

type Props = {
  language: MonthlyLanguage;
  month: string;
  mappedMeasureId?: number | null;
  candidates: MonthlyCandidate[];
  selected: MonthlyInspectionEvidence[];
  busy: boolean;
  onSelect: (photo: MonthlyCandidate) => void;
  onPreview: (photo: MonthlyCandidate) => void;
};

export default function MonthlyPhotoSources({ language, month, mappedMeasureId, candidates, selected, busy, onSelect, onPreview }: Props) {
  const tx = (key: Parameters<typeof monthlyText>[1]) => monthlyText(language, key);
  const [allMeasures, setAllMeasures] = useState(false);
  const [company, setCompany] = useState("");
  const [week, setWeek] = useState("");
  const [unavailable, setUnavailable] = useState<Set<string>>(() => new Set());
  useEffect(() => {
    setAllMeasures(false);
    setCompany("");
    setWeek("");
  }, [month, mappedMeasureId]);
  const measurePhotos = candidates.filter(photo => photo.measureId === mappedMeasureId);
  const scopePhotos = allMeasures ? candidates : measurePhotos;
  const companies = Array.from(new Set(scopePhotos.map(photo => photo.companyName))).sort();
  const weeks = Array.from(new Set(scopePhotos.map(photo => photo.weekNumber))).sort((a, b) => a - b);
  const visible = scopePhotos.filter(photo => (!company || photo.companyName === company) && (!week || photo.weekNumber === Number(week)));
  return (
    <section className="mi-source-panel" aria-label={tx("candidates")}>
      <div className="mi-source-heading">
        <h3><Camera size={20} />{tx("candidates")}</h3>
        <span>{month} · {candidates.length} {tx("availablePhotos")}</span>
      </div>
      <p className="mi-hint">{tx("combinePhotos")}</p>
      <div className="mi-source-tabs">
        <Button type="button" size="sm" variant={allMeasures ? "outline" : "default"} aria-pressed={!allMeasures} onClick={() => { setAllMeasures(false); setCompany(""); setWeek(""); }}>
          {tx("thisMeasurePhotos")} · {measurePhotos.length}
        </Button>
        <Button type="button" size="sm" variant={allMeasures ? "default" : "outline"} aria-pressed={allMeasures} onClick={() => { setAllMeasures(true); setCompany(""); setWeek(""); }}>
          {tx("allMonthPhotos")} · {candidates.length}
        </Button>
      </div>
      {!!scopePhotos.length && (
        <div className="mi-toolbar mi-source-filters">
          <label>{tx("gcCompany")}<select value={company} onChange={event => setCompany(event.target.value)}><option value="">{tx("allCompanies")}</option>{companies.map(name => <option key={name} value={name}>{name}</option>)}</select></label>
          <label>{tx("gcWeek")}<select value={week} onChange={event => setWeek(event.target.value)}><option value="">{tx("allWeeks")}</option>{weeks.map(number => <option key={number} value={number}>S{number}</option>)}</select></label>
        </div>
      )}
      <div className="mi-candidate-grid">
        {visible.map(photo => {
          const key = candidateSourceKey(photo);
          const already = isCandidateSelected(photo, selected);
          return (
            <figure key={key} className={already ? "mi-candidate-selected" : undefined}>
              <button className="mi-photo-button" aria-label={tx("expand")} type="button" onClick={() => onPreview(photo)}>
                {unavailable.has(key) ? <span className="mi-photo-unavailable">{tx("photoUnavailable")}</span> : <img src={photo.url} loading="lazy" alt={photo.filename || photo.measureNumber} onError={() => setUnavailable(previous => new Set(previous).add(key))} />}
                <ZoomIn size={18} />
              </button>
              <figcaption><strong>{photo.companyName}</strong><span>S{photo.weekNumber}/{photo.weekYear} · {tx("measure")} {photo.measureNumber}</span><small>{monthlySourceText(language, photo.sourceStatus)}</small></figcaption>
              <Button type="button" size="sm" variant={already ? "secondary" : "outline"} disabled={busy || already} onClick={() => onSelect(photo)}>{tx(already ? "selected" : "selectPhoto")}</Button>
            </figure>
          );
        })}
      </div>
      {!visible.length && <div className="mi-source-empty" role="status"><Camera size={24} /><p>{tx(!candidates.length ? "noGcMonthPhotos" : !scopePhotos.length ? "noGcMeasurePhotos" : "noGcFilterPhotos")}</p>{!!candidates.length && !scopePhotos.length && <Button size="sm" variant="outline" onClick={() => setAllMeasures(true)}>{tx("allMonthPhotos")}</Button>}</div>}
      <p className="mi-hint mi-source-convention">{tx("convention")}</p>
    </section>
  );
}
