import React, { useMemo, useState } from "react";
import {
  ArrowUpRight,
  CalendarDays,
  CircleHelp,
  ClipboardCheck,
  Coins,
  Flag,
  Layers3,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { gammaText, gammaLocale, type GammaLanguage } from "@/lib/gamma-text";
import type {
  GammaWorkbook,
  GammaRecord,
  GammaSection,
} from "@shared/gamma-workbook";
import {
  dashboardMetrics,
  formatCell,
  timelineGeometry,
  timelineItems,
  timelineLabel,
  upcomingMilestones,
  type GammaTimelineItem,
} from "./gamma-ui-model";

export function GammaTimeline({
  workbook,
  language,
  compact = false,
  onOpen,
}: {
  workbook: GammaWorkbook;
  language: GammaLanguage;
  compact?: boolean;
  onOpen?: (section: GammaSection, row: GammaRecord) => void;
}) {
  const t = (key: Parameters<typeof gammaText>[1]) => gammaText(language, key);
  const allItems = useMemo(() => timelineItems(workbook), [workbook]);
  const [phase, setPhase] = useState("");
  const phases = Array.from(
    new Set(allItems.map(item => item.phase).filter(Boolean))
  );
  const items = compact
    ? groupPhases(allItems)
    : allItems.filter(item => !phase || item.phase === phase);
  const geometry = timelineGeometry(items);
  const today = Date.parse(new Date().toISOString().slice(0, 10));
  const date = (timestamp: number) =>
    new Date(timestamp).toLocaleDateString(gammaLocale(language), {
      day: "2-digit",
      month: "short",
      year: "2-digit",
      timeZone: "UTC",
    });
  const marks = geometry
    ? [0, 0.25, 0.5, 0.75, 1].map(ratio => ({
        ratio,
        date: geometry.min + (geometry.max - geometry.min) * ratio,
      }))
    : [];
  return (
    <section className="gamma-panel gamma-gantt" aria-label={t("timeline")}>
      <div className="gamma-panel-heading">
        <div>
          <h2>
            <CalendarDays size={17} />
            {t("timeline")}
          </h2>
          <p>{t("plannedDates")}</p>
        </div>
        {!compact && phases.length > 1 && (
          <select
            className="gamma-select"
            value={phase}
            aria-label={t("filter")}
            onChange={event => setPhase(event.target.value)}
          >
            <option value="">{t("all")}</option>
            {phases.map(value => (
              <option key={value} value={value}>
                {timelineLabel(
                  allItems.find(item => item.phase === value)!,
                  language,
                  true
                )}
              </option>
            ))}
          </select>
        )}
      </div>
      {!geometry ? (
        <p className="gamma-empty">{t("noTimeline")}</p>
      ) : (
        <div className="gamma-gantt-scroll">
          <div className="gamma-gantt-inner">
            <div className="gamma-gantt-scale">
              <span>{t("period")}</span>
              <div>
                {marks.map(mark => (
                  <span
                    key={mark.ratio}
                    style={{
                      left: `${mark.ratio * 100}%`,
                      transform:
                        mark.ratio === 1 ? "translateX(-100%)" : undefined,
                    }}
                  >
                    {date(mark.date)}
                  </span>
                ))}
              </div>
            </div>
            {items.map((item, index) => (
              <div className="gamma-gantt-row" key={item.id}>
                <button
                  type="button"
                  className="gamma-gantt-name"
                  onClick={() => onOpen?.(item.section, item.row)}
                  disabled={!onOpen || compact}
                  title={
                    compact
                      ? timelineLabel(item, language, true)
                      : timelineLabel(item, language)
                  }
                >
                  <span className="gamma-gantt-index">
                    {String(index + 1).padStart(2, "0")}
                  </span>
                  <span>
                    {compact
                      ? timelineLabel(item, language, true)
                      : timelineLabel(item, language)}
                    <small>
                      {item.start !== null && item.end !== null
                        ? `${date(item.start)} — ${date(item.end)}`
                        : t("missingDates")}
                    </small>
                  </span>
                </button>
                <div className="gamma-gantt-track">
                  {marks.map(mark => (
                    <i
                      className="gamma-gantt-gridline"
                      key={mark.ratio}
                      style={{ left: `${mark.ratio * 100}%` }}
                    />
                  ))}
                  {today >= geometry.min && today <= geometry.max && (
                    <i
                      title={t("today")}
                      className="gamma-gantt-today"
                      style={{ left: `${geometry.position(today)}%` }}
                    />
                  )}
                  {item.start !== null &&
                    item.end !== null &&
                    item.end >= item.start && (
                      <div
                        className={`gamma-gantt-bar gamma-gantt-color-${index % 4}`}
                        title={`${compact ? timelineLabel(item, language, true) : timelineLabel(item, language)}: ${date(item.start)} — ${date(item.end)} · ${t("proposed")}`}
                        style={{
                          left: `${geometry.position(item.start)}%`,
                          width: `${geometry.width(item.start, item.end)}%`,
                        }}
                      />
                    )}
                  {item.actualStart !== null && (
                    <i
                      title={t("start")}
                      className="gamma-gantt-actual"
                      style={{
                        left: `${geometry.position(item.actualStart)}%`,
                      }}
                    />
                  )}
                  {item.actualEnd !== null && (
                    <i
                      title={t("end")}
                      className="gamma-gantt-actual"
                      style={{ left: `${geometry.position(item.actualEnd)}%` }}
                    />
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
      <div className="gamma-gantt-legend">
        <span>
          <i className="gamma-legend-plan" />
          {t("proposed")}
        </span>
        <span>
          <i className="gamma-legend-actual" />
          {t("actualMarkers")}
        </span>
        <span>
          <i className="gamma-legend-today" />
          {t("today")}
        </span>
      </div>
    </section>
  );
}
function groupPhases(items: GammaTimelineItem[]): GammaTimelineItem[] {
  return Array.from(new Set(items.map(item => item.phase || item.title))).map(
    phase => {
      const group = items.filter(item => (item.phase || item.title) === phase);
      const starts = group
        .map(item => item.start)
        .filter((value): value is number => value !== null);
      const ends = group
        .map(item => item.end)
        .filter((value): value is number => value !== null);
      return {
        ...group[0],
        id: phase,
        title: phase,
        start: starts.length ? Math.min(...starts) : null,
        end: ends.length ? Math.max(...ends) : null,
        actualStart: null,
        actualEnd: null,
      };
    }
  );
}
export function GammaOverview({
  workbook,
  language,
  onNavigate,
}: {
  workbook: GammaWorkbook;
  language: GammaLanguage;
  onNavigate: (id: string) => void;
}) {
  const t = (key: Parameters<typeof gammaText>[1]) => gammaText(language, key);
  const metrics = useMemo(() => dashboardMetrics(workbook), [workbook]);
  const upcoming = useMemo(
    () => upcomingMilestones(workbook, Date.now()),
    [workbook]
  );
  const money = (value: number | string | null) =>
    typeof value === "number"
      ? value.toLocaleString(gammaLocale(language), {
          style: "currency",
          currency: "EUR",
          maximumFractionDigits: 0,
        })
      : t("empty");
  return (
    <div className="gamma-overview">
      <div className="gamma-stat-grid">
        <button className="gamma-stat" onClick={() => onNavigate("decisions")}>
          <Flag size={18} />
          <span>{t("pendingDecisions")}</span>
          <strong>
            {metrics.pendingDecisions}
            <small> / {metrics.totalDecisions}</small>
          </strong>
          <p>
            {t("decisions")}
            <ArrowUpRight size={14} />
          </p>
        </button>
        <button className="gamma-stat" onClick={() => onNavigate("timeline")}>
          <ClipboardCheck size={18} />
          <span>{t("taskCompletion")}</span>
          <strong>
            {metrics.completedTasks}
            <small> / {metrics.tasks}</small>
          </strong>
          <div className="gamma-progress-track">
            <i
              style={{
                width: `${metrics.tasks ? (metrics.completedTasks / metrics.tasks) * 100 : 0}%`,
              }}
            />
          </div>
        </button>
        <button className="gamma-stat" onClick={() => onNavigate("budget")}>
          <Coins size={18} />
          <span>{t("proposedFund")}</span>
          <strong>{money(metrics.proposedFund)}</strong>
          <p>
            {t("proposed")}
            <CircleHelp size={14} />
          </p>
        </button>
        <button
          className="gamma-stat"
          onClick={() => onNavigate("application")}
        >
          <Layers3 size={18} />
          <span>{t("applicationCount")}</span>
          <strong>{metrics.applications}</strong>
          <p>
            {t("applications")}
            <ArrowUpRight size={14} />
          </p>
        </button>
      </div>
      <div className="gamma-overview-grid">
        <GammaTimeline workbook={workbook} language={language} compact />
        <aside className="gamma-panel gamma-next">
          <div className="gamma-panel-heading">
            <div>
              <h2>{t("upcoming")}</h2>
              <p>{t("plannedDates")}</p>
            </div>
          </div>
          {upcoming.length ? (
            <ol>
              {upcoming.map(item => (
                <li key={item.id}>
                  <time>
                    {item.end !== null
                      ? new Date(item.end).toLocaleDateString(
                          gammaLocale(language),
                          { day: "2-digit", month: "short", timeZone: "UTC" }
                        )
                      : "—"}
                  </time>
                  <button onClick={() => onNavigate("timeline")}>
                    {timelineLabel(item, language)}
                    <small>{timelineLabel(item, language, true)}</small>
                  </button>
                </li>
              ))}
            </ol>
          ) : (
            <p className="gamma-empty">{t("upcomingEmpty")}</p>
          )}
          <Button
            variant="outline"
            size="sm"
            onClick={() => onNavigate("timeline")}
          >
            {t("openTimeline")}
            <ArrowUpRight size={14} />
          </Button>
        </aside>
      </div>
      <div className="gamma-bottom-grid">
        <section className="gamma-action-panel">
          <div className="gamma-action-icon">
            <Flag size={22} />
          </div>
          <div>
            <h2>{t("attention")}</h2>
            <p>{t("attentionBody")}</p>
          </div>
          <Button onClick={() => onNavigate("decisions")}>
            {t("openDecisions")}
            <ArrowUpRight size={15} />
          </Button>
        </section>
        <section className="gamma-panel gamma-finance">
          <h2>{t("contracts")}</h2>
          <div>
            <span>{t("committed")}</span>
            <strong>
              {metrics.commitments === null ? "—" : money(metrics.commitments)}
            </strong>
          </div>
          <div>
            <span>{t("paid")}</span>
            <strong>
              {metrics.payments === null ? "—" : money(metrics.payments)}
            </strong>
          </div>
          <p>
            {metrics.commitments === null || metrics.payments === null
              ? t("actualUnknown")
              : t("contractsNote")}
          </p>
        </section>
      </div>
    </div>
  );
}
