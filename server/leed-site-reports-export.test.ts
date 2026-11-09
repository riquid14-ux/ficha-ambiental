import { beforeEach, afterEach, describe, expect, it, vi } from "vitest";
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import yauzl from "yauzl";
import sharp from "sharp";
import { XMLParser } from "fast-xml-parser";
import {
  blankSiteReportContent,
  getSiteReportTemplate,
  SITE_REPORT_MODEL_FIELDS,
  siteReportSignoffKey,
} from "../shared/leed-site-reports-templates";
import type {
  SiteReportPhoto,
  SiteReportType,
} from "../shared/leed-site-reports";

// The approved, optional report artwork has its own security/cache tests.
// Keep these tests scoped to private contractor evidence and model contents.
vi.mock("./northstart-report-brand", async importOriginal => ({
  ...(await importOriginal<typeof import("./northstart-report-brand")>()),
  getNorthStartReportBrand: vi.fn(async () => ({
    cobrand: null,
    startCampus: null,
  })),
}));
vi.mock("./storage", () => ({
  storageGet: vi.fn(),
  storageFetchObject: vi.fn(),
}));
import { storageGet, storageFetchObject } from "./storage";
import {
  buildLeedSiteReportWord,
  SITE_REPORT_PHOTO_MAX_BYTES,
} from "./leed-site-reports-export";

async function unzip(buffer: Buffer): Promise<Map<string, Buffer>> {
  return new Promise((resolve, reject) => {
    yauzl.fromBuffer(buffer, { lazyEntries: true }, (error, zip) => {
      if (error || !zip) return reject(error);
      const result = new Map<string, Buffer>();
      zip.on("error", reject);
      zip.on("end", () => resolve(result));
      zip.on("entry", entry => {
        zip.openReadStream(entry, (error, stream) => {
          if (error || !stream) return reject(error);
          const parts: Buffer[] = [];
          stream.on("error", reject);
          stream.on("data", value => parts.push(Buffer.from(value)));
          stream.on("end", () => {
            result.set(entry.fileName, Buffer.concat(parts));
            zip.readEntry();
          });
        });
      });
      zip.readEntry();
    });
  });
}
const parser = new XMLParser({ trimValues: false, parseTagValue: false });
function xmlText(xml: string) {
  return Array.from(
    xml.matchAll(/<w:t(?:\s[^>]*)?>([\s\S]*?)<\/w:t>/g),
    match => parser.parse(`<v>${match[1]}</v>`).v
  ).join("\n");
}
function input(type: SiteReportType = "esq") {
  return {
    report: {
      type,
      cadence: "monthly" as const,
      periodStart: Date.UTC(2026, 10, 1),
      periodEnd: Date.UTC(2026, 10, 30),
      reportNumber: "",
      status: "draft",
    },
    content: blankSiteReportContent(type),
    photos: [] as SiteReportPhoto[],
    projectName: "",
    companyName: "",
    leedSystem: "",
    language: "en" as const,
  };
}
function photo(change: Partial<SiteReportPhoto> = {}): SiteReportPhoto {
  return {
    id: 1,
    itemNumber: 18,
    sourceKind: "file",
    sourceId: 8,
    fileKey: "files/10/photo.png",
    url: "http://169.254.169.254/latest/meta-data",
    filename: "photo.png",
    mimeType: "image/png",
    caption: "Human caption",
    location: "Human location",
    takenAt: null,
    weekYear: 2026,
    weekNumber: 45,
    measureNumber: "64.1",
    submissionId: 10,
    ...change,
  };
}
let fetchMock: ReturnType<typeof vi.fn>;
const objectFetchMock = vi.mocked(storageFetchObject);
beforeEach(() => {
  vi.clearAllMocks();
  objectFetchMock.mockReset();
  vi.mocked(storageGet).mockReset();
  vi.mocked(storageGet).mockImplementation(async key => ({
    key,
    url: `/api/storage/object/${key}`,
  }));
  objectFetchMock.mockRejectedValue(new Error("Synthetic original unavailable"));
  fetchMock = vi.fn().mockRejectedValue(new Error("Unexpected direct network fetch in isolated test"));
  vi.stubGlobal("fetch", fetchMock);
});
afterEach(() => vi.unstubAllGlobals());

