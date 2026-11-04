import { TRPCError } from "@trpc/server";
import { createHash } from "node:crypto";
import path from "node:path";
import yauzl from "yauzl";
import { XMLParser, XMLValidator } from "fast-xml-parser";
import { sanitizePdf } from "./file-sanitizer";
import {
  TRAINING_LIMITS,
  trainingUploadSchema,
  type TrainingTopic,
} from "../shared/standards-training";

const invalid = (
  detail = "Apresentação inválida ou insegura / Invalid or unsafe presentation."
) => new TRPCError({ code: "BAD_REQUEST", message: detail });
export function decodeTrainingUpload(input: unknown) {
  const upload = trainingUploadSchema.parse(input);
  if (
    !/^[A-Za-z0-9+/]+={0,2}$/.test(upload.base64) ||
    upload.base64.length % 4 !== 0
  )
    throw invalid();
  const bytes = Buffer.from(upload.base64, "base64");
  if (
    !bytes.length ||
    bytes.length > TRAINING_LIMITS.bytes ||
    bytes.toString("base64") !== upload.base64
  )
    throw invalid("Máximo de 12 MB / Maximum 12 MB.");
  const pdf = upload.mimeType === "application/pdf";
  if (
    pdf
      ? !upload.fileName.toLowerCase().endsWith(".pdf") ||
        bytes.subarray(0, 5).toString("ascii") !== "%PDF-"
      : !upload.fileName.toLowerCase().endsWith(".pptx") ||
        bytes.length < 4 ||
        bytes.readUInt32LE(0) !== 0x04034b50
  )
    throw invalid();
  return {
    ...upload,
    bytes,
    digest: createHash("sha256").update(bytes).digest("hex"),
  };
}

