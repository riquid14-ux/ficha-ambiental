import { useId, useMemo } from "react";
import { ArrowRight, CalendarDays, Flag, ListTodo } from "lucide-react";
import type {
  StandardDefinition,
  StandardRequirement,
  StandardWorkspace,
} from "@shared/standards-types";
import type { StandardStepRow } from "@shared/standards-steps";
import {
  standardRoadmapPosition,
  standardRoadmapRange,
  standardRoadmapTargetText,
  standardsRoadmapItems,
  standardsRoadmapText,
  type StandardRoadmapItem,
} from "@shared/standards-roadmap";
import { useLanguage } from "@/contexts/LanguageContext";
import { Button } from "@/components/ui/button";
import { ReadinessBar, StatusBadge } from "./StandardsPrimitives";
import { hasCorporatePreparationPlan } from "./standards-corporate-model";
import "./standards-roadmap.css";

type RoadmapProps = {
  workspace: StandardWorkspace;
  onOpen: (
    standard: StandardDefinition,
    requirement: StandardRequirement
  ) => void;
  /** Opens the norm's plan/editor. Selection is saved explicitly there, never on browsing. */
  onSelect: (standard: StandardDefinition) => void;
  standardId?: string;
};

function RoadmapPendingQueue({
  item,
  rows,
  dated,
  onOpen,
}: {
  item: StandardRoadmapItem;
  rows: StandardStepRow[];
  dated: boolean;
  onOpen: RoadmapProps["onOpen"];
}) {
  const { language } = useLanguage();
  const text = standardsRoadmapText(language);
  const local = (value: number) =>
    new Date(value).toLocaleDateString(language === "en" ? "en-GB" : "pt-PT");
  return (
    <details className="std-roadmap-queue" open={rows.some(row => row.overdue)}>
      <summary>
        <ListTodo aria-hidden className="size-4" />
        {text(dated ? "datedQueue" : "undatedQueue")}{" "}
        <span className="std-roadmap-pill">{rows.length}</span>
      </summary>
      {rows.length === 0 ? (
        <p className="text-muted-foreground">{text("emptyQueue")}</p>
      ) : (
        <ul className="std-roadmap-pending-list">
          {rows.map(row => (
            <li key={row.requirement.id}>
              <div className="std-roadmap-pending-heading">
                <Button
                  type="button"
                  variant="link"
                  className="std-roadmap-requirement"
                  aria-label={`${text("open")}: ${row.requirement.title[language]}`}
                  onClick={() => onOpen(item.standard, row.requirement)}
                >
                  <span>
                    {row.requirement.clause} · {row.requirement.title[language]}
                  </span>
                  <ArrowRight aria-hidden className="size-4 shrink-0" />
                </Button>
                <StatusBadge
                  status={row.assessment?.status}
                  needsReview={row.needsReview}
                />
              </div>
              <div className="std-roadmap-pending-meta">
                <span>
                  {text("owner")}:{" "}
                  {row.assessment?.responsible || text("noOwner")}
                </span>
                <span>
                  {text("deadline")}:{" "}
                  {dated && row.assessment?.dueAt != null
                    ? local(row.assessment.dueAt)
                    : text("noDate")}
                </span>
                {row.overdue && (
                  <strong className="std-roadmap-attention">
                    {text("overdue")}
                  </strong>
                )}
              </div>
              <p className="std-roadmap-gap">
                <span className="text-muted-foreground">{text("gap")}: </span>
                {row.assessment?.gap?.trim() || text("noGap")}
              </p>
            </li>
          ))}
        </ul>
      )}
    </details>
  );
}

