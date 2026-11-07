import {
  monthKey,
  monthlyStatusLabel,
  monthlyRdcdOverviewRows,
  monthlyRdcdGroups,
  monthlyRdcdPhotoLabel,
  monthlyRdcdPresentationLabel,
  type MonthlyRdcdDocument,
} from "@/lib/monthly-rdcd";

export function MonthlyRdcdAnnex({
  document,
  t: mt = value => value,
  showPhotos = true,
  includeMeasures = true,
}: {
  document: MonthlyRdcdDocument;
  t?: (value: string) => string;
  showPhotos?: boolean;
  includeMeasures?: boolean;
}) {
  return (
    <section
      className="space-y-4 min-w-0"
      data-testid="monthly-rdcd-annex"
      data-presentation={document.presentation}
    >
      <h4 className="rdcd-document-sheet-title">
        {mt(monthlyRdcdPresentationLabel(document.presentation))}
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
      <div className="rdcd-document-table-wrap !overflow-x-auto">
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
            {monthlyRdcdOverviewRows(document, mt).map(row => (
              <tr key={row[1]}>
                {row.map((cell, index) => (
                  <td key={index}>{cell}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {includeMeasures &&
        monthlyRdcdGroups(document).map(group => (
          <section
            key={group.key}
            className="space-y-3"
            data-testid={`monthly-rdcd-group-${group.key}`}
          >
            {group.report && (
              <h4 className="rdcd-document-sheet-title">
                {monthKey(group.report.year, group.report.month)} ·{" "}
                {mt("Relatório")} #{group.report.id} · {mt("Revisão")}{" "}
                {group.report.revision}
              </h4>
            )}
            {group.measures.map(measure => (
              <section
                key={measure.id}
                className="rdcd-document-measure"
                data-testid={`monthly-rdcd-measure-${measure.id}`}
              >
                <h5>
                  {mt("Medida")} {measure.number} · {measure.sectionName}
                </h5>
                <p className="rdcd-document-paragraph break-words">
                  {measure.description}
                </p>
                <div className="rdcd-document-table-wrap !overflow-x-auto">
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
                        <tr key={item.reportId}>
                          <td>
                            {monthKey(item.year, item.month)} · #{item.reportId}
                          </td>
                          <td>{mt(monthlyStatusLabel(item.status))}</td>
                          <td className="break-words">
                            {item.comment || "—"}
                            {item.description &&
                              item.description !== measure.description && (
                                <p className="mt-1">
                                  {item.number ?? measure.number} ·{" "}
                                  {item.sectionName ?? measure.sectionName} ·{" "}
                                  {item.description}
                                </p>
                              )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                {measure.notes.trim() && (
                  <p className="rdcd-document-paragraph mt-2 break-words">
                    <strong>{mt("Nota editorial")}:</strong> {measure.notes}
                  </p>
                )}
                {showPhotos && measure.images.length > 0 && (
                  <div className="rdcd-document-figure-grid !grid-cols-1 sm:!grid-cols-2">
                    {measure.images.map(image => (
                      <figure key={image.fileKey || image.url}>
                        <img
                          src={image.url}
                          alt={image.caption || mt("Evidência mensal")}
                        />
                        <figcaption className="!whitespace-normal break-words">
                          {monthlyRdcdPhotoLabel(image, mt)}
                        </figcaption>
                      </figure>
                    ))}
                  </div>
                )}
              </section>
            ))}
          </section>
        ))}
      {!includeMeasures && showPhotos && document.photoCount > 0 && (
        <div className="rdcd-document-figure-grid !grid-cols-1 sm:!grid-cols-2">
          {document.measures
            .flatMap(measure => measure.images)
            .map(image => (
              <figure key={image.fileKey || image.url}>
                <img
                  src={image.url}
                  alt={image.caption || mt("Evidência mensal")}
                />
                <figcaption className="!whitespace-normal break-words">
                  {monthlyRdcdPhotoLabel(image, mt)}
                </figcaption>
              </figure>
            ))}
        </div>
      )}
      {includeMeasures && !document.measures.length && (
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
