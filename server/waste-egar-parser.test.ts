import { describe, expect, it, vi } from "vitest";
import { wasteEgarPrefill } from "../shared/waste-egar";
import {
  parseEgarDate,
  parseEgarMass,
  parseWasteEgarPdf,
  parseWasteEgarText,
} from "./waste-egar-parser";
import {
  SYNTHETIC_APA_LAYOUT,
  SYNTHETIC_EGAR_EXPECTED,
  SYNTHETIC_EGAR_TEXT,
  SYNTHETIC_MINIMAL_EGAR,
} from "./fixtures/waste-egar.synthetic";

// No router, DB, archive, or AI imports. All entity names/numbers are explicitly fabricated.
describe("e-GAR deterministic synthetic extraction", () => {
  it("handles the observed APA two-column layout and transport table with fabricated values", () => {
    const result = parseWasteEgarText(SYNTHETIC_APA_LAYOUT);
    expect(result.fields.number.value).toBe("SYNTH-2026-003");
    expect(result.fields.code.value).toBe("SYNTH-CHECK-003");
    expect(result.fields.quantity).toMatchObject({
      value: "1.05",
      basis: "corrected",
    });
    expect(result.fields.lerCode).toMatchObject({
      value: "170101",
      basis: "corrected",
    });
    expect(result.fields.designation.value).toBe("Betão sintético");
    expect(result.fields.transportDate.value).toBe("2026-11-02");
    expect(result.fields.issueDate.value).toBeNull();
    expect(result.fields.producerName.value).toBe("Produtor Sintético A");
    expect(result.fields.producerApa.value).toBe("APA00000001");
    expect(result.fields.transporterName.value).toBe("Transporte Sintético B");
    expect(result.fields.recipientApa.value).toBe("APA00000003");
    expect(result.fields.transporterApa.value).toBeNull();
    expect(wasteEgarPrefill(result)).toMatchObject({
      quantity: "1.05",
      lerCode: "170101",
    });
    expect(wasteEgarPrefill(result)).not.toHaveProperty("correctedQuantity");
  });
  it("does not arbitrarily select a transporter/date from multiple transport rows", () => {
    const text = SYNTHETIC_APA_LAYOUT.replace(
      "               OPERADOR DE GESTÃO DE RESÍDUOS",
      "           2         000000004               Transporte Sintético D        ZZ-SYN-00                   2026/11/03                            09:30\n               OPERADOR DE GESTÃO DE RESÍDUOS"
    );
    const result = parseWasteEgarText(text);
    expect(result.fields.transportDate.status).toBe("conflict");
    expect(result.fields.transporterName.status).toBe("conflict");
    expect(wasteEgarPrefill(result)).toBeNull();
  });
  it("matches all manual labels in the synthetic correction fixture", () => {
    const result = parseWasteEgarText(SYNTHETIC_EGAR_TEXT);
    for (const [key, expected] of Object.entries(SYNTHETIC_EGAR_EXPECTED))
      expect(result.fields[key as keyof typeof result.fields].value, key).toBe(
        expected
      );
    expect(result.readyForPrefill).toBe(true);
    expect(result.requiresReview).toBe(true);
  });
  it("selects transport date rather than issue date for the editor and reporting month/year", () => {
    const extraction = parseWasteEgarText(SYNTHETIC_EGAR_TEXT);
    const draft = wasteEgarPrefill(extraction)!;
    expect(draft).toMatchObject({
      date: "2026-11-02",
      month: 11,
      year: 2026,
      egarId: "SYNTH-2026-0001",
    });
    expect(extraction.fields.issueDate.value).toBe("2026-10-30");
    expect(draft).not.toHaveProperty("code");
    expect(draft).not.toHaveProperty("companyId");
    expect(draft).not.toHaveProperty("destination");
  });
  it("never substitutes issue date for a missing transport date", () => {
    const result = parseWasteEgarText(
      SYNTHETIC_MINIMAL_EGAR.replace("Data de transporte: 02/11/2026\n", "")
    );
    expect(result.fields.transportDate.status).toBe("missing");
    expect(result.fields.issueDate.value).toBe("2026-10-30");
    expect(wasteEgarPrefill(result)).toBeNull();
  });
  it("corrected LER and mass win over initial LER and estimated/received mass, retaining provenance", () => {
    const result = parseWasteEgarText(SYNTHETIC_EGAR_TEXT);
    expect(result.fields.lerCode.basis).toBe("corrected");
    expect(result.fields.quantity.basis).toBe("corrected");
    expect(
      result.fields.quantity.candidates.map(c => [c.value, c.basis, c.unit])
    ).toEqual([
      ["1.25", "estimated", "kg"],
      ["1.1", "received", "kg"],
      ["1.05", "corrected", "kg"],
    ]);
    expect(result.fields.lerCode.candidates[1]).toMatchObject({
      page: 2,
      label: "Código LER",
      raw: "17 01 01",
    });
    expect(wasteEgarPrefill(result)).toMatchObject({
      quantity: "1.05",
      lerCode: "170101",
    });
  });
  it("received quantity wins over estimate and corrected zero is not dropped", () => {
    const received = parseWasteEgarText(
      SYNTHETIC_MINIMAL_EGAR + "Quantidade recebida (kg): 1100\n"
    );
    expect(received.fields.quantity).toMatchObject({
      value: "1.1",
      basis: "received",
    });
    const zero = parseWasteEgarText(
      SYNTHETIC_MINIMAL_EGAR + "Quantidade corrigida (kg): 0\n"
    );
    expect(wasteEgarPrefill(zero)).toMatchObject({ quantity: "0" });
  });
  it("does not fallback to initial quantity or LER when correction is invalid", () => {
    const invalidMass = parseWasteEgarText(
      SYNTHETIC_MINIMAL_EGAR + "Quantidade corrigida: ilegível\n"
    );
    expect(invalidMass.fields.quantity).toMatchObject({
      value: null,
      status: "invalid",
      basis: "corrected",
    });
    expect(wasteEgarPrefill(invalidMass)).toBeNull();
    const invalidLer = parseWasteEgarText(
      SYNTHETIC_MINIMAL_EGAR + "Código LER corrigido: 17010\n"
    );
    expect(invalidLer.fields.lerCode).toMatchObject({
      value: null,
      status: "invalid",
    });
  });
  it("an explicitly blank correction is absent rather than a manufactured zero", () => {
    const result = parseWasteEgarText(
      SYNTHETIC_MINIMAL_EGAR + "Quantidade corrigida (kg): —\n"
    );
    expect(result.fields.quantity).toMatchObject({
      value: "1.25",
      basis: "estimated",
    });
  });
  it("pending proposals require review and never overwrite the initial data", () => {
    for (const heading of [
      "Correções",
      "Correções: pendente",
      "Proposta de correção",
    ]) {
      const result = parseWasteEgarText(
        SYNTHETIC_MINIMAL_EGAR +
          `${heading}\nCódigo LER: 17 01 01\nQuantidade (kg): 1050\n`
      );
      expect(result.fields.lerCode.status).toBe("pending");
      expect(result.fields.quantity.status).toBe("pending");
      expect(result.warnings).toContain("pending_correction");
      expect(wasteEgarPrefill(result)).toBeNull();
    }
  });
  it("accepts explicit correction confirmation and never reuses the wrong initial designation", () => {
    const result = parseWasteEgarText(
      SYNTHETIC_MINIMAL_EGAR +
        "Correções\nEstado da correção: aceite\nCódigo LER: 17 01 01\nQuantidade (kg): 1050\n"
    );
    expect(result.fields.lerCode).toMatchObject({
      value: "170101",
      basis: "corrected",
    });
    expect(result.fields.designation.value).toBeNull();
    expect(result.fields.designation.candidates[0].raw).toBe(
      "Resíduo sintético"
    );
    expect(result.warnings).toContain("initial_designation_not_reused");
  });
  it("conflicting equally ranked corrections or guide numbers are never guessed", () => {
    const result = parseWasteEgarText(
      SYNTHETIC_EGAR_TEXT + "Quantidade corrigida (kg): 1000\n"
    );
    expect(result.fields.quantity.status).toBe("conflict");
    expect(result.warnings).toContain("conflicting_values");
    expect(wasteEgarPrefill(result)).toBeNull();
    expect(
      parseWasteEgarText(SYNTHETIC_MINIMAL_EGAR + "Número e-GAR: SYNTH-OTHER\n")
        .fields.number.status
    ).toBe("conflict");
  });
  it("does not confuse guide identifier/access code, NIF, APA codes, or entity roles", () => {
    const result = parseWasteEgarText(SYNTHETIC_EGAR_TEXT);
    expect(result.fields.number.value).not.toBe(result.fields.code.value);
    expect(wasteEgarPrefill(result)).toMatchObject({
      operatorTransport: "Transporte Sintético B",
      operatorTransportAPA: "SYNTH-APA-T",
      operatorReception: "Receção Sintética C",
      operatorReceptionAPA: "SYNTH-APA-R",
    });
    const explicit = parseWasteEgarText(
      SYNTHETIC_MINIMAL_EGAR +
        "Nome do transportador: Transporte Sintético D\nNIF do destinatário: 000000004\nCódigo APA do produtor: SYNTH-P\n"
    );
    expect(explicit.fields.transporterName.value).toBe(
      "Transporte Sintético D"
    );
    expect(explicit.fields.recipientNif.value).toBe("000000004");
    expect(explicit.fields.producerApa.value).toBe("SYNTH-P");
  });
  it("preserves leading LER zeros and the hazardous marker without inferring catalogue legality", () => {
    const result = parseWasteEgarText(
      SYNTHETIC_MINIMAL_EGAR.replace("17 09 04", "08 01 11*")
    );
    expect(result.fields.lerCode.value).toBe("080111");
    expect(result.fields.lerCode.candidates[0].hazardous).toBe(true);
  });
  it("supports value on the next line and identical repeated headers, not prose guesses", () => {
    const result = parseWasteEgarText(
      SYNTHETIC_MINIMAL_EGAR.replace(
        "Número e-GAR: SYNTH-2026-0002",
        "Número e-GAR:\nSYNTH-2026-0002"
      ) + "\fNúmero e-GAR: SYNTH-2026-0002\n"
    );
    expect(result.fields.number).toMatchObject({
      value: "SYNTH-2026-0002",
      status: "extracted",
    });
    const prose = parseWasteEgarText(
      "Relatório menciona e-GAR e data de transporte 02/11/2026; peso 1200 kg; LER 170101."
    );
    expect(prose.fields.quantity.status).toBe("missing");
    expect(prose.readyForPrefill).toBe(false);
  });
  it("rejects invalid/cross-unit values, impossible dates, and over-limit input", () => {
    for (const date of [
      "31/02/2026",
      "29/02/2026",
      "2026-13-01",
      "02/11/26",
      "2026-11-02Z",
    ])
      expect(parseEgarDate(date)).toBeNull();
    expect(parseEgarDate("29/02/2024")).toBe("2024-02-29");
    for (const raw of ["", "-2 kg", "NaN", "1e3 kg", "1 m³", "2 l", "1000"])
      expect(parseEgarMass(raw, "Quantidade").value).toBeNull();
    expect(parseEgarMass("1250 kg", "Quantidade (t)")).toMatchObject({
      value: null,
      warning: "unknown_unit",
    });
    expect(parseEgarMass("1.250 kg", "Quantidade")).toMatchObject({
      value: null,
      warning: "ambiguous_number",
    });
    expect(() => parseWasteEgarText("x".repeat(500001))).toThrow();
    expect(
      parseWasteEgarText("Relatório ambiental genérico").warnings
    ).toContain("not_egar");
  });
  it.each([
    ["1250 kg", "Quantidade", "1.25"],
    ["1,250 t", "Quantidade", "1.25"],
    ["1 250,5", "Peso (kg)", "1.2505"],
    ["1.250,50 kg", "Quantidade", "1.2505"],
    ["2.5", "Peso (t)", "2.5"],
    ["0", "Peso (t)", "0"],
  ])("normalizes only declared mass: %s / %s", (raw, label, value) => {
    expect(parseEgarMass(raw, label).value).toBe(value);
  });
  it("parses an in-memory synthetic PDF through the existing pdftotext extractor, with no network", async () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch").mockImplementation(() => {
      throw new Error("Network forbidden in synthetic test");
    });
    try {
      const { default: PDFDocument } = await import("pdfkit");
      const pdf = new PDFDocument({ margin: 40 });
      const chunks: Buffer[] = [];
      const buffer = new Promise<Buffer>((resolve, reject) => {
        pdf.on("data", chunk => chunks.push(chunk));
        pdf.on("end", () => resolve(Buffer.concat(chunks)));
        pdf.on("error", reject);
      });
      SYNTHETIC_EGAR_TEXT.split("\f").forEach((page, index) => {
        if (index) pdf.addPage();
        pdf.fontSize(10).text(page);
      });
      pdf.end();
      const result = await parseWasteEgarPdf(await buffer);
      expect(result.fields.quantity.value).toBe("1.05");
      expect(result.fields.lerCode.value).toBe("170101");
      expect(result.fields.transportDate.value).toBe("2026-11-02");
      expect(result.fields.quantity.candidates.at(-1)?.page).toBe(2);
      expect(fetchSpy).not.toHaveBeenCalled();
    } finally {
      fetchSpy.mockRestore();
    }
  });
  it("rejects malformed PDF bytes without invoking extraction", async () => {
    await expect(parseWasteEgarPdf(Buffer.from("Not a PDF"))).rejects.toThrow(
      "PDF válido"
    );
    await expect(
      parseWasteEgarPdf(Buffer.from("%PDF-1.4 incomplete"))
    ).rejects.toThrow("PDF válido");
    await expect(
      parseWasteEgarPdf(Buffer.alloc(10 * 1024 * 1024 + 1))
    ).rejects.toThrow("PDF válido");
  });
});
