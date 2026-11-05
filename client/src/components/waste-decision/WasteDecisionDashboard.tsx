import { useLanguage } from "@/contexts/LanguageContext";
import { useMemo } from "react";
import {
  ArrowDownRight,
  ArrowRight,
  FileSearch,
  Filter,
  RefreshCw,
  Recycle,
  ShieldAlert,
  X,
} from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  EMPTY_WASTE_FILTERS,
  filterWasteRecords,
  formatTonnes,
  normaliseLer,
  summarizeWaste,
  wasteOperator,
  WASTE_DESTINATIONS,
  WASTE_MONTHS,
  type LerReference,
  type WasteFilters,
  type WasteRecord,
} from "./waste-model";
import "@/pages/waste-decision.css";

type Props = {
  records: WasteRecord[];
  catalog: LerReference[];
  filters: WasteFilters;
  onFilters: (filters: WasteFilters) => void;
  year: number;
  projectName?: string;
  subProjectName?: string;
  scopeLabel: string;
  loading: boolean;
  refreshing: boolean;
  error?: string;
  updatedAt?: number;
  onRetry: () => void;
};

function MonthlyTooltip({
  active,
  payload,
  label,
}: {
  active?: boolean;
  payload?: Array<{ name?: string; value?: number; color?: string }>;
  label?: string | number;
}) {
  const { t, language } = useLanguage();
  if (!active || !payload?.length) return null;
  return (
    <div className="wd-tooltip">
      <strong>{label}</strong>
      {payload.map((item, index) => (
        <div key={index}>
          <span>
            <i style={{ background: item.color }} />
            {item.name ? t(item.name) : item.name}
          </span>
          <b>{formatTonnes(Number(item.value || 0))} {t("t")}</b>
        </div>
      ))}
    </div>
  );
}

function FilterSelect({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: string;
  options: Array<{ value: string; label: string }>;
  onChange: (value: string) => void;
}) {
  const { t, language } = useLanguage();
  return (
    <label className="wd-filter">
      <span>{t(label)}</span>
      <select value={value} onChange={event => onChange(event.target.value)}>
        {options.map(option => (
          <option key={option.value} value={option.value}>
            {t(option.label)}
          </option>
        ))}
      </select>
    </label>
  );
}

