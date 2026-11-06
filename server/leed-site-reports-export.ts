import { TRPCError } from "@trpc/server";
import sharp from "sharp";
import {
  AlignmentType,
  BorderStyle,
  Document,
  Footer,
  Header,
  HeadingLevel,
  ImageRun,
  Packer,
  PageNumber,
  Paragraph,
  ShadingType,
  Table,
  TableCell,
  TableLayoutType,
  TableRow,
  TextRun,
  WidthType,
} from "docx";
import { storageGet, storageGetSignedUrl } from "./storage";
import {
  siteReportContentSchema,
  type SiteReportCadence,
  type SiteReportContent,
  type SiteReportPhoto,
  type SiteReportType,
} from "../shared/leed-site-reports";
import {
  getSiteReportTemplate,
  SITE_REPORT_MODEL_FIELDS,
  siteReportSignoffKey,
} from "../shared/leed-site-reports-templates";
import { NORTHSTART_NAME } from "../shared/northstart-brand";
import {
  getNorthStartReportBrand,
  reportBrandParagraph,
  reportSignature,
} from "./northstart-report-brand";

type Language = "pt" | "en";
export interface LeedSiteReportWordInput {
  report: {
    type: SiteReportType;
    cadence: SiteReportCadence;
    periodStart: number;
    periodEnd: number;
    reportNumber: string;
    status: string;
  };
  content: SiteReportContent;
  photos: SiteReportPhoto[];
  projectName: string;
  companyName: string;
  leedSystem: string;
  language: Language;
}

export const SITE_REPORT_EXPORT_MAX_PHOTOS = 120;
export const SITE_REPORT_EXPORT_MAX_IMAGE_BYTES = 60 * 1024 * 1024;
export const SITE_REPORT_PHOTO_MAX_BYTES = 5 * 1024 * 1024;
const PAGE_WIDTH = 10406;
const GREEN = "153F3A";
const LIGHT = "EDF3F1";
const BORDER = { style: BorderStyle.SINGLE, size: 4, color: "B9CAC5" };
const rasterFormats: Record<string, string> = {
  "image/jpeg": "jpeg",
  "image/png": "png",
  "image/webp": "webp",
  "image/gif": "gif",
};

function tooLarge(message: string): never {
  throw new TRPCError({ code: "PAYLOAD_TOO_LARGE", message });
}
function safeStorageKey(key: string): boolean {
  return (
    key.length > 0 &&
    key.length <= 500 &&
    /^[A-Za-z0-9][A-Za-z0-9._/-]*$/.test(key) &&
    !key.split("/").some(part => part === "." || part === ".." || part === "")
  );
}
/** Private buffer reader: callers must authorize persisted report/photo rows
 * before export. Never consume photo.url, external URLs, local paths or data
 * URIs. Only the existing storage adapter may produce an outbound signed URL. */
async function readOriginal(fileKey: string): Promise<Buffer> {
  if (!safeStorageKey(fileKey)) throw new Error("Invalid storage reference");
  const original = await storageGet(fileKey);
  const signedUrl = await storageGetSignedUrl(original.key);
  const response = await fetch(signedUrl, {
    signal: AbortSignal.timeout(20000),
    redirect: "error",
  });
  if (!response.ok || !response.body) throw new Error("Original unavailable");
  if (
    Number(response.headers.get("content-length") ?? 0) >
    SITE_REPORT_PHOTO_MAX_BYTES
  ) {
    await response.body.cancel().catch(() => {});
    throw new Error("Photo too large");
  }
  const reader = response.body.getReader();
  const parts: Buffer[] = [];
  let length = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      length += value.byteLength;
      if (length > SITE_REPORT_PHOTO_MAX_BYTES)
        throw new Error("Photo too large");
      parts.push(Buffer.from(value));
    }
  } finally {
    await reader.cancel().catch(() => {});
  }
  return Buffer.concat(parts);
}