describe("nine-section LEED contractor Word export", () => {
  it.each(["esq", "iaq"] as const)(
    "exports every %s model item, field, attachment and original scope wording",
    async type => {
      const data = input(type);
      const document = await buildLeedSiteReportWord(data);
      const files = await unzip(document);
      const xml = files.get("word/document.xml")!.toString();
      const text = xmlText(xml);
      const model = SITE_REPORT_MODEL_FIELDS[type];
      let lastPosition = -1;
      for (const section of model.sections) {
        const position = text.indexOf(section);
        expect(position).toBeGreaterThan(lastPosition);
        lastPosition = position;
      }
      for (const item of getSiteReportTemplate(type).groups.flatMap(
        group => group.items
      )) {
        expect(text).toContain(item.text);
        if (item.fcRefs.length)
          expect(text).toContain(`FC ${item.fcRefs.join(", ")}`);
      }
      for (const field of [
        ...model.coverFields,
        ...model.identificationFields,
        ...model.nonConformityColumns,
        ...model.closedActionColumns,
        ...model.photoColumns,
        ...model.signoffColumns,
        ...getSiteReportTemplate(type).logColumns,
        ...getSiteReportTemplate(type).attachmentLabels,
        ...model.logSummaryLabels,
      ])
        expect(text).toContain(field);
      for (const note of [
        ...model.scopeNotes,
        model.logNote,
        model.certification,
        model.photoNote,
      ])
        expect(text).toContain(note);
      expect(text).toContain("Pending = no human decision recorded");
      expect(text).toContain("not independently validated");
      expect(text).not.toContain("SIN02 — SINES 4.0 Campus");
      expect(text).not.toContain("ZILS, Sines");
      expect(xml).toContain("w:tblHeader");
      expect(files.get("word/footer1.xml")!.toString()).toContain("NUMPAGES");
      expect(storageGet).not.toHaveBeenCalled();
      expect(objectFetchMock).not.toHaveBeenCalled();
      expect(fetchMock).not.toHaveBeenCalled();
      // Genuine blank layout artifacts only, outside the repository and live data.
      if (process.env.SITE_REPORT_LAYOUT_DIR) {
        mkdirSync(process.env.SITE_REPORT_LAYOUT_DIR, { recursive: true });
        writeFileSync(
          `${process.env.SITE_REPORT_LAYOUT_DIR}/${type}-blank.docx`,
          document
        );
      }
    }
  );

  it("preserves human decisions, notes, NC fields and signoff values without inferring from photographs", async () => {
    const data = input("iaq");
    data.content.items[0] = {
      number: 1,
      status: "I",
      comment: "Human-only assessment\nSecond line",
    };
    data.content.nonConformities[0]["Non-compliance found"] =
      "Human NC description";
    data.content.nonConformities[0]["Photo ref."] = "P001";
    data.content.closedActions[0]["Action implemented"] =
      "Human action description";
    data.content.logs[0]["AHU / unit ref."] = "Human unit reference";
    data.content.signoff[
      siteReportSignoffKey("GC — LEED representative", "Name and position")
    ] = "Human signatory";
    const before = JSON.stringify(data.content);
    const files = await unzip(await buildLeedSiteReportWord(data));
    const text = xmlText(files.get("word/document.xml")!.toString());
    for (const value of [
      "Human-only assessment",
      "Second line",
      "Human NC description",
      "P001",
      "Human action description",
      "Human unit reference",
      "Human signatory",
    ])
      expect(text).toContain(value);
    expect(JSON.stringify(data.content)).toBe(before);
    expect(data.content.items[1].status).toBe("pending");
  });

  it("adapts period columns, ESQ log heading and monthly submission intro to fortnightly cadence", async () => {
    const data = {
      ...input(),
      report: {
        ...input().report,
        cadence: "fortnightly" as const,
        periodEnd: Date.UTC(2026, 10, 15),
      },
      language: "pt" as const,
    };
    const files = await unzip(await buildLeedSiteReportWord(data));
    const text = xmlText(files.get("word/document.xml")!.toString());
    expect(text).toContain("Quinzenal");
    expect(text).toContain("Start of period");
    expect(text).toContain("PAST REPORTING PERIOD");
    expect(text).toContain("submitted fortnightly to the project team");
    expect(text).not.toContain("submitted monthly");
  });

  it("does not contain HTTP image relationships or code that queries a DCAPE timeline", () => {
    const code = readFileSync(
      new URL("./leed-site-reports-export.ts", import.meta.url),
      "utf8"
    );
    expect(code).not.toContain("fetch(photo.url");
    expect(code).not.toContain("fetch(first.url");
    expect(code).not.toContain("weeklySubmissions");
    expect(code).not.toContain("dcapeTimeline");
    expect(code).toContain('redirect: "error"');
  });
});

