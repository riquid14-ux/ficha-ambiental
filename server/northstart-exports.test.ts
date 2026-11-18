import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import yauzl from "yauzl";
import sharp from "sharp";
import { PDFParse } from "pdf-parse";
import {
  NORTHSTART_ASSET_KEYS,
  NORTHSTART_REPORT_SIGNATURE,
} from "../shared/northstart-brand";
import {
  blankSiteReportContent,
  SITE_REPORT_MODEL_FIELDS,
} from "../shared/leed-site-reports-templates";

const mocks = vi.hoisted(() => ({ object: vi.fn(), signed: vi.fn(), fetch: vi.fn() }));
vi.mock("./storage", () => ({
  storageFetchObject: mocks.object,
  storageGetSignedUrl: mocks.signed,
  storageGet: vi.fn(),
}));
// Export tests must not reach a database, even via monthly helper imports.
vi.mock("./db", () => ({ getDb: vi.fn(() => { throw new Error("Unexpected database access in isolated export test"); }) }));
const institutionalKey = "start_campus_logo_be5e1215.png";
let png: Buffer;
beforeEach(async () => {
  vi.resetModules();
  vi.clearAllMocks();
  mocks.object.mockReset();
  mocks.signed.mockReset();
  mocks.fetch.mockReset();
  // Deliberately blank raster fixture, not reconstructed brand artwork.
  png = await sharp({
    create: { width: 794, height: 135, channels: 3, background: "white" },
  })
    .png()
    .toBuffer();
  mocks.object.mockImplementation(
    async () =>
      new Response(new Uint8Array(png), {
        headers: { "content-type": "image/png" },
      })
  );
  mocks.fetch.mockRejectedValue(new Error("Unexpected direct network fetch in isolated test"));
  mocks.signed.mockRejectedValue(new Error("Unexpected legacy presign in isolated test"));
  vi.stubGlobal("fetch", mocks.fetch);
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

async function unzip(buffer: Buffer): Promise<Map<string, Buffer>> {
  return new Promise((resolve, reject) => {
    yauzl.fromBuffer(buffer, { lazyEntries: true }, (error, zip) => {
      if (error || !zip) return reject(error);
      const files = new Map<string, Buffer>();
      zip.on("error", reject);
      zip.on("end", () => resolve(files));
      zip.on("entry", entry =>
        zip.openReadStream(entry, (error, stream) => {
          if (error || !stream) return reject(error);
          const chunks: Buffer[] = [];
          stream.on("error", reject);
          stream.on("data", chunk => chunks.push(Buffer.from(chunk)));
          stream.on("end", () => {
            files.set(entry.fileName, Buffer.concat(chunks));
            zip.readEntry();
          });
        })
      );
      zip.readEntry();
    });
  });
}

const monthly = () => ({
  project: { id: 12, code: "NS-TEST-12", name: "Independent project" },
  period: { startMonth: "2026-10", endMonth: "2026-10" },
  months: [],
  missingMonths: [],
  measures: [],
});
const leed = () => ({
  report: {
    type: "esq" as const,
    cadence: "monthly" as const,
    periodStart: Date.UTC(2026, 9, 1),
    periodEnd: Date.UTC(2026, 9, 31),
    reportNumber: "HUMAN-1",
    status: "draft",
  },
  content: blankSiteReportContent("esq"),
  photos: [],
  projectName: "Synthetic project",
  companyName: "Human contractor",
  leedSystem: "LEED v4",
  language: "pt" as const,
});

describe("optional fixed report artwork", () => {
  it("loads only the two approved keys, keeps original bytes and de-duplicates cached concurrent reads", async () => {
    const { getNorthStartReportBrand } = await import(
      "./northstart-report-brand"
    );
    const [first, second] = await Promise.all([
      getNorthStartReportBrand(),
      getNorthStartReportBrand(),
    ]);
    expect(first.cobrand?.data.equals(png)).toBe(true);
    expect(first.cobrand).toMatchObject({ width: 794, height: 135 });
    expect(first.startCampus?.data.equals(png)).toBe(true);
    expect(second).toEqual(first);
    expect(mocks.object.mock.calls.map(([key]) => key).sort()).toEqual(
      [NORTHSTART_ASSET_KEYS.cobrandLight, institutionalKey].sort()
    );
    expect(mocks.object).toHaveBeenCalledTimes(2);
    for (const [, options] of mocks.object.mock.calls) {
      expect(options.redirect).toBe("error");
      expect(options.signal).toBeInstanceOf(AbortSignal);
    }
    await getNorthStartReportBrand();
    expect(mocks.object).toHaveBeenCalledTimes(2);
    expect(mocks.signed).not.toHaveBeenCalled();
    expect(mocks.fetch).not.toHaveBeenCalled();
  });

  it("expires successful cache without retaining arbitrary assets", async () => {
    const { getNorthStartReportBrand } = await import(
      "./northstart-report-brand"
    );
    await getNorthStartReportBrand();
    vi.useFakeTimers();
    vi.setSystemTime(Date.now() + 5 * 60 * 1000 + 1);
    await getNorthStartReportBrand();
    expect(mocks.object).toHaveBeenCalledTimes(4);
  });

  it("negative-caches missing artwork briefly then retries", async () => {
    mocks.object.mockImplementation(
      async () => new Response(null, { status: 404 })
    );
    const { getNorthStartReportBrand } = await import(
      "./northstart-report-brand"
    );
    expect(await getNorthStartReportBrand()).toEqual({
      cobrand: null,
      startCampus: null,
    });
    await getNorthStartReportBrand();
    expect(mocks.object).toHaveBeenCalledTimes(2);
    vi.useFakeTimers();
    vi.setSystemTime(Date.now() + 30001);
    await getNorthStartReportBrand();
    expect(mocks.object).toHaveBeenCalledTimes(4);
  });

  it.each(["storage", "body"] as const)(
    "a hanging %s cannot block exports beyond the total timeout",
    async mode => {
      const { getNorthStartReportBrand, REPORT_BRAND_TIMEOUT_MS } =
        await import("./northstart-report-brand");
      const read = vi.fn(() => new Promise(() => undefined));
      const cancel = vi.fn().mockResolvedValue(undefined);
      if (mode === "storage") {
        mocks.object.mockImplementation(() => new Promise(() => undefined));
      } else {
        mocks.object.mockResolvedValue({
          ok: true,
          headers: new Headers(),
          body: { getReader: () => ({ read, cancel }) },
        } as unknown as Response);
      }
      vi.useFakeTimers();
      const result = getNorthStartReportBrand();
      await vi.advanceTimersByTimeAsync(REPORT_BRAND_TIMEOUT_MS + 1);
      expect(await result).toEqual({ cobrand: null, startCampus: null });
      expect(mocks.object).toHaveBeenCalledTimes(2);
      for (const [, options] of mocks.object.mock.calls)
        expect(options.signal.aborted).toBe(true);
      if (mode === "storage") expect(read).not.toHaveBeenCalled();
      else expect(read).toHaveBeenCalledTimes(2);
      expect(mocks.signed).not.toHaveBeenCalled();
      expect(mocks.fetch).not.toHaveBeenCalled();
    }
  );

  it("rejects oversized declared bodies without reading", async () => {
    const { getNorthStartReportBrand, REPORT_BRAND_MAX_BYTES } = await import(
      "./northstart-report-brand"
    );
    const cancel = vi.fn().mockResolvedValue(undefined);
    const getReader = vi.fn();
    mocks.object.mockResolvedValue({
      ok: true,
      headers: new Headers({
        "content-length": String(REPORT_BRAND_MAX_BYTES + 1),
      }),
      body: { cancel, getReader },
    } as unknown as Response);
    expect(await getNorthStartReportBrand()).toEqual({
      cobrand: null,
      startCampus: null,
    });
    expect(cancel).toHaveBeenCalledTimes(2);
    expect(getReader).not.toHaveBeenCalled();
  });

  it("bounds unknown-length streams and cancels over-limit readers", async () => {
    const { getNorthStartReportBrand, REPORT_BRAND_MAX_BYTES } = await import(
      "./northstart-report-brand"
    );
    const cancel = vi.fn().mockResolvedValue(undefined);
    const read = vi
      .fn()
      .mockResolvedValue({
        done: false,
        value: new Uint8Array(REPORT_BRAND_MAX_BYTES + 1),
      });
    mocks.object.mockResolvedValue({
      ok: true,
      headers: new Headers(),
      body: { getReader: () => ({ read, cancel }) },
    } as unknown as Response);
    expect(await getNorthStartReportBrand()).toEqual({
      cobrand: null,
      startCampus: null,
    });
    expect(read).toHaveBeenCalledTimes(2);
    expect(cancel).toHaveBeenCalledTimes(2);
  });

  it.each(["<svg></svg>", "<html>not a logo</html>"])(
    "does not embed non-raster artwork %s",
    async data => {
      mocks.object.mockImplementation(async () => new Response(data));
      const { getNorthStartReportBrand } = await import(
        "./northstart-report-brand"
      );
      expect(await getNorthStartReportBrand()).toEqual({
        cobrand: null,
        startCampus: null,
      });
    }
  );
});

describe("new branded exports preserve original report contents", () => {
  it("monthly DOCX has embedded co-branding header, SC footer and original proportional dimensions", async () => {
    const { exportMonthlyCompilation } = await import(
      "./monthly-inspection-export"
    );
    const data = monthly();
    const before = JSON.stringify(data);
    const output = await exportMonthlyCompilation(
      data as any,
      "pt",
      async () => {
        throw new Error("unused");
      },
      true
    );
    const files = await unzip(Buffer.from(output.base64, "base64"));
    expect(files.get("docProps/core.xml")?.toString()).toContain("North Start");
    const header = files.get("word/header1.xml")!.toString();
    expect(header).toContain("w:drawing");
    expect(header).toContain('cx="2476500"'); // 260 px, untouched aspect ratio.
    expect(files.get("word/footer1.xml")?.toString()).toContain(
      NORTHSTART_REPORT_SIGNATURE
    );
    expect(files.get("word/document.xml")?.toString()).toContain(
      "RASCUNHO — não finalizado"
    );
    expect(files.get("word/document.xml")?.toString()).toContain(
      "Independent project"
    );
    expect(output.filename).toBe("PAAO_NS-TEST-12_2026-10_2026-10_draft.docx");
    expect(output.warnings).toEqual([]);
    expect(JSON.stringify(data)).toBe(before);
    const media = [...files.entries()].filter(
      ([key]) => key.startsWith("word/media/") && !key.endsWith("/")
    );
    expect(media.some(([, bytes]) => bytes.equals(png))).toBe(true);
  });

  it("monthly and LEED DOCX still export with textual attribution when both sources fail", async () => {
    mocks.object.mockRejectedValue(new Error("offline"));
    const { exportMonthlyCompilation } = await import(
      "./monthly-inspection-export"
    );
    const { buildLeedSiteReportWord } = await import(
      "./leed-site-reports-export"
    );
    const monthlyOutput = await exportMonthlyCompilation(monthly() as any);
    const documents = [
      Buffer.from(monthlyOutput.base64, "base64"),
      await buildLeedSiteReportWord(leed()),
    ];
    for (const buffer of documents) {
      const files = await unzip(buffer);
      expect(files.get("word/header1.xml")?.toString()).toContain(
        "Start Campus · North Start"
      );
      expect(files.get("word/footer1.xml")?.toString()).toContain(
        NORTHSTART_REPORT_SIGNATURE
      );
      expect(
        [...files.keys()].filter(
          key => key.startsWith("word/media/") && !key.endsWith("/")
        )
      ).toHaveLength(0);
    }
    expect(monthlyOutput.warnings).toEqual([]);
  });

  it("LEED retains all nine model sections and human decisions alongside original branding", async () => {
    const { buildLeedSiteReportWord } = await import(
      "./leed-site-reports-export"
    );
    const data = leed();
    data.content.items[0].status = "I";
    data.content.items[0].comment = "Exact human decision";
    const before = JSON.stringify(data);
    const files = await unzip(await buildLeedSiteReportWord(data));
    const xml = files.get("word/document.xml")!.toString();
    for (const section of SITE_REPORT_MODEL_FIELDS.esq.sections)
      expect(xml).toContain(section.replace(/&/g, "&amp;"));
    expect(xml).toContain("Exact human decision");
    expect(files.get("word/header1.xml")?.toString()).toContain("w:drawing");
    expect(files.get("word/footer1.xml")?.toString()).toContain("NUMPAGES");
    expect(files.get("word/footer1.xml")?.toString()).toContain(
      NORTHSTART_REPORT_SIGNATURE
    );
    expect(JSON.stringify(data)).toBe(before);
  });

  it("weekly PDF preserves weekly measures and approvals while adding brand text and not Timeline data", async () => {
    const { generateWeeklyControlPdfBuffer } = await import(
      "./weekly-control-pdf"
    );
    const input = {
      submission: {
        weekNumber: 44,
        weekYear: 2026,
        weekStartDate: "2026-10-26",
        weekEndDate: "2026-11-01",
        status: "submitted",
      },
      company: { name: "Human contractor", shortName: "GC" },
      sections: [
        {
          id: 2,
          name: "Original weekly section",
          phase: "Original phase",
          orderIndex: 1,
        },
      ],
      measures: [
        {
          id: 1,
          sectionId: 2,
          number: "64.1",
          description: "Exact weekly description",
          responsible: "EE",
          orderIndex: 1,
        },
        {
          id: 2,
          sectionId: 2,
          number: "PC-1",
          description: "Timeline must stay excluded",
          responsible: "DO",
          orderIndex: 2,
        },
      ],
      responses: [],
      evidence: [],
      reportBrand: { cobrand: null, startCampus: null },
    };
    const before = JSON.stringify(input);
    const pdf = await generateWeeklyControlPdfBuffer(input);
    const parser = new PDFParse({ data: new Uint8Array(pdf) });
    try {
      const text = (await parser.getText()).text;
      expect(text).toContain(NORTHSTART_REPORT_SIGNATURE);
      expect(text).toContain("Human contractor");
      expect(text).toContain("Exact weekly description");
      expect(text).toContain("SUBMISSÃO PARA REVISÃO");
      expect(text).not.toContain("Timeline must stay excluded");
      expect((await parser.getInfo()).total).toBe(1);
    } finally {
      await parser.destroy();
    }
    expect(JSON.stringify(input)).toBe(before);
  });

  it("emails use a North Start header and SC signature without changing addresses or invitation security", () => {
    const code = readFileSync(new URL("./email.ts", import.meta.url), "utf8");
    expect(code).toContain("${NORTHSTART_NAME}</h2>");
    expect(code).toContain(
      "${NORTHSTART_OWNER} · Equipa de Ambiente e Sustentabilidade"
    );
    expect(code).toContain("defina uma palavra-passe pessoal");
    expect(code).toContain("apoioamb@startcampus.pt");
    expect(code).toContain("https://northstart.startcampus.pt");
    expect(code).not.toContain("[Plataforma de Gestão Ambiental]");
  });

  it("RDCD branding remains optional, original and outside persisted report logos", () => {
    const code = readFileSync(
      new URL("../client/src/pages/RDCD.tsx", import.meta.url),
      "utf8"
    );
    expect(code).toContain("NORTHSTART_IMAGES.cobrandLight");
    expect(code).toContain("START_CAMPUS_REPORT_LOGO");
    expect(code).toContain("AbortSignal.timeout(2500)");
    expect(code.replace(/\s/g, "")).toContain(
      "height:Math.round((width*asset.height)/asset.width)"
    );
    expect(code).toContain(
      "const draftContent = { ...content, chapterBlocks, reportLogos, monthlyPresentation }"
    );
    expect(code).toContain("content: draftContent");
    expect(code).toContain("const coverLogos = logoRuns()");
    expect(code).not.toContain("START CAMPUS · STAND");
    expect(code).not.toContain("data:image/png;base64");
  });
});