export function WasteDecisionDashboard(props: Props) {
  const { t, language } = useLanguage();
  const { records, catalog, filters, onFilters, year } = props;
  const visible = useMemo(
    () => filterWasteRecords(records, filters, catalog),
    [records, filters, catalog]
  );
  const summary = useMemo(
    () => summarizeWaste(visible, catalog),
    [visible, catalog]
  );
  const baseline = useMemo(
    () => summarizeWaste(records, catalog),
    [records, catalog]
  );
  const operators = useMemo(
    () =>
      Array.from(
        new Set(records.map(row => wasteOperator(row) || "unassigned"))
      ).sort((a, b) => a.localeCompare(b, "pt")),
    [records]
  );
  const activeFilters = Object.entries(filters).filter(
    ([key, value]) => value !== EMPTY_WASTE_FILTERS[key as keyof WasteFilters]
  ).length;
  const setFilter = (key: keyof WasteFilters, value: string) =>
    onFilters({ ...filters, [key]: value });
  const viewRegister = (key?: keyof WasteFilters, value?: string) => {
    if (key && value) setFilter(key, value);
    document
      .getElementById("egar-table-title")
      ?.scrollIntoView({
        behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches
          ? "auto"
          : "smooth",
        block: "start",
      });
  };
  const maxLer = Math.max(...summary.ler.map(row => row.total), 0) || 1;
  const maxCompany =
    Math.max(...summary.companies.map(row => row.total), 0) || 1;
  const displayTotal =
    props.loading || props.error
      ? "—"
      : summary.quantified
        ? formatTonnes(summary.total)
        : "—";
  const noRows = visible.length === 0;

  return (
    <section
      className="waste-decision"
      aria-label={t("Decisão e rastreabilidade de resíduos")}
    >
      <div className="wd-heading">
        <div>
          <p className="wd-eyebrow">{t("CONTROLO OPERACIONAL / RESÍDUOS")}</p>
          <h2>{t("Do registo à decisão")}</h2>
          <p> {t("Quantidades, encaminhamento declarado e lacunas de rastreabilidade no mesmo âmbito.")} </p>
        </div>
        <Button
          variant="outline"
          onClick={props.onRetry}
          disabled={props.refreshing || props.loading}
        >
          <RefreshCw
            className={`h-4 w-4 ${props.refreshing ? "animate-spin" : ""}`}
          />
          {props.refreshing ? "A atualizar…" : t("Atualizar dados")}
        </Button>
      </div>
      <div className="wd-scope">
        <span>
          <strong>{props.projectName || t("Selecione um projeto")}</strong> ·{" "}
          {props.subProjectName || "Todos os subprojectos"} · {year}
        </span>
        <span>{props.scopeLabel}</span>
        {props.updatedAt ? (
          <span> {t("Consultado às")}{" "}
            {new Date(props.updatedAt).toLocaleTimeString(language === "en" ? "en-GB" : "pt-PT", {
              hour: "2-digit",
              minute: "2-digit",
            })}
          </span>
        ) : null}
      </div>
      {props.error && (
        <div className="wd-alert" role="alert">
          <ShieldAlert className="h-5 w-5" />
          <div>
            <strong>{t("Não foi possível consultar os registos.")}</strong>
            <p>
              {props.error} {t("Os indicadores não representam dados confirmados; tente atualizar.")} </p>
          </div>
        </div>
      )}
      {props.loading && (
        <div className="wd-empty" role="status"> {t("A consultar e-GARs do âmbito autorizado…")} </div>
      )}
      <div className="wd-filter-panel">
        <div className="wd-panel-title">
          <h3>
            <Filter className="h-4 w-4" /> {t("Explorar o período")} </h3>
          <span>
            {props.loading
              ? "A carregar"
              : `${visible.length} ${t("de")} ${records.length} ${t("registos")}`}
            {activeFilters ? ` · ${activeFilters} ${t("filtros ativos")}` : ""}
          </span>
          {activeFilters > 0 && (
            <Button
              variant="ghost"
              size="sm"
              onClick={() => onFilters({ ...EMPTY_WASTE_FILTERS })}
            >
              <X className="h-4 w-4" /> {t("Limpar filtros")} </Button>
          )}
        </div>
        <div className="wd-filters">
          <label className="wd-filter wd-search">
            <span>{t("Pesquisar registos")}</span>
            <Input
              placeholder={t("e-GAR, LER, entidade ou operador")}
              value={filters.search}
              onChange={event => setFilter("search", event.target.value)}
            />
          </label>
          <FilterSelect
            label={t("Desde o mês")}
            value={filters.fromMonth}
            options={WASTE_MONTHS.map((label, index) => ({
              value: String(index + 1),
              label,
            }))}
            onChange={value =>
              onFilters({
                ...filters,
                fromMonth: value,
                toMonth: String(
                  Math.max(Number(value), Number(filters.toMonth))
                ),
              })
            }
          />
          <FilterSelect
            label={t("Até ao mês")}
            value={filters.toMonth}
            options={WASTE_MONTHS.map((label, index) => ({
              value: String(index + 1),
              label,
            }))}
            onChange={value =>
              onFilters({
                ...filters,
                toMonth: value,
                fromMonth: String(
                  Math.min(Number(value), Number(filters.fromMonth))
                ),
              })
            }
          />
          <FilterSelect
            label={t("Código LER")}
            value={filters.ler}
            options={[
              { value: "all", label: t("Todos os códigos") },
              ...baseline.ler.map(row => ({
                value: row.code,
                label: `${row.code} — ${row.label}`,
              })),
            ]}
            onChange={value => setFilter("ler", value)}
          />
          <FilterSelect
            label={t("Perigosidade · catálogo")}
            value={filters.hazard}
            options={[
              { value: "all", label: t("Todas as classificações") },
              { value: "hazardous", label: t("Perigoso") },
              { value: "nonhazardous", label: t("Não perigoso") },
              { value: "unknown", label: t("Sem classificação") },
            ]}
            onChange={value => setFilter("hazard", value)}
          />
          <FilterSelect
            label={t("Destino declarado")}
            value={filters.destination}
            options={[
              { value: "all", label: "Todos os destinos" },
              ...WASTE_DESTINATIONS.map(item => ({
                value: item.key,
                label: item.label,
              })),
            ]}
            onChange={value => setFilter("destination", value)}
          />
          <FilterSelect
            label={t("Entidade EE / parceiro")}
            value={filters.company}
            options={[
              { value: "all", label: t("Todas as entidades autorizadas") },
              ...baseline.companies.map(item => ({
                value: item.key,
                label: item.label,
              })),
            ]}
            onChange={value => setFilter("company", value)}
          />
          <FilterSelect
            label="Operadores registados"
            value={filters.operator}
            options={[
              { value: "all", label: "Todos os operadores" },
              ...operators.map(item => ({
                value: item,
                label: item === "unassigned" ? "Operador em falta" : item,
              })),
            ]}
            onChange={value => setFilter("operator", value)}
          />
          <FilterSelect
            label="Qualidade do registo"
            value={filters.quality}
            options={[
              { value: "all", label: t("Todos os registos") },
              { value: "gaps", label: t("Com lacunas de informação") },
              { value: "document", label: t("Sem ligação documental válida") },
              { value: "quantity", label: t("Quantidade não interpretável") },
              { value: "available", label: t("Campos observados disponíveis") },
            ]}
            onChange={value => setFilter("quality", value)}
          />
        </div>
      </div>
      <div className="wd-metrics">
        <article className="wd-metric wd-metric-primary">
          <div>
            <span>{t("Quantidade registada")}</span>
            <Recycle className="h-5 w-5" />
          </div>
          <strong>
            {displayTotal}
            <small> {t("t")}</small>
          </strong>
          <p>
            {summary.quantified} {t("registos quantificáveis ·")} {summary.corrected}{" "} {t("com quantidade corrigida")} </p>
          <span className="wd-footnote"> {t("Toneladas declaradas; não equivale a pesagem confirmada.")} </span>
        </article>
        <button
          className="wd-metric"
          onClick={() => viewRegister()}
          disabled={props.loading || !!props.error}
        >
          <div>
            <span>{t("e-GARs no detalhe")}</span>
            <ArrowDownRight className="h-5 w-5" />
          </div>
          <strong>
            {props.loading || props.error ? "—" : summary.records}
          </strong>
          <p>{baseline.records} {t("no ano / subprojecto consultado")}</p>
          <span className="wd-footnote">{t("Abrir registos do filtro atual")}</span>
        </button>
        <button
          className="wd-metric"
          onClick={() => viewRegister("hazard", "hazardous")}
          disabled={props.loading || !!props.error}
        >
          <div>
            <span>{t("Perigosos · referência LER")}</span>
            <ShieldAlert className="h-5 w-5" />
          </div>
          <strong>
            {props.loading || props.error || !summary.quantified
              ? "—"
              : formatTonnes(summary.hazardous)}
            <small> {t("t")}</small>
          </strong>
          <p>{t("Não perigosos:")} {formatTonnes(summary.nonhazardous)} {t("t")}</p>
          <span className="wd-footnote"> {t("Sem classificação:")} {formatTonnes(summary.unclassified)} {t("t · catálogo da aplicação")} </span>
        </button>
        <button
          className="wd-metric wd-metric-warning"
          onClick={() => viewRegister("quality", "document")}
          disabled={props.loading || !!props.error}
        >
          <div>
            <span>{t("Ligações documentais em falta")}</span>
            <FileSearch className="h-5 w-5" />
          </div>
          <strong>
            {props.loading || props.error ? "—" : summary.documentsMissing}
          </strong>
          <p>{t("Sem URL e-GAR válida nos campos consultados")}</p>
          <span className="wd-footnote"> {t("Abrir lacunas · não demonstra ausência do documento")} </span>
        </button>
      </div>
      {!props.loading && !props.error && noRows ? (
        <div className="wd-empty">
          <FileSearch className="h-8 w-8" />
          <h3>
            {records.length
              ? "Nenhum registo corresponde a estes filtros"
              : t("Sem e-GARs para o âmbito e ano selecionados")}
          </h3>
          <p>
            {records.length
              ? t("Limpe os filtros ou alargue o período para continuar a análise.")
              : t("Os indicadores serão calculados a partir dos registos existentes, sem estimativas ou dados de demonstração.")}
          </p>
          {activeFilters > 0 && (
            <Button
              variant="outline"
              onClick={() => onFilters({ ...EMPTY_WASTE_FILTERS })}
            > {t("Limpar filtros")} </Button>
          )}
        </div>
      ) : null}
      {!props.loading && !props.error && !noRows && (
        <>
          <div className="wd-analysis-grid">
            <article className="wd-panel wd-trend">
              <div className="wd-panel-title">
                <div>
                  <p className="wd-eyebrow">{t("EVOLUÇÃO DO PERÍODO")}</p>
                  <h3>{t("Encaminhamento por mês")}</h3>
                </div>
                <span>{t("Toneladas registadas")}</span>
              </div>
              {summary.quantified ? (
                <div className="wd-chart-scroll">
                  <div className="wd-chart">
                    <ResponsiveContainer width="100%" height={310}>
                      <BarChart
                        data={summary.monthly.filter(
                          item =>
                            item.month >= Number(filters.fromMonth) &&
                            item.month <= Number(filters.toMonth)
                        )}
                        margin={{ top: 16, right: 12, left: 8, bottom: 12 }}
                      >
                        <CartesianGrid
                          stroke="var(--border)"
                          vertical={false}
                          strokeDasharray="3 5"
                        />
                        <XAxis
                          dataKey="label"
                          tick={{
                            fill: "var(--muted-foreground)",
                            fontSize: 14,
                          }}
                          axisLine={false}
                          tickLine={false}
                          interval={0}
                        />
                        <YAxis
                          tick={{
                            fill: "var(--muted-foreground)",
                            fontSize: 14,
                          }}
                          tickFormatter={value =>
                            new Intl.NumberFormat(language === "en" ? "en-GB" : "pt-PT", {
                              maximumFractionDigits: 2,
                            }).format(value)
                          }
                          axisLine={false}
                          tickLine={false}
                          width={64}
                          domain={[0, "auto"]}
                        />
                        <Tooltip content={<MonthlyTooltip />} />
                        {WASTE_DESTINATIONS.map(item => (
                          <Bar
                            key={item.key}
                            dataKey={item.key}
                            name={t(item.label)}
                            stackId="waste"
                            fill={item.color}
                            maxBarSize={36}
                          />
                        ))}
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </div>
              ) : (
                <div className="wd-empty"> {t("Não há quantidades interpretáveis para construir o gráfico.")} </div>
              )}
              <div className="wd-legend" aria-label={t("Legenda do gráfico")}>
                {summary.destinations.map(item => (
                  <button
                    key={item.key}
                    onClick={() =>
                      setFilter(
                        "destination",
                        filters.destination === item.key ? "all" : item.key
                      )
                    }
                    aria-pressed={filters.destination === item.key}
                  >
                    <i style={{ background: item.color }} />
                    <span>{t(item.label)}</span>
                    <strong>
                      {item.quantified ? `${formatTonnes(item.total)} t` : "—"}
                    </strong>
                  </button>
                ))}
              </div>
              <p className="wd-note"> {t("Sem barra significa ausência de quantidade representável, não ausência de resíduos.")}{" "}
                {summary.invalidPeriod > 0
                  ? `${summary.invalidPeriod} ${t("registos com mês inválido não entram na evolução.")}`
                  : t("Clique na legenda para filtrar o destino.")}
              </p>
              <details className="wd-month-details">
                <summary>{t("Ver valores mensais e abrir registos")}</summary>
                <div className="wd-map-preview">
                  <table>
                    <caption className="sr-only"> {t("Valores de origem do gráfico mensal em toneladas declaradas")} </caption>
                    <thead>
                      <tr>
                        <th scope="col">{t("Mês / e-GARs")}</th>
                        <th scope="col">{t("Total (t)")}</th>
                        <th scope="col">{t("Reciclagem (t)")}</th>
                        <th scope="col">{t("Incineração (t)")}</th>
                        <th scope="col">{t("Aterro (t)")}</th>
                        <th scope="col">{t("Sem destino (t)")}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {summary.monthly
                        .filter(
                          item =>
                            item.month >= Number(filters.fromMonth) &&
                            item.month <= Number(filters.toMonth)
                        )
                        .map(item => (
                          <tr key={item.month}>
                            <th scope="row">
                              <button
                                onClick={() => {
                                  onFilters({
                                    ...filters,
                                    fromMonth: String(item.month),
                                    toMonth: String(item.month),
                                  });
                                  document
                                    .getElementById("egar-table-title")
                                    ?.scrollIntoView({ block: "start" });
                                }}
                              >
                                {t(item.label)} · {item.records} {t("e-GARs")} </button>
                            </th>
                            <td>
                              {item.quantified ? formatTonnes(item.total) : "—"}
                            </td>
                            <td>
                              {item.quantified
                                ? formatTonnes(item.recycled)
                                : "—"}
                            </td>
                            <td>
                              {item.quantified
                                ? formatTonnes(item.incinerated)
                                : "—"}
                            </td>
                            <td>
                              {item.quantified
                                ? formatTonnes(item.landfill)
                                : "—"}
                            </td>
                            <td>
                              {item.quantified
                                ? formatTonnes(item.unknown)
                                : "—"}
                            </td>
                          </tr>
                        ))}
                    </tbody>
                  </table>
                </div>
              </details>
            </article>
            <article className="wd-panel">
              <div className="wd-panel-title">
                <div>
                  <p className="wd-eyebrow">{t("PRÓXIMA AÇÃO")}</p>
                  <h3>{t("Prioridades de rastreabilidade")}</h3>
                </div>
              </div>
              <div className="wd-priorities">
                <button onClick={() => viewRegister("quality", "document")}>
                  <span className="wd-priority-number">
                    {summary.documentsMissing}
                  </span>
                  <span>
                    <strong>{t("Reunir ligações e-GAR")}</strong>
                    <small> {t("Solicitar a ligação à entidade contributora indicada no detalhe.")} </small>
                  </span>
                  <ArrowRight className="h-4 w-4" />
                </button>
                <button onClick={() => viewRegister("quality", "quantity")}>
                  <span className="wd-priority-number">{summary.invalid}</span>
                  <span>
                    <strong>{t("Rever quantidades")}</strong>
                    <small> {t("Valores inválidos excluídos dos totais; não convertidos para zero.")} </small>
                  </span>
                  <ArrowRight className="h-4 w-4" />
                </button>
                <button onClick={() => viewRegister("quality", "gaps")}>
                  <span className="wd-priority-number">{summary.withGaps}</span>
                  <span>
                    <strong>{t("Completar informação")}</strong>
                    <small> {t("LER, entidade, subprojecto, operador, data, destino e documento.")} </small>
                  </span>
                  <ArrowRight className="h-4 w-4" />
                </button>
              </div>
              <div className="wd-assurance">
                <strong>{t("O que estes dados não demonstram")}</strong>
                <p> {t("Não há estado de aceitação e-GAR, prazo de validação, pesagem confirmada ou certificado de tratamento disponível nesta API. Não se apresenta taxa de valorização, receita ou cumprimento legal.")} </p>
              </div>
            </article>
          </div>
          <div className="wd-analysis-grid wd-breakdowns">
            <article className="wd-panel">
              <div className="wd-panel-title">
                <div>
                  <p className="wd-eyebrow">{t("TIPOLOGIA E VOLUME")}</p>
                  <h3>{t("Distribuição por código LER")}</h3>
                </div>
                <span>{summary.ler.length} {t("códigos")}</span>
              </div>
              <div className="wd-rank-list">
                {summary.ler.map(row => (
                  <button
                    className="wd-rank"
                    key={row.code}
                    onClick={() => viewRegister("ler", normaliseLer(row.code))}
                    aria-label={`${t("Ver")} ${row.code}: ${formatTonnes(row.total)} ${t("toneladas")}, ${row.records} ${t("registos")}`}
                  >
                    <div>
                      <span>
                        <b>{row.code}</b> {row.label}
                      </span>
                      <strong>
                        {row.quantified ? `${formatTonnes(row.total)} t` : "—"}
                      </strong>
                    </div>
                    <div className="wd-rank-track">
                      <i
                        style={{
                          width: `${(row.total / maxLer) * 100}%`,
                          background:
                            row.hazard === "hazardous"
                              ? "#cc5368"
                              : row.hazard === "unknown"
                                ? "#788799"
                                : "#0f8479",
                        }}
                      />
                    </div>
                    <small>
                      {row.records} {t("e-GARs ·")} {row.quantified} {t("quantificáveis ·")}{" "}
                      {row.hazard === "hazardous"
                        ? t("Perigoso")
                        : row.hazard === "nonhazardous"
                          ? t("Não perigoso")
                          : t("Classificação não disponível")}
                    </small>
                  </button>
                ))}
              </div>
              <p className="wd-note"> {t("Largura proporcional às toneladas registadas; perigosidade de referência, não validação normativa. Clique num fluxo para ver a origem.")} </p>
            </article>
            <article className="wd-panel">
              <div className="wd-panel-title">
                <div>
                  <p className="wd-eyebrow">{t("CONTRIBUTO EE / PARCEIROS")}</p>
                  <h3>{t("Origem por entidade")}</h3>
                </div>
                <span>{summary.companies.length} {t("entidades")}</span>
              </div>
              <div className="wd-rank-list">
                {summary.companies.map(row => (
                  <button
                    className="wd-rank"
                    key={row.key}
                    onClick={() => viewRegister("company", row.key)}
                  >
                    <div>
                      <span>{row.label}</span>
                      <strong>
                        {row.quantified ? `${formatTonnes(row.total)} t` : "—"}
                      </strong>
                    </div>
                    <div className="wd-rank-track">
                      <i
                        style={{ width: `${(row.total / maxCompany) * 100}%` }}
                      />
                    </div>
                    <small>
                      {row.records} {t("e-GARs ·")} {row.quantified} {t("quantificáveis · abrir registos da entidade")} </small>
                  </button>
                ))}
              </div>
              <p className="wd-note"> {t("Apenas entidades devolvidas pela API no âmbito autorizado. Entidade contributora não significa operador de tratamento.")} </p>
            </article>
          </div>
        </>
      )}
      <p className="wd-source"> {t("Fonte: registos guardados de e-GAR · projeto / ano / subprojecto selecionados. Quantidade corrigida prevalece quando existe, incluindo zero. As lacunas são verificações de campos, não validação de documentos ou certificação.")} </p>
    </section>
  );
}
