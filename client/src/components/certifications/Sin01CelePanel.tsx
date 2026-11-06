import React from "react";
import { useEffect, useState } from "react";
import type {
  Sin01Generator,
  Sin01Fuel,
  Sin01State,
} from "@shared/sin01-certifications";
import { celeSin01Summary } from "@shared/sin01-certification-calculations";
import {
  sin01T,
  sin01Number,
  type Sin01TextKey,
} from "@/lib/sin01-certifications-text";
import { Button } from "@/components/ui/button";
import { Plus, Trash2 } from "lucide-react";
import {
  Sin01Panel,
  Sin01Metric,
  Sin01Field,
  Sin01Select,
  Sin01Notes,
  Sin01Notice,
  Sin01EvidenceSelect,
  sin01NumericInput,
  type Sin01PanelProps,
} from "./Sin01Common";
import { Sin01CheckPanel } from "./Sin01CheckPanel";
const generatorFields: readonly (keyof Pick<
  Sin01Generator,
  | "electricKw"
  | "thermalKw"
  | "efficiency"
  | "testHours"
  | "emergencyHours"
  | "remainingTests"
  | "testDurationHours"
  | "litresPerHour"
  | "pessimisticEmergencyHours"
>)[] = [
  "electricKw",
  "thermalKw",
  "efficiency",
  "testHours",
  "emergencyHours",
  "remainingTests",
  "testDurationHours",
  "litresPerHour",
  "pessimisticEmergencyHours",
];
export function sin01NewGenerator(): Sin01Generator {
  return {
    id: crypto.randomUUID(),
    name: "",
    model: "",
    electricKw: null,
    thermalKw: null,
    efficiency: null,
    exclusivelyBiomass: false,
    lastReadingDate: "",
    testHours: null,
    emergencyHours: null,
    remainingTests: null,
    testDurationHours: null,
    litresPerHour: null,
    pessimisticEmergencyHours: null,
    note: "",
  };
}
export function Sin01CelePanel({
  state,
  language,
  disabled,
  onChange,
  year,
  onTransientDirty,
}: Sin01PanelProps & {
  year: number;
  onTransientDirty?: (dirty: boolean) => void;
}) {
  const t = sin01T(language);
  const s = celeSin01Summary(state);
  const [draftBatch, setDraftBatch] = useState<Omit<Sin01Fuel, "id">>(() => ({
    generatorId: "",
    date: `${year}-01-01`,
    fuel: "diesel",
    litres: 0,
    factorKgCo2PerLitre: null,
    zeroRatedConfirmed: false,
    proofEvidenceId: "",
    note: "",
  }));
  const [batchLitresInput, setBatchLitresInput] = useState("");
  useEffect(() => {
    onTransientDirty?.(
      batchLitresInput !== "" ||
        draftBatch.generatorId !== "" ||
        draftBatch.note !== "" ||
        draftBatch.proofEvidenceId !== "" ||
        draftBatch.factorKgCo2PerLitre !== null
    );
  }, [batchLitresInput, draftBatch, onTransientDirty]);
  const setInstallation = (patch: Partial<Sin01State["installation"]>) =>
    onChange({ ...state, installation: { ...state.installation, ...patch } });
  const updateGenerator = (id: string, patch: Partial<Sin01Generator>) =>
    onChange({
      ...state,
      generators: state.generators.map(g =>
        g.id === id ? { ...g, ...patch } : g
      ),
    });
  const updateBatch = (id: string, patch: Partial<Sin01Fuel>) =>
    onChange({
      ...state,
      fuelBatches: state.fuelBatches.map(b =>
        b.id === id ? { ...b, ...patch } : b
      ),
    });
  return (
    <div className="sin01-stack" data-testid="sin01-cele-panel">
      <Sin01Panel title={t("celeTitle")} description={t("thermalHelp")}>
        <div className="sin01-kpi-grid">
          <Sin01Metric
            label={t("thermal")}
            value={sin01Number(
              s.thermalKw === null ? null : s.thermalKw / 1000,
              language,
              2
            )}
            unit="MWt"
            detail={t("threshold")}
          />
          <Sin01Metric
            label={t("confirmedThermal")}
            value={
              state.generators.length
                ? sin01Number(s.confirmedThermalKw / 1000, language, 2)
                : "—"
            }
            unit="MWt"
          />
          <Sin01Metric
            label={t("estimatedThermal")}
            value={
              state.generators.length
                ? sin01Number(s.estimatedThermalKw / 1000, language, 2)
                : "—"
            }
            unit="MWt"
          />
          <Sin01Metric
            label={t("unknownThermal")}
            value={
              state.generators.length
                ? sin01Number(s.unknownThermalUnits, language, 0)
                : "—"
            }
          />
        </div>
        <div
          className="sin01-threshold-bar"
          role="meter"
          aria-label={t("threshold")}
          aria-valuemin={0}
          aria-valuemax={20}
          aria-valuenow={
            s.thermalKw === null ? undefined : Math.min(20, s.thermalKw / 1000)
          }
        >
          <span
            style={{
              width:
                s.thermalKw === null
                  ? "0%"
                  : `${Math.min(100, (s.thermalKw / 20000) * 100)}%`,
            }}
          />
        </div>
        <p className="sin01-muted">
          0 MWt <span className="sin01-float-right">20 MWt</span>
        </p>
        <Sin01Notice>
          {t("threshold")}:{" "}
          <strong>
            {t(
              s.inScopeEstimate === null
                ? "pending"
                : s.inScopeEstimate
                  ? "inScope"
                  : "outScope"
            )}
          </strong>
        </Sin01Notice>
        <fieldset disabled={disabled} className="sin01-form-grid">
          <Sin01Select
            label={t("scopeDecision")}
            value={state.installation.ceaScope}
            onChange={v =>
              setInstallation({
                ceaScope: v as Sin01State["installation"]["ceaScope"],
              })
            }
            options={[
              { value: "pending", label: t("pending") },
              { value: "in_scope", label: t("inScope") },
              { value: "out_of_scope", label: t("outScope") },
            ]}
          />
          <Sin01Field
            label={t("tegeeNumber")}
            value={state.installation.tegeeNumber}
            onChange={tegeeNumber => setInstallation({ tegeeNumber })}
          />
          <Sin01Field
            label={t("tegeeExpiry")}
            type="date"
            value={state.installation.tegeeExpiry}
            onChange={tegeeExpiry => setInstallation({ tegeeExpiry })}
          />
          <Sin01Field
            label={t("defaultFactor")}
            numeric
            value={state.installation.approvedFactorKgCo2PerLitre}
            onChange={v =>
              setInstallation({
                approvedFactorKgCo2PerLitre: sin01NumericInput(v),
              })
            }
          />
          <Sin01Field
            label={t("euaPrice")}
            numeric
            value={state.installation.euaPriceEur}
            onChange={v =>
              setInstallation({ euaPriceEur: sin01NumericInput(v) })
            }
          />
        </fieldset>
      </Sin01Panel>
      <Sin01Panel
        title={t("generators")}
        actions={
          <Button
            variant="outline"
            disabled={disabled || state.generators.length >= 200}
            onClick={() =>
              onChange({
                ...state,
                generators: [...state.generators, sin01NewGenerator()],
              })
            }
          >
            <Plus size={16} />
            {t("addGenerator")}
          </Button>
        }
      >
        <fieldset disabled={disabled} className="sin01-stack">
          {!state.generators.length && (
            <p className="sin01-muted">{t("noGenerators")}</p>
          )}
          {state.generators.map((g, index) => (
            <details
              className="sin01-details"
              key={g.id}
              open={!g.name || undefined}
            >
              <summary>
                <span>{g.name || `${t("generators")} ${index + 1}`}</span>
                <small>
                  {g.thermalKw !== null
                    ? `${sin01Number(g.thermalKw, language, 0)} kWt`
                    : g.electricKw !== null && g.efficiency !== null
                      ? `${sin01Number(g.electricKw / g.efficiency, language, 0)} kWt · ${t("estimate")}`
                      : t("pending")}
                </small>
              </summary>
              <div className="sin01-form-grid">
                <Sin01Field
                  label={t("name")}
                  value={g.name}
                  onChange={name => updateGenerator(g.id, { name })}
                />
                <Sin01Field
                  label={t("model")}
                  value={g.model}
                  onChange={model => updateGenerator(g.id, { model })}
                />
                <Sin01Field
                  label={t("lastReadingDate")}
                  value={g.lastReadingDate}
                  type="date"
                  onChange={lastReadingDate =>
                    updateGenerator(g.id, { lastReadingDate })
                  }
                />
                {generatorFields.map(key => (
                  <Sin01Field
                    key={key}
                    label={t(key as Sin01TextKey)}
                    numeric
                    min={key === "efficiency" ? 0.01 : 0}
                    max={key === "efficiency" ? 1 : undefined}
                    step={key === "remainingTests" ? "1" : "any"}
                    value={g[key]}
                    onChange={v =>
                      updateGenerator(g.id, { [key]: sin01NumericInput(v) })
                    }
                  />
                ))}
                <label className="sin01-checkbox sin01-wide">
                  <input
                    type="checkbox"
                    checked={g.exclusivelyBiomass}
                    onChange={e =>
                      updateGenerator(g.id, {
                        exclusivelyBiomass: e.target.checked,
                      })
                    }
                  />
                  {t("biomass")}
                </label>
                <Sin01Notes
                  label={t("notes")}
                  value={g.note}
                  onChange={note => updateGenerator(g.id, { note })}
                />
              </div>
              <Button
                variant="ghost"
                onClick={() => {
                  if (window.confirm(t("deleteGenerator")))
                    onChange({
                      ...state,
                      generators: state.generators.filter(r => r.id !== g.id),
                      fuelBatches: state.fuelBatches.filter(
                        b => b.generatorId !== g.id
                      ),
                    });
                }}
              >
                <Trash2 size={16} />
                {t("remove")}
              </Button>
            </details>
          ))}
        </fieldset>
      </Sin01Panel>
      <Sin01Panel title={t("fuelBatches")} description={t("hvoHelp")}>
        <fieldset disabled={disabled}>
          <details className="sin01-details">
            <summary>{t("addBatch")}</summary>
            <div className="sin01-form-grid">
              <Sin01Select
                label={t("generators")}
                value={draftBatch.generatorId}
                onChange={generatorId =>
                  setDraftBatch({ ...draftBatch, generatorId })
                }
                options={[
                  { value: "", label: t("pending") },
                  ...state.generators.map((g, i) => ({
                    value: g.id,
                    label: g.name || String(i + 1),
                  })),
                ]}
              />
              <Sin01Field
                label={t("date")}
                type="date"
                value={draftBatch.date}
                onChange={date => setDraftBatch({ ...draftBatch, date })}
              />
              <Sin01Select
                label={t("fuel")}
                value={draftBatch.fuel}
                onChange={fuel =>
                  setDraftBatch({
                    ...draftBatch,
                    fuel: fuel as Sin01Fuel["fuel"],
                    zeroRatedConfirmed: false,
                  })
                }
                options={["diesel", "hvo", "other"].map(value => ({
                  value,
                  label: t(value as "diesel" | "hvo" | "other"),
                }))}
              />
              <Sin01Field
                label={t("batchLitres")}
                numeric
                value={batchLitresInput}
                onChange={setBatchLitresInput}
              />
              <Sin01Field
                label={t("factor")}
                numeric
                value={draftBatch.factorKgCo2PerLitre}
                onChange={v =>
                  setDraftBatch({
                    ...draftBatch,
                    factorKgCo2PerLitre: sin01NumericInput(v),
                  })
                }
              />
              <Sin01EvidenceSelect
                value={draftBatch.proofEvidenceId}
                evidence={state.evidence}
                language={language}
                onChange={proofEvidenceId =>
                  setDraftBatch({
                    ...draftBatch,
                    proofEvidenceId,
                    zeroRatedConfirmed: false,
                  })
                }
              />
              <label className="sin01-checkbox sin01-wide">
                <input
                  type="checkbox"
                  disabled={
                    draftBatch.fuel !== "hvo" ||
                    !state.evidence.some(
                      e => e.id === draftBatch.proofEvidenceId
                    )
                  }
                  checked={draftBatch.zeroRatedConfirmed}
                  onChange={e =>
                    setDraftBatch({
                      ...draftBatch,
                      zeroRatedConfirmed: e.target.checked,
                    })
                  }
                />
                {t("zeroRated")}
              </label>
              <Sin01Notes
                label={t("notes")}
                value={draftBatch.note}
                onChange={note => setDraftBatch({ ...draftBatch, note })}
              />
            </div>
            <Button
              disabled={
                disabled ||
                !draftBatch.generatorId ||
                !draftBatch.date ||
                batchLitresInput.trim() === "" ||
                !Number.isFinite(Number(batchLitresInput)) ||
                Number(batchLitresInput) < 0
              }
              onClick={() => {
                onChange({
                  ...state,
                  fuelBatches: [
                    ...state.fuelBatches,
                    {
                      ...draftBatch,
                      litres: Number(batchLitresInput),
                      id: crypto.randomUUID(),
                    },
                  ],
                });
                setBatchLitresInput("");
                setDraftBatch({
                  generatorId: "",
                  date: `${year}-01-01`,
                  fuel: "diesel",
                  litres: 0,
                  factorKgCo2PerLitre: null,
                  proofEvidenceId: "",
                  zeroRatedConfirmed: false,
                  note: "",
                });
              }}
            >
              <Plus size={16} />
              {t("addBatch")}
            </Button>
          </details>
          {!state.fuelBatches.length && (
            <p className="sin01-muted">{t("noBatches")}</p>
          )}
          {state.fuelBatches.length > 0 && (
            <div className="sin01-table-scroll">
              <table className="sin01-table">
                <thead>
                  <tr>
                    <th>{t("date")}</th>
                    <th>{t("generators")}</th>
                    <th>{t("fuel")}</th>
                    <th>L</th>
                    <th>{t("proof")}</th>
                  </tr>
                </thead>
                <tbody>
                  {state.fuelBatches.map(batch => (
                    <tr key={batch.id}>
                      <td>{batch.date}</td>
                      <td>
                        {state.generators.find(g => g.id === batch.generatorId)
                          ?.name || "—"}
                      </td>
                      <td>{t(batch.fuel)}</td>
                      <td>{sin01Number(batch.litres, language, 1)}</td>
                      <td>
                        {batch.fuel === "hvo" &&
                        batch.zeroRatedConfirmed &&
                        state.evidence.some(e => e.id === batch.proofEvidenceId)
                          ? t("validated")
                          : t("pending")}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {state.fuelBatches.map(batch => (
            <details key={batch.id} className="sin01-details">
              <summary>
                {batch.date} · {t(batch.fuel)} ·{" "}
                {sin01Number(batch.litres, language, 1)} L
              </summary>
              <div className="sin01-form-grid">
                <Sin01Field
                  label={t("batchLitres")}
                  numeric
                  value={batch.litres}
                  onChange={v =>
                    updateBatch(batch.id, { litres: v === "" ? 0 : Number(v) })
                  }
                />
                <Sin01Field
                  label={t("factor")}
                  numeric
                  value={batch.factorKgCo2PerLitre}
                  onChange={v =>
                    updateBatch(batch.id, {
                      factorKgCo2PerLitre: sin01NumericInput(v),
                    })
                  }
                />
                <Sin01EvidenceSelect
                  value={batch.proofEvidenceId}
                  evidence={state.evidence}
                  language={language}
                  onChange={proofEvidenceId =>
                    updateBatch(batch.id, {
                      proofEvidenceId,
                      zeroRatedConfirmed: false,
                    })
                  }
                />
                <label className="sin01-checkbox sin01-wide">
                  <input
                    type="checkbox"
                    disabled={
                      batch.fuel !== "hvo" ||
                      !state.evidence.some(e => e.id === batch.proofEvidenceId)
                    }
                    checked={batch.zeroRatedConfirmed}
                    onChange={e =>
                      updateBatch(batch.id, {
                        zeroRatedConfirmed: e.target.checked,
                      })
                    }
                  />
                  {t("zeroRated")}
                </label>
                <Sin01Notes
                  label={t("notes")}
                  value={batch.note}
                  onChange={note => updateBatch(batch.id, { note })}
                />
              </div>
              <Button
                variant="ghost"
                onClick={() =>
                  onChange({
                    ...state,
                    fuelBatches: state.fuelBatches.filter(
                      b => b.id !== batch.id
                    ),
                  })
                }
              >
                <Trash2 size={16} />
                {t("remove")}
              </Button>
            </details>
          ))}
        </fieldset>
      </Sin01Panel>
      <Sin01Panel title={t("emissions")} description={t("projectionHelp")}>
        <div className="sin01-kpi-grid">
          <Sin01Metric
            label={t("litres")}
            value={
              state.fuelBatches.length
                ? sin01Number(s.litres, language, 1)
                : "—"
            }
            unit="L"
          />
          <Sin01Metric
            label={t("hvoProven")}
            value={
              state.fuelBatches.length
                ? sin01Number(s.proofHvoLitres, language, 1)
                : "—"
            }
            unit="L"
          />
          <Sin01Metric
            label={t("hvoUnproven")}
            value={
              state.fuelBatches.length
                ? sin01Number(s.unprovenHvoLitres, language, 1)
                : "—"
            }
            unit="L"
          />
          <Sin01Metric
            label={t("emissions")}
            value={sin01Number(s.emissionsTonnes, language, 3)}
            unit="tCO₂"
            detail={`${t("unquantified")}: ${state.fuelBatches.length ? sin01Number(s.unquantifiedLitres, language, 1) : "—"} L`}
          />
          <Sin01Metric
            label={t("remainingTestsLitres")}
            value={sin01Number(s.remainingTestLitres, language, 1)}
            unit="L"
          />
          <Sin01Metric
            label={t("base")}
            value={sin01Number(s.baseTonnes, language, 3)}
            unit="tCO₂"
          />
          <Sin01Metric
            label={t("pessimistic")}
            value={sin01Number(s.pessimisticTonnes, language, 3)}
            unit="tCO₂"
          />
          <Sin01Metric
            label={t("cost")}
            value={sin01Number(s.costEur, language, 2)}
            unit="€"
          />
        </div>
      </Sin01Panel>
      <Sin01Notice>{t("celeCycleHelp")}</Sin01Notice>
      <Sin01CheckPanel
        state={state}
        language={language}
        disabled={disabled}
        onChange={onChange}
        regime="cele"
        title={t("celeCycle")}
      />
    </div>
  );
}
