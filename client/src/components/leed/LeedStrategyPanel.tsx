import React, { useMemo, useState } from "react";
import {
  AlertTriangle,
  ArrowUpRight,
  Boxes,
  ChevronDown,
  FileCheck2,
  FileText,
  Lightbulb,
  ShieldCheck,
  Target,
} from "lucide-react";
import { useLanguage } from "@/contexts/LanguageContext";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { LeedCreditReview } from "./LeedCreditReview";
import {
  buildLeedStrategySummary,
  leedEvidenceLink,
  strategyCreditRow,
  strategyCategoryForCredit,
  type LeedStrategySummary,
  type LeedStrategyCreditRow,
} from "@shared/leed-strategy";
import {
  leedStrategyCopy,
  leedSourceLabel,
  type LeedStrategyCopyKey,
} from "./leed-strategy-copy";

export type LeedStrategyPanelProps = {
  certification: any;
  credits: any[];
  materials: any[];
  onOpenScorecard: () => void;
  onOpenMaterials: () => void;
  view?: "strategy" | "scorecard" | "credit-row" | "credit-review";
  updateCredit?: any;
  rowCredit?: any;
  onOpenDetail?: () => void;
  renderCreditRow?: (credit: any, onOpen: () => void) => React.ReactNode;
  renderReview?: (credit: any, onClose: () => void) => React.ReactNode;
  rowActions?: React.ReactNode;
};
type LocalCopy = (key: LeedStrategyCopyKey) => string;

export function LeedDecisionTable({ summary, onSelectCategory }: { summary: LeedStrategySummary; onSelectCategory?: (category: string) => void }) {
  const { language } = useLanguage();
  const copy: LocalCopy = key => leedStrategyCopy[key][language];
  const format = (n: number) => new Intl.NumberFormat(language === "pt" ? "pt-PT" : "en-GB", { maximumFractionDigits: 2 }).format(n);
  return <div className="overflow-x-auto"><table className="w-full min-w-[660px] text-left text-[13px]">
    <caption className="px-5 py-3 text-left text-[13px] leading-5 text-muted-foreground">{copy("contributionNote")}</caption>
    <thead className="border-y border-border bg-muted/25"><tr>{["category", "decisionMaximum", "current", "verified", "explore"].map(key => <th key={key} scope="col" className="px-4 py-3 font-semibold">{copy(key as LeedStrategyCopyKey)}</th>)}</tr></thead>
    <tbody>{summary.categories.map(category => <tr key={category.category} className="border-b border-border align-top">
      <th scope="row" className="max-w-xs px-4 py-4 font-normal"><button type="button" disabled={!onSelectCategory} onClick={() => onSelectCategory?.(category.category)} className="text-left font-semibold text-foreground disabled:cursor-default hover:enabled:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">{category.category === "__uncategorized" ? copy("uncategorized") : leedSourceLabel(category.category, language)}</button><p className="mt-1 text-muted-foreground">{copy("sourceOriginal")}: {category.category}</p>
        {category.progressPercent !== null ? <><div className="mt-3 h-1.5 overflow-hidden rounded-full bg-muted" aria-hidden="true"><div className="h-full bg-primary" style={{ width: `${Math.min(100, category.progressPercent)}%` }} /></div><p className="mt-1 text-muted-foreground">{format(category.progressPercent)}% {copy("strategyMaximum")}</p></> : <p className="mt-2 text-muted-foreground">{copy("noCategoryProgress")}</p>}
        {category.categoryReviewCount > 0 && <p className="mt-2 text-amber-800 dark:text-amber-200">{copy("categoryCorrection")}</p>}
        {category.alternativeCount > 0 && <p className="mt-2 text-amber-800 dark:text-amber-200">{copy("alternatives")}</p>}
      </th>
      <td className="px-4 py-4"><strong className="text-base tabular-nums">{category.decisionMaximumPoints === null ? copy("unknown") : format(category.decisionMaximumPoints)}</strong><p className="mt-1 text-muted-foreground">{copy(category.officialMaximumPoints !== null ? "officialMaximum" : "sourceMaximum")}</p>
        {category.officialMaximumPoints !== null && <p className="mt-1 text-muted-foreground">{copy("sourceMaximum")}: {category.maximumPoints === null ? `${format(category.knownMaximumPoints)} · ${copy("maximumPartial")}` : format(category.maximumPoints)}</p>}
        {category.unknownMaximumCount > 0 && <p className="mt-1 text-amber-800 dark:text-amber-200">{category.unknownMaximumCount} · {copy("unknownMaximum")}</p>}
        {category.officialMaximumPoints !== null && category.maximumPoints !== category.officialMaximumPoints && <p className="mt-2 text-amber-800 dark:text-amber-200">{copy("sourceDifference")}</p>}
      </td>
      <td className="px-4 py-4"><strong className="text-base tabular-nums">{format(category.currentPoints)}</strong><p className="mt-1 text-muted-foreground">{category.selectedCount} {copy("selected")}</p>{category.unknownSelectedCount > 0 && <p className="mt-1 text-amber-800 dark:text-amber-200">{category.unknownSelectedCount} · {copy("unknownSelected")}</p>}</td>
      <td className="px-4 py-4"><strong className="text-base tabular-nums text-emerald-800 dark:text-emerald-200">{format(category.verifiedSelectedPoints)}</strong><p className="mt-1 text-muted-foreground">{copy("humanVerified")}</p>{category.unknownVerifiedSelectedCount > 0 && <p className="mt-1 text-amber-800 dark:text-amber-200">{category.unknownVerifiedSelectedCount} · {copy("unknownSelected")}</p>}</td>
      <td className="px-4 py-4"><strong className="text-base tabular-nums">{format(category.explorePoints)}</strong><p className="mt-1 text-muted-foreground">{copy("extras")}: {format(category.theoreticalExtrasPoints)}</p><p className="mt-1 text-muted-foreground">{copy("headroom")}: {format(category.selectedHeadroomPoints)}</p>{category.unknownExploreCount > 0 && <p className="mt-1 text-amber-800 dark:text-amber-200">{category.unknownExploreCount} · {copy("unknownHeadroom")}</p>}</td>
    </tr>)}</tbody>
  </table></div>;
}

