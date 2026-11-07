import React from "react";
import { ArrowLeft, ArrowRight, BookOpen } from "lucide-react";
import { GAMMA_MODULES, type GammaWorkbook } from "@shared/gamma-workbook";
import { gammaText, type GammaLanguage } from "@/lib/gamma-text";
import { chapterCoverage } from "./gamma-ui-model";

export function GammaChapters({
  workbook,
  language,
  moduleId,
  onNavigate,
}: {
  workbook: GammaWorkbook;
  language: GammaLanguage;
  moduleId: string;
  onNavigate: (id: string) => void;
}) {
  const t = (key: Parameters<typeof gammaText>[1]) => gammaText(language, key);
  const index = GAMMA_MODULES.findIndex(module => module.id === moduleId);
  return (
    <section className="gamma-chapters gamma-panel" aria-label={t("chapters")}>
      <details open={moduleId === "dashboard"}>
        <summary>
          <BookOpen size={17} /> {t("chapters")}{" "}
          <span>{GAMMA_MODULES.length}</span>
        </summary>
        <p className="gamma-coverage-note">{t("coverageNote")}</p>
        <div className="gamma-chapter-grid">
          {GAMMA_MODULES.map((module, position) => {
            const coverage = chapterCoverage(workbook, module.id);
            return (
              <button
                key={module.id}
                type="button"
                data-active={module.id === moduleId}
                onClick={() => onNavigate(module.id)}
              >
                <span className="gamma-chapter-number">
                  {String(position + 1).padStart(2, "0")}
                </span>
                <span>
                  <strong>{module.label[language]}</strong>
                  <small>{module.sheet}</small>
                  <small>
                    {!coverage.available
                      ? t("unavailableChapter")
                      : coverage.records === 0
                        ? t("noRecords")
                        : coverage.total === 0
                          ? language === "en"
                            ? "Calculated view · no input fields"
                            : "Vista calculada · sem campos de entrada"
                          : `${coverage.records} ${t("records")} · ${coverage.filled}/${coverage.total} ${t("filled")}`}
                  </small>
                  {coverage.missing > 0 && (
                    <small className="gamma-coverage-gap">
                      {coverage.missing} {t("missing")}
                    </small>
                  )}
                  {coverage.unconfirmed > 0 && (
                    <small>
                      {coverage.unconfirmed} {t("unconfirmed")}
                    </small>
                  )}
                  {coverage.pending > 0 && (
                    <small>
                      {coverage.pending} · {t("pendingCalculation")}
                    </small>
                  )}
                </span>
              </button>
            );
          })}
        </div>
      </details>
      <div className="gamma-chapter-pager">
        <button
          type="button"
          disabled={index <= 0}
          onClick={() => onNavigate(GAMMA_MODULES[index - 1].id)}
        >
          <ArrowLeft size={14} />
          {t("previousChapter")}
        </button>
        <span>
          {t("chapter")} {index + 1} / {GAMMA_MODULES.length}
        </span>
        <button
          type="button"
          disabled={index < 0 || index === GAMMA_MODULES.length - 1}
          onClick={() => onNavigate(GAMMA_MODULES[index + 1].id)}
        >
          {t("nextChapter")}
          <ArrowRight size={14} />
        </button>
      </div>
    </section>
  );
}
