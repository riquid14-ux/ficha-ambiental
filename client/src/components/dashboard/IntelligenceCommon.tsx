import type { ReactNode } from "react";
import { useLanguage } from "@/contexts/LanguageContext";
import type { DashboardSource } from "@shared/dashboard-intelligence";
import { SOURCE_LABELS, STATUS_LABELS } from "./dashboard-intelligence-model";
export type Open = (projectId: number, path: string) => void;
export const KINDS: Record<string, string> = {
  weekly_gc: "Ficha Semanal",
  weekly_kpi: "KPI's",
  monthly_inspection: "Relatório Mensal",
  waste: "Resíduos",
  custom: "Outros entregáveis",
};
export function Source({ source }: { source: DashboardSource<unknown> }) {
  const { t } = useLanguage();
  return (
    <span className="di-state" data-source-state={source.state}>
      {t(
        (source.state === "ready" || source.state === "limited") &&
          source.data === null
          ? "Sem dados disponíveis"
          : SOURCE_LABELS[source.state]
      )}
    </span>
  );
}
export function Badge({ status }: { status: string }) {
  const { t } = useLanguage();
  const tone = [
    "approved",
    "finalized",
    "delivered",
    "completed",
    "concluido",
  ].includes(status)
    ? "green"
    : ["late", "overdue", "rejected", "bloqueado", "missing"].includes(status)
      ? "amber"
      : ["review", "pending_review", "submitted"].includes(status)
        ? "cyan"
        : "neutral";
  return (
    <span className="di-badge" data-tone={tone}>
      {t(STATUS_LABELS[status] ?? "Estado por confirmar")}
    </span>
  );
}
export function Table({
  children,
  caption,
}: {
  children: ReactNode;
  caption: string;
}) {
  return (
    <div className="di-table-scroll" tabIndex={0} aria-label={caption}>
      <table className="di-table">
        <caption>{caption}</caption>
        {children}
      </table>
    </div>
  );
}