function Metric({
  title,
  value,
  note,
  children,
  tone = "default",
}: {
  title: string;
  value: string;
  note: string;
  children?: React.ReactNode;
  tone?: "default" | "verified" | "opportunity";
}) {
  const color =
    tone === "verified"
      ? "border-emerald-500/25 bg-emerald-500/5"
      : tone === "opportunity"
        ? "border-amber-500/25 bg-amber-500/5"
        : "border-border bg-card";
  return (
    <article className={`flex flex-col rounded-2xl border p-4 sm:p-5 ${color}`}>
      <h3 className="text-[13px] font-semibold uppercase tracking-[.1em] text-muted-foreground">
        {title}
      </h3>
      <p className="mt-3 text-3xl font-semibold tabular-nums text-foreground">
        {value}
      </p>
      <p className="mt-2 text-[13px] leading-5 text-muted-foreground">{note}</p>
      <div className="mt-auto pt-3 text-[13px] leading-5 text-muted-foreground">
        {children}
      </div>
    </article>
  );
}

function CreditDetail({
  row,
  copy,
  format,
}: {
  row: LeedStrategyCreditRow;
  copy: LocalCopy;
  format: (n: number) => string;
}) {
  const { language } = useLanguage();
  const credit = row.credit;
  const evidenceLink = leedEvidenceLink(credit.sourceEvidenceUrl);
  const sourceFields = [
    ["strategy", credit.strategy],
    ["requirement", credit.requirements],
    ["aim", credit.aim],
    ["deliverables", credit.deliverables],
    ["responsible", credit.responsibleParty],
    ["comments", credit.projectComments],
  ] as const;
  return (
    <details className="group/credit rounded-xl border border-border bg-background text-foreground">
      <summary className="flex cursor-pointer list-none flex-wrap items-start gap-3 rounded-xl p-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring [&::-webkit-details-marker]:hidden">
        <ChevronDown
          className="mt-1 h-4 w-4 shrink-0 text-muted-foreground transition-transform group-open/credit:rotate-180"
          aria-hidden="true"
        />
        <div className="min-w-0 flex-1 basis-48">
          <p className="text-sm font-semibold leading-5">
            {leedSourceLabel(credit.title, language) || copy("details")}
          </p>
          <p className="mt-1 text-[13px] text-muted-foreground">{copy("sourceOriginal")}: {credit.title}</p>
          {credit.itemCode && (
            <p className="mt-1 break-words text-[13px] text-muted-foreground">
              {credit.itemCode}
            </p>
          )}
          <div className="mt-2 flex flex-wrap gap-1.5">
            <Badge
              variant="outline"
              className={
                row.pointBearing && row.selected
                  ? "border-primary/25 bg-primary/5 text-[13px] text-primary"
                  : "text-[13px] text-muted-foreground"
              }
            >
              {row.pointBearing
                ? copy(row.selected ? "included" : "excluded")
                : copy(
                    credit.creditType === "prerequisite"
                      ? "prerequisite"
                      : "projectInfo"
                  )}
            </Badge>
            {row.humanDocumentaryVerified && (
              <Badge
                variant="outline"
                className="gap-1 border-emerald-500/25 bg-emerald-500/5 text-[13px] text-emerald-800 dark:text-emerald-200"
              >
                <FileCheck2 className="h-3 w-3" aria-hidden="true" />
                {copy("humanVerified")}
              </Badge>
            )}
          </div>
        </div>
        <div className="shrink-0 text-right">
          <p className="text-base font-semibold tabular-nums">
            {!row.pointBearing ? "—" : row.selected && row.scenarioPoints === null ? copy("unknown") : format(row.countedPoints)} {row.pointBearing ? copy("pts") : ""}
          </p>
          <p className="mt-1 text-[13px] text-muted-foreground">
            {copy(row.pointBearing ? "counted" : "prereqMandatory")}
          </p>
        </div>
      </summary>
      <div className="space-y-4 border-t border-border p-4 sm:p-5">
        <div className="grid gap-2 sm:grid-cols-3">
          {(["base", "gold", "platinum"] as const).map(scenario => (
            <div
              key={scenario}
              className="rounded-lg border border-border bg-muted/20 p-3"
            >
              <p className="text-[13px] font-semibold uppercase text-muted-foreground">
                {copy(scenario)} · {copy("importedPoints")}
              </p>
              <p className="mt-1 break-words text-sm font-medium">
                {String(credit[`${scenario}ScenarioPoints`] ?? "").trim() ||
                  copy("unavailable")}
              </p>
            </div>
          ))}
        </div>
        <div className="flex flex-wrap gap-x-5 gap-y-2 text-[13px] text-muted-foreground">
          <span>
            {copy("maximum")}:{" "}
            <strong className="font-medium text-foreground">
              {row.maximumPoints === null
                ? copy("unavailable")
                : format(row.maximumPoints)}
            </strong>
          </span>
          {row.pointBearing &&
            (row.selected ? (
              <span>
                {copy("headroom")}:{" "}
                <strong className="text-foreground">
                  {format(row.selectedHeadroomPoints)}
                </strong>
              </span>
            ) : (
              <span>
                {copy("extras")}:{" "}
                <strong className="text-foreground">
                  {format(row.theoreticalExtrasPoints)}
                </strong>
              </span>
            ))}
        </div>
        {row.pointBearing && row.scenarioPoints === null && (
          <p className="rounded-lg bg-amber-500/10 p-3 text-[13px] leading-5 text-amber-900 dark:text-amber-100">
            {copy("noPoints")}
          </p>
        )}
        {row.pointBearing && row.scenarioPoints === 0 && (
          <p className="rounded-lg bg-muted p-3 text-[13px] leading-5 text-muted-foreground">
            {copy("zeroNote")}
          </p>
        )}
        {row.overMaximum && (
          <p className="rounded-lg bg-amber-500/10 p-3 text-[13px] leading-5 text-amber-900 dark:text-amber-100">
            {copy("capNote")}
          </p>
        )}
        {!String(credit.strategy || credit.requirements || "").trim() && (
          <p className="text-[13px] leading-5 text-muted-foreground">
            {copy("noImportedDetail")}
          </p>
        )}
        {sourceFields
          .filter(([, value]) => String(value || "").trim())
          .map(([key, value]) => (
            <section key={key}>
              <h4 className="text-[13px] font-semibold text-foreground">
                {copy(key)}
              </h4>
              <p className="mt-1.5 whitespace-pre-wrap break-words text-sm leading-6 text-muted-foreground">
                {value}
              </p>
            </section>
          ))}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-3">
          <p
            className={`text-[13px] ${row.humanDocumentaryVerified ? "text-emerald-800 dark:text-emerald-200" : "text-muted-foreground"}`}
          >
            {copy(
              row.humanDocumentaryVerified
                ? "humanVerified"
                : "pendingVerification"
            )}
          </p>
          {evidenceLink ? (
            <a
              className="inline-flex items-center gap-1.5 rounded text-[13px] font-medium text-primary underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              href={evidenceLink}
              target="_blank"
              rel="noopener noreferrer"
            >
              {copy("evidence")}
              <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
            </a>
          ) : (
            <span className="text-[13px] text-muted-foreground">
              {copy("noEvidence")}
            </span>
          )}
        </div>
      </div>
    </details>
  );
}

