export type MonthlyInspectionReport = {
  id: number;
  projectId: number;
  year: number;
  month: number;
  status: "draft" | "finalized";
  revision: number | string;
  summary?:
    | string
    | {
        total: number;
        evaluated: number;
        C: number;
        NC: number;
        NA: number;
        pendente: number;
      }
    | null;
  dueAt?: Date | string | number | null;
  ownerId?: number | null;
  finalizedAt?: Date | string | number | null;
};
export type MonthlyInspectionCompilation = {
  project: { id: number; code?: string; name?: string };
  period: { startMonth: string; endMonth: string };
  months: Array<{
    id: number;
    year: number;
    month: number;
    revision: number | string;
    finalizedAt: Date | string | number | null;
    conclusion: string | null;
  }>;
  missingMonths: string[];
  measures: Array<{
    id: number;
    number: string | number;
    description: string;
    sectionName: string;
    monthly: Array<{
      reportId: number;
      year: number;
      month: number;
      status: string | null;
      comment: string | null;
      number?: string | number;
      description?: string;
      sectionName?: string;
    }>;
    evidence: Array<{
      fileKey: string;
      url: string;
      caption: string | null;
      mimeType?: string | null;
      sourceReportId: number;
      year: number;
      month: number;
    }>;
  }>;
};
export type MonthlyRdcdSelection = {
  selectedWeeks: string[];
  selectedImageUrls: string[];
  notes: string;
};
export type MonthlyRdcdSelections = Record<number, MonthlyRdcdSelection>;
export const MONTHLY_RDCD_PHOTO_LIMIT = 120;
export const LEGACY_RDCD_BANNER =
  "Rascunho do fluxo anterior — rever origem antes de emitir";
export function monthlyRdcdPhotoSelected(
  selection: MonthlyRdcdSelection | undefined,
  image: { fileKey: string; url: string }
) {
  return !!selection?.selectedImageUrls.some(
    key => key === image.fileKey || key === image.url
  );
}
export type MonthlyRdcdPresentation =
  | "compiled_by_measure"
  | "individual_reports";
export function restoreMonthlyRdcdPresentation(draft: {
  content?: unknown;
}): MonthlyRdcdPresentation {
  const content = draft.content as
    | { monthlyPresentation?: unknown }
    | null
    | undefined;
  return content?.monthlyPresentation === "individual_reports"
    ? "individual_reports"
    : "compiled_by_measure";
}
export function monthlyRdcdPresentationLabel(
  presentation: MonthlyRdcdPresentation
) {
  return presentation === "individual_reports"
    ? "Relatórios mensais individuais"
    : "Compilação mensal por medida";
}
export const monthKey = (year: number, month: number) =>
  `${year}-${String(month).padStart(2, "0")}`;
