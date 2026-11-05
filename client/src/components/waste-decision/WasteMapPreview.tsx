import { useLanguage } from "@/contexts/LanguageContext";
import {
  formatTonnes,
  normaliseLer,
  wasteQuantity,
  WASTE_MONTHS,
  type WasteRecord,
} from "./waste-model";

export function wasteMapRows(records: WasteRecord[], companies: number[]) {
  return records.filter(
    row =>
      !companies.length ||
      (row.companyId !== null &&
        row.companyId !== undefined &&
        companies.includes(row.companyId))
  );
}

export function aggregateWasteMap(records: WasteRecord[]) {
  const entries = new Map<
    string,
    {
      code: string;
      designation: string;
      months: Record<number, number>;
      total: number;
      records: number;
    }
  >();
  for (const row of records) {
    const quantity = wasteQuantity(row).value;
    if (
      quantity === null ||
      !Number.isInteger(row.month) ||
      row.month < 1 ||
      row.month > 12
    )
      continue;
    const code = normaliseLer(row.lerCode);
    const entry = entries.get(code) || {
      code,
      designation: row.designation || "Sem designação",
      months: {},
      total: 0,
      records: 0,
    };
    entry.months[row.month] = (entry.months[row.month] || 0) + quantity;
    entry.total += quantity;
    entry.records++;
    entries.set(code, entry);
  }
  return Array.from(entries.values()).sort((a, b) =>
    a.code.localeCompare(b.code)
  );
}

export function WasteMapPreview({
  records,
  year,
  loading,
  error,
  subProjectName,
}: {
  records: WasteRecord[];
  year: number;
  loading: boolean;
  error?: string;
  subProjectName?: string;
}) {
  const { t, language } = useLanguage();
  const entries = aggregateWasteMap(records);
  const invalid = records.filter(
    row =>
      wasteQuantity(row).value === null ||
      !Number.isInteger(row.month) ||
      row.month < 1 ||
      row.month > 12
  ).length;
  return (
    <div className="waste-decision">
      <p className="wd-note"> {t("Âmbito Waste Map:")} {year} · {subProjectName || t("Todos os subprojectos")} {t("· entidades selecionadas abaixo. Os filtros de exploração do painel não alteram esta matriz anual. Valores declarados em toneladas, quantidade corrigida prevalece.")} </p>
      {loading ? (
        <p role="status" className="wd-note"> {t("A consultar os registos…")} </p>
      ) : error ? (
        <p role="alert" className="wd-note"> {t("Não foi possível obter os registos para o Waste Map. Atualize os dados.")} </p>
      ) : !entries.length ? (
        <p className="wd-note"> {t("Sem quantidades interpretáveis para a matriz neste âmbito.")} </p>
      ) : (
        <div className="wd-map-preview">
          <table>
            <caption className="sr-only"> {t("Waste Map de")} {year}{t(": toneladas declaradas por código LER e mês")} </caption>
            <thead>
              <tr>
                <th scope="col">{t("Código LER / tipologia")}</th>
                {WASTE_MONTHS.map(month => (
                  <th scope="col" key={month}>
                    {month}
                  </th>
                ))}
                <th scope="col">{t("Total (t)")}</th>
              </tr>
            </thead>
            <tbody>
              {entries.map(row => (
                <tr key={row.code}>
                  <th scope="row">
                    <strong>{row.code}</strong>
                    <span className="block font-normal">{row.designation === "Sem designação" ? t("Sem designação") : row.designation}</span>
                  </th>
                  {WASTE_MONTHS.map((_, index) => (
                    <td key={index}>
                      {row.months[index + 1] !== undefined
                        ? formatTonnes(row.months[index + 1])
                        : "—"}
                    </td>
                  ))}
                  <td>
                    <strong>{formatTonnes(row.total)}</strong>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {!loading && !error && (
        <p className="wd-note">
          {records.length} {t("registos neste âmbito ·")} {invalid} {t("excluídos da matriz por quantidade ou mês inválidos. “—” significa sem quantidade registada, não zero medido.")} </p>
      )}
    </div>
  );
}