/** Read-only strategy view. Credit toggles and source mutations remain in the parent scorecard. */
export function LeedStrategyPanel({
  certification,
  credits,
  materials,
  onOpenScorecard,
  onOpenMaterials,
  view = "strategy",
  ...decisionProps
}: LeedStrategyPanelProps) {
  const { language } = useLanguage();
  const copy: LocalCopy = key => leedStrategyCopy[key][language];
  const format = (n: number) =>
    new Intl.NumberFormat(language === "pt" ? "pt-PT" : "en-GB", {
      maximumFractionDigits: 2,
    }).format(n);
  const summary = useMemo(
    () => buildLeedStrategySummary(certification, credits, materials),
    [certification, credits, materials]
  );
  if (view === "scorecard") return <LeedDecisionScorecard certification={certification} credits={credits} summary={summary} {...decisionProps} />;
  if (view === "credit-row") return <LeedDecisionCreditRow credit={decisionProps.rowCredit} targetLevel={certification?.targetLevel} updateCredit={decisionProps.updateCredit} onOpenDetail={decisionProps.onOpenDetail || onOpenScorecard} rowActions={decisionProps.rowActions} />;
  if (view === "credit-review") return <LeedDecisionCreditReview credit={decisionProps.rowCredit} targetLevel={certification?.targetLevel} onClose={decisionProps.onOpenDetail || onOpenScorecard} />;
  if (!summary.hasStrategy)
    return (
      <section className="rounded-2xl border border-dashed border-border bg-card p-6 text-card-foreground sm:p-8">
        <FileText className="h-8 w-8 text-primary" aria-hidden="true" />
        <h2 className="mt-4 text-lg font-semibold">{copy("emptyTitle")}</h2>
        <p className="mt-2 max-w-2xl text-sm leading-6 text-muted-foreground">
          {copy("emptyBody")}
        </p>
        <Button variant="outline" className="mt-5" onClick={onOpenScorecard}>
          {copy("openScorecard")}
          <ArrowUpRight className="ml-2 h-4 w-4" aria-hidden="true" />
        </Button>
      </section>
    );
  const initial = summary.initial;
  const hasInitial = Object.values(initial).some(
    value => value.origin !== "none"
  );
  const targetLabel = summary.targetLevel
    ? copy(summary.targetLevel)
    : copy("unknownLevel");
  return (
    <section className="space-y-4" aria-label={copy("title")}>
      <header className="overflow-hidden rounded-[1.5rem] border border-border bg-card text-card-foreground shadow-sm">
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-border p-5 sm:p-6">
          <div className="max-w-3xl">
            <p className="text-[13px] font-semibold uppercase tracking-[.15em] text-primary">
              {copy("eyebrow")}
            </p>
            <h2 className="mt-1 text-xl font-semibold">{copy("title")}</h2>
            <p className="mt-2 text-sm leading-6 text-muted-foreground">
              {copy("intro")}
            </p>
          </div>
          <Button variant="outline" size="sm" onClick={onOpenScorecard}>
            {copy("openScorecard")}
            <ArrowUpRight className="ml-2 h-4 w-4" aria-hidden="true" />
          </Button>
        </div>
        <div className="grid gap-5 p-5 sm:p-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)]">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <FileText className="h-4 w-4 text-primary" aria-hidden="true" />
              <h3 className="text-sm font-semibold">{copy("initial")}</h3>
            </div>
            <p className="mt-2 break-words text-[13px] leading-5 text-muted-foreground">
              {hasInitial
                ? certification?.sourceFilename || copy("sourceTotal")
                : copy("noSource")}
            </p>
            <p className="mt-3 text-[13px] leading-5 text-muted-foreground">
              {copy("sourceNote")}
            </p>
          </div>
          <div className="grid grid-cols-1 gap-3 min-[450px]:grid-cols-3">
            {(["base", "gold", "platinum"] as const).map(scenario => {
              const value = initial[scenario];
              return (
                <article
                  key={scenario}
                  className="rounded-xl border border-border bg-muted/20 p-3.5"
                >
                  <h4 className="text-[13px] font-semibold text-muted-foreground">
                    {copy(scenario)}
                  </h4>
                  <p className="mt-2 text-2xl font-semibold tabular-nums">
                    {value.points === null ? "—" : format(value.points)}
                    <span className="ml-1 text-[13px] font-normal text-muted-foreground">
                      {copy("pts")}
                    </span>
                  </p>
                  <p className="mt-1 text-[13px] leading-4 text-muted-foreground">
                    {value.origin === "none"
                      ? copy("unavailable")
                      : value.origin === "summary"
                        ? copy("sourceTotal")
                        : copy("sourceRows")}
                  </p>
                  {value.unknownCount > 0 && (
                    <p className="mt-2 text-[13px] leading-4 text-amber-900 dark:text-amber-100">
                      {copy("partial")} · {value.unknownCount}{" "}
                      {copy("unknownCells")}
                    </p>
                  )}
                  {value.summaryMismatch && (
                    <p className="mt-2 text-[13px] leading-4 text-amber-900 dark:text-amber-100">
                      {copy("mismatch")}
                    </p>
                  )}
                </article>
              );
            })}
          </div>
        </div>
      </header>

      <div
        className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4"
        aria-live="polite"
      >
        <Metric
          title={copy("decisionMaximum")}
          value={summary.decisionMaximumPoints === null ? copy("unknown") : `${format(summary.decisionMaximumPoints)} ${copy("pts")}`}
          note={copy(summary.officialReference ? "maximumNote" : "sourceMaximumNote")}
        >
          <p>{copy("sourceMaximum")}: {summary.maximumPoints === null ? `${format(summary.knownMaximumPoints)} · ${copy("maximumPartial")}` : format(summary.maximumPoints)}</p>
          {summary.unknownMaximumCount > 0 && <p>{summary.unknownMaximumCount} {copy("unknownMaximum")}</p>}
          {summary.officialReference && <a className="text-primary underline" href={summary.officialReference.sourceUrl} target="_blank" rel="noopener noreferrer">USGBC · {copy("officialMaximum")} v{summary.officialReference.version}</a>}
        </Metric>
        <Metric
          title={copy("current")}
          value={`${format(summary.currentPoints)} ${copy("pts")}`}
          note={copy("currentNote")}
        >
          <p>
            {summary.selectedCount} {copy("selected")} · {copy("target")}:{" "}
            {targetLabel}
          </p>
          <p>
            {copy("chosenColumn")}: {copy(summary.scenario)}
          </p>
          {summary.unknownSelectedCount > 0 && (
            <p className="mt-1 text-amber-900 dark:text-amber-100">
              {summary.unknownSelectedCount} {copy("unknownSelected")}
            </p>
          )}
          {summary.overMaximumCount > 0 && (
            <p className="mt-1 text-amber-900 dark:text-amber-100">
              {summary.overMaximumCount} {copy("capped")}
            </p>
          )}
        </Metric>
        <Metric
          title={copy("verified")}
          value={`${format(summary.verifiedSelectedPoints)} ${copy("pts")}`}
          note={copy("verifiedNote")}
          tone="verified"
        >
          <p>
            {summary.verifiedSelectedCount}/{summary.selectedCount}{" "}
            {copy("selected")}
          </p>
          <p>
            {format(summary.unverifiedSelectedPoints)} {copy("unverified")}
          </p>
        </Metric>
        <Metric
          title={copy("explore")}
          value={`${format(summary.explorePoints)} ${copy("pts")}`}
          note={copy("exploreNote")}
          tone="opportunity"
        >
          <p>{copy("extras")}: {format(summary.theoreticalExtrasPoints)} {copy("pts")}</p>
          <p>{copy("headroom")}: {format(summary.selectedHeadroomPoints)} {copy("pts")}</p>
          {summary.unknownExploreCount > 0 && <p>{summary.unknownExploreCount} · {copy("unknownHeadroom")}</p>}
        </Metric>
      </div>

      <div className="flex flex-wrap items-center gap-x-5 gap-y-2 rounded-xl border border-primary/20 bg-primary/5 px-4 py-3 text-[13px] leading-5 text-foreground">
        <span className="inline-flex items-center gap-2 font-semibold">
          <Target className="h-4 w-4 text-primary" aria-hidden="true" />
          {copy("target")}: {targetLabel}
          {summary.minimumPoints !== null
            ? ` · ${summary.minimumPoints} ${copy("pts")}`
            : ""}
        </span>
        <span className="text-muted-foreground">
          {summary.gapToTarget === null
            ? copy("unknownLevel")
            : summary.gapToTarget > 0
              ? `${format(summary.gapToTarget)} ${copy("gap")}`
              : copy("thresholdMet")}
        </span>
        {summary.targetLevel !== "platinum" &&
          summary.targetLevel !== "gold" && (
            <p className="w-full text-muted-foreground">
              {copy("baseCaution")}
            </p>
          )}
      </div>
      <aside className="flex gap-3 rounded-xl border border-amber-500/20 bg-amber-500/5 p-4 text-[13px] leading-5 text-amber-950 dark:text-amber-100">
        <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
        <p>{copy("caution")}</p>
      </aside>

      <div className="grid gap-3 md:grid-cols-2">
        <article className="rounded-2xl border border-border bg-card p-5 text-card-foreground">
          <div className="flex items-start gap-3">
            <ShieldCheck
              className="h-5 w-5 shrink-0 text-primary"
              aria-hidden="true"
            />
            <div>
              <h3 className="text-sm font-semibold">{copy("prerequisites")}</h3>
              <p className="mt-2 text-2xl font-semibold tabular-nums">
                {summary.verifiedPrerequisiteCount}/{summary.prerequisiteCount}
              </p>
              <p className="mt-1 text-[13px] text-muted-foreground">
                {copy("verifiedPrerequisites")}
              </p>
              <p className="mt-2 text-[13px] leading-5 text-muted-foreground">
                {copy("prerequisiteNote")}
              </p>
            </div>
          </div>
        </article>
        <article className="rounded-2xl border border-border bg-card p-5 text-card-foreground">
          <div className="flex items-start gap-3">
            <Boxes
              className="h-5 w-5 shrink-0 text-primary"
              aria-hidden="true"
            />
            <div className="flex-1">
              <h3 className="text-sm font-semibold">{copy("materials")}</h3>
              <p className="mt-2 text-2xl font-semibold tabular-nums">
                {summary.humanConformMaterialCount}/{summary.materialCount}
              </p>
              <p className="mt-1 text-[13px] text-muted-foreground">
                {copy("conformMaterials")} · {summary.installedMaterialCount}{" "}
                {copy("installed")}
              </p>
              <p className="mt-2 text-[13px] leading-5 text-muted-foreground">
                {copy("materialsNote")}
              </p>
              <Button
                variant="ghost"
                size="sm"
                className="mt-3 h-auto p-0 text-primary hover:bg-transparent"
                onClick={onOpenMaterials}
              >
                {copy("openMaterials")}
                <ArrowUpRight className="ml-1 h-3.5 w-3.5" aria-hidden="true" />
              </Button>
            </div>
          </div>
        </article>
      </div>

      <section className="overflow-hidden rounded-[1.5rem] border border-border bg-card text-card-foreground">
        <header className="border-b border-border p-5">
          <div className="flex items-center gap-2">
            <Lightbulb className="h-4 w-4 text-primary" aria-hidden="true" />
            <h3 className="text-base font-semibold">{copy("contribution")}</h3>
          </div>
          <p className="mt-2 text-[13px] leading-5 text-muted-foreground">
            {copy("contributionNote")}
          </p>
        </header>
        <LeedDecisionTable summary={summary} />
        <div className="divide-y divide-border">
          {summary.categories.map(category => (
            <details key={category.category} className="group/category">
              <summary className="grid cursor-pointer list-none gap-3 px-5 py-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring sm:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)_auto] [&::-webkit-details-marker]:hidden">
                <div className="flex items-center gap-3">
                  <ChevronDown
                    className="h-4 w-4 shrink-0 text-muted-foreground transition-transform group-open/category:rotate-180"
                    aria-hidden="true"
                  />
                  <div className="min-w-0">
                    <h4 className="text-sm font-semibold">
                      {category.category === "__uncategorized"
                        ? copy("uncategorized")
                        : leedSourceLabel(category.category, language)}
                    </h4>
                    <p className="mt-1 text-[13px] text-muted-foreground">
                      {category.rows.length} {copy("count")} ·{" "}
                      {category.selectedCount} {copy("selected")}
                      {category.prerequisiteCount > 0
                        ? ` · ${category.prerequisiteCount} ${copy("prerequisites")}`
                        : ""}
                    </p>
                  </div>
                </div>
                <div className="self-center">
                  <div
                    className="h-1.5 overflow-hidden rounded-full bg-muted"
                    aria-hidden="true"
                  >
                    <div
                      className="h-full rounded-full bg-primary"
                      style={{
                        width: `${Math.min(100, category.progressPercent ?? 0)}%`,
                      }}
                    />
                  </div>
                  <p className="mt-1.5 text-[13px] text-muted-foreground">
                    {category.progressPercent === null ? copy("noCategoryProgress") : `${format(category.progressPercent)}% ${copy("strategyMaximum")}`}
                  </p>
                </div>
                <div className="text-left sm:text-right">
                  <p className="text-lg font-semibold tabular-nums">
                    {format(category.currentPoints)} / {category.decisionMaximumPoints === null ? "—" : format(category.decisionMaximumPoints)} {copy("pts")}
                  </p>
                  <p className="text-[13px] text-muted-foreground">
                    {format(category.verifiedSelectedPoints)} {copy("pts")} ·{" "}
                    {copy("verified")}
                  </p>
                </div>
              </summary>
              <div className="space-y-3 bg-muted/15 px-4 pb-5 pt-1 sm:px-5">
                <div className="flex flex-wrap gap-x-5 gap-y-1 px-1 text-[13px] leading-5 text-muted-foreground">
                  <span>
                    {copy("extras")}: {format(category.theoreticalExtrasPoints)}{" "}
                    {copy("pts")}
                  </span>
                  <span>
                    {copy("headroom")}:{" "}
                    {format(category.selectedHeadroomPoints)} {copy("pts")}
                  </span>
                  {category.unknownSelectedCount > 0 && (
                    <span className="text-amber-900 dark:text-amber-100">
                      {category.unknownSelectedCount} {copy("unknownSelected")}
                    </span>
                  )}
                </div>
                {category.rows.map((row, index) => (
                  <CreditDetail
                    key={`${row.credit.id ?? row.credit.sourceRow ?? index}`}
                    row={row}
                    copy={copy}
                    format={format}
                  />
                ))}
              </div>
            </details>
          ))}
        </div>
      </section>
      {summary.projectInformationRows.length > 0 && <details className="rounded-xl border border-border bg-card p-5 text-card-foreground"><summary className="cursor-pointer text-sm font-semibold">{copy("projectInfo")} · {summary.projectInformationRows.length}</summary><div className="mt-4 space-y-3">{summary.projectInformationRows.map((row, index) => <CreditDetail key={String(row.credit.id ?? index)} row={row} copy={copy} format={format} />)}</div></details>}
    </section>
  );
}

