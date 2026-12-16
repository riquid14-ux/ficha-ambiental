import React, { useEffect, useState } from "react";
import { useAuth } from "@/_core/hooks/useAuth";
import { useLanguage } from "@/contexts/LanguageContext";
import { trpc } from "@/lib/trpc";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  AlertTriangle,
  FileSpreadsheet,
  Settings2,
  ShieldAlert,
} from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { toast } from "sonner";
import { GHG_FINOPS_FACTORS, GHG_GAPS, type GhgSettings } from "@shared/ghg";

async function fileBase64(file: File) {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).split(",")[1] || "");
    reader.onerror = () => reject(new Error("Falha de leitura / Read failed"));
    reader.readAsDataURL(file);
  });
}
export default function OperationGhgTab({ projectId }: { projectId: number }) {
  const { language, t } = useLanguage();
  const { user } = useAuth();
  const isAdmin = user?.role === "admin";
  const l = (pt: string, en: string) => (language === "en" ? en : pt);
  const [year, setYear] = useState<number | undefined>();
  const [adminOpen, setAdminOpen] = useState(false);
  const [draft, setDraft] = useState<GhgSettings | null>(null);
  const [upload, setUpload] = useState<{
    filename: string;
    base64: string;
  } | null>(null);
  const [production, setProduction] = useState(false);
  const workspace = trpc.ghg.workspace.useQuery(
    { projectId, year },
    { enabled: projectId > 0 }
  );
  const preview = trpc.ghg.previewImport.useMutation({
    onError: error => toast.error(error.message),
  });
  const commit = trpc.ghg.commitImport.useMutation({
    onSuccess: () => {
      toast.success(l("Inventário importado", "Inventory imported"));
      setUpload(null);
      preview.reset();
      setProduction(false);
      void workspace.refetch();
    },
    onError: error => toast.error(error.message),
  });
  const save = trpc.ghg.saveSettings.useMutation({
    onSuccess: () => {
      toast.success(l("Definições guardadas", "Settings saved"));
      void workspace.refetch();
    },
    onError: error => toast.error(error.message),
  });
  const data = workspace.data;
  useEffect(() => {
    setDraft(data?.settings ?? null);
  }, [data?.version, projectId]);
  useEffect(() => {
    setUpload(null);
    setProduction(false);
    preview.reset();
    setYear(undefined);
  }, [projectId]);
  const fmt = (value: number | null | undefined, digits = 2) =>
    value == null
      ? "—"
      : new Intl.NumberFormat(language === "en" ? "en-GB" : "pt-PT", {
          maximumFractionDigits: digits,
        }).format(value);
  const selectClass = "border rounded-md bg-background p-2 text-sm";
  const failure = l(
    "Não foi possível carregar o inventário",
    "Could not load inventory"
  );
  if (workspace.isLoading)
    return (
      <p role="status">
        {l("A carregar inventário GHG…", "Loading GHG inventory…")}
      </p>
    );
  if (workspace.error || !data)
    return (
      <div role="alert" className="border rounded-lg p-4">
        {workspace.error?.message || failure}
        <Button
          variant="outline"
          className="ml-3"
          onClick={() => void workspace.refetch()}
        >
          {l("Tentar novamente", "Try again")}
        </Button>
      </div>
    );
  const summary = data.summary;
  const years = Array.from(
    new Set([
      ...data.data.energy.map(r => Number(r.month.slice(0, 4))),
      ...data.data.wasteMonthly.map(r => Number(r.month.slice(0, 4))),
      ...data.data.waste.flatMap(r =>
        r.date ? [Number(r.date.slice(0, 4))] : []
      ),
    ])
  ).sort();
  const monthly = summary.monthly.map(r => ({
    ...r,
    scope1: r.scope1 === null ? null : r.scope1 / 1000,
    scope2: r.scope2 === null ? null : r.scope2 / 1000,
    scope3: r.scope3 === null ? null : r.scope3 / 1000,
  }));
  const breakdown = [
    {
      name: "Scope 1",
      tonnes:
        summary.totals.scope1 === null ? null : summary.totals.scope1 / 1000,
    },
    {
      name: `Scope 2 · ${data.settings.scope2Method}`,
      tonnes:
        summary.totals.scope2 === null ? null : summary.totals.scope2 / 1000,
    },
    {
      name: `Scope 3.5 · ${data.settings.wasteSource}`,
      tonnes:
        summary.totals.scope3 === null ? null : summary.totals.scope3 / 1000,
    },
  ];
  const change = <K extends keyof GhgSettings>(key: K, value: GhgSettings[K]) =>
    setDraft(current => (current ? { ...current, [key]: value } : current));
  return (
    <section
      className="space-y-5"
      aria-label={l("Inventário GHG operacional", "Operational GHG inventory")}
    >
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-xl font-semibold">
            {l("Emissões GHG", "GHG emissions")}
          </h2>
          <p className="text-sm text-muted-foreground">
            {l(
              "Inventário parcial · não certificado · valores conhecidos apenas",
              "Partial inventory · not certified · known values only"
            )}
          </p>
        </div>
        <div className="flex gap-2 items-center">
          <label className="text-sm">
            {l("Período", "Period")}{" "}
            <select
              className={selectClass}
              value={year || ""}
              onChange={e =>
                setYear(e.target.value ? Number(e.target.value) : undefined)
              }
            >
              <option value="">{l("Todos os dados", "All data")}</option>
              {years.map(y => (
                <option key={y} value={y}>
                  {y}
                </option>
              ))}
            </select>
          </label>
          {isAdmin && (
            <Button
              variant="outline"
              data-studio-action="ghg-admin"
              data-studio-label-pt="Importar inventário e configurar GHG"
              data-studio-label-en="Import inventory and configure GHG"
              onClick={() => setAdminOpen(!adminOpen)}
              aria-expanded={adminOpen}
            >
              <Settings2 className="size-4 mr-2" />
              {l("Administrar", "Administer")}
            </Button>
          )}
        </div>
      </header>
      <div className="rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-950 flex gap-2">
        <ShieldAlert className="size-5 shrink-0" />
        <div>
          {l(
            "Não representa a pegada total da organização. Dados ausentes não são zero. O total parcial soma apenas Scope 1 + um método Scope 2 + uma fonte de resíduos.",
            "This is not the organisation’s full footprint. Missing data is not zero. The partial total includes only Scope 1 + one Scope 2 method + one waste source."
          )}
          <br />
          {l("Fatores dos resíduos: ", "Waste factors: ")}
          {data.settings.wasteFactorStatus === "pending"
            ? l(
                "pendentes; eliminação 467 kgCO₂e/t é aproximação a confirmar",
                "pending; disposal 467 kgCO₂e/t is an approximation to confirm"
              )
            : l(
                "referência confirmada pelo administrador",
                "reference confirmed by administrator"
              )}
        </div>
      </div>
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {[
          {
            label: l("Total parcial conhecido", "Known partial total"),
            value: summary.totals.partialTotal,
          },
          { label: "Scope 1", value: summary.totals.scope1 },
          {
            label: `Scope 2 · ${data.settings.scope2Method}`,
            value: summary.totals.scope2,
          },
          {
            label: `Scope 3.5 · ${data.settings.wasteSource.toUpperCase()}`,
            value: summary.totals.scope3,
          },
        ].map(item => (
          <Card key={item.label}>
            <CardContent className="p-4">
              <p className="text-xs text-muted-foreground">{item.label}</p>
              <p className="text-2xl font-semibold">
                {fmt(item.value === null ? null : item.value / 1000)}{" "}
                <span className="text-xs font-normal">tCO₂e</span>
              </p>
            </CardContent>
          </Card>
        ))}
      </div>
      {!data.imports.length && (
        <Card>
          <CardContent className="p-5">
            <FileSpreadsheet className="mb-2" />
            <h3 className="font-semibold">
              {l("Sem dados importados", "No imported data")}
            </h3>
            <p className="text-sm text-muted-foreground">
              {l(
                "Um administrador deve importar o Excel recebido, rever o resultado e confirmar a carga. Nenhum dado confidencial é pré-carregado.",
                "An administrator must import the received workbook, review the preview and confirm the load. No confidential data is preloaded."
              )}
            </p>
          </CardContent>
        </Card>
      )}
      <div className="grid gap-4 xl:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>
              {l("Emissões mensais", "Monthly emissions")} · tCO₂e
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div
              className="h-72"
              role="img"
              aria-label={l("Scopes por mês", "Scopes by month")}
            >
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={monthly}>
                  <CartesianGrid strokeDasharray="3 3" />
                  <XAxis dataKey="month" tick={{ fontSize: 10 }} />
                  <YAxis />
                  <Tooltip />
                  <Legend />
                  <Bar
                    isAnimationActive={false}
                    name="Scope 1"
                    dataKey="scope1"
                    stackId="a"
                    fill="#0a3638"
                  />
                  <Bar
                    isAnimationActive={false}
                    name={`Scope 2 · ${data.settings.scope2Method}`}
                    dataKey="scope2"
                    stackId="a"
                    fill="#2b8a78"
                  />
                  <Bar
                    isAnimationActive={false}
                    name="Scope 3.5"
                    dataKey="scope3"
                    stackId="a"
                    fill="#c58b31"
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>
              {l("Composição conhecida", "Known breakdown")} · tCO₂e
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="h-72">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={breakdown} layout="vertical">
                  <CartesianGrid strokeDasharray="3 3" />
                  <XAxis type="number" />
                  <YAxis
                    dataKey="name"
                    type="category"
                    width={145}
                    tick={{ fontSize: 11 }}
                  />
                  <Tooltip />
                  <Bar isAnimationActive={false} name="tCO₂e" dataKey="tonnes" fill="#0a3638" />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>
              {l("Energia e intensidade S1+S2", "Energy and S1+S2 intensity")}
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="h-72">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={summary.monthly}>
                  <CartesianGrid strokeDasharray="3 3" />
                  <XAxis dataKey="month" tick={{ fontSize: 10 }} />
                  <YAxis yAxisId="energy" />
                  <YAxis yAxisId="intensity" orientation="right" />
                  <Tooltip />
                  <Legend />
                  <Line
                    isAnimationActive={false}
                    name={l("Site MWh", "Site MWh")}
                    dataKey="siteMwh"
                    stroke="#0a3638"
                    yAxisId="energy"
                    connectNulls={false}
                  />
                  <Line
                    isAnimationActive={false}
                    name={l("IT MWh", "IT MWh")}
                    dataKey="itMwh"
                    stroke="#2b8a78"
                    yAxisId="energy"
                    connectNulls={false}
                  />
                  <Line
                    isAnimationActive={false}
                    name="kgCO₂e/MWh IT"
                    dataKey="intensity"
                    stroke="#c58b31"
                    yAxisId="intensity"
                    connectNulls={false}
                  />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>
              Scope 2 · {l("métodos separados", "separate methods")}
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3 text-sm">
            <p>
              {l(
                "Os métodos nunca são somados entre si. O FIN-OPS recebido não identifica inequivocamente location/market.",
                "Methods are never added together. The received FIN-OPS factor does not conclusively identify location/market."
              )}
            </p>
            {[
              {
                name: "FIN-OPS · 0.022 kgCO₂e/kWh",
                value: summary.totals.scope2Finops,
              },
              { name: "Location-based", value: summary.totals.scope2Location },
              { name: "Market-based", value: summary.totals.scope2Market },
            ].map(row => (
              <div
                className="flex justify-between border-b py-2"
                key={row.name}
              >
                <span>{row.name}</span>
                <b>{fmt(row.value === null ? null : row.value / 1000)} tCO₂e</b>
              </div>
            ))}
            <p className="text-xs text-muted-foreground">
              {l("Fronteira dos resíduos: ", "Waste perimeter: ")}
              {data.settings.perimeter}
            </p>
          </CardContent>
        </Card>
      </div>
      <Card>
        <CardHeader>
          <CardTitle>
            <AlertTriangle className="size-4 inline mr-2" />
            {l("Qualidade, cobertura e lacunas", "Quality, coverage and gaps")}
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-3 text-sm">
          <p>
            {l("Meses com dados calculáveis", "Months with calculable data")}:
            S1 {summary.quality.knownScope1Months} · S2{" "}
            {summary.quality.knownScope2Months} · S3.5{" "}
            {summary.quality.knownScope3Months} / {summary.monthly.length}
          </p>
          <p>
            {l("e-GAR duplicadas", "Duplicate e-GAR")}:{" "}
            {summary.quality.duplicates} ·{" "}
            {l("Pesos estimados", "Estimated weights")}:{" "}
            {summary.quality.estimatedWeights} ·{" "}
            {l("Datas ausentes", "Missing dates")}:{" "}
            {summary.quality.missingDates} ·{" "}
            {l("Operações inválidas", "Invalid operations")}:{" "}
            {summary.quality.invalidOperations}
          </p>
          <p>
            {l("Meses sem energia: ", "Months without energy: ")}
            {summary.quality.missingEnergyMonths.join(", ") || "—"}
          </p>
          <p>
            {l(
              "e-GAR usa data efetiva do transporte e peso corrigido > final > estimado. A seleção da fonte evita somar FIN-OPS e e-GAR, mas o perímetro continua sujeito a reconciliação.",
              "e-GAR uses actual transport date and corrected > final > estimated weight. Source selection prevents adding FIN-OPS and e-GAR, but the perimeter still requires reconciliation."
            )}
          </p>
          <ul className="grid gap-1 sm:grid-cols-2 list-disc pl-4">
            {GHG_GAPS.map(gap => (
              <li key={gap.id}>
                {gap.id} · {language === "en" ? gap.en : gap.pt}
              </li>
            ))}
          </ul>
          <p>
            {l(
              "Base / fronteira / GWP / política de recálculo: ",
              "Base / boundary / GWP / recalculation policy: "
            )}
            {[
              data.settings.baseYear,
              data.settings.boundary,
              data.settings.gwp,
              data.settings.recalculationPolicy,
            ]
              .map(v => v || l("pendente", "pending"))
              .join(" · ")}
          </p>
        </CardContent>
      </Card>
      <details className="rounded-lg border p-4">
        <summary className="cursor-pointer text-sm font-medium">
          {l(
            "Tabela mensal e rastreabilidade",
            "Monthly table and traceability"
          )}
        </summary>
        <div className="overflow-x-auto mt-3">
          <table className="w-full text-xs">
            <thead>
              <tr>
                {[
                  l("Mês", "Month"),
                  "S1 kgCO₂e",
                  `S2 ${data.settings.scope2Method} kgCO₂e`,
                  "S3.5 kgCO₂e",
                  "MWh site",
                  "MWh IT",
                  "PUE",
                  "kgCO₂e/MWh IT",
                ].map(h => (
                  <th key={h} className="text-left p-2">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {summary.monthly.map(r => (
                <tr key={r.month} className="border-t">
                  {[
                    r.month,
                    fmt(r.scope1),
                    fmt(r.scope2),
                    fmt(r.scope3),
                    fmt(r.siteMwh),
                    fmt(r.itMwh),
                    fmt(r.pue),
                    fmt(r.intensity),
                  ].map((v, i) => (
                    <td key={i} className="p-2">
                      {v}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="text-xs mt-2">
          {l("Última atualização", "Last update")}: {data.updatedAt || "—"} · v
          {data.version}
        </p>
        {data.imports.map((meta, i) => (
          <p key={i} className="text-xs break-all mt-2">
            {meta.filename} · {meta.format} · {meta.importedAt} · SHA-256{" "}
            {meta.sha256}
          </p>
        ))}
      </details>
      {isAdmin && adminOpen && draft && (
        <Card>
          <CardHeader>
            <CardTitle>
              <Settings2 className="size-4 inline mr-2" />
              {l("Administração GHG", "GHG administration")}
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-5">
            <div className="rounded border p-4 space-y-3">
              <h3 className="font-semibold">
                {l(
                  "Importar Excel: pré-visualizar → confirmar",
                  "Import Excel: preview → confirm"
                )}
              </h3>
              <p className="text-sm">
                {l(
                  "Inventario ou Emissoes_Dados; máximo 2 MB. Não carregar ficheiros de exemplo. A confirmação substitui os dados atuais, sem alterar os fatores configurados.",
                  "Inventario or Emissoes_Dados; maximum 2 MB. Do not upload example files. Confirmation replaces current data without changing configured factors."
                )}
              </p>
              <Input
                type="file"
                accept=".xlsx"
                aria-label={l("Ficheiro Excel GHG", "GHG Excel file")}
                disabled={preview.isPending || commit.isPending}
                onChange={async e => {
                  const file = e.target.files?.[0];
                  preview.reset();
                  setUpload(null);
                  setProduction(false);
                  if (!file) return;
                  if (file.size > 2000000) {
                    toast.error(l("Máximo 2 MB", "Maximum 2 MB"));
                    return;
                  }
                  try {
                    const next = {
                      filename: file.name,
                      base64: await fileBase64(file),
                    };
                    setUpload(next);
                    preview.mutate({ projectId, ...next });
                  } catch (error) {
                    toast.error(String(error));
                  }
                }}
              />
              {preview.isPending && (
                <p role="status">{l("A validar…", "Validating…")}</p>
              )}
              {preview.data && upload && (
                <div className="space-y-2 text-sm">
                  <p>
                    {preview.data.format} · {preview.data.counts.energy}{" "}
                    {l("meses de energia", "energy months")} ·{" "}
                    {preview.data.counts.waste} e-GAR ·{" "}
                    {preview.data.counts.wasteMonthly}{" "}
                    {l("meses de resíduos FIN-OPS", "FIN-OPS waste months")}
                  </p>
                  <p>
                    {l(
                      "Total parcial de pré-visualização",
                      "Preview partial total"
                    )}
                    :{" "}
                    {fmt(
                      preview.data.summary.totals.partialTotal === null
                        ? null
                        : preview.data.summary.totals.partialTotal / 1000
                    )}{" "}
                    tCO₂e
                  </p>
                  <ul className="list-disc pl-4">
                    {preview.data.warnings.map((w, i) => (
                      <li key={i}>{w}</li>
                    ))}
                  </ul>
                  <label className="flex gap-2">
                    <input
                      type="checkbox"
                      checked={production}
                      onChange={e => setProduction(e.target.checked)}
                    />
                    {l(
                      "Revi os dados, confirmo que não são exemplo e autorizo substituir o inventário deste projeto.",
                      "I reviewed the data, confirm it is not example data and authorise replacing this project’s inventory."
                    )}
                  </label>
                  <Button
                    disabled={
                      !production ||
                      commit.isPending ||
                      preview.data.version !== data.version
                    }
                    onClick={() =>
                      commit.mutate({
                        projectId,
                        ...upload,
                        expectedVersion: preview.data!.version,
                        previewSha256: preview.data!.sha256,
                        confirmedProductionData: true,
                        confirmedReplace: true,
                      })
                    }
                  >
                    {l("Confirmar importação", "Confirm import")}
                  </Button>
                  {preview.data.version !== data.version && (
                    <p role="alert">
                      {l(
                        "Versão alterada: selecione novamente o ficheiro.",
                        "Version changed: select the file again."
                      )}
                    </p>
                  )}
                </div>
              )}
            </div>
            <p className="text-sm">
              {l(
                "Fatores FIN-OPS confirmados pela equipa (preservados)",
                "Team-confirmed FIN-OPS factors (preserved)"
              )}
              : HVO {GHG_FINOPS_FACTORS.hvo} · {l("gasóleo", "diesel")}{" "}
              {GHG_FINOPS_FACTORS.diesel} kgCO₂e/L ·{" "}
              {l("eletricidade", "electricity")}{" "}
              {GHG_FINOPS_FACTORS.electricity} kgCO₂e/kWh.
            </p>
            <div className="grid sm:grid-cols-2 gap-3 text-sm">
              <label>
                {l("Fonte única dos resíduos", "Single waste source")}
                <select
                  className={`${selectClass} w-full`}
                  value={draft.wasteSource}
                  onChange={e =>
                    change(
                      "wasteSource",
                      e.target.value as GhgSettings["wasteSource"]
                    )
                  }
                >
                  <option value="finops">FIN-OPS</option>
                  <option value="egar">e-GAR</option>
                </select>
              </label>
              <label>
                {l("Método Scope 2 no total", "Scope 2 method in total")}
                <select
                  className={`${selectClass} w-full`}
                  value={draft.scope2Method}
                  onChange={e =>
                    change(
                      "scope2Method",
                      e.target.value as GhgSettings["scope2Method"]
                    )
                  }
                >
                  <option value="finops">FIN-OPS</option>
                  <option value="location">Location-based</option>
                  <option value="market">Market-based</option>
                </select>
              </label>
              <label>
                {l("Perímetro dos resíduos", "Waste perimeter")}
                <Input
                  value={draft.perimeter}
                  onChange={e => change("perimeter", e.target.value)}
                  maxLength={200}
                />
              </label>
              <label>
                {l("Ano base", "Base year")}
                <Input
                  type="number"
                  value={draft.baseYear ?? ""}
                  min={2000}
                  max={2099}
                  onChange={e =>
                    change(
                      "baseYear",
                      e.target.value === "" ? null : Number(e.target.value)
                    )
                  }
                />
              </label>
              {(["location", "market"] as const).map(method => (
                <div className="space-y-2" key={method}>
                  <label>
                    {method} · kgCO₂e/kWh
                    <Input
                      type="number"
                      min={0}
                      step="any"
                      value={draft[`${method}Factor`] ?? ""}
                      onChange={e =>
                        change(
                          `${method}Factor`,
                          e.target.value === "" ? null : Number(e.target.value)
                        )
                      }
                    />
                  </label>
                  <label>
                    {l("Referência / ano", "Reference / year")}
                    <Input
                      value={draft[`${method}Reference`]}
                      maxLength={300}
                      onChange={e =>
                        change(`${method}Reference`, e.target.value)
                      }
                    />
                  </label>
                </div>
              ))}
              <label>
                {l("Valorização kgCO₂e/t", "Recovery kgCO₂e/t")}
                <Input
                  type="number"
                  min={0}
                  step="any"
                  value={draft.recoveryFactor}
                  onChange={e =>
                    change("recoveryFactor", Number(e.target.value))
                  }
                />
              </label>
              <label>
                {l(
                  "Eliminação kgCO₂e/t (aproximado)",
                  "Disposal kgCO₂e/t (approximate)"
                )}
                <Input
                  type="number"
                  min={0}
                  step="any"
                  value={draft.disposalFactor}
                  onChange={e =>
                    change("disposalFactor", Number(e.target.value))
                  }
                />
              </label>
              <label>
                {l("Validação fatores resíduos", "Waste factor validation")}
                <select
                  className={`${selectClass} w-full`}
                  value={draft.wasteFactorStatus}
                  onChange={e =>
                    change(
                      "wasteFactorStatus",
                      e.target.value as "pending" | "confirmed"
                    )
                  }
                >
                  <option value="pending">{l("Pendente", "Pending")}</option>
                  <option value="confirmed">
                    {l("Confirmado com referência", "Confirmed with reference")}
                  </option>
                </select>
              </label>
              <label>
                {l(
                  "Referência fatores resíduos / ano",
                  "Waste factor reference / year"
                )}
                <Input
                  value={draft.wasteFactorReference}
                  maxLength={300}
                  onChange={e => change("wasteFactorReference", e.target.value)}
                />
              </label>
              {(
                [
                  {
                    key: "boundary",
                    pt: "Fronteira organizacional",
                    en: "Organisational boundary",
                  },
                  { key: "gwp", pt: "Versão GWP", en: "GWP version" },
                  {
                    key: "recalculationPolicy",
                    pt: "Política de recálculo",
                    en: "Recalculation policy",
                  },
                ] as const
              ).map(field => (
                <label key={field.key}>
                  {l(field.pt, field.en)}
                  <Input
                    value={draft[field.key]}
                    maxLength={
                      field.key === "gwp"
                        ? 100
                        : field.key === "boundary"
                          ? 300
                          : 500
                    }
                    onChange={e => change(field.key, e.target.value)}
                  />
                </label>
              ))}
            </div>
            <div className="space-y-2">
              <h3 className="font-semibold">
                {l(
                  "Origens e ligações futuras",
                  "Sources and future connections"
                )}
              </h3>
              <p className="text-sm text-muted-foreground">
                {l(
                  "Nenhuma ligação Microsoft 365 foi estabelecida. Estes campos são apenas referências; “configurado” não significa ligado. Não introduza credenciais. O servidor não consulta URLs.",
                  "No Microsoft 365 connection has been established. These fields are references only; “configured” does not mean connected. Do not enter credentials. The server does not fetch URLs."
                )}
              </p>
              {draft.sources.map((source, index) => (
                <div
                  className="grid sm:grid-cols-[130px_1fr_150px] gap-2 items-center"
                  key={index}
                >
                  <span className="text-sm">{source.name}</span>
                  <Input
                    aria-label={`${source.name} ${l("referência", "reference")}`}
                    value={source.reference}
                    maxLength={400}
                    onChange={e =>
                      change(
                        "sources",
                        draft.sources.map((s, i) =>
                          i === index ? { ...s, reference: e.target.value } : s
                        )
                      )
                    }
                  />
                  <select
                    className={selectClass}
                    aria-label={`${source.name} ${l("estado", "status")}`}
                    value={source.status}
                    onChange={e =>
                      change(
                        "sources",
                        draft.sources.map((s, i) =>
                          i === index
                            ? {
                                ...s,
                                status: e.target.value as
                                  | "manual"
                                  | "configured"
                                  | "pending",
                              }
                            : s
                        )
                      )
                    }
                  >
                    <option value="pending">{l("Pendente", "Pending")}</option>
                    <option value="manual">{l("Manual", "Manual")}</option>
                    <option value="configured">
                      {l("Configurado", "Configured")}
                    </option>
                  </select>
                </div>
              ))}
            </div>
            <Button
              disabled={save.isPending}
              onClick={() =>
                save.mutate({
                  projectId,
                  expectedVersion: data.version,
                  settings: draft,
                })
              }
            >
              {t("Guardar Alterações")}
            </Button>
          </CardContent>
        </Card>
      )}
    </section>
  );
}
