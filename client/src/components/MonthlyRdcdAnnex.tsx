import {
  monthKey,
  monthlyStatusLabel,
  monthlyRdcdOverviewRows,
  type MonthlyRdcdDocument,
} from "@/lib/monthly-rdcd";

export function MonthlyRdcdAnnex({
  document,
  t: mt = value => value,
  showPhotos = true,
}: {
  document: MonthlyRdcdDocument;
  t?: (value: string) => string;
  showPhotos?: boolean;
}) {
  return (
    <section className="space-y-4" data-testid="monthly-rdcd-annex">
      <h4 className="rdcd-document-sheet-title">
        {mt("Ficha semestral — compilação da fiscalização mensal")}
      </h4>
      <p className="rdcd-document-paragraph">
        {document.startMonth} — {document.endMonth} · {document.months.length}{" "}
        {mt("relatórios mensais finalizados")}
      </p>
      {document.missingMonths.length > 0 && (
        <p
          role="alert"
          className="rounded-lg border border-amber-500/30 bg-amber-500/10 p-3 text-sm"
        >
          {mt("Rascunho incompleto — meses em falta")}:{" "}
          {document.missingMonths.join(", ")}
        </p>
      )}
      <div className="rdcd-document-table-wrap">
        <table className="rdcd-document-table">
          <thead>
            <tr>
              {[
                "Mês",
                "Relatório",
                "Revisão",
                "Estado",
                "Conclusão da fiscalização",
              ].map(label => (
                <th key={label}>{mt(label)}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {monthlyRdcdOverviewRows(document).map(row => (
              <tr key={row[1]}>
                {row.map((cell, index) => (
                  <td key={index}>{cell}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {document.measures.map(measure => (
        <section
          key={measure.id}
          className="rdcd-document-measure"
          data-testid={`monthly-rdcd-measure-${measure.id}`}
        >
          <h5>
            {mt("Medida")} {measure.number} · {measure.sectionName}
          </h5>
          <p className="rdcd-document-paragraph">{measure.description}</p>
          <div className="rdcd-document-table-wrap">
            <table className="rdcd-document-table">
              <thead>
                <tr>
                  <th>{mt("Mês / relatório")}</th>
                  <th>{mt("Estado da fiscalização")}</th>
                  <th>{mt("Comentário mensal")}</th>
                </tr>
              </thead>
              <tbody>
                {measure.monthly.map(item => (
                  <tr key={`${item.reportId}-${item.year}-${item.month}`}>
                    <td>
                      {monthKey(item.year, item.month)} · #{item.reportId}
                    </td>
                    <td>{mt(monthlyStatusLabel(item.status))}</td>
                    <td>{item.comment || "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {measure.notes.trim() && (
            <p className="rdcd-document-paragraph mt-2">
              <strong>{mt("Nota editorial")}:</strong> {measure.notes}
            </p>
          )}
          {showPhotos && measure.images.length > 0 && (
            <div className="rdcd-document-figure-grid">
              {measure.images.map(image => (
                <figure key={image.fileKey || image.url}>
                  <img
                    src={image.url}
                    alt={image.caption || mt("Evidência mensal")}
                  />
                  <figcaption>{image.filename}</figcaption>
                </figure>
              ))}
            </div>
          )}
        </section>
      ))}
      {!document.measures.length && (
        <p className="rdcd-document-empty">
          {mt(
            "Sem medidas provenientes de relatórios mensais finalizados selecionados."
          )}
        </p>
      )}
      <p className="rdcd-document-empty">
        {mt(
          "Decisões e comentários são da fiscalização mensal; as evidências de GC não constituem decisão de conformidade. Revisão técnica humana obrigatória."
        )}
      </p>
    </section>
  );
}
