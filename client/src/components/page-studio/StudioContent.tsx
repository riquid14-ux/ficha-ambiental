import React from "react";
import type { PageDocument, StudioWidget } from "@shared/page-studio";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { studioText, type StudioLanguage } from "./model";

export function formatStudioNumber(
  value: number | null,
  language: StudioLanguage
) {
  return value !== null && Number.isFinite(value)
    ? new Intl.NumberFormat(language === "pt" ? "pt-PT" : "en-GB", {
        maximumFractionDigits: 4,
      }).format(value)
    : "—";
}
export function StudioWidgetView({
  widget,
  language,
}: {
  widget: StudioWidget;
  language: StudioLanguage;
}) {
  const title = studioText(widget.title, language);
  const body = studioText(widget.body, language);
  const noData =
    language === "pt" ? "Sem valores definidos" : "No values provided";
  const data = widget.rows.map(row => ({
    label: studioText(row.label, language),
    value: Number.isFinite(row.value) ? row.value : null,
  }));
  const chart = widget.type === "bar" || widget.type === "line";
  return (
    <Card className="min-w-0 overflow-hidden border-primary/10 shadow-none">
      {title && (
        <CardHeader className="pb-3">
          <CardTitle className="text-base break-words">{title}</CardTitle>
        </CardHeader>
      )}
      <CardContent className={title ? "space-y-4" : "space-y-4 pt-6"}>
        {widget.type !== "text" && (
          <p className="text-[10px] font-medium uppercase tracking-wider text-muted-foreground">
            {language === "pt"
              ? "Conteúdo editorial · valores manuais"
              : "Editorial content · manual values"}
          </p>
        )}
        {body && (
          <p className="whitespace-pre-wrap break-words text-sm leading-relaxed text-muted-foreground">
            {body}
          </p>
        )}
        {widget.type === "metric" && (
          <div>
            <div className="flex flex-wrap items-baseline gap-2">
              <span className="text-4xl font-semibold tracking-tight tabular-nums text-primary">
                {formatStudioNumber(widget.value, language)}
              </span>
              <span className="text-sm text-muted-foreground">
                {widget.unit}
              </span>
            </div>
            {widget.value === null && (
              <p className="mt-2 text-xs text-muted-foreground">{noData}</p>
            )}
          </div>
        )}
        {chart &&
          (data.some(row => row.value !== null) ? (
            <div
              className="h-[300px] w-full min-w-0"
              role="img"
              aria-label={`${title || widget.type} — ${data.map(row => `${row.label}: ${formatStudioNumber(row.value, language)} ${widget.unit}`).join("; ")}`}
            >
              <ResponsiveContainer width="100%" height="100%">
                {widget.type === "bar" ? (
                  <BarChart
                    data={data}
                    margin={{ top: 12, right: 18, bottom: 22, left: 4 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" vertical={false} />
                    <XAxis
                      dataKey="label"
                      tick={{ fontSize: 11 }}
                      interval="preserveStartEnd"
                    />
                    <YAxis width={58} tick={{ fontSize: 11 }} />
                    <Tooltip
                      formatter={(value: number) => [
                        formatStudioNumber(value, language),
                        widget.unit || (language === "pt" ? "Valor" : "Value"),
                      ]}
                    />
                    <Bar
                      dataKey="value"
                      fill="#0A3638"
                      radius={[4, 4, 0, 0]}
                      isAnimationActive={false}
                    />
                  </BarChart>
                ) : (
                  <LineChart
                    data={data}
                    margin={{ top: 12, right: 18, bottom: 22, left: 4 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" vertical={false} />
                    <XAxis
                      dataKey="label"
                      tick={{ fontSize: 11 }}
                      interval="preserveStartEnd"
                    />
                    <YAxis width={58} tick={{ fontSize: 11 }} />
                    <Tooltip
                      formatter={(value: number) => [
                        formatStudioNumber(value, language),
                        widget.unit || (language === "pt" ? "Valor" : "Value"),
                      ]}
                    />
                    <Line
                      type="linear"
                      dataKey="value"
                      stroke="#0A3638"
                      strokeWidth={2.5}
                      dot={{ r: 3 }}
                      connectNulls={false}
                      isAnimationActive={false}
                    />
                  </LineChart>
                )}
              </ResponsiveContainer>
            </div>
          ) : (
            <div className="flex h-[220px] items-center justify-center rounded-lg border border-dashed text-sm text-muted-foreground">
              {noData}
            </div>
          ))}
        {widget.type === "table" &&
          (data.length ? (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b text-left">
                    <th className="py-2 font-medium">
                      {language === "pt" ? "Designação" : "Label"}
                    </th>
                    <th className="py-2 text-right font-medium">
                      {language === "pt" ? "Valor" : "Value"}
                      {widget.unit ? ` (${widget.unit})` : ""}
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {data.map((row, index) => (
                    <tr className="border-b last:border-0" key={index}>
                      <td className="py-2 pr-4 whitespace-pre-wrap break-words">
                        {row.label}
                      </td>
                      <td className="py-2 text-right tabular-nums">
                        {formatStudioNumber(row.value, language)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="text-sm text-muted-foreground">{noData}</p>
          ))}
        {widget.sourceReference && (
          <p className="whitespace-pre-wrap break-words border-t pt-3 text-xs text-muted-foreground">
            <span className="font-medium">
              {language === "pt"
                ? "Fonte / referência: "
                : "Source / reference: "}
            </span>
            {widget.sourceReference}
          </p>
        )}
      </CardContent>
    </Card>
  );
}
export function StudioDocumentHeading({
  document,
  language,
}: {
  document: PageDocument;
  language: StudioLanguage;
}) {
  const title = studioText(document.title, language);
  const description = studioText(document.description, language);
  if (!title && !description) return null;
  return (
    <header className="mb-6 space-y-2 border-l-4 border-primary/60 pl-4">
      {title && (
        <h1 className="break-words text-2xl font-semibold tracking-tight">
          {title}
        </h1>
      )}
      {description && (
        <p className="max-w-3xl whitespace-pre-wrap break-words text-sm leading-relaxed text-muted-foreground">
          {description}
        </p>
      )}
    </header>
  );
}
export function StudioDocumentWidgets({
  document,
  language,
}: {
  document: PageDocument;
  language: StudioLanguage;
}) {
  if (!document.widgets.length) return null;
  return (
    <section
      aria-label={language === "pt" ? "Conteúdos da página" : "Page content"}
      className="my-6 grid min-w-0 gap-4 lg:grid-cols-2"
    >
      {document.widgets.map(widget => (
        <div
          className={
            widget.type === "text" || widget.type === "table"
              ? "min-w-0 lg:col-span-2"
              : "min-w-0"
          }
          key={widget.id}
        >
          <StudioWidgetView widget={widget} language={language} />
        </div>
      ))}
    </section>
  );
}
export function StudioContent({
  document,
  language,
}: {
  document: PageDocument;
  language: StudioLanguage;
}) {
  return (
    <>
      <StudioDocumentHeading document={document} language={language} />
      <StudioDocumentWidgets document={document} language={language} />
    </>
  );
}