function RoadmapLane({
  item,
  range,
  onOpen,
}: {
  item: StandardRoadmapItem;
  range: NonNullable<ReturnType<typeof standardRoadmapRange>>;
  onOpen: RoadmapProps["onOpen"];
}) {
  const { language } = useLanguage();
  const text = standardsRoadmapText(language);
  const position = (date: number) => `${standardRoadmapPosition(date, range)}%`;
  const dateText = (value: number, utc = false) =>
    new Date(value).toLocaleDateString(
      language === "en" ? "en-GB" : "pt-PT",
      utc ? { timeZone: "UTC" } : undefined
    );
  const targetLabel = standardRoadmapTargetText(item.standard, language);
  const endpoint = item.target?.to ?? item.lastClosureDueAt;
  const segmentFrom =
    item.startAt == null || endpoint == null
      ? null
      : Math.min(
          standardRoadmapPosition(item.startAt, range),
          standardRoadmapPosition(endpoint, range)
        );
  const segmentTo =
    item.startAt == null || endpoint == null
      ? null
      : Math.max(
          standardRoadmapPosition(item.startAt, range),
          standardRoadmapPosition(endpoint, range)
        );
  return (
    <div
      className="std-roadmap-lane"
      role="group"
      aria-label={`${text("timeline")}: ${item.standard.code}`}
    >
      <div className="std-roadmap-lane-axis" aria-hidden />
      {segmentFrom != null && segmentTo != null && (
        <div
          className="std-roadmap-lane-span"
          aria-hidden
          style={{
            left: `${segmentFrom}%`,
            width: `${segmentTo - segmentFrom}%`,
          }}
        />
      )}
      {item.target?.precision === "year" && (
        <div
          className="std-roadmap-year-band"
          aria-hidden
          style={{
            left: position(item.target.from),
            width: `${standardRoadmapPosition(item.target.to, range) - standardRoadmapPosition(item.target.from, range)}%`,
          }}
        />
      )}
      {item.startAt != null && (
        <span
          className="std-roadmap-marker is-start"
          style={{ left: position(item.startAt) }}
          role="img"
          aria-label={`${text("start")}: ${dateText(item.startAt, item.startSource === "editable")}`}
          title={`${text("start")}: ${dateText(item.startAt, item.startSource === "editable")}`}
        />
      )}
      {item.dated.map(row => (
        <button
          type="button"
          key={row.requirement.id}
          className={`std-roadmap-marker is-closure ${row.overdue ? "is-overdue" : ""}`}
          style={{ left: position(row.assessment!.dueAt!) }}
          aria-label={`${text("open")}: ${row.requirement.title[language]} · ${text("deadline")}: ${dateText(row.assessment!.dueAt!)}`}
          title={`${row.requirement.title[language]} · ${dateText(row.assessment!.dueAt!)}`}
          onClick={() => onOpen(item.standard, row.requirement)}
        />
      ))}
      {item.target && (
        <span
          className="std-roadmap-marker is-target"
          style={{
            left: position(
              item.target.precision === "year"
                ? (item.target.from + item.target.to) / 2
                : item.target.to
            ),
          }}
          role="img"
          aria-label={`${targetLabel}: ${item.target.precision === "year" ? text("yearOnly", { year: item.target.year! }) : dateText(item.target.to, true)}`}
          title={`${targetLabel}: ${item.target.precision === "year" ? text("yearOnly", { year: item.target.year! }) : dateText(item.target.to, true)}`}
        />
      )}
    </div>
  );
}

function RoadmapCard({
  item,
  range,
  onOpen,
  onSelect,
}: {
  item: StandardRoadmapItem;
  range: ReturnType<typeof standardRoadmapRange>;
  onOpen: RoadmapProps["onOpen"];
  onSelect: RoadmapProps["onSelect"];
}) {
  const { language } = useLanguage();
  const text = standardsRoadmapText(language);
  const id = useId();
  const date = (value: number | null, utc = false) =>
    value == null
      ? text("noDate")
      : new Date(value).toLocaleDateString(
          language === "en" ? "en-GB" : "pt-PT",
          utc ? { timeZone: "UTC" } : undefined
        );
  const targetLabel = standardRoadmapTargetText(item.standard, language);
  return (
    <article className="std-roadmap-card" aria-labelledby={id}>
      <header className="std-roadmap-card-header">
        <div>
          <h3 id={id} className="font-semibold">
            {item.standard.code} · {item.standard.title[language]}
          </h3>
          <div className="std-roadmap-badges">
            <span
              className={`std-roadmap-pill ${item.mandatory ? "is-mandatory" : ""}`}
            >
              {text(item.mandatory ? "mandatory" : "optional")}
            </span>
            <span className="std-roadmap-kind">{text(item.standard.kind)}</span>
          </div>
        </div>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => onSelect(item.standard)}
        >
          <Flag aria-hidden className="size-4" />
          {text("choose")}
        </Button>
      </header>
      <div className="std-roadmap-readiness">
        <div className="flex flex-wrap justify-between gap-2">
          <span>
            {text("readiness")} <strong>{item.readiness.percent}%</strong>
          </span>
          <span className="text-muted-foreground">
            {text("verifiedCount", {
              verified: item.readiness.verified,
              applicable: item.readiness.applicable,
            })}
          </span>
        </div>
        <ReadinessBar
          percent={item.readiness.percent}
          label={`${text("readiness")}: ${item.standard.code}`}
        />
      </div>
      <div className="std-roadmap-milestones">
        <div>
          <span className="std-roadmap-milestone-label">
            <i className="is-start" aria-hidden />
            {text("start")}
          </span>
          <strong>{date(item.startAt, item.startSource === "editable")}</strong>
          {item.startSource === "actual" && (
            <small>{text("actualStart")}</small>
          )}
        </div>
        <div>
          <span className="std-roadmap-milestone-label">
            <i className="is-closure" aria-hidden />
            {text("closure")}
          </span>
          <strong>{date(item.lastClosureDueAt)}</strong>
          <small>{text("closureHint")}</small>
        </div>
        <div>
          <span className="std-roadmap-milestone-label">
            <i className="is-target" aria-hidden />
            {targetLabel}
          </span>
          <strong>
            {item.target?.precision === "year"
              ? text("yearOnly", { year: item.target.year! })
              : date(item.target?.to ?? null, true)}
          </strong>
          <small>{text("targetHint")}</small>
        </div>
      </div>
      {range && <RoadmapLane item={item} range={range} onOpen={onOpen} />}
      <div className="std-roadmap-counters">
        <span>{text("pendingCount", { count: item.pending.length })}</span>
        <span>{text("undatedCount", { count: item.undated.length })}</span>
        <span>
          {text("missingCount", { count: item.readiness.missingEvidence })}
        </span>
        {item.readiness.overdue > 0 && (
          <strong className="std-roadmap-attention">
            {text("overdueCount", { count: item.readiness.overdue })}
          </strong>
        )}
      </div>
      {item.afterTarget > 0 && (
        <p className="std-roadmap-attention">
          {text("afterTarget", { count: item.afterTarget })}
        </p>
      )}
      {item.beforeStart > 0 && (
        <p className="std-roadmap-attention">
          {text("beforeStart", { count: item.beforeStart })}
        </p>
      )}
      {item.readiness.applicable === 0 && (
        <p className="text-muted-foreground">{text("noApplicable")}</p>
      )}
      <div className="std-roadmap-queues">
        <RoadmapPendingQueue
          item={item}
          rows={item.dated}
          dated
          onOpen={onOpen}
        />
        <RoadmapPendingQueue
          item={item}
          rows={item.undated}
          dated={false}
          onOpen={onOpen}
        />
      </div>
    </article>
  );
}