async function raster(buffer: Buffer, mimeType: string) {
  const expectedFormat = rasterFormats[mimeType];
  if (!expectedFormat) throw new Error("Unsupported raster photo");
  // Decode all supported raster formats, including JPEG/PNG, with an input
  // pixel ceiling; never pass SVG or unverified image bytes through to Word.
  const image = sharp(buffer, {
    limitInputPixels: 20_000_000,
    animated: false,
    failOn: "error",
  });
  const metadata = await image.metadata();
  if (metadata.format !== expectedFormat)
    throw new Error("Photo MIME mismatch");
  const prepared = await image
    .rotate()
    .resize({
      width: 1400,
      height: 1000,
      fit: "inside",
      withoutEnlargement: true,
    })
    .png()
    .toBuffer({ resolveWithObject: true });
  if (prepared.data.length > SITE_REPORT_PHOTO_MAX_BYTES)
    throw new Error("Converted photo too large");
  return prepared;
}

function textParagraph(
  value: string,
  options: {
    bold?: boolean;
    size?: number;
    color?: string;
    keepNext?: boolean;
  } = {}
) {
  const lines = value.split(/\r?\n/);
  return new Paragraph({
    keepNext: options.keepNext,
    spacing: { after: 70 },
    children: lines.map(
      (text, i) =>
        new TextRun({
          text,
          break: i ? 1 : undefined,
          bold: options.bold,
          size: options.size,
          color: options.color,
        })
    ),
  });
}
function cell(
  value: string | Paragraph[],
  width: number,
  header = false,
  shaded = false
): TableCell {
  return new TableCell({
    width: { size: width, type: WidthType.DXA },
    margins: { top: 75, bottom: 75, left: 80, right: 80 },
    shading:
      header || shaded
        ? { fill: header ? GREEN : LIGHT, type: ShadingType.CLEAR }
        : undefined,
    children: Array.isArray(value)
      ? value
      : [
          textParagraph(value, {
            bold: header,
            color: header ? "FFFFFF" : undefined,
            size: 17,
          }),
        ],
  });
}
function table(
  headers: readonly string[],
  values: (string | Paragraph[])[][],
  percentages?: number[]
) {
  const widths = (percentages ?? headers.map(() => 100 / headers.length)).map(
    percent => Math.round((PAGE_WIDTH * percent) / 100)
  );
  return new Table({
    width: { size: PAGE_WIDTH, type: WidthType.DXA },
    layout: TableLayoutType.FIXED,
    columnWidths: widths,
    borders: {
      top: BORDER,
      bottom: BORDER,
      left: BORDER,
      right: BORDER,
      insideHorizontal: BORDER,
      insideVertical: BORDER,
    },
    rows: [
      new TableRow({
        tableHeader: true,
        cantSplit: true,
        children: headers.map((header, i) => cell(header, widths[i], true)),
      }),
      ...(values.length ? values : [headers.map(() => "")]).map(
        (row, index) =>
          new TableRow({
            // Keep typical model rows intact; unusually long human text must
            // still flow onto another page rather than clip inside a fixed row.
            cantSplit: row.every(
              value =>
                typeof value === "string" &&
                value.length < 500 &&
                value.split(/\r?\n/).length < 8
            ),
            children: headers.map((_, i) =>
              cell(row[i] ?? "", widths[i], false, index % 2 === 1)
            ),
          })
      ),
    ],
  });
}
function dateString(value: number | null, language: Language): string {
  if (value === null || !Number.isFinite(value)) return "—";
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return "—";
  return new Intl.DateTimeFormat(language === "pt" ? "pt-PT" : "en-GB", {
    timeZone: "UTC",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(date);
}
function recordRows(
  rows: Array<Record<string, string>>,
  columns: readonly string[]
) {
  return rows.map(row => columns.map(column => row[column] ?? ""));
}

/** Original English model language remains authoritative for checklist/control
 * wording and form keys in both export languages. Only editorial framing is
 * localized; no conformity decision, signature or quantitative total is inferred. */
export async function buildLeedSiteReportWord(
  input: LeedSiteReportWordInput
): Promise<Buffer> {
  const { report, photos, language } = input;
  if (
    !["esq", "iaq"].includes(report.type) ||
    !["fortnightly", "monthly"].includes(report.cadence) ||
    !["pt", "en"].includes(language)
  ) {
    throw new Error("Unsupported site report configuration.");
  }
  if (
    !Number.isFinite(report.periodStart) ||
    !Number.isFinite(report.periodEnd) ||
    !Number.isFinite(new Date(report.periodStart).getTime()) ||
    !Number.isFinite(new Date(report.periodEnd).getTime()) ||
    report.periodEnd < report.periodStart
  )
    throw new Error("Invalid reporting period.");
  if (photos.length > 2000)
    tooLarge("At most 2000 photo references are allowed in a Word export.");
  const content = siteReportContentSchema.parse(input.content);
  const template = getSiteReportTemplate(report.type);
  const model = SITE_REPORT_MODEL_FIELDS[report.type];
  const numberSet = new Set(
    template.groups.flatMap(group => group.items.map(item => item.number))
  );
  if (
    content.items.some(item => !numberSet.has(item.number)) ||
    photos.some(photo => !numberSet.has(photo.itemNumber))
  ) {
    throw new Error(
      "Checklist or photo item does not belong to this report model."
    );
  }
  const tx = (pt: string, en: string) => (language === "pt" ? pt : en);
  const cadence =
    report.cadence === "monthly"
      ? tx("Mensal", "Monthly")
      : tx("Quinzenal", "Fortnightly");
  const title = `${cadence} · ${language === "en" ? template.titleEn : template.title}`;
  const children: (Paragraph | Table)[] = [];
  const heading = (
    value: string,
    pageBreakBefore = false,
    level:
      | typeof HeadingLevel.HEADING_1
      | typeof HeadingLevel.HEADING_2 = HeadingLevel.HEADING_1
  ) =>
    new Paragraph({
      text: value,
      heading: level,
      pageBreakBefore,
      keepNext: true,
      spacing: { before: 200, after: 140 },
    });
  const actualIdentification = { ...content.identification };
  actualIdentification["Project"] ||= input.projectName;
  actualIdentification["GC — company name"] ||= input.companyName;
  actualIdentification["LEED rating system / version"] ||= input.leedSystem;
  actualIdentification["Report no."] ||= report.reportNumber;
  const fieldRows = (fields: readonly string[]) =>
    fields.map(field => [field, actualIdentification[field] ?? ""]);
  children.push(
    textParagraph(input.projectName, { bold: true, color: GREEN, size: 25 }),
    new Paragraph({
      text: title,
      heading: HeadingLevel.TITLE,
      spacing: { before: 650, after: 240 },
    }),
    textParagraph(template.credit, { size: 23, color: GREEN }),
    textParagraph(
      `${tx("Período de referência", "Reporting period")}: ${dateString(report.periodStart, language)} — ${dateString(report.periodEnd, language)}`
    ),
    textParagraph(`${tx("Estado", "Status")}: ${report.status}`)
  );
  if (report.status !== "finalized")
    children.push(
      textParagraph(
        tx(
          "RASCUNHO — avaliação e assinatura humanas por concluir",
          "DRAFT — human assessment and signature pending"
        ),
        { bold: true, color: "8C4B13" }
      )
    );
  children.push(
    heading(
      tx(
        "Relatório emitido pelo Empreiteiro Geral",
        "Report issued by the General Contractor"
      )
    ),
    table(["Field", "Detail"], fieldRows(model.coverFields), [35, 65])
  );
  // Preserve the supplied scope text, but not its example project code/recipient.
  const intro = model.intro.replace(
    /submitted monthly to CBRE/g,
    report.cadence === "monthly"
      ? "submitted monthly to the project team"
      : "submitted fortnightly to the project team"
  );
  children.push(textParagraph(intro));
  children.push(
    textParagraph(
      tx("Modelo de referência", "Reference model") +
        `: ${model.sourceDocument}`
    )
  );
  children.push(
    textParagraph(
      tx(
        "Os critérios e valores (incluindo 14 dias, MERV 8 e 7,5 m) são transcritos dos modelos fornecidos; não constituem validação independente da sua aplicabilidade legal, normativa ou ao projeto. As referências FC ligam exclusivamente às fichas ambientais semanais do EE; a menção DCAPE no modelo não é uma fonte consultada pela aplicação.",
        "Criteria and values (including 14 days, MERV 8 and 7.5 m) are transcribed from the supplied models, not independently validated for legal, standards or project applicability. FC references link only to the contractor's weekly environmental sheets; the model's DCAPE mention is not a source queried by the application."
      )
    )
  );

  children.push(heading(model.sections[0], true));
  const identificationRows: string[][] = [];
  for (let i = 0; i < model.identificationFields.length; i += 2) {
    const first = model.identificationFields[i];
    const second = model.identificationFields[i + 1];
    identificationRows.push([
      first,
      actualIdentification[first] ?? "",
      second,
      actualIdentification[second] ?? "",
    ]);
  }
  children.push(
    table(
      ["Field", "Detail", "Field", "Detail"],
      identificationRows,
      [22, 28, 22, 28]
    )
  );
  const extraIdentification = Object.keys(actualIdentification).filter(
    key =>
      ![...model.coverFields, ...model.identificationFields].includes(
        key as never
      )
  );
  if (extraIdentification.length)
    children.push(
      table(["Field", "Detail"], fieldRows(extraIdentification), [35, 65])
    );
  children.push(heading(model.sections[1]));
  const indicatorColumns =
    report.cadence === "monthly"
      ? [...model.indicatorColumns]
      : model.indicatorColumns.map(column =>
          column.replace(/month/g, "period")
        );
  children.push(
    table(
      indicatorColumns,
      content.indicators.map(row => [
        row.label,
        row.start,
        row.added,
        row.end,
        row.notes,
      ]),
      [37, 13, 13, 13, 24]
    )
  );

  children.push(
    heading(model.sections[2], true),
    textParagraph(model.checklistLegend)
  );
  children.push(
    textParagraph(
      tx(
        "Pendente = sem decisão humana registada. A existência de fotografias não determina conformidade.",
        "Pending = no human decision recorded. Photo availability does not determine conformity."
      )
    )
  );
  const decisions = new Map(content.items.map(item => [item.number, item]));
  for (const group of template.groups) {
    children.push(
      heading(
        language === "en" ? group.titleEn : group.title,
        false,
        HeadingLevel.HEADING_2
      )
    );
    children.push(
      table(
        model.checklistColumns,
        group.items.map(item => {
          const decision = decisions.get(item.number);
          const status = decision?.status ?? "pending";
          return [
            String(item.number),
            item.text,
            item.fcRefs.length ? `FC ${item.fcRefs.join(", ")}` : "—",
            status === "C" ? "X" : "",
            status === "I" ? "X" : "",
            status === "NA" ? "X" : "",
            `${status === "pending" ? tx("Pendente", "Pending") + (decision?.comment ? "\n" : "") : ""}${decision?.comment ?? ""}`,
          ];
        }),
        [5, 45, 13, 4, 4, 5, 24]
      )
    );
    if (report.type === "esq" && group.id === "f")
      children.push(...model.scopeNotes.map(note => textParagraph(note)));
  }
  if (report.type === "iaq")
    children.push(...model.scopeNotes.map(note => textParagraph(note)));

  children.push(
    heading(model.sections[3], true),
    table(
      model.nonConformityColumns,
      recordRows(content.nonConformities, model.nonConformityColumns),
      [5, 9, 5, 18, 19, 9, 10, 10, 5]
    )
  );
  children.push(
    heading(model.sections[4]),
    table(
      model.closedActionColumns,
      recordRows(content.closedActions, model.closedActionColumns),
      [7, 11, 7, 33, 12, 18, 12]
    )
  );

  children.push(
    heading(model.sections[5], true),
    textParagraph(model.photoNote)
  );
  const originals = new Map<
    string,
    { photos: SiteReportPhoto[]; ref: string }
  >();
  for (const photo of photos) {
    const existing = originals.get(photo.fileKey);
    if (existing) existing.photos.push(photo);
    else
      originals.set(photo.fileKey, {
        photos: [photo],
        ref: `P${String(originals.size + 1).padStart(3, "0")}`,
      });
  }
  const inventory = Array.from(originals.values()).flatMap(entry =>
    entry.photos.map(photo => [
      entry.ref,
      dateString(photo.takenAt, language),
      String(photo.itemNumber),
      photo.location || "—",
      `${photo.filename}${photo.caption ? `\n${photo.caption}` : ""}`,
    ])
  );
  children.push(table(model.photoColumns, inventory, [10, 13, 9, 25, 43]));
  if (originals.size > SITE_REPORT_EXPORT_MAX_PHOTOS)
    children.push(
      textParagraph(
        tx(
          `Limite de ${SITE_REPORT_EXPORT_MAX_PHOTOS} imagens únicas incorporadas. As restantes estão identificadas no inventário; não foram incorporadas.`,
          `Limit of ${SITE_REPORT_EXPORT_MAX_PHOTOS} unique embedded images. Additional images are identified in the inventory; not embedded.`
        )
      )
    );
  let totalBytes = 0;
  let selected = 0;
  for (const entry of Array.from(originals.values())) {
    const first = entry.photos[0];
    const paragraphs: Paragraph[] = [
      textParagraph(`${entry.ref} · ${first.filename}`, {
        bold: true,
        keepNext: true,
      }),
    ];
    if (selected++ < SITE_REPORT_EXPORT_MAX_PHOTOS) {
      try {
        if (!rasterFormats[first.mimeType])
          throw new Error("Unsupported raster photo");
        const original = await readOriginal(first.fileKey);
        const prepared = await raster(original, first.mimeType);
        totalBytes += Math.max(original.length, prepared.data.length);
        if (totalBytes > SITE_REPORT_EXPORT_MAX_IMAGE_BYTES)
          tooLarge(
            tx(
              "As fotografias excedem 60 MB neste Word. Reduza a seleção.",
              "Photos exceed 60 MB in this Word export. Reduce the selection."
            )
          );
        const ratio = Math.min(
          530 / prepared.info.width,
          310 / prepared.info.height
        );
        paragraphs.push(
          new Paragraph({
            children: [
              new ImageRun({
                data: prepared.data,
                type: "png",
                transformation: {
                  width: Math.round(prepared.info.width * ratio),
                  height: Math.round(prepared.info.height * ratio),
                },
                altText: {
                  title: entry.ref,
                  description: first.caption || first.filename,
                  name: first.filename,
                },
              }),
            ],
            alignment: AlignmentType.CENTER,
          })
        );
      } catch (error) {
        if (error instanceof TRPCError) throw error;
        paragraphs.push(
          textParagraph(
            tx(
              "Original não incorporado — indisponível, inválido ou acima do limite.",
              "Original not embedded — unavailable, invalid or over the limit."
            ),
            { color: "8C4B13" }
          )
        );
      }
    } else
      paragraphs.push(
        textParagraph(
          tx(
            "Original não incorporado — limite editorial.",
            "Original not embedded — editorial limit."
          )
        )
      );
    for (const photo of entry.photos) {
      const item = template.groups
        .flatMap(group => group.items)
        .find(item => item.number === photo.itemNumber)!;
      paragraphs.push(
        textParagraph(
          [
            `${tx("Item", "Item")} ${photo.itemNumber} · ${item.fcRefs.length ? `FC Ref. ${item.fcRefs.join(", ")}` : "FC Ref. —"}`,
            `${tx("Data", "Date")}: ${dateString(photo.takenAt, language)} · ${tx("Localização", "Location")}: ${photo.location || "—"}`,
            `${tx("Legenda", "Caption")}: ${photo.caption || "—"}`,
            `${tx("Origem", "Source")}: ${photo.sourceKind}${photo.sourceId !== null ? ` #${photo.sourceId}` : ""}${photo.submissionId !== null ? ` · ${tx("Ficha", "Submission")} #${photo.submissionId}` : ""}`,
            `${tx("Semana ISO", "ISO week")}: ${photo.weekYear !== null && photo.weekNumber !== null ? `${photo.weekYear}-W${String(photo.weekNumber).padStart(2, "0")}` : "—"} · ${tx("Medida da fonte", "Source measure")}: ${photo.measureNumber ?? "—"}`,
          ].join("\n")
        )
      );
    }
    children.push(...paragraphs);
  }

  const logSection =
    report.cadence === "monthly"
      ? model.sections[6]
      : model.sections[6].replace("PAST MONTH", "PAST REPORTING PERIOD");
  children.push(
    heading(logSection, true),
    table(
      template.logColumns,
      recordRows(content.logs, template.logColumns),
      report.type === "esq"
        ? [9, 18, 9, 25, 12, 15, 12]
        : [13, 13, 10, 23, 12, 17, 12]
    ),
    textParagraph(model.logNote)
  );
  children.push(
    heading(model.sections[7]),
    table(
      ["", "Attachment"],
      content.attachments.map(row => [row.checked ? "☒" : "☐", row.label]),
      [6, 94]
    )
  );
  children.push(
    heading(model.sections[8]),
    textParagraph(
      tx(
        "Declaração para assinatura do Empreiteiro Geral:",
        "Declaration for signature by the General Contractor:"
      )
    ),
    textParagraph(model.certification)
  );
  children.push(
    table(
      model.signoffColumns,
      model.signoffRoles.map(role => [
        role,
        ...model.signoffColumns
          .slice(1)
          .map(
            field => content.signoff[siteReportSignoffKey(role, field)] ?? ""
          ),
      ]),
      [31, 29, 27, 13]
    )
  );
  const knownSignoffKeys = model.signoffRoles.flatMap(role =>
    model.signoffColumns
      .slice(1)
      .map(field => siteReportSignoffKey(role, field))
  );
  const otherSignoff = Object.entries(content.signoff).filter(
    ([key]) => !knownSignoffKeys.includes(key)
  );
  if (otherSignoff.length)
    children.push(table(["Field", "Detail"], otherSignoff, [35, 65]));

  const brand = await getNorthStartReportBrand();
  const doc = new Document({
    creator: NORTHSTART_NAME,
    title,
    description: `${template.credit} · ${model.sourceDocument}`,
    styles: {
      default: {
        document: {
          run: { font: "Arial", size: 19 },
          paragraph: { spacing: { after: 100 } },
        },
        title: { run: { font: "Arial", size: 40, bold: true, color: GREEN } },
        heading1: {
          run: { font: "Arial", size: 25, bold: true, color: GREEN },
        },
        heading2: {
          run: { font: "Arial", size: 21, bold: true, color: GREEN },
        },
      },
    },
    sections: [
      {
        properties: {
          page: {
            size: { width: 11906, height: 16838 },
            margin: {
              top: 1200,
              bottom: 1100,
              left: 750,
              right: 750,
              header: 180,
              footer: 180,
            },
          },
        },
        headers: {
          default: new Header({
            children: [
              reportBrandParagraph(brand.cobrand),
              textParagraph(
                `${input.projectName} · ${report.type === "esq" ? "ESC (ESQ)" : "IAQ"} · ${cadence}`,
                { color: GREEN, size: 17 }
              ),
            ],
          }),
        },
        footers: {
          default: new Footer({
            children: [
              reportBrandParagraph(brand.startCampus, 75, true),
              textParagraph(reportSignature(language), {
                size: 14,
                color: "61766F",
              }),
              new Paragraph({
                alignment: AlignmentType.CENTER,
                children: [
                  new TextRun({
                    text: `${input.companyName || "General Contractor"} · ${tx("Relatório", "Report")} ${report.reportNumber} · `,
                    size: 16,
                    color: "61766F",
                  }),
                  new TextRun({ children: [PageNumber.CURRENT], size: 16 }),
                  new TextRun({ text: " / ", size: 16 }),
                  new TextRun({ children: [PageNumber.TOTAL_PAGES], size: 16 }),
                ],
              }),
            ],
          }),
        },
        children,
      },
    ],
  });
  const buffer = await Packer.toBuffer(doc);
  if (buffer.length > 64 * 1024 * 1024)
    tooLarge(
      tx(
        "Word excede 64 MB. Reduza as fotografias.",
        "Word exceeds 64 MB. Reduce the photos."
      )
    );
  return buffer;
}
