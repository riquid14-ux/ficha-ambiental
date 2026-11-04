import { useState } from "react";
import {
  ArrowRight,
  CalendarClock,
  Check,
  Circle,
  UserRound,
} from "lucide-react";
import { useLanguage } from "@/contexts/LanguageContext";
import {
  DELIVERY_PHASE_NAMES,
  DELIVERY_STATUS_TEXT,
} from "./leed-delivery-text";
import type { LeedDeliveryStage } from "@shared/leed-delivery-checklists";
import type {
  LeedDeliveryTimeline as TimelineModel,
  LeedDeliveryTimelineItem,
} from "@shared/leed-delivery-timeline";
import "./leed-delivery.css";

export function LeedDeliveryTimeline({
  timeline,
  stage,
  onStageChange,
  onSelectTask,
}: {
  timeline: TimelineModel;
  stage: LeedDeliveryStage;
  onStageChange: (stage: LeedDeliveryStage) => void;
  onSelectTask: (item: LeedDeliveryTimelineItem) => void;
}) {
  const { language } = useLanguage();
  const tx = (pt: string, en: string) => (language === "en" ? en : pt);
  const [year, setYear] = useState("all");
  const selectedYear =
    year !== "all" && timeline.years.includes(Number(year)) ? year : "all";
  const dated = timeline.dated.filter(
    item => selectedYear === "all" || item.year === Number(selectedYear)
  );
  const groups = new Map<string, LeedDeliveryTimelineItem[]>();
  for (const item of dated) {
    const date = new Date(item.dueAt!).toLocaleDateString(
      language === "en" ? "en-GB" : "pt-PT",
      { day: "2-digit", month: "short", year: "numeric" }
    );
    groups.set(date, [...(groups.get(date) || []), item]);
  }
  const status = (item: LeedDeliveryTimelineItem) =>
    item.overdue
      ? tx("Em atraso", "Overdue")
      : item.task.status === "done" && !item.documentedDone
        ? tx("Conclusão por documentar", "Completion needs evidence")
        : (DELIVERY_STATUS_TEXT[item.task.status || "not_started"] ||
            DELIVERY_STATUS_TEXT.not_started)[language];
  return (
    <section
      className="leed-delivery-timeline"
      aria-label={tx("Linha do tempo de entregas", "Handover timeline")}
    >
      <div
        className="leed-delivery-phase-flow"
        role="tablist"
        aria-label={tx("Fases de entrega", "Handover phases")}
      >
        {timeline.phases.map((phase, index) => (
          <button
            type="button"
            role="tab"
            key={phase.stage}
            id={`delivery-phase-${phase.stage}`}
            aria-selected={stage === phase.stage}
            aria-controls="delivery-focused-phase"
            tabIndex={stage === phase.stage ? 0 : -1}
            onKeyDown={event => {
              const next =
                event.key === "ArrowRight"
                  ? (index + 1) % timeline.phases.length
                  : event.key === "ArrowLeft"
                    ? (index + timeline.phases.length - 1) %
                      timeline.phases.length
                    : event.key === "Home"
                      ? 0
                      : event.key === "End"
                        ? timeline.phases.length - 1
                        : null;
              if (next === null) return;
              event.preventDefault();
              onStageChange(timeline.phases[next].stage);
              document
                .getElementById(`delivery-phase-${timeline.phases[next].stage}`)
                ?.focus();
            }}
            onClick={() => onStageChange(phase.stage)}
            className="leed-delivery-phase"
          >
            <div className="leed-delivery-phase-top">
              <span className="leed-delivery-phase-number">
                {phase.documented === phase.total && phase.total > 0 ? (
                  <Check size={15} aria-hidden="true" />
                ) : (
                  String(index + 1).padStart(2, "0")
                )}
              </span>
              <span>{DELIVERY_PHASE_NAMES[phase.stage][language]}</span>
              {index < timeline.phases.length - 1 && (
                <ArrowRight
                  className="leed-delivery-phase-arrow"
                  size={17}
                  aria-hidden="true"
                />
              )}
            </div>
            <div className="leed-delivery-phase-count">
              <strong>
                {phase.documented}
                <small> / {phase.total}</small>
              </strong>
              <span>{tx("pontos documentados", "documented points")}</span>
            </div>
            <div className="leed-delivery-phase-meter" aria-hidden="true">
              <span style={{ width: `${phase.completion}%` }} />
            </div>
            <p>
              {phase.pending} {tx("pendentes", "pending")} · {phase.missing}{" "}
              {tx("por criar", "not created")}
              {phase.notApplicable > 0 && <> · {phase.notApplicable} N/A</>}
              {phase.overdue > 0 && (
                <span className="leed-delivery-late">
                  {" "}
                  · {phase.overdue} {tx("em atraso", "overdue")}
                </span>
              )}
            </p>
          </button>
        ))}
      </div>
      <div className="leed-delivery-calendar-header">
        <div>
          <h3>
            <CalendarClock size={17} aria-hidden="true" />
            {tx("Prazos reais de entrega", "Actual handover due dates")}
          </h3>
          <p>
            {tx(
              "Marcadores por data de prazo; não representam duração das fases. Inclui tarefas adicionais persistidas nestas três fases.",
              "Markers ordered by due date; they do not represent phase duration. Includes additional persisted tasks in these three phases."
            )}
          </p>
        </div>
        {timeline.years.length > 1 && (
          <label className="leed-delivery-year">
            {tx("Ano", "Year")}
            <select
              value={selectedYear}
              onChange={event => setYear(event.target.value)}
            >
              {<option value="all">{tx("Todos os anos", "All years")}</option>}
              {timeline.years.map(value => (
                <option key={value} value={value}>
                  {value}
                </option>
              ))}
            </select>
          </label>
        )}
      </div>
      {dated.length ? (
        <div
          className="leed-delivery-date-scroll"
          tabIndex={0}
          aria-label={tx(
            "Cronologia dos prazos — deslocar horizontalmente",
            "Due-date chronology — scroll horizontally"
          )}
        >
          <ol className="leed-delivery-date-track">
            {Array.from(groups.entries()).map(([date, items]) => (
              <li key={date} className="leed-delivery-date-group">
                <div className="leed-delivery-date-label">
                  <span aria-hidden="true" />
                  <time dateTime={new Date(items[0].dueAt!).toISOString()}>
                    {date}
                  </time>
                </div>
                <ul>
                  {items.map(item => (
                    <li key={item.task.id}>
                      <button
                        type="button"
                        className={`leed-delivery-task-marker ${item.overdue ? "is-overdue" : item.documentedDone ? "is-done" : ""}`}
                        onClick={() => onSelectTask(item)}
                      >
                        <span className="leed-delivery-marker-phase">
                          {DELIVERY_PHASE_NAMES[item.stage][language]}
                        </span>
                        <strong>
                          {item.task.title?.replace(
                            /^\[LEED-CHECK:[^\]]+\]\s*/,
                            ""
                          ) || tx("Tarefa sem título", "Untitled task")}
                        </strong>
                        <span className="leed-delivery-marker-status">
                          {item.documentedDone ? (
                            <Check size={13} aria-hidden="true" />
                          ) : (
                            <Circle size={12} aria-hidden="true" />
                          )}
                          {status(item)}
                        </span>
                        <span className="leed-delivery-marker-owner">
                          <UserRound size={12} aria-hidden="true" />
                          {item.task.responsibleName ||
                            tx(
                              "Sem responsável atribuído",
                              "No assigned owner"
                            )}
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              </li>
            ))}
          </ol>
        </div>
      ) : (
        <div className="leed-delivery-calendar-empty">
          <CalendarClock size={22} aria-hidden="true" />
          <p>
            {tx(
              "Nenhum prazo definido. Atribua uma data no editor de um ponto criado para o colocar na linha do tempo.",
              "No due dates set. Assign a date in a created point's editor to place it on the timeline."
            )}
          </p>
        </div>
      )}
      <div className="leed-delivery-undated">
        <div>
          <strong>
            {timeline.undated.length}{" "}
            {tx("tarefas sem data", "tasks without a date")}
          </strong>
          <span>
            {timeline.missing}{" "}
            {tx(
              "modelos por criar · fora da cronologia",
              "templates not created · outside the chronology"
            )}
          </span>
        </div>
        {timeline.undated.length > 0 && (
          <details>
            <summary>
              {tx("Ver tarefas sem data", "View tasks without a date")}
            </summary>
            <ul>
              {timeline.undated.map(item => (
                <li key={item.task.id}>
                  <button type="button" onClick={() => onSelectTask(item)}>
                    <span>
                      {item.task.title?.replace(
                        /^\[LEED-CHECK:[^\]]+\]\s*/,
                        ""
                      )}
                    </span>
                    <small>
                      {tx("Sem data", "No date")} · {status(item)} ·{" "}
                      {item.task.responsibleName ||
                        tx("Sem responsável atribuído", "No assigned owner")}
                    </small>
                  </button>
                </li>
              ))}
            </ul>
          </details>
        )}
      </div>
    </section>
  );
}