export default LeedStrategyPanel;

/** Compact decision surface shared with the page; source columns remain read-only. */
export function LeedDecisionScorecard({ certification, credits, summary: providedSummary, renderCreditRow, renderReview }: {
  certification: any;
  credits: any[];
  summary?: LeedStrategySummary;
  renderCreditRow?: LeedStrategyPanelProps["renderCreditRow"];
  renderReview?: LeedStrategyPanelProps["renderReview"];
}) {
  const { language } = useLanguage();
  const copy: LocalCopy = key => leedStrategyCopy[key][language];
  const summary = useMemo(() => providedSummary || buildLeedStrategySummary(certification, credits), [providedSummary, certification, credits]);
  const [category, setCategory] = useState("all");
  const [filter, setFilter] = useState("all");
  const [query, setQuery] = useState("");
  const [detailId, setDetailId] = useState<number | string | null>(null);
  const detailCredit = credits.find(credit => credit.id === detailId) || null;
  const format = (n: number) => new Intl.NumberFormat(language === "pt" ? "pt-PT" : "en-GB", { maximumFractionDigits: 2 }).format(n);
  const matches = (credit: any, selectedFilter: string) => {
    const row = strategyCreditRow(credit, certification?.targetLevel);
    if (selectedFilter === "prerequisite") return credit.creditType === "prerequisite";
    if (selectedFilter === "target") return row.pointBearing && row.selected;
    if (selectedFilter === "outside") return row.pointBearing && !row.selected;
    if (selectedFilter === "critical") return /CRITICAL/i.test(credit.deliveryStatus || "");
    if (selectedFilter === "needs_evidence") return !leedEvidenceLink(credit.sourceEvidenceUrl);
    return true;
  };
  const activeCategory = category === "all" || category === "project_information" || summary.categories.some(item => item.category === category) ? category : "all";
  const scopedCredits = credits.filter(credit => activeCategory === "all" || (activeCategory === "project_information" ? credit.creditType === "project_information" : strategyCategoryForCredit(credit, certification?.leedSystem) === activeCategory));
  const filtered = scopedCredits.filter(credit => matches(credit, filter) && (!query.trim() || [credit.itemCode, credit.title, leedSourceLabel(credit.title, language), credit.responsibleParty].some(value => String(value || "").toLowerCase().includes(query.trim().toLowerCase()))));
  const filters = [["all", "allItems"], ["prerequisite", "prerequisites"], ["target", "selectedFilter"], ["outside", "outsideFilter"], ["critical", "critical"], ["needs_evidence", "evidenceFilter"]] as const;
  const selectCategory = (value: string) => { setCategory(value); setFilter("all"); };
  return <div className="space-y-4 text-[13px] text-foreground">
    <section className="overflow-hidden rounded-2xl border border-border bg-card text-card-foreground">
      <header className="border-b border-border p-5"><h2 className="text-xl font-semibold">LEED · {copy("contribution")}</h2><p className="mt-2 break-words text-sm text-muted-foreground">{certification?.leedSystem} · {copy("target")}: {summary.targetLevel ? copy(summary.targetLevel) : copy("unknownLevel")} · {copy("chosenColumn")}: {copy(summary.scenario)}</p>{certification?.sourceFilename && <p className="mt-1 break-words text-[13px] text-muted-foreground">{copy("sourceOriginal")}: {certification.sourceFilename}</p>}
        {Object.values(summary.initial).some(value => value.origin !== "none") && <p className="mt-3 text-[13px] leading-5 text-muted-foreground">{copy("initial")}: {(["base", "gold", "platinum"] as const).map(scenario => `${copy(scenario)} ${summary.initial[scenario].points === null ? "—" : format(summary.initial[scenario].points!)}${summary.initial[scenario].unknownCount > 0 ? ` (${copy("partial")}; ${summary.initial[scenario].unknownCount} ${copy("unknownCells")})` : ""}`).join(" · ")}</p>}
      </header>
      <div className="grid gap-3 p-4 sm:grid-cols-2 xl:grid-cols-4">
        <Metric title={copy("decisionMaximum")} value={summary.decisionMaximumPoints === null ? copy("unknown") : format(summary.decisionMaximumPoints)} note={copy(summary.officialReference ? "maximumNote" : "sourceMaximumNote")}><p>{copy("sourceMaximum")}: {summary.maximumPoints === null ? `${format(summary.knownMaximumPoints)} · ${copy("maximumPartial")}` : format(summary.maximumPoints)}</p>{summary.officialReference && <a className="text-primary underline" href={summary.officialReference.sourceUrl} target="_blank" rel="noopener noreferrer">USGBC · {copy("officialMaximum")} v{summary.officialReference.version}</a>}</Metric>
        <Metric title={copy("current")} value={format(summary.currentPoints)} note={copy("currentNote")}><p>{summary.selectedCount} {copy("selected")}</p>{summary.unknownSelectedCount > 0 && <p>{summary.unknownSelectedCount} {copy("unknownSelected")}</p>}</Metric>
        <Metric title={copy("verified")} value={format(summary.verifiedSelectedPoints)} note={copy("verifiedNote")} tone="verified"><p>{format(summary.unverifiedSelectedPoints)} {copy("unverified")}</p>{summary.unknownVerifiedSelectedCount > 0 && <p>{summary.unknownVerifiedSelectedCount} · {copy("unknownSelected")}</p>}</Metric>
        <Metric title={copy("explore")} value={format(summary.explorePoints)} note={copy("exploreNote")} tone="opportunity"><p>{copy("extras")}: {format(summary.theoreticalExtrasPoints)}</p><p>{copy("headroom")}: {format(summary.selectedHeadroomPoints)}</p>{summary.unknownExploreCount > 0 && <p>{summary.unknownExploreCount} · {copy("unknownHeadroom")}</p>}</Metric>
      </div>
      <p className="mx-4 mb-4 rounded-xl border border-amber-500/20 bg-amber-500/5 p-3 text-[13px] leading-5 text-amber-950 dark:text-amber-100">{copy("caution")}</p>
      <LeedDecisionTable summary={summary} onSelectCategory={selectCategory} />
    </section>
    <section className="rounded-xl border border-border bg-card p-4 text-card-foreground"><div className="flex flex-wrap items-center justify-between gap-3"><p className="font-semibold">{copy("prerequisites")} · {summary.verifiedPrerequisiteCount}/{summary.prerequisiteCount} {copy("verifiedPrerequisites")}</p><Button type="button" variant="outline" className="text-[13px]" onClick={() => { setCategory("all"); setFilter("prerequisite"); }}>{copy("reviewItem")}</Button></div><p className="mt-2 leading-5 text-muted-foreground">{copy("prerequisiteNote")}</p></section>
    <section className="overflow-hidden rounded-2xl border border-border bg-card text-card-foreground">
      <div className="flex flex-wrap items-end gap-3 border-b border-border p-4">
        <label className="min-w-[200px] flex-1 text-[13px] font-medium">{copy("category")}<select value={activeCategory} onChange={event => selectCategory(event.target.value)} className="mt-1.5 block h-10 w-full rounded-lg border border-border bg-background px-3 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"><option value="all">{copy("allCategories")}</option>{summary.categories.map(item => <option key={item.category} value={item.category}>{leedSourceLabel(item.category, language)} · {format(item.currentPoints)} / {item.decisionMaximumPoints === null ? "—" : format(item.decisionMaximumPoints)}</option>)}{summary.projectInformationRows.length > 0 && <option value="project_information">{copy("projectInfo")}</option>}</select></label>
        <label className="min-w-[220px] flex-1 text-[13px] font-medium">{copy("searchCredits")}<input type="search" value={query} onChange={event => setQuery(event.target.value)} className="mt-1.5 block h-10 w-full rounded-lg border border-border bg-background px-3 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring" /></label>
        <p className="pb-2 text-muted-foreground">{filtered.length} {copy("visibleItems")}</p>
      </div>
      <div className="flex flex-wrap gap-2 border-b border-border p-3">{filters.map(([id, label]) => <Button type="button" key={id} variant={filter === id ? "default" : "ghost"} className="h-9 text-[13px]" aria-pressed={filter === id} onClick={() => setFilter(id)}>{copy(label)} · {scopedCredits.filter(credit => matches(credit, id)).length}</Button>)}</div>
      <p className="border-b border-border bg-muted/20 px-4 py-3 text-[13px] leading-5 text-muted-foreground">{copy("decisionHint")}</p>
      <div className="hidden grid-cols-[minmax(18rem,1fr)_repeat(4,minmax(5rem,.25fr))] gap-3 border-b border-border bg-muted/20 px-5 py-3 text-[13px] font-semibold xl:grid">{["creditColumn", "decisionMaximum", "current", "verified", "explore"].map(key => <span key={key}>{copy(key as LeedStrategyCopyKey)}</span>)}</div>
      <div className="divide-y divide-border">{filtered.length ? filtered.map(credit => <React.Fragment key={credit.id}>{renderCreditRow ? renderCreditRow(credit, () => setDetailId(credit.id)) : <LeedDecisionCreditRow credit={credit} targetLevel={certification?.targetLevel} onOpenDetail={() => setDetailId(credit.id)} />}</React.Fragment>) : <p className="p-8 text-center text-sm text-muted-foreground">{copy("emptyFilter")}</p>}</div>
    </section>
    {renderReview?.(detailCredit, () => setDetailId(null))}
  </div>;
}