export function monthOrdinal(value: string) {
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(value)) return null;
  const [year, month] = value.split("-").map(Number);
  if (year < 2020 || year > 2100) return null;
  return year * 12 + month - 1;
}
export function monthRange(startMonth: string, endMonth: string): string[] {
  const start = monthOrdinal(startMonth),
    end = monthOrdinal(endMonth);
  if (start === null || end === null || end < start || end - start >= 6)
    return [];
  return Array.from({ length: end - start + 1 }, (_, i) =>
    monthKey(Math.floor((start + i) / 12), ((start + i) % 12) + 1)
  );
}
export function defaultMonthlyRdcdPeriod(now = new Date()) {
  const end = now.getFullYear() * 12 + now.getMonth() - 1;
  const start = end - 5;
  return {
    startMonth: monthKey(Math.floor(start / 12), (start % 12) + 1),
    endMonth: monthKey(Math.floor(end / 12), (end % 12) + 1),
  };
}
export function monthlyPeriodBounds(startMonth: string, endMonth: string) {
  if (!monthRange(startMonth, endMonth).length) return null;
  const [sy, sm] = startMonth.split("-").map(Number),
    [ey, em] = endMonth.split("-").map(Number);
  return { startAt: Date.UTC(sy, sm - 1, 1), endAt: Date.UTC(ey, em, 1) - 1 };
}
/** Old fields remain valid but are never used to query monthly sources. */
export function monthlyLegacyPeriodFields(
  startMonth: string,
  endMonth: string
) {
  const bounds = monthlyPeriodBounds(startMonth, endMonth);
  if (!bounds) return { reportYear: 2020, startWeek: 1, endWeek: 1 };
  const week = (time: number) => {
    const date = new Date(time);
    date.setUTCHours(0, 0, 0, 0);
    date.setUTCDate(date.getUTCDate() + 4 - (date.getUTCDay() || 7));
    return Math.ceil(
      ((date.getTime() - Date.UTC(date.getUTCFullYear(), 0, 1)) / 86400000 +
        1) /
        7
    );
  };
  const startWeek = week(bounds.startAt),
    endWeek = week(bounds.endAt);
  return {
    reportYear: Number(startMonth.slice(0, 4)),
    startWeek:
      startMonth.slice(0, 4) === endMonth.slice(0, 4) && endWeek >= startWeek
        ? startWeek
        : 1,
    endWeek:
      startMonth.slice(0, 4) === endMonth.slice(0, 4) && endWeek >= startWeek
        ? endWeek
        : 53,
  };
}
export function finalizedReportsInPeriod(
  reports: MonthlyInspectionReport[],
  projectId: number,
  startMonth: string,
  endMonth: string
) {
  const months = new Set(monthRange(startMonth, endMonth));
  const seen = new Set<number>();
  return reports
    .filter(report => {
      if (seen.has(report.id)) return false;
      const eligible =
        report.projectId === projectId &&
        report.status === "finalized" &&
        months.has(monthKey(report.year, report.month));
      if (eligible) seen.add(report.id);
      return eligible;
    })
    .sort((a, b) => a.year - b.year || a.month - b.month || a.id - b.id);
}
/** Never choose arbitrarily if multiple finalized sources exist for a month. */
export function monthlyRdcdDefaultReportIds(
  reports: MonthlyInspectionReport[]
) {
  return reports
    .filter(
      report =>
        reports.filter(
          other =>
            monthKey(other.year, other.month) ===
            monthKey(report.year, report.month)
        ).length === 1
    )
    .map(report => report.id);
}
export function restoreMonthlyRdcdSource(draft: {
  sourceType?: string | null;
  startMonth?: string | null;
  endMonth?: string | null;
  monthlyReportIds?: unknown;
}) {
  const sourceType =
    draft.sourceType === "monthly_inspection"
      ? "monthly_inspection"
      : "legacy_weekly";
  return {
    sourceType: sourceType as "monthly_inspection" | "legacy_weekly",
    startMonth:
      sourceType === "monthly_inspection" ? draft.startMonth || "" : "",
    endMonth: sourceType === "monthly_inspection" ? draft.endMonth || "" : "",
    monthlyReportIds:
      sourceType === "monthly_inspection" &&
      Array.isArray(draft.monthlyReportIds)
        ? Array.from(
            new Set(
              draft.monthlyReportIds.filter(
                (id): id is number => Number.isInteger(id) && id > 0
              )
            )
          )
        : [],
  };
}
export function monthlyStatusKind(status: string | null) {
  const normalized = (status || "").toLowerCase().trim();
  if (
    [
      "nc",
      "non_conform",
      "non_conforming",
      "non_compliant",
      "nao_conforme",
      "não conforme",
      "nonconform",
    ].includes(normalized)
  )
    return "nc";
  if (["c", "conform", "compliant", "conforme"].includes(normalized))
    return "conform";
  if (["i", "implemented", "implementada"].includes(normalized))
    return "implemented";
  if (["na", "n/a", "not_applicable", "nao_aplicavel"].includes(normalized))
    return "na";
  return "pending";
}
export function monthlyStatusLabel(status: string | null) {
  const labels = {
    nc: "Não Conforme",
    conform: "Conforme",
    implemented: "Implementada",
    na: "Não Aplicável",
    pending: status || "Sem decisão registada",
  };
  return labels[monthlyStatusKind(status)];
}
export function monthlyMeasureStatus(
  monthly: MonthlyInspectionCompilation["measures"][number]["monthly"]
) {
  const statuses = monthly.map(item => monthlyStatusKind(item.status));
  if (statuses.includes("nc")) return "nc";
  if (statuses.length && statuses.every(status => status === "conform"))
    return "conform";
  if (statuses.length && statuses.every(status => status === "na")) return "na";
  return statuses.length ? "partial" : "no_data";
}
/** One document model is consumed by both React preview and the actual Word exporter. */
export function buildMonthlyRdcdDocument(
  compilation: MonthlyInspectionCompilation | undefined,
  reports: MonthlyInspectionReport[],
  projectId: number,
  startMonth: string,
  endMonth: string,
  reportIds: number[],
  selections: MonthlyRdcdSelections,
  presentation: MonthlyRdcdPresentation = "compiled_by_measure"
) {
  const periodMonths = monthRange(startMonth, endMonth);
  const allowedIds = new Set(
    finalizedReportsInPeriod(reports, projectId, startMonth, endMonth)
      .filter(report => reportIds.includes(report.id))
      .map(report => report.id)
  );
  const validCompilation =
    compilation?.project.id === projectId &&
    compilation.period.startMonth === startMonth &&
    compilation.period.endMonth === endMonth
      ? compilation
      : undefined;
  const seenReports = new Set<number>();
  const seenMonths = new Set<string>();
  const months = (validCompilation?.months || [])
    .filter(month => {
      const key = monthKey(month.year, month.month);
      if (seenReports.has(month.id) || seenMonths.has(key)) return false;
      const valid =
        allowedIds.has(month.id) &&
        reports.some(
          report =>
            report.id === month.id &&
            report.year === month.year &&
            report.month === month.month &&
            String(report.revision) === String(month.revision)
        ) &&
        !!month.finalizedAt &&
        periodMonths.includes(key);
      if (valid) {
        seenReports.add(month.id);
        seenMonths.add(key);
      }
      return valid;
    })
    .sort((a, b) =>
      monthKey(a.year, a.month).localeCompare(monthKey(b.year, b.month))
    );
  const includedIds = new Set(months.map(month => month.id));
  const coveredMonths = new Set(
    months.map(month => monthKey(month.year, month.month))
  );
  const missingMonths = periodMonths.filter(
    month =>
      !coveredMonths.has(month) ||
      validCompilation?.missingMonths.includes(month)
  );
  const seenPhotos = new Set<string>();
  const requestedPhotoKeys = new Set<string>();
  const sourceMeasures = new Map<
    number,
    MonthlyInspectionCompilation["measures"][number]
  >();
  for (const measure of validCompilation?.measures || []) {
    const existing = sourceMeasures.get(measure.id);
    sourceMeasures.set(
      measure.id,
      existing
        ? {
            ...existing,
            monthly: [...existing.monthly, ...measure.monthly],
            evidence: [...existing.evidence, ...measure.evidence],
          }
        : measure
    );
  }
  const measures = Array.from(sourceMeasures.values()).flatMap(measure => {
    const seenItems = new Set<number>();
    const monthly = measure.monthly
      .filter(item => {
        if (seenItems.has(item.reportId)) return false;
        const valid =
          includedIds.has(item.reportId) &&
          months.some(
            month =>
              month.id === item.reportId &&
              month.year === item.year &&
              month.month === item.month
          );
        if (valid) seenItems.add(item.reportId);
        return valid;
      })
      .sort((a, b) =>
        monthKey(a.year, a.month).localeCompare(monthKey(b.year, b.month))
      );
    if (!monthly.length) return [];
    const selection = selections[measure.id];
    const seenEvidence = new Set<string>();
    const availableEvidence = measure.evidence.filter(image => {
      const key = `${image.sourceReportId}:${image.fileKey || image.url}`;
      const valid =
        monthly.some(
          item =>
            item.reportId === image.sourceReportId &&
            item.year === image.year &&
            item.month === image.month
        ) && !seenEvidence.has(key);
      if (valid) seenEvidence.add(key);
      return valid;
    });
    for (const image of availableEvidence) {
      if (monthlyRdcdPhotoSelected(selection, image))
        requestedPhotoKeys.add(image.fileKey || image.url);
    }
    const images = availableEvidence
      .filter(image => {
        if (
          !monthlyRdcdPhotoSelected(selection, image) ||
          seenPhotos.has(image.fileKey || image.url) ||
          seenPhotos.size >= MONTHLY_RDCD_PHOTO_LIMIT
        )
          return false;
        seenPhotos.add(image.fileKey || image.url);
        return true;
      })
      .map(image => ({
        ...image,
        filename: `${monthKey(image.year, image.month)} · Relatório #${image.sourceReportId} · ${image.caption || "Evidência mensal"}`,
      }));
    return [
      {
        ...measure,
        monthly,
        availableEvidence,
        images,
        notes: selection?.notes || "",
        autoStatus: monthlyMeasureStatus(monthly),
      },
    ];
  });
  const totals = measures
    .flatMap(measure => measure.monthly)
    .reduce(
      (total, item) => {
        const kind = monthlyStatusKind(item.status);
        if (kind === "implemented") total.i += 1;
        if (kind === "conform") total.c += 1;
        if (kind === "nc") total.nc += 1;
        if (kind === "na") total.na += 1;
        return total;
      },
      { i: 0, c: 0, nc: 0, na: 0 }
    );
  return {
    projectId,
    startMonth,
    endMonth,
    presentation,
    periodMonths,
    months,
    missingMonths,
    measures,
    totals,
    photoCount: seenPhotos.size,
    requestedPhotoCount: requestedPhotoKeys.size,
  };
}
export type MonthlyRdcdDocument = ReturnType<typeof buildMonthlyRdcdDocument>;
/** Both preview and Word use these groups; individual reports preserve monthly snapshots. */
export function monthlyRdcdGroups(document: MonthlyRdcdDocument) {
  if (document.presentation === "compiled_by_measure")
    return [
      {
        key: "compiled",
        report: null,
        measures: document.measures,
      },
    ];
  return document.months.map(report => ({
    key: `report-${report.id}`,
    report,
    measures: document.measures.flatMap(measure => {
      const monthly = measure.monthly.filter(
        item => item.reportId === report.id
      );
      if (!monthly.length) return [];
      const snapshot = monthly[0];
      return [
        {
          ...measure,
          monthly,
          number: snapshot.number ?? measure.number,
          description: snapshot.description ?? measure.description,
          sectionName: snapshot.sectionName ?? measure.sectionName,
          images: measure.images.filter(
            image => image.sourceReportId === report.id
          ),
          availableEvidence: measure.availableEvidence.filter(
            image => image.sourceReportId === report.id
          ),
        },
      ];
    }),
  }));
}
export function monthlyRdcdPhotoLabel(
  image: MonthlyRdcdDocument["measures"][number]["images"][number],
  t = (value: string) => value
) {
  return `${monthKey(image.year, image.month)} · ${t("Relatório")} #${image.sourceReportId} · ${image.caption || t("Evidência mensal")}`;
}
export function monthlyRdcdEmissionBlockers(
  sourceType: string,
  document: MonthlyRdcdDocument,
  reportIds: number[],
  loading: boolean,
  error?: unknown
) {
  const blockers: string[] = [];
  if (sourceType !== "monthly_inspection") blockers.push(LEGACY_RDCD_BANNER);
  if (!document.periodMonths.length)
    blockers.push("Escolha um período válido entre 1 e 6 meses.");
  else if (document.periodMonths.length !== 6)
    blockers.push(
      "A emissão do RDCD semestral exige exatamente 6 meses. Pode guardar este período como rascunho."
    );
  if (document.requestedPhotoCount > MONTHLY_RDCD_PHOTO_LIMIT)
    blockers.push(
      "O anexo permite no máximo 120 fotografias selecionadas. Reduza a seleção antes de emitir; os originais mantêm-se no histórico mensal."
    );
  if (loading) blockers.push("A compilação mensal ainda está a carregar.");
  if (error)
    blockers.push(
      "Não foi possível validar a compilação mensal. Atualize as fontes antes de emitir."
    );
  if (document.missingMonths.length)
    blockers.push(
      `Faltam relatórios mensais finalizados selecionados: ${document.missingMonths.join(", ")}.`
    );
  if (
    !reportIds.length ||
    reportIds.some(id => !document.months.some(month => month.id === id))
  )
    blockers.push(
      "Reveja a seleção: todos os relatórios devem estar finalizados e pertencer ao projeto e período."
    );
  return blockers;
}
export function monthlyRdcdOverviewRows(
  document: MonthlyRdcdDocument,
  t = (value: string) => value
) {
  return document.months.map(month => [
    monthKey(month.year, month.month),
    `#${month.id}`,
    String(month.revision),
    t("Finalizado"),
    month.conclusion || t("Sem conclusão registada"),
  ]);
}
export function monthlyRdcdMeasureRows(
  document: MonthlyRdcdDocument,
  t = (value: string) => value
) {
  return monthlyRdcdGroups(document).flatMap(group =>
    monthlyRdcdGroupMeasureRows(group, t)
  );
}
export function monthlyRdcdGroupMeasureRows(
  group: ReturnType<typeof monthlyRdcdGroups>[number],
  t = (value: string) => value
) {
  return group.measures.map(measure => [
    String(measure.number),
    measure.sectionName,
    measure.description,
    measure.monthly
      .map(
        item =>
          `${monthKey(item.year, item.month)} · #${item.reportId}: ${t(monthlyStatusLabel(item.status))} — ${item.comment || t("Sem comentário")}${item.description && item.description !== measure.description ? `\n${item.number ?? measure.number} · ${item.sectionName ?? measure.sectionName} · ${item.description}` : ""}`
      )
      .join("\n"),
    measure.notes || "—",
  ]);
}
export function monthlyRdcdSummary(
  document: MonthlyRdcdDocument,
  language: "pt" | "en" = "pt"
) {
  if (language === "en")
    return `For ${document.startMonth} to ${document.endMonth}, ${document.months.length} finalized monthly inspection report(s) are included, covering ${document.measures.length} measure(s), ${document.totals.i} implementation record(s), ${document.totals.c} compliance record(s), ${document.totals.nc} non-compliance record(s) and ${document.totals.na} not-applicable record(s).${document.missingMonths.length ? ` Missing months: ${document.missingMonths.join(", ")}.` : ""} This compilation does not constitute a compliance decision or automatic approval. Human technical review is mandatory.`;
  return `No período ${document.startMonth} a ${document.endMonth}, foram compilados ${document.months.length} relatório(s) mensal(is) de fiscalização finalizado(s), com ${document.measures.length} medida(s), ${document.totals.i} registo(s) de implementação, ${document.totals.c} registo(s) de conformidade, ${document.totals.nc} registo(s) de não conformidade e ${document.totals.na} registo(s) não aplicáveis.${document.missingMonths.length ? ` Meses em falta: ${document.missingMonths.join(", ")}.` : ""} A compilação não constitui decisão de conformidade nem aprovação automática. Revisão técnica humana obrigatória.`;
}

export function monthlyReportSummary(report: MonthlyInspectionReport) {
  if (typeof report.summary === "string") return report.summary;
  if (!report.summary) return "—";
  const summary = report.summary;
  return `${summary.evaluated}/${summary.total} · C: ${summary.C} · NC: ${summary.NC} · NA: ${summary.NA} · …: ${summary.pendente}`;
}