/** No files are extracted onto disk; every ZIP entry and actual stream is bounded. */
export function readTrainingPptxZip(
  bytes: Buffer
): Promise<Map<string, Buffer>> {
  return new Promise((resolve, reject) => {
    const files = new Map<string, Buffer>();
    let zip: yauzl.ZipFile | undefined,
      done = false,
      count = 0,
      total = 0;
    const timer = setTimeout(
      () => fail(invalid("Tempo de extração excedido / Extraction timed out.")),
      15000
    );
    const fail = (error: unknown) => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      zip?.close();
      reject(error instanceof TRPCError ? error : invalid());
    };
    yauzl.fromBuffer(
      bytes,
      { lazyEntries: true, validateEntrySizes: true, strictFileNames: true },
      (error, archive) => {
        if (error || !archive) return fail(error);
        zip = archive;
        archive.on("error", fail);
        archive.on("end", () => {
          if (done) return;
          done = true;
          clearTimeout(timer);
          resolve(files);
        });
        archive.on("entry", entry => {
          const name: string = entry.fileName;
          if (
            ++count > TRAINING_LIMITS.zipEntries ||
            !name ||
            name.length > 300 ||
            /[\\\x00-\x1f\x7f:%?#]/.test(name) ||
            name.startsWith("/") ||
            name.split("/").some(part => part === "." || part === "..") ||
            files.has(name)
          )
            return fail(invalid());
          if (
            (entry.generalPurposeBitFlag & 1) !== 0 ||
            ![0, 8].includes(entry.compressionMethod) ||
            ((entry.externalFileAttributes >>> 16) & 0xf000) === 0xa000
          )
            return fail(
              invalid(
                "ZIP cifrado ou não suportado / Encrypted or unsupported ZIP."
              )
            );
          if (
            /vba|activex|embeddings|oleobject|scripts?\//i.test(name) ||
            /\.(?:bin|exe|dll|js|vbs|ps1|html?|svg|docm|pptm)$/i.test(name)
          )
            return fail(
              invalid(
                "Conteúdo ativo não permitido / Active content is not allowed."
              )
            );
          if (
            entry.uncompressedSize > TRAINING_LIMITS.zipEntryBytes ||
            total + entry.uncompressedSize > TRAINING_LIMITS.zipBytes
          )
            return fail(
              invalid(
                "Limite seguro de descompressão excedido / Safe decompression limit exceeded."
              )
            );
          if (name.endsWith("/")) {
            files.set(name, Buffer.alloc(0));
            archive.readEntry();
            return;
          }
          archive.openReadStream(entry, (streamError, stream) => {
            if (streamError || !stream) return fail(streamError);
            const chunks: Buffer[] = [];
            let size = 0;
            stream.on("data", (chunk: Buffer) => {
              size += chunk.length;
              if (
                done ||
                size > TRAINING_LIMITS.zipEntryBytes ||
                total + size > TRAINING_LIMITS.zipBytes
              ) {
                stream.destroy();
                return fail(invalid());
              }
              chunks.push(chunk);
            });
            stream.on("error", fail);
            stream.on("end", () => {
              if (done) return;
              if (size !== entry.uncompressedSize) return fail(invalid());
              total += size;
              files.set(name, Buffer.concat(chunks));
              archive.readEntry();
            });
          });
        });
        archive.readEntry();
      }
    );
  });
}
const parser = new XMLParser({
  ignoreAttributes: false,
  processEntities: false,
  parseTagValue: false,
  trimValues: false,
  isArray: name =>
    ["Relationship", "Override", "Default", "p:sldId", "a:p"].includes(name),
});
export function parseTrainingXml(bytes: Buffer): any {
  const xml = bytes.toString("utf8");
  if (
    /<!(?:DOCTYPE|ENTITY)|<\s*(?:\w+:)?(?:script|oleObj)(?:\s|>)|ppaction:\/\/(?:program|macro)|javascript:|vbscript:/i.test(
      xml
    ) ||
    XMLValidator.validate(xml) !== true
  )
    throw invalid("XML inseguro ou inválido / Unsafe or invalid XML.");
  let depth = 0;
  for (const tag of xml.match(/<[^>]+>/g) ?? []) {
    if (/^<\//.test(tag)) depth -= 1;
    else if (!/^<[!?]/.test(tag) && !/\/>$/.test(tag)) depth += 1;
    if (depth > 100)
      throw invalid("XML demasiado profundo / XML nesting limit exceeded.");
  }
  return parser.parse(xml);
}
function allText(node: unknown): string[] {
  if (!node || typeof node !== "object") return [];
  if (Array.isArray(node)) return node.flatMap(allText);
  return Object.entries(node).flatMap(([key, value]) =>
    key === "a:t"
      ? [
          typeof value === "object" && value !== null
            ? String((value as any)["#text"] ?? "")
            : String(value),
        ]
      : key.startsWith("@_")
        ? []
        : allText(value)
  );
}
function paragraphs(node: unknown): string[] {
  if (!node || typeof node !== "object") return [];
  if (Array.isArray(node)) return node.flatMap(paragraphs);
  return Object.entries(node).flatMap(([key, value]) =>
    key === "a:p"
      ? (Array.isArray(value) ? value : [value]).map(item =>
          allText(item).join("")
        )
      : key.startsWith("@_")
        ? []
        : paragraphs(value)
  );
}
function topicsForText(
  texts: string[],
  source: "page" | "slide",
  position: number
): TrainingTopic[] {
  return texts.flatMap(text => {
    const cleaned = text.replace(/[\x00-\x08\x0b\x0c\x0e-\x1f]/g, "").trim();
    const parts: TrainingTopic[] = [];
    // Keep every character rather than silently truncate a long source paragraph.
    for (
      let offset = 0;
      offset < cleaned.length;
      offset += TRAINING_LIMITS.topicLength
    )
      parts.push({
        text: cleaned.slice(offset, offset + TRAINING_LIMITS.topicLength),
        source,
        position,
      });
    return parts;
  });
}
export async function extractTrainingPptx(
  bytes: Buffer
): Promise<TrainingTopic[]> {
  const files = await readTrainingPptxZip(bytes);
  const xmls = new Map<string, any>();
  for (const [name, data] of Array.from(files.entries()))
    if (/\.(?:xml|rels)$/i.test(name)) xmls.set(name, parseTrainingXml(data));
  const types = xmls.get("[Content_Types].xml")?.Types;
  if (
    !types ||
    !types.Override?.some(
      (item: any) =>
        item["@_PartName"] === "/ppt/presentation.xml" &&
        item["@_ContentType"] ===
          "application/vnd.openxmlformats-officedocument.presentationml.presentation.main+xml"
    )
  )
    throw invalid();
  for (const item of [...(types.Override ?? []), ...(types.Default ?? [])])
    if (/macro|vba|activex|oleobject|script/i.test(item["@_ContentType"] ?? ""))
      throw invalid();
  const relationships = new Map<string, Map<string, string>>();
  for (const [name, xml] of Array.from(xmls.entries()))
    if (name.endsWith(".rels")) {
      const base =
        name === "_rels/.rels"
          ? ""
          : path.posix.dirname(path.posix.dirname(name));
      const refs = new Map<string, string>();
      for (const ref of xml.Relationships?.Relationship ?? []) {
        const target = ref["@_Target"],
          id = ref["@_Id"];
        if (
          (ref["@_TargetMode"] && ref["@_TargetMode"] !== "Internal") ||
          typeof target !== "string" ||
          typeof id !== "string" ||
          refs.has(id) ||
          /[\\:%?#\x00-\x1f]/.test(target) ||
          target.startsWith("/") ||
          /vba|activex|oleobject|script|external/i.test(ref["@_Type"] ?? "")
        )
          throw invalid(
            "Relações externas ou ativas não permitidas / External or active relationships are not allowed."
          );
        const resolved = path.posix.normalize(path.posix.join(base, target));
        if (resolved.startsWith("../") || !files.has(resolved))
          throw invalid(
            "Relação interna inválida / Invalid internal relationship."
          );
        refs.set(id, resolved);
      }
      relationships.set(name, refs);
    }
  const slides = xmls.get("ppt/presentation.xml")?.["p:presentation"]?.[
    "p:sldIdLst"
  ]?.["p:sldId"];
  if (
    !Array.isArray(slides) ||
    !slides.length ||
    slides.length > TRAINING_LIMITS.pages
  )
    throw invalid("Máximo de 150 slides / Maximum 150 slides.");
  const refs = relationships.get("ppt/_rels/presentation.xml.rels");
  const topics: TrainingTopic[] = [],
    seen = new Set<string>();
  slides.forEach((slide: any, index: number) => {
    const file = refs?.get(slide["@_r:id"]);
    if (
      !file ||
      !/^ppt\/slides\/slide\d+\.xml$/.test(file) ||
      seen.has(file) ||
      !xmls.has(file)
    )
      throw invalid();
    seen.add(file);
    topics.push(
      ...topicsForText(paragraphs(xmls.get(file)), "slide", index + 1)
    );
  });
  return validateExtractedTopics(topics);
}
function validateExtractedTopics(topics: TrainingTopic[]) {
  if (!topics.length)
    throw invalid(
      "Sem texto legível; use uma apresentação pesquisável / No readable text; use a searchable presentation."
    );
  if (topics.length >= TRAINING_LIMITS.topics)
    throw invalid(
      "O conteúdo extraído deve ter até 99 tópicos para permitir pelo menos um tópico obrigatório. Divida a apresentação / Extracted content must have at most 99 topics to allow at least one required topic. Split the presentation."
    );
  return topics;
}
async function extractTrainingPdf(bytes: Buffer): Promise<TrainingTopic[]> {
  // Existing safety scanner plus escaped-name normalization; extraction never executes PDF actions.
  const normalized = Buffer.from(
    bytes
      .toString("latin1")
      .replace(/#([\da-f]{2})/gi, (_, hex) =>
        String.fromCharCode(parseInt(hex, 16))
      ),
    "latin1"
  );
  if (
    !sanitizePdf(bytes).safe ||
    !sanitizePdf(normalized).safe ||
    /\/(?:Encrypt|JS|JavaScript|Launch|EmbeddedFile|RichMedia|XFA|SubmitForm|ImportData)\b/i.test(
      normalized.toString("latin1")
    )
  )
    throw invalid(
      "PDF protegido ou com conteúdo ativo / Protected PDF or active content."
    );
  let pdf: import("pdf-parse").PDFParse | undefined;
  try {
    const { PDFParse } = await import("pdf-parse");
    pdf = new PDFParse({
      data: new Uint8Array(bytes),
      isEvalSupported: false,
      disableAutoFetch: true,
      disableStream: true,
      stopAtErrors: true,
    });
    const info = await pdf.getInfo();
    if (!info.total || info.total > TRAINING_LIMITS.pages)
      throw invalid("Máximo de 150 páginas / Maximum 150 pages.");
    const result = await pdf.getText({ pageJoiner: "\n" });
    return validateExtractedTopics(
      result.pages.flatMap(page =>
        topicsForText(page.text.split(/\n+/), "page", page.num)
      )
    );
  } catch (error) {
    if (error instanceof TRPCError) throw error;
    throw invalid(
      "PDF inválido, protegido ou sem texto; não foi efetuado OCR / Invalid, protected or unreadable PDF; OCR was not performed."
    );
  } finally {
    await pdf?.destroy().catch(() => undefined);
  }
}
export async function extractTrainingPresentation(input: unknown) {
  const upload = decodeTrainingUpload(input);
  const topics =
    upload.mimeType === "application/pdf"
      ? await extractTrainingPdf(upload.bytes)
      : await extractTrainingPptx(upload.bytes);
  return {
    bytes: upload.bytes,
    fileName: upload.fileName,
    mimeType: upload.mimeType,
    fileDigest: upload.digest,
    topics,
  };
}