export function LeedDecisionCreditRow({ credit, targetLevel, updateCredit, onOpenDetail, rowActions }: { credit: any; targetLevel?: string; updateCredit?: any; onOpenDetail: () => void; rowActions?: React.ReactNode }) {
  const { language } = useLanguage();
  const copy: LocalCopy = key => leedStrategyCopy[key][language];
  const row = strategyCreditRow(credit, targetLevel);
  const format = (n: number) => new Intl.NumberFormat(language === "pt" ? "pt-PT" : "en-GB", { maximumFractionDigits: 2 }).format(n);
  const evidence = leedEvidenceLink(credit.sourceEvidenceUrl);
  const unknownExplore = row.pointBearing && credit.technicalStatus !== "not_applicable" && (row.maximumPoints === null || (row.selected && row.scenarioPoints === null));
  const cells = [
    { key: "decisionMaximum", value: row.pointBearing ? row.maximumPoints === null ? copy("unknown") : format(row.maximumPoints) : "—", note: copy(row.pointBearing ? "sourceMaximum" : "prereqMandatory") },
    { key: "current", value: !row.pointBearing ? "—" : row.selected && row.scenarioPoints === null ? copy("unknown") : format(row.countedPoints), note: row.pointBearing ? copy(row.selected ? "included" : "excluded") : copy("prereqMandatory") },
    { key: "verified", value: !row.pointBearing ? "—" : row.humanDocumentaryVerified && row.selected ? row.scenarioPoints === null ? copy("unknown") : format(row.countedPoints) : "0", note: copy(row.humanDocumentaryVerified ? "humanVerified" : "pendingVerification") },
    { key: "explore", value: !row.pointBearing ? "—" : unknownExplore ? copy("unknown") : format(row.theoreticalExtrasPoints + row.selectedHeadroomPoints), note: row.pointBearing ? copy(row.selected ? "headroom" : "extras") : copy("prereqMandatory") },
  ];
  return <article className="grid gap-4 px-4 py-5 text-[13px] xl:grid-cols-[minmax(18rem,1fr)_repeat(4,minmax(5rem,.25fr))] xl:gap-3 xl:px-5">
    <div className="min-w-0"><div className="flex flex-wrap gap-2"><Badge variant="outline" className="text-[13px]">{copy(credit.creditType === "prerequisite" ? "prereqMandatory" : row.pointBearing ? "creditColumn" : "projectInfo")}</Badge>{/CRITICAL/i.test(credit.deliveryStatus || "") && <Badge variant="outline" className="border-red-500/30 text-[13px] text-red-700 dark:text-red-200">{copy("critical")}</Badge>}</div>
      <button type="button" onClick={onOpenDetail} className="mt-2 block text-left text-sm font-semibold leading-6 hover:text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">{leedSourceLabel(credit.title, language)}</button>
      <p className="mt-1 break-words leading-5 text-muted-foreground">{copy("sourceOriginal")}: {credit.title}</p>{credit.itemCode && <p className="mt-1 break-words text-muted-foreground">{credit.itemCode}</p>}
      <p className="mt-1 text-muted-foreground">{credit.responsibleParty || copy("noResponsible")}</p>
      <div className="mt-3 flex flex-wrap items-center gap-2"><Button type="button" variant="outline" className="h-9 text-[13px]" onClick={onOpenDetail}>{copy(row.pointBearing ? "reviewCredit" : "reviewItem")}</Button>{row.pointBearing && updateCredit && <Button type="button" variant={row.selected ? "outline" : "default"} className="h-9 text-[13px]" disabled={updateCredit.isPending} onClick={() => updateCredit.mutate({ creditId: credit.id, selectedForTarget: !row.selected })}>{copy(row.selected ? "removeStrategy" : "includeStrategy")}</Button>}{rowActions}</div>
      <div className="mt-3">{evidence ? <a className="text-primary underline underline-offset-4" href={evidence} target="_blank" rel="noopener noreferrer">{copy("evidence")}</a> : <span className="text-muted-foreground">{copy("evidenceMissing")}</span>}</div>
      {row.pointBearing && (row.scenarioPoints === 0 || row.scenarioPoints === null || row.overMaximum) && <p className="mt-3 rounded-lg bg-muted/30 p-2 leading-5 text-muted-foreground">{copy(row.overMaximum ? "capNote" : row.scenarioPoints === 0 ? "zeroNote" : "noPoints")}</p>}
    </div>
    <div className="col-span-1 grid grid-cols-2 gap-3 sm:grid-cols-4 xl:contents">{cells.map(cell => <div key={cell.key} className="min-w-0 rounded-lg bg-muted/20 p-3 xl:bg-transparent xl:p-0"><p className="mb-1 font-semibold text-muted-foreground xl:sr-only">{copy(cell.key as LeedStrategyCopyKey)}</p><p className="text-base font-semibold tabular-nums">{cell.value}</p><p className="mt-1 text-[13px] leading-5 text-muted-foreground">{cell.note}</p></div>)}</div>
  </article>;
}

