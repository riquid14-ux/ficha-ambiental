import { readSafeZipEntries } from "./safe-zip";
import { XMLValidator } from "fast-xml-parser";
import { inflateSync } from "node:zlib";

export interface SanitizeResult { safe: boolean; threats: string[]; fileType: string; }
const result = (fileType: string, threats: string[]): SanitizeResult => ({ safe: threats.length === 0, threats, fileType });
const reject = (fileType: string, message: string) => result(fileType, [message]);
const MAX_BYTES = 20 * 1024 * 1024;

/** Decode escaped PDF names, not string/stream data. This is validation, not a claim of CDR. */
function decodedPdfNames(value: string) {
  return value.replace(/\/[A-Za-z0-9_#]+/g, name => name.replace(/#([a-f0-9]{2})/gi, (_all, hex: string) => String.fromCharCode(parseInt(hex, 16))));
}
function pdfThreats(content: string): string[] {
  const threats: string[] = [];
  const name = (value: string) => new RegExp(`/${value}(?=[\\s/<>()\\[\\]{}%]|$)`, "i").test(content);
  if (name("JavaScript") || name("JS")) threats.push("PDF contém JavaScript embebido");
  if (name("Launch")) threats.push("PDF contém acção de execução de programa (Launch)");
  if (name("EmbeddedFile") && /\.exe|\.bat|\.cmd|\.ps1|\.vbs|\.scr|\.com|\.msi/i.test(content)) threats.push("PDF contém ficheiro executável embebido");
  if (name("URI") && /data:text\/html|javascript:/i.test(content)) threats.push("PDF contém URI com protocolo perigoso");
  if (name("SubmitForm")) threats.push("PDF contém formulário com submissão automática de dados");
  return threats;
}

export function sanitizePdf(buffer: Buffer): SanitizeResult {
  if (!buffer.length || buffer.length > MAX_BYTES || !/^%PDF-1\.[0-7]|^%PDF-2\.0/.test(buffer.subarray(0, 12).toString("latin1")) || !buffer.subarray(Math.max(0, buffer.length - 2048)).includes(Buffer.from("%%EOF"))) {
    return reject("PDF", "Conteúdo inválido: é necessário um ficheiro PDF completo.");
  }
  const content = buffer.toString("latin1");
  const threats = pdfThreats(decodedPdfNames(content));
  // Inspect bounded Flate object streams too. Unsupported object-stream filters
  // are rejected, not silently treated as clean. Ordinary image streams are not CDR.
  let expanded = 0;
  for (const match of Array.from(content.matchAll(/(\d+\s+\d+\s+obj\s*<<[\s\S]*?>>)\s*stream\r?\n/g))) {
    const dictionary = decodedPdfNames(match[1]);
    if (!/\/Type\s*\/ObjStm\b/.test(dictionary)) continue;
    if (!/\/Filter\s*\/FlateDecode\b/.test(dictionary)) { threats.push("PDF contém objectos comprimidos com filtro não suportado."); continue; }
    const start = (match.index ?? 0) + match[0].length;
    const end = content.indexOf("endstream", start);
    if (end < 0) { threats.push("PDF contém stream incompleto."); continue; }
    try {
      const decoded = inflateSync(buffer.subarray(start, end), { maxOutputLength: MAX_BYTES });
      expanded += decoded.length;
      if (expanded > MAX_BYTES) return reject("PDF", "PDF excede o limite de descompressão seguro.");
      threats.push(...pdfThreats(decodedPdfNames(decoded.toString("latin1"))));
    } catch { threats.push("PDF contém stream inválido ou demasiado grande."); }
  }
  return result("PDF", Array.from(new Set(threats)));
}

export async function sanitizeDocx(buffer: Buffer): Promise<SanitizeResult> {
  const threats: string[] = [];
  try {
    const entries = await readSafeZipEntries(buffer);
    if (!entries.some(entry => entry.fileName === "[Content_Types].xml") || !entries.some(entry => entry.fileName === "word/document.xml")) {
      return reject("Word", "Documento Word sem estrutura DOCX válida.");
    }
    for (const entry of entries) {
      const name = entry.fileName.toLowerCase();
      if (name.includes("vbaproject") || name.includes("vbadata")) threats.push("Documento Word contém macros VBA");
      if (name.includes("activex")) threats.push("Documento Word contém controlos ActiveX");
      if (name.includes("oleobject") || name.includes("embeddings/")) threats.push("Documento Word contém objecto embebido não permitido.");
      if (name.endsWith(".xml") || name.endsWith(".rels")) {
        const text = entry.data.toString("utf8");
        if (XMLValidator.validate(text) !== true || /<!DOCTYPE|<!ENTITY/i.test(text)) threats.push("Documento Word contém XML inválido ou entidades não permitidas.");
        if (name.endsWith(".rels") && /TargetMode\s*=\s*["']External["']/i.test(text)) threats.push("Documento Word contém ligação externa não permitida.");
      }
    }
  } catch { return reject("Word", "Documento Word inválido ou excede os limites de validação segura."); }
  return result("Word", Array.from(new Set(threats)));
}

export function sanitizeSvg(buffer: Buffer): SanitizeResult {
  const text = buffer.toString("utf8");
  const threats: string[] = [];
  if (XMLValidator.validate(text) !== true || !/<svg(?:\s|>)/i.test(text) || /<!DOCTYPE|<!ENTITY/i.test(text)) threats.push("SVG inválido ou contém entidades não permitidas.");
  if (/<script[\s>]/i.test(text)) threats.push("SVG contém tag <script> (XSS)");
  if (/\bon\w+\s*=/i.test(text)) threats.push("SVG contém event handlers");
  if (/(?:xlink:)?href\s*=\s*["']\s*(?:https?:|data:|javascript:|\/\/)/i.test(text) || /@import|url\s*\(\s*["']?\s*(?:https?:|data:|javascript:|\/\/)/i.test(text)) threats.push("SVG contém referência externa ou activa não permitida.");
  if (/<foreignObject/i.test(text)) threats.push("SVG contém foreignObject");
  return result("SVG", threats);
}

const EXTENSIONS: Record<string, string[]> = {
  "image/jpeg": ["jpg", "jpeg"], "image/png": ["png"], "image/gif": ["gif"], "image/webp": ["webp"], "image/svg+xml": ["svg"],
  "application/pdf": ["pdf"], "application/vnd.openxmlformats-officedocument.wordprocessingml.document": ["docx"],
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet": ["xlsx"], "text/plain": ["txt"], "text/csv": ["csv"],
};

/** Shared upload contract: claimed MIME+extension must match bounded, decoded content. */
export async function sanitizeFile(buffer: Buffer, mimeType: string, filename: string): Promise<SanitizeResult> {
  if (!buffer.length || buffer.length > MAX_BYTES) return reject(mimeType, "Ficheiro vazio ou excede o limite de validação segura.");
  const extensions = EXTENSIONS[mimeType];
  const extension = filename.toLowerCase().split(".").pop() ?? "";
  if (!extensions || !extensions.includes(extension)) return reject(mimeType, "Extensão ou tipo de ficheiro não permitido ou incoerente.");
  if (mimeType === "application/pdf") return sanitizePdf(buffer);
  if (mimeType === "application/vnd.openxmlformats-officedocument.wordprocessingml.document") return sanitizeDocx(buffer);
  if (mimeType === "image/svg+xml") return sanitizeSvg(buffer);
  if (mimeType.startsWith("image/")) {
    const magic = mimeType === "image/jpeg" ? buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff
      : mimeType === "image/png" ? buffer.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))
      : mimeType === "image/gif" ? /^GIF8[79]a$/.test(buffer.subarray(0, 6).toString("ascii"))
      : buffer.subarray(0, 4).toString("ascii") === "RIFF" && buffer.subarray(8, 12).toString("ascii") === "WEBP";
    if (!magic) return reject(mimeType, "Conteúdo do ficheiro não corresponde ao tipo de imagem declarado.");
    try {
      const { default: sharp } = await import("sharp");
      const image = sharp(buffer, { limitInputPixels: 40_000_000, failOn: "warning", animated: true });
      const metadata = await image.metadata();
      const expected = mimeType.slice(6) === "jpeg" ? "jpeg" : mimeType.slice(6);
      if (metadata.format !== expected || !metadata.width || !metadata.height || metadata.width * metadata.height * (metadata.pages || 1) > 40_000_000) throw new Error("Invalid image");
      // Fully decode under the same pixel bound; metadata alone is not content validation.
      await image.raw().toBuffer();
    } catch { return reject(mimeType, "Imagem inválida ou excede os limites de descodificação segura."); }
    return result(mimeType, []);
  }
  if (mimeType === "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet") {
    try {
      const entries = await readSafeZipEntries(buffer);
      if (!entries.some(entry => entry.fileName === "xl/workbook.xml") || !entries.some(entry => entry.fileName === "[Content_Types].xml")) throw new Error("Invalid XLSX");
      if (entries.some(entry => /vbaproject|activex|embeddings\//i.test(entry.fileName) || (entry.fileName.endsWith(".rels") && /TargetMode\s*=\s*["']External["']/i.test(entry.data.toString("utf8"))))) return reject("Excel", "Folha contém conteúdo activo ou ligação externa não permitida.");
      return result("Excel", []);
    } catch { return reject("Excel", "Folha de cálculo inválida ou excede os limites seguros."); }
  }
  try {
    if (buffer.includes(0) || new TextDecoder("utf-8", { fatal: true }).decode(buffer).length === 0) return reject(mimeType, "Ficheiro de texto inválido.");
  } catch { return reject(mimeType, "Ficheiro de texto inválido."); }
  return result(mimeType, []);
}
