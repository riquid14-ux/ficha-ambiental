import {
  resolveLeedProcurement,
  type ProcurementCredit,
} from "./leed-material-procurement";
/** Preview uses the same resolver and guide IDs as the server analysis, not a second rule library. */
export function materialScanPreview(
  categoryId: string,
  version: string,
  credits: ProcurementCredit[],
  certificationId: number,
  language: "pt" | "en"
) {
  const plan = resolveLeedProcurement(
    categoryId,
    version,
    credits,
    certificationId
  );
  const registered = plan.suggestedCredits
    .filter(c => plan.creditIds.includes(c.id))
    .flatMap(credit => {
      const requirement = credit.requirements!.trim();
      const result = [];
      for (let offset = 0; offset < requirement.length; offset += 2400)
        result.push({
          id: `credit:${credit.id}:${offset / 2400 + 1}`,
          creditId: credit.id,
          title: `${credit.itemCode || ""} ${credit.title || ""}`.trim(),
          requirement: requirement.slice(offset, offset + 2400),
          sourceUrl: credit.sourceEvidenceUrl || "",
        });
      return result;
    });
  // Product-specific guidance first, common EPD checks afterwards. Content and IDs remain identical.
  const guides = [...plan.guides].sort(
    (a, b) => Number(a.id === "epd-carbon") - Number(b.id === "epd-carbon")
  );
  const preparatory = guides.flatMap(guide =>
    guide.checks.map(check => ({
      id: check.id,
      title: check.title[language],
      detail: check.detail[language],
      documents: check.documents,
      guide: guide.title[language],
      sourceUrl: guide.sources[0]?.url || "",
      revision: guide.checkedAt,
    }))
  );
  return { ...plan, registered, preparatory };
}