export function LeedDecisionCreditReview({ credit, targetLevel, onClose }: { credit: any | null; targetLevel?: string; onClose: () => void }) {
  const { language } = useLanguage();
  const copy: LocalCopy = key => leedStrategyCopy[key][language];
  const row = credit ? strategyCreditRow(credit, targetLevel) : null;
  const evidence = leedEvidenceLink(credit?.sourceEvidenceUrl);
  const fields = [["aim", credit?.aim], ["requirement", credit?.requirements], ["strategy", credit?.strategy], ["deliverables", credit?.deliverables], ["responsible", credit?.responsibleParty]] as const;
  return <Dialog open={!!credit} onOpenChange={open => !open && onClose()}><DialogContent className="max-h-[88vh] max-w-3xl overflow-y-auto text-[13px] [&_[data-slot=dialog-close]]:text-[13px] [&_[data-slot=badge]]:text-[13px] [&_label]:!text-[13px] [&_p]:!text-[13px]">
    <DialogHeader><DialogTitle>{leedSourceLabel(credit?.title, language)}</DialogTitle><DialogDescription>{copy("sourceOriginal")}: {credit?.title}</DialogDescription></DialogHeader>
    {credit && row && <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3"><div className="rounded-lg border border-border p-3"><p className="text-muted-foreground">{copy("decisionMaximum")} · {copy("sourceMaximum")}</p><p className="mt-1 text-lg font-semibold">{row.pointBearing ? row.maximumPoints === null ? copy("unknown") : String(row.maximumPoints) : "—"}</p></div><div className="rounded-lg border border-border p-3"><p className="text-muted-foreground">{copy("current")}</p><p className="mt-1 text-lg font-semibold">{row.pointBearing ? row.selected && row.scenarioPoints === null ? copy("unknown") : String(row.countedPoints) : copy("prereqMandatory")}</p></div></div>
      <p className="rounded-lg bg-muted/30 p-3 leading-5 text-muted-foreground">{copy(row.pointBearing ? "decisionHint" : "prerequisiteNote")}</p>
      <div className="grid gap-2 sm:grid-cols-3">{(["base", "gold", "platinum"] as const).map(scenario => <div key={scenario} className="rounded-lg border border-border p-3"><p className="text-muted-foreground">{copy(scenario)} · {copy("importedPoints")}</p><p className="mt-1 break-words font-semibold">{String(credit[`${scenario}ScenarioPoints`] ?? "").trim() || copy("unknown")}</p></div>)}</div>
      {fields.filter(([, value]) => String(value || "").trim()).map(([key, value]) => <section key={key} className="rounded-xl border border-border p-4"><h3 className="text-sm font-semibold">{copy(key)} · {copy("sourceOriginal")}</h3><p className="mt-2 whitespace-pre-wrap break-words leading-6 text-muted-foreground">{value}</p></section>)}
      {row.pointBearing && row.scenarioPoints === null && <p className="text-amber-800 dark:text-amber-200">{copy("noPoints")}</p>}
      {evidence ? <a className="inline-flex text-primary underline underline-offset-4" href={evidence} target="_blank" rel="noopener noreferrer">{copy("evidence")}</a> : <p className="text-amber-800 dark:text-amber-200">{copy("evidenceMissing")}</p>}
      <LeedCreditReview credit={credit} />
    </div>}
  </DialogContent></Dialog>;
}
