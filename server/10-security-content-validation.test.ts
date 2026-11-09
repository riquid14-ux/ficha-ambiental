import { describe, expect, it } from "vitest";
import sharp from "sharp";
import { ZipArchive } from "archiver";
import { sanitizeFile, sanitizePdf } from "./file-sanitizer";
import { canReadPrivateResources, hasConfiguredModule } from "./private-resource-access";
import { deflateSync } from "node:zlib";

async function docx(entries: Record<string, string>) {
  const zip = new ZipArchive({ zlib: { level: 5 } });
  const chunks: Buffer[] = [];
  zip.on("data", chunk => chunks.push(Buffer.from(chunk)));
  for (const [name, text] of Object.entries(entries)) zip.append(text, { name });
  await zip.finalize();
  return Buffer.concat(chunks);
}

describe("10-security validação de conteúdo e ACLs", () => {
  it("aceita PNG/JPEG sintéticos completos e recusa truncados/MIME/extensão trocados", async () => {
    const png = await sharp({ create: { width: 2, height: 2, channels: 3, background: "white" } }).png().toBuffer();
    const jpg = await sharp({ create: { width: 2, height: 2, channels: 3, background: "white" } }).jpeg().toBuffer();
    expect((await sanitizeFile(png, "image/png", "synthetic.png")).safe).toBe(true);
    expect((await sanitizeFile(jpg, "image/jpeg", "synthetic.jpg")).safe).toBe(true);
    expect((await sanitizeFile(png.subarray(0, 4), "image/png", "synthetic.png")).safe).toBe(false);
    expect((await sanitizeFile(png, "image/jpeg", "synthetic.jpg")).safe).toBe(false);
    expect((await sanitizeFile(png, "image/png", "synthetic.html")).safe).toBe(false);
  });

  it("aceita DOCX estrutural mínimo e recusa macros/rel externo/ZIP inválido", async () => {
    const base = { "[Content_Types].xml": '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"/>', "word/document.xml": '<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body/></w:document>' };
    expect((await sanitizeFile(await docx(base), "application/vnd.openxmlformats-officedocument.wordprocessingml.document", "synthetic.docx")).safe).toBe(true);
    expect((await sanitizeFile(await docx({ ...base, "word/vbaProject.bin": "SYNTHETIC" }), "application/vnd.openxmlformats-officedocument.wordprocessingml.document", "synthetic.docx")).safe).toBe(false);
    expect((await sanitizeFile(await docx({ ...base, "word/_rels/document.xml.rels": '<Relationships><Relationship Target="https://external.example.invalid/" TargetMode="External"/></Relationships>' }), "application/vnd.openxmlformats-officedocument.wordprocessingml.document", "synthetic.docx")).safe).toBe(false);
  });

  it("recusa JavaScript PDF em object stream Flate e aceita PDF simples não activo", () => {
    const raw = deflateSync(Buffer.from("1 0 <</S/Java#53cript/J#53(synthetic)>>"));
    const pdf = Buffer.concat([Buffer.from(`%PDF-1.7\n1 0 obj<</Type/ObjStm /Filter/FlateDecode /Length ${raw.length}>>stream\n`), raw, Buffer.from("\nendstream\nendobj\n%%EOF")]);
    expect(sanitizePdf(pdf).safe).toBe(false);
    expect(sanitizePdf(Buffer.from("%PDF-1.4\n1 0 obj<</Type/Catalog>>endobj\n%%EOF")).safe).toBe(true);
  });

  it("SVG externo/entidades e texto UTF8 inválido falham fechado", async () => {
    expect((await sanitizeFile(Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><rect width="2" height="2"/></svg>'), "image/svg+xml", "synthetic.svg")).safe).toBe(true);
    expect((await sanitizeFile(Buffer.from('<svg><image href="https://external.example.invalid/a"/></svg>'), "image/svg+xml", "synthetic.svg")).safe).toBe(false);
    expect((await sanitizeFile(Buffer.from([255, 254]), "text/plain", "synthetic.txt")).safe).toBe(false);
    expect((await sanitizeFile(Buffer.from("synthetic,value\n1,2"), "text/csv", "synthetic.csv")).safe).toBe(true);
  });

  it("gate conta e configuração ACL inválida recusam; null legado e configuração válida conservam acesso", () => {
    expect(canReadPrivateResources({ accountStatus: "active", createdAt: new Date(), totpEnabled: 0 })).toBe(true);
    expect(canReadPrivateResources({ accountStatus: "active", mustChangePassword: 1 })).toBe(false);
    expect(canReadPrivateResources({ accountStatus: "active", createdAt: "2020-01-01", totpEnabled: 0 })).toBe(false);
    expect(hasConfiguredModule(null, "ficha")).toBe(true);
    expect(hasConfiguredModule('["ficha"]', "ficha")).toBe(true);
    expect(hasConfiguredModule('["kpi"]', "ficha")).toBe(false);
    expect(hasConfiguredModule("{broken", "ficha")).toBe(false);
  });
});