describe("bounded private image embedding and explicit provenance", () => {
  it.each(["png", "jpeg", "webp", "gif"] as const)(
    "decodes %s privately, keeps unknown capture date unknown and all references/captions/locations",
    async format => {
      const original = await sharp({
        create: { width: 4, height: 2, channels: 3, background: "#126647" },
      })
        [format]()
        .toBuffer();
      objectFetchMock.mockImplementation(
        async () => new Response(new Uint8Array(original))
      );
      const data = input();
      data.photos = [
        photo({ mimeType: `image/${format}` }),
        photo({
          id: 2,
          itemNumber: 50,
          caption: "Second human caption",
          location: "Second location",
        }),
      ];
      const files = await unzip(await buildLeedSiteReportWord(data));
      const media = Array.from(files.keys()).filter(
        key => key.startsWith("word/media/") && key.endsWith("/") === false
      );
      expect(media).toHaveLength(1);
      expect(objectFetchMock).toHaveBeenCalledTimes(1);
      expect(objectFetchMock).toHaveBeenCalledWith("files/10/photo.png", {
        signal: expect.any(AbortSignal),
        redirect: "error",
      });
      expect(fetchMock).not.toHaveBeenCalled();
      expect(storageGet).toHaveBeenCalledWith("files/10/photo.png");
      const text = xmlText(files.get("word/document.xml")!.toString());
      for (const expected of [
        "P001",
        "Human caption",
        "Human location",
        "Second human caption",
        "Second location",
        "Item 18",
        "Item 50",
        "FC Ref. 64.1, 64.2",
        "2026-W45",
        "Source measure: 64.1",
        "Submission #10",
        "Date: —",
      ])
        expect(text).toContain(expected);
      expect(text).not.toContain("169.254");
      expect(text).not.toContain("Original not embedded");
      const relationships = files
        .get("word/_rels/document.xml.rels")!
        .toString();
      expect(relationships).not.toContain('TargetMode="External"');
    }
  );

  it.each([
    "http://127.0.0.1/p.png",
    "files/../private.png",
    "/etc/passwd",
    "data:image/png;base64,aA==",
    "files//p.png",
  ])("does not fetch an unsafe file key %s", async fileKey => {
    const data = input();
    data.photos = [photo({ fileKey })];
    const files = await unzip(await buildLeedSiteReportWord(data));
    expect(storageGet).not.toHaveBeenCalled();
    expect(objectFetchMock).not.toHaveBeenCalled();
    expect(fetchMock).not.toHaveBeenCalled();
    expect(xmlText(files.get("word/document.xml")!.toString())).toContain(
      "Original not embedded"
    );
  });

  it.each(["image/svg+xml", "application/pdf", "text/html"])(
    "never fetches or embeds unsupported MIME %s",
    async mimeType => {
      const data = input();
      data.photos = [photo({ mimeType })];
      const files = await unzip(await buildLeedSiteReportWord(data));
      expect(objectFetchMock).not.toHaveBeenCalled();
      expect(fetchMock).not.toHaveBeenCalled();
      expect(
        Array.from(files.keys()).filter(
          key => key.startsWith("word/media/") && key.endsWith("/") === false
        )
      ).toHaveLength(0);
    }
  );

  it("preserves inventory while visibly rejecting MIME mismatch, invalid raster and unavailable originals", async () => {
    const jpeg = await sharp({
      create: { width: 4, height: 2, channels: 3, background: "#126647" },
    })
      .jpeg()
      .toBuffer();
    objectFetchMock
      .mockResolvedValueOnce(new Response(new Uint8Array(jpeg)))
      .mockResolvedValueOnce(new Response("not an image"))
      .mockResolvedValueOnce(new Response(null, { status: 404 }));
    const data = input();
    data.photos = [
      photo(),
      photo({ id: 2, fileKey: "files/10/b.png" }),
      photo({ id: 3, fileKey: "files/10/c.png" }),
    ];
    const files = await unzip(await buildLeedSiteReportWord(data));
    const text = xmlText(files.get("word/document.xml")!.toString());
    expect(text.match(/Original not embedded/g)).toHaveLength(3);
    expect(text).toContain("P003");
    expect(text).toContain("Human location");
    expect(
      Array.from(files.keys()).filter(
        key => key.startsWith("word/media/") && key.endsWith("/") === false
      )
    ).toHaveLength(0);
  });

  it("cancels oversized declared image bodies without reading them", async () => {
    const cancel = vi.fn().mockResolvedValue(undefined);
    const getReader = vi.fn();
    objectFetchMock.mockResolvedValue({
      ok: true,
      body: { cancel, getReader },
      headers: new Headers({
        "content-length": String(SITE_REPORT_PHOTO_MAX_BYTES + 1),
      }),
    } as unknown as Response);
    const data = input();
    data.photos = [photo()];
    const files = await unzip(await buildLeedSiteReportWord(data));
    expect(cancel).toHaveBeenCalledOnce();
    expect(getReader).not.toHaveBeenCalled();
    expect(xmlText(files.get("word/document.xml")!.toString())).toContain(
      "Original not embedded"
    );
  });

  it("bounds streamed bytes even without a content-length header", async () => {
    const cancel = vi.fn().mockResolvedValue(undefined);
    const read = vi
      .fn()
      .mockResolvedValue({ done: false, value: new Uint8Array(1024 * 1024) });
    objectFetchMock.mockResolvedValue({
      ok: true,
      headers: new Headers(),
      body: { getReader: () => ({ read, cancel }) },
    } as unknown as Response);
    const data = input();
    data.photos = [photo()];
    const files = await unzip(await buildLeedSiteReportWord(data));
    expect(read).toHaveBeenCalledTimes(6);
    expect(cancel).toHaveBeenCalledOnce();
    expect(xmlText(files.get("word/document.xml")!.toString())).toContain(
      "Original not embedded"
    );
  });

  it("retains all photo inventory when the 120-original editorial limit is reached", async () => {
    const png = await sharp({
      create: { width: 4, height: 2, channels: 3, background: "#126647" },
    })
      .png()
      .toBuffer();
    objectFetchMock.mockImplementation(async () => new Response(new Uint8Array(png)));
    const data = input();
    data.photos = Array.from({ length: 121 }, (_, id) =>
      photo({ id, fileKey: `files/10/p${id}.png`, filename: `p${id}.png` })
    );
    const files = await unzip(await buildLeedSiteReportWord(data));
    expect(objectFetchMock).toHaveBeenCalledTimes(120);
    expect(fetchMock).not.toHaveBeenCalled();
    const text = xmlText(files.get("word/document.xml")!.toString());
    expect(text).toContain("P121");
    expect(text).toContain("p120.png");
    expect(text).toContain("Original not embedded — editorial limit");
  }, 15000);

  it("rejects model-mismatched items/photos and invalid periods before fetching", async () => {
    const data = input("iaq");
    data.photos = [photo({ itemNumber: 50 })];
    await expect(buildLeedSiteReportWord(data)).rejects.toThrow(
      "does not belong"
    );
    await expect(
      buildLeedSiteReportWord({
        ...input(),
        report: { ...input().report, periodStart: NaN },
      })
    ).rejects.toThrow("Invalid reporting period");
    expect(objectFetchMock).not.toHaveBeenCalled();
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
