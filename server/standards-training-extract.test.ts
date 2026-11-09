import { PassThrough } from "node:stream";
import { ZipArchive } from "archiver";
import { beforeEach, describe, expect, it, vi } from "vitest";
const mocks = vi.hoisted(() => ({
  parser: vi.fn(),
  info: vi.fn(),
  text: vi.fn(),
  destroy: vi.fn(),
}));
vi.mock("pdf-parse", () => ({
  PDFParse: class {
    constructor(options: unknown) { mocks.parser(options); }
    getInfo = mocks.info;
    getText = mocks.text;
    destroy = mocks.destroy;
  },
}));
import {
  decodeTrainingUpload,
  extractTrainingPresentation,
  extractTrainingPptx,
  parseTrainingXml,
  readTrainingPptxZip,
} from "./standards-training-extract";
import { TRAINING_LIMITS } from "../shared/standards-training";
async function zip(files: Record<string, string>) {
  const stream = new PassThrough(),
    chunks: Buffer[] = [];
  stream.on("data", chunk => chunks.push(chunk));
  const finished = new Promise<Buffer>((resolve, reject) => {
    stream.on("end", () => resolve(Buffer.concat(chunks)));
    stream.on("error", reject);
  });
  const archive = new ZipArchive({ zlib: { level: 1 } });
  archive.on("error", error => stream.destroy(error));
  archive.pipe(stream);
  for (const [name, content] of Object.entries(files))
    archive.append(content, { name });
  await archive.finalize();
  return finished;
}
// One searchable page, complete objects/xref/trailer and no real document data.
function syntheticPdf(catalogEntries = "") {
  const stream = "BT /F1 12 Tf 72 720 Td (Synthetic training fixture) Tj ET\n";
  const objects = [
    `<< /Type /Catalog /Pages 2 0 R ${catalogEntries} >>`,
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 5 0 R >> >> /Contents 4 0 R >>",
    `<< /Length ${Buffer.byteLength(stream)} >>\nstream\n${stream}endstream`,
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
  ];
  let content = "%PDF-1.4\n";
  const offsets = objects.map((object, index) => {
    const offset = Buffer.byteLength(content);
    content += `${index + 1} 0 obj\n${object}\nendobj\n`;
    return offset;
  });
  const xref = Buffer.byteLength(content);
  content += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  content += offsets.map(offset => `${String(offset).padStart(10, "0")} 00000 n \n`).join("");
  content += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return Buffer.from(content);
}
function pptxFiles() {
  return {
    "[Content_Types].xml":
      '<Types><Override PartName="/ppt/presentation.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.presentation.main+xml"/></Types>',
    "ppt/presentation.xml":
      '<p:presentation xmlns:p="p" xmlns:r="r"><p:sldIdLst><p:sldId r:id="rId2"/><p:sldId r:id="rId1"/></p:sldIdLst></p:presentation>',
    "ppt/_rels/presentation.xml.rels":
      '<Relationships><Relationship Id="rId1" Target="slides/slide1.xml"/><Relationship Id="rId2" Target="slides/slide2.xml"/></Relationships>',
    "ppt/slides/slide1.xml":
      '<p:sld xmlns:p="p" xmlns:a="a"><p:cSld><a:p><a:r><a:t>Second ordered slide</a:t></a:r></a:p></p:cSld></p:sld>',
    "ppt/slides/slide2.xml":
      '<p:sld xmlns:p="p" xmlns:a="a"><p:cSld><a:p><a:r><a:t>First ordered </a:t></a:r><a:r><a:t>slide</a:t></a:r></a:p><a:p><a:r><a:t>Another factual paragraph</a:t></a:r></a:p></p:cSld></p:sld>',
  };
}
beforeEach(() => {
  vi.clearAllMocks();
  mocks.destroy.mockResolvedValue(undefined);
  mocks.info.mockResolvedValue({ total: 2 });
  mocks.text.mockResolvedValue({
    pages: [
      { num: 1, text: "Synthetic page one\nMandatory source content" },
      { num: 2, text: "Synthetic page two" },
    ],
  });
});
describe("training uploads", () => {
  it("strictly bounds MIME, extension, signature, canonical base64 and decoded size", () => {
    const upload = {
      fileName: "training.pdf",
      mimeType: "application/pdf",
      base64: syntheticPdf().toString("base64"),
    };
    expect(decodeTrainingUpload(upload).bytes).toEqual(syntheticPdf());
    for (const change of [
      { fileName: "training.pptx" },
      { fileName: "../training.pdf" },
      { mimeType: "text/html" },
      { base64: "http://127.0.0.1" },
      { base64: Buffer.from("wrong signature").toString("base64") },
      { base64: upload.base64 + "\n" },
    ])
      expect(() => decodeTrainingUpload({ ...upload, ...change })).toThrow();
    expect(() =>
      decodeTrainingUpload({
        ...upload,
        base64: Buffer.alloc(TRAINING_LIMITS.bytes + 1).toString("base64"),
      })
    ).toThrow();
  });
  it("rejects invalid, encrypted and oversized PPTX uploads without extracting to disk", async () => {
    await expect(
      readTrainingPptxZip(Buffer.from("not a zip"))
    ).rejects.toThrow();
    const bytes = await zip({ "a.xml": "safe" });
    const encrypted = Buffer.from(bytes),
      local = encrypted.indexOf(Buffer.from([0x50, 0x4b, 0x03, 0x04])),
      central = encrypted.indexOf(Buffer.from([0x50, 0x4b, 0x01, 0x02]));
    encrypted.writeUInt16LE(encrypted.readUInt16LE(local + 6) | 1, local + 6);
    encrypted.writeUInt16LE(
      encrypted.readUInt16LE(central + 8) | 1,
      central + 8
    );
    await expect(readTrainingPptxZip(encrypted)).rejects.toThrow();
    const tooBig = await zip({
      "huge.xml": "a".repeat(TRAINING_LIMITS.zipEntryBytes + 1),
    });
    await expect(readTrainingPptxZip(tooBig)).rejects.toThrow();
  });
  it("rejects too many entries and macros/embedded objects/ActiveX/scripts", async () => {
    const many = Object.fromEntries(
      Array.from({ length: 1001 }, (_, index) => [`entry${index}.xml`, "x"])
    );
    await expect(readTrainingPptxZip(await zip(many))).rejects.toThrow();
    for (const name of [
      "ppt/vbaProject.bin",
      "ppt/activeX/control.xml",
      "ppt/embeddings/file.xlsx",
      "ppt/scripts/payload.js",
    ])
      await expect(
        readTrainingPptxZip(await zip({ ...pptxFiles(), [name]: "synthetic" }))
      ).rejects.toThrow();
  });
});
describe("safe deterministic XML extraction", () => {
  it("rejects DTD/entities rather than expand them", () => {
    expect(() =>
      parseTrainingXml(
        Buffer.from(
          '<!DOCTYPE x [<!ENTITY e SYSTEM "http://127.0.0.1">]><x>&e;</x>'
        )
      )
    ).toThrow();
    expect(() =>
      parseTrainingXml(Buffer.from("<x><script>bad</script></x>"))
    ).toThrow();
    expect(() =>
      parseTrainingXml(Buffer.from('<x action="ppaction://macro?name=Run"/>'))
    ).toThrow();
    expect(() =>
      parseTrainingXml(Buffer.from("<x>".repeat(101) + "</x>".repeat(101)))
    ).toThrow();
  });
  it("reads paragraph text and actual presentation slide order, not filenames", async () => {
    expect(await extractTrainingPptx(await zip(pptxFiles()))).toEqual([
      { text: "First ordered slide", source: "slide", position: 1 },
      { text: "Another factual paragraph", source: "slide", position: 1 },
      { text: "Second ordered slide", source: "slide", position: 2 },
    ]);
  });
  it("refuses all external relationships including schema hosts and protocol-relative URLs", async () => {
    for (const target of [
      "https://schemas.microsoft.com/test",
      "//example.invalid",
      "file:///tmp/test",
      "http://127.0.0.1",
      "https://example.invalid",
    ]) {
      const files = pptxFiles();
      files["ppt/_rels/presentation.xml.rels"] =
        `<Relationships><Relationship Id="rId1" Target="${target}" TargetMode="External"/></Relationships>`;
      await expect(extractTrainingPptx(await zip(files))).rejects.toThrow();
    }
  });
  it("refuses nonexistent internal relations, invalid type, duplicate slides and unreadable sources", async () => {
    const missing = pptxFiles();
    delete (missing as any)["ppt/slides/slide2.xml"];
    await expect(extractTrainingPptx(await zip(missing))).rejects.toThrow();
    const macro = pptxFiles();
    macro["[Content_Types].xml"] = macro["[Content_Types].xml"].replace(
      "presentation.main+xml",
      "macroEnabled.main+xml"
    );
    await expect(extractTrainingPptx(await zip(macro))).rejects.toThrow();
    const duplicate = pptxFiles();
    duplicate["ppt/presentation.xml"] = duplicate[
      "ppt/presentation.xml"
    ].replace("rId1", "rId2");
    await expect(extractTrainingPptx(await zip(duplicate))).rejects.toThrow();
    const empty = pptxFiles();
    empty["ppt/slides/slide1.xml"] = "<x/>";
    empty["ppt/slides/slide2.xml"] = "<x/>";
    await expect(extractTrainingPptx(await zip(empty))).rejects.toThrow();
  });
});
describe("sanitized PDF extraction", () => {
  const upload = (bytes = syntheticPdf()) => ({
    fileName: "training.pdf",
    mimeType: "application/pdf",
    base64: bytes.toString("base64"),
  });
  it("keeps every paragraph with source page and destroys parser", async () => {
    const result = await extractTrainingPresentation(upload());
    expect(result.topics).toEqual([
      { text: "Synthetic page one", source: "page", position: 1 },
      { text: "Mandatory source content", source: "page", position: 1 },
      { text: "Synthetic page two", source: "page", position: 2 },
    ]);
    expect(result.bytes).toEqual(syntheticPdf());
    expect(mocks.parser).toHaveBeenCalledWith({
      data: new Uint8Array(syntheticPdf()),
      isEvalSupported: false,
      disableAutoFetch: true,
      disableStream: true,
      stopAtErrors: true,
    });
    expect(mocks.destroy).toHaveBeenCalledTimes(1);
  });
  it("does not silently truncate source paragraphs exceeding 1000 chars", async () => {
    const text = "x".repeat(1700);
    mocks.text.mockResolvedValue({ pages: [{ num: 1, text }] });
    const result = await extractTrainingPresentation(upload());
    expect(result.topics.map(item => item.text).join("")).toBe(text);
  });
  it("refuses active, escaped active and protected PDF before parsing", async () => {
    for (const active of [
      "/JavaScript (attack)",
      "/J#61vaScript (attack)",
      "/JS()",
      "/Encrypt 1 0 R",
      "/EmbeddedFile 1 0 R",
      "/Launch 1 0 R",
    ])
      await expect(
        extractTrainingPresentation(upload(syntheticPdf(active)))
      ).rejects.toMatchObject({
        code: "BAD_REQUEST",
        message: "PDF protegido ou com conteúdo ativo / Protected PDF or active content.",
      });
    expect(mocks.parser).not.toHaveBeenCalled();
    expect(mocks.info).not.toHaveBeenCalled();
    expect(mocks.destroy).not.toHaveBeenCalled();
  });
  it("rejects incomplete PDFs before constructing the parser", async () => {
    for (const bytes of [
      Buffer.from("%PDF-synthetic"),
      Buffer.from("%PDF-1.4\n1 0 obj\n<< /Type /Catalog >>\nendobj\n"),
    ]) {
      await expect(extractTrainingPresentation(upload(bytes))).rejects.toMatchObject({ code: "BAD_REQUEST" });
    }
    expect(mocks.parser).not.toHaveBeenCalled();
    expect(mocks.info).not.toHaveBeenCalled();
  });
  it("refuses scans, excessive pages/topics and destroys parser on failures", async () => {
    mocks.text.mockResolvedValue({ pages: [{ num: 1, text: "" }] });
    await expect(extractTrainingPresentation(upload())).rejects.toThrow();
    mocks.info.mockResolvedValue({ total: 151 });
    await expect(extractTrainingPresentation(upload())).rejects.toThrow();
    mocks.info.mockResolvedValue({ total: 1 });
    mocks.text.mockResolvedValue({
      pages: [{ num: 1, text: Array(100).fill("paragraph").join("\n") }],
    });
    await expect(extractTrainingPresentation(upload())).rejects.toThrow();
    expect(mocks.destroy).toHaveBeenCalledTimes(3);
  });
});
