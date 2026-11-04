import React, { useMemo } from "react";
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
import {
  buildLeedStrategySummary,
  leedEvidenceLink,
  type LeedStrategyCreditRow,
} from "@shared/leed-strategy";
import {
  leedStrategyCopy,
  type LeedStrategyCopyKey,
} from "./leed-strategy-copy";

export type LeedStrategyPanelProps = {
  certification: any;
  credits: any[];
  materials: any[];
  onOpenScorecard: () => void;
  onOpenMaterials: () => void;
};
type LocalCopy = (key: LeedStrategyCopyKey) => string;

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
      <h3 className="text-xs font-semibold uppercase tracking-[.1em] text-muted-foreground">
        {title}
      </h3>
      <p className="mt-3 text-3xl font-semibold tabular-nums text-foreground">
        {value}
      </p>
      <p className="mt-2 text-xs leading-5 text-muted-foreground">{note}</p>
      <div className="mt-auto pt-3 text-xs leading-5 text-muted-foreground">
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
            {credit.title || copy("details")}
          </p>
          {credit.itemCode && (
            <p className="mt-1 break-words text-[11px] text-muted-foreground">
              {credit.itemCode}
            </p>
          )}
          <div className="mt-2 flex flex-wrap gap-1.5">
            <Badge
              variant="outline"
              className={
                row.pointBearing && row.selected
                  ? "border-primary/25 bg-primary/5 text-primary"
                  : "text-muted-foreground"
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
                className="gap-1 border-emerald-500/25 bg-emerald-500/5 text-emerald-800 dark:text-emerald-200"
              >
                <FileCheck2 className="h-3 w-3" aria-hidden="true" />
                {copy("humanVerified")}
              </Badge>
            )}
          </div>
        </div>
        <div className="shrink-0 text-right">
          <p className="text-base font-semibold tabular-nums">
            {format(row.countedPoints)} {copy("pts")}
          </p>
          <p className="mt-1 text-[10px] text-muted-foreground">
            {copy("counted")}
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
              <p className="text-[10px] font-semibold uppercase text-muted-foreground">
                {copy(scenario)} · {copy("importedPoints")}
              </p>
              <p className="mt-1 break-words text-sm font-medium">
                {String(credit[`${scenario}ScenarioPoints`] ?? "").trim() ||
                  copy("unavailable")}
              </p>
            </div>
          ))}
        </div>
        <div className="flex flex-wrap gap-x-5 gap-y-2 text-xs text-muted-foreground">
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
          <p className="rounded-lg bg-amber-500/10 p-3 text-xs leading-5 text-amber-900 dark:text-amber-100">
            {copy("noPoints")}
          </p>
        )}
        {row.pointBearing && row.scenarioPoints === 0 && (
          <p className="rounded-lg bg-muted p-3 text-xs leading-5 text-muted-foreground">
            {copy("zeroNote")}
          </p>
        )}
        {row.overMaximum && (
          <p className="rounded-lg bg-amber-500/10 p-3 text-xs leading-5 text-amber-900 dark:text-amber-100">
            {copy("capNote")}
          </p>
        )}
        {!String(credit.strategy || credit.requirements || "").trim() && (
          <p className="text-xs leading-5 text-muted-foreground">
            {copy("noImportedDetail")}
          </p>
        )}
        {sourceFields
          .filter(([, value]) => String(value || "").trim())
          .map(([key, value]) => (
            <section key={key}>
              <h4 className="text-xs font-semibold text-foreground">
                {copy(key)}
              </h4>
              <p className="mt-1.5 whitespace-pre-wrap break-words text-sm leading-6 text-muted-foreground">
                {value}
              </p>
            </section>
          ))}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-3">
          <p
            className={`text-xs ${row.humanDocumentaryVerified ? "text-emerald-800 dark:text-emerald-200" : "text-muted-foreground"}`}
          >
            {copy(
              row.humanDocumentaryVerified
                ? "humanVerified"
                : "pendingVerification"
            )}
          </p>
          {evidenceLink ? (
            <a
              className="inline-flex items-center gap-1.5 rounded text-xs font-medium text-primary underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              href={evidenceLink}
              target="_blank"
              rel="noopener noreferrer"
            >
              {copy("evidence")}
              <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
            </a>
          ) : (
            <span className="text-xs text-muted-foreground">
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
            <p className="text-[10px] font-semibold uppercase tracking-[.15em] text-primary">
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
            <p className="mt-2 break-words text-xs leading-5 text-muted-foreground">
              {hasInitial
                ? certification?.sourceFilename || copy("sourceTotal")
                : copy("noSource")}
            </p>
            <p className="mt-3 text-xs leading-5 text-muted-foreground">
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
                  <h4 className="text-xs font-semibold text-muted-foreground">
                    {copy(scenario)}
                  </h4>
                  <p className="mt-2 text-2xl font-semibold tabular-nums">
                    {value.points === null ? "—" : format(value.points)}
                    <span className="ml-1 text-xs font-normal text-muted-foreground">
                      {copy("pts")}
                    </span>
                  </p>
                  <p className="mt-1 text-[10px] leading-4 text-muted-foreground">
                    {value.origin === "none"
                      ? copy("unavailable")
                      : value.origin === "summary"
                        ? copy("sourceTotal")
                        : copy("sourceRows")}
                  </p>
                  {value.unknownCount > 0 && (
                    <p className="mt-2 text-[10px] leading-4 text-amber-900 dark:text-amber-100">
                      {copy("partial")} · {value.unknownCount}{" "}
                      {copy("unknownCells")}
                    </p>
                  )}
                  {value.summaryMismatch && (
                    <p className="mt-2 text-[10px] leading-4 text-amber-900 dark:text-amber-100">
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
          title={copy("extras")}
          value={`${format(summary.theoreticalExtrasPoints)} ${copy("pts")}`}
          note={copy("extrasNote")}
          tone="opportunity"
        >
          <p>
            {summary.outsideCreditCount} {copy("outside")}
          </p>
          {summary.unknownOutsideMaximumCount > 0 && (
            <p>
              {summary.unknownOutsideMaximumCount} {copy("unknownMaximum")}
            </p>
          )}
        </Metric>
        <Metric
          title={copy("headroom")}
          value={`${format(summary.selectedHeadroomPoints)} ${copy("pts")}`}
          note={copy("headroomNote")}
          tone="opportunity"
        >
          {summary.unknownHeadroomCount > 0 && (
            <p>
              {summary.unknownHeadroomCount} {copy("unknownHeadroom")}
            </p>
          )}
        </Metric>
      </div>

      <div className="flex flex-wrap items-center gap-x-5 gap-y-2 rounded-xl border border-primary/20 bg-primary/5 px-4 py-3 text-xs leading-5 text-foreground">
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
      <aside className="flex gap-3 rounded-xl border border-amber-500/20 bg-amber-500/5 p-4 text-xs leading-5 text-amber-950 dark:text-amber-100">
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
              <p className="mt-1 text-xs text-muted-foreground">
                {copy("verifiedPrerequisites")}
              </p>
              <p className="mt-2 text-xs leading-5 text-muted-foreground">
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
              <p className="mt-1 text-xs text-muted-foreground">
                {copy("conformMaterials")} · {summary.installedMaterialCount}{" "}
                {copy("installed")}
              </p>
              <p className="mt-2 text-xs leading-5 text-muted-foreground">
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
          <p className="mt-2 text-xs leading-5 text-muted-foreground">
            {copy("contributionNote")}
          </p>
        </header>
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
                        : category.category}
                    </h4>
                    <p className="mt-1 text-[11px] text-muted-foreground">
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
                        width: `${Math.min(100, category.contributionPercent)}%`,
                      }}
                    />
                  </div>
                  <p className="mt-1.5 text-[10px] text-muted-foreground">
                    {format(category.contributionPercent)}% {copy("share")}
                  </p>
                </div>
                <div className="text-left sm:text-right">
                  <p className="text-lg font-semibold tabular-nums">
                    {format(category.currentPoints)} {copy("pts")}
                  </p>
                  <p className="text-[10px] text-muted-foreground">
                    {format(category.verifiedSelectedPoints)} {copy("pts")} ·{" "}
                    {copy("verified")}
                  </p>
                </div>
              </summary>
              <div className="space-y-3 bg-muted/15 px-4 pb-5 pt-1 sm:px-5">
                <div className="flex flex-wrap gap-x-5 gap-y-1 px-1 text-[11px] leading-5 text-muted-foreground">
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
    </section>
  );
}

export default LeedStrategyPanel;