export function StandardsRoadmap({
  workspace,
  onOpen,
  onSelect,
  standardId,
}: RoadmapProps) {
  const { language } = useLanguage();
  const text = standardsRoadmapText(language);
  // Clock participates in render: validity/readiness is never frozen at module initialization.
  const now = Date.now();
  const items = useMemo(
    () =>
      standardsRoadmapItems(workspace, now).map(item => {
        const selected =
          workspace.canRead !== false &&
          hasCorporatePreparationPlan(item.plan, now);
        return {
          ...item,
          selected,
          mandatory: selected && item.plan?.mandatory === true,
        };
      }),
    [workspace, now]
  );
  const allChosen = items.filter(item => item.selected);
  const chosen = allChosen.filter(
    item => !standardId || item.standard.id === standardId
  );
  const range = standardRoadmapRange(chosen);
  const utcDate = (value: number) =>
    new Date(value).toLocaleDateString(language === "en" ? "en-GB" : "pt-PT", {
      timeZone: "UTC",
    });
  const id = useId();
  if (workspace.canRead === false)
    return <p className="text-muted-foreground">{text("denied")}</p>;
  return (
    <section className="std-roadmap" aria-labelledby={id}>
      <header className="std-roadmap-heading">
        <div>
          <h2 id={id}>
            <CalendarDays aria-hidden className="size-5" />
            {text("title")}
          </h2>
          <p className="text-muted-foreground">{text("hint")}</p>
        </div>
        <div className="std-roadmap-summary">
          <strong>
            {text("chosenCount", {
              chosen: allChosen.length,
              total: items.length,
            })}
          </strong>
          <span>
            {text("mandatoryCount", {
              count: allChosen.filter(item => item.mandatory).length,
            })}
          </span>
        </div>
      </header>
      <details className="std-roadmap-catalogue" open={allChosen.length === 0}>
        <summary>
          {text("catalogue")}{" "}
          <span className="std-roadmap-pill">{items.length}</span>
        </summary>
        <div className="std-roadmap-catalogue-list">
          {items.map(item => (
            <button
              type="button"
              className={`std-roadmap-catalogue-item ${item.selected ? "is-chosen" : ""}`}
              key={item.standard.id}
              onClick={() => onSelect(item.standard)}
              aria-label={`${text("choose")}: ${item.standard.code}`}
            >
              <strong>{item.standard.code}</strong>
              <span>{item.standard.title[language]}</span>
              <small>
                {text(item.selected ? "selected" : "unselected")}
                {item.mandatory ? ` · ${text("mandatory")}` : ""}
              </small>
            </button>
          ))}
        </div>
      </details>
      {range && (
        <div className="std-roadmap-period">
          <span>
            {text("period")}: {utcDate(range.from)} — {utcDate(range.to)}
          </span>
          <div className="std-roadmap-legend" aria-hidden>
            <span>
              <i className="is-start" />
              {text("start")}
            </span>
            <span>
              <i className="is-closure" />
              {text("deadline")}
            </span>
            <span>
              <i className="is-target" />
              {text("targetHint")}
            </span>
          </div>
        </div>
      )}
      {chosen.length === 0 ? (
        <p className="std-roadmap-empty">
          {text(standardId ? "emptyStandard" : "empty")}
        </p>
      ) : (
        <div className="std-roadmap-cards">
          {chosen.map(item => (
            <RoadmapCard
              key={item.standard.id}
              item={item}
              range={range}
              onOpen={onOpen}
              onSelect={onSelect}
            />
          ))}
        </div>
      )}
      <p className="std-roadmap-boundary">{text("boundary")}</p>
    </section>
  );
}
