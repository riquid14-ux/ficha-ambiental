import { beforeEach, describe, expect, it, vi } from "vitest";
import ExcelJS from "exceljs";
import { readFile } from "node:fs/promises";
import { basename } from "node:path";
import { TRPCError } from "@trpc/server";
import type { TrpcContext } from "./_core/context";
import { appSettings, auditLog } from "../drizzle/schema";
import {
  calculateGhg,
  deduplicateGhgWaste,
  emptyGhgSettings,
  emptyGhgWorkspace,
  type GhgData,
} from "../shared/ghg";
import { createGhgRouter, parseGhgWorkbook } from "./ghg-router";
const mock = vi.hoisted(() => ({ getDb: vi.fn() }));
vi.mock("./db", () => mock);
const access = { assertOperationAccess: vi.fn(), assertAdminOnly: vi.fn() };
const auditWrites = vi.fn();
let stored: { id: number; value: string } | undefined;
let writes: number;
function chain() {
  const result: any = {
    from: () => result,
    where: () => result,
    limit: () => result,
    for: async () => (stored ? [stored] : []),
    then: (resolve: any) =>
      Promise.resolve(stored ? [stored] : []).then(resolve),
  };
  return result;
}
const transactionClient: any = {
  select: () => chain(),
  execute: vi.fn(async () => {
    stored ??= { id: 1, value: JSON.stringify(emptyGhgWorkspace()) };
  }),
  insert: vi.fn((table: unknown) => ({
    values: async (v: any) => {
      if (table === auditLog) return auditWrites(v);
      if (table !== appSettings) throw new Error("Unexpected insert table");
      stored = { id: 1, value: v.value };
      writes++;
    },
  })),
  update: () => ({
    set: (v: any) => ({
      where: async () => {
        stored = { id: 1, value: v.value };
        writes++;
      },
    }),
  }),
};
const client: any = {
  select: () => chain(),
  transaction: vi.fn(async (fn: any) => {
    const previous = stored;
    const previousWrites = writes;
    try {
      return await fn(transactionClient);
    } catch (error) {
      stored = previous;
      writes = previousWrites;
      throw error;
    }
  }),
};
function caller(role = "admin") {
  return createGhgRouter(access).createCaller({
    user: {
      id: 1,
      name: "Synthetic",
      role,
      twoFactorEnabled: true,
      mustChangePassword: false,
    },
    req: {},
    res: {},
  } as unknown as TrpcContext);
}
const energy = {
  month: "2026-01",
  siteMwh: 100,
  itMwh: 80,
  hvoL: 100,
  dieselL: 40,
  pue: 1.25,
};
const guide = {
  code: "PT20260101000001",
  date: "2026-02-01",
  operation: "R12",
  correctedKg: 2000,
  finalKg: 1000,
  estimatedKg: 500,
};
const sample = (): GhgData => ({
  energy: [{ ...energy }],
  waste: [{ ...guide }],
  wasteMonthly: [{ month: "2026-01", recoveryT: 1, disposalT: 1 }],
});
async function workbook(
  options: { example?: boolean; formula?: boolean } = {}
) {
  const book = new ExcelJS.Workbook();
  const sheet = book.addWorksheet("Energia_FINOPS");
  sheet.getRow(4).values = [
    "Mês",
    "Ano",
    "Energia site (MWh)",
    "Energia IT (MWh)",
    "IT Blue (MWh)",
    "IT Warhol (MWh)",
    "IT Arctic (MWh)",
    "PUE",
    "Carga IT (kW)",
    "HVO (L)",
    "Gasóleo (L)",
  ];
  sheet.getRow(5).values = [
    "2026-01",
    2026,
    100,
    80,
    80,
    0,
    0,
    1.25,
    100,
    100,
    40,
  ];
  if (options.formula) sheet.getCell("C5").value = { formula: "1+1" };
  const waste = book.addWorksheet("Residuos_eGAR");
  waste.getRow(4).values = [
    "Código e-GAR",
    "Mês",
    "Data transporte",
    "Origem",
    "Resíduo",
    "LER",
    "Descrição LER",
    "Família",
    "Operação",
    "Rota",
    "Operador",
    "Destino",
    "kg estimado",
    "kg final",
  ];
  waste.getRow(5).values = [
    guide.code,
    "2026-01",
    guide.date,
    "Private name ignored",
    "",
    "",
    "",
    "",
    guide.operation,
    "",
    "",
    "/personal/path/ignored",
    500,
    1000,
  ];
  waste.getRow(6).values = [
    guide.code,
    "2026-01",
    guide.date,
    "",
    "",
    "",
    "",
    "",
    guide.operation,
    "",
    "",
    "",
    500,
    2000,
  ];
  return Buffer.from(await book.xlsx.writeBuffer());
}
beforeEach(() => {
  vi.clearAllMocks();
  stored = undefined;
  writes = 0;
  mock.getDb.mockResolvedValue(client);
  auditWrites.mockResolvedValue(undefined);
  access.assertOperationAccess.mockResolvedValue({ id: 10 });
});
describe("GHG methodology", () => {
  it("preserves confirmed FIN-OPS factors and never sums both Scope 2 methods", () => {
    const settings = {
      ...emptyGhgSettings(),
      locationFactor: 0.1,
      marketFactor: 0.2,
      scope2Method: "location" as const,
    };
    const result = calculateGhg(sample(), settings, 2026);
    expect(result.totals.scope1).toBeCloseTo(45);
    expect(result.totals.scope2Finops).toBeCloseTo(2200);
    expect(result.totals.scope2Location).toBeCloseTo(10000);
    expect(result.totals.scope2Market).toBeCloseTo(20000);
    expect(result.totals.scope2).toBe(10000);
    expect(result.totals.partialTotal).toBeCloseTo(45 + 10000 + 21.294 + 467);
    expect(result.certified).toBe(false);
    expect(result.partial).toBe(true);
  });
  it("distinguishes explicit zero from absent data and includes 12-month gaps", () => {
    const data = sample();
    data.energy[0].hvoL = null;
    const result = calculateGhg(data, emptyGhgSettings(), 2026);
    expect(result.monthly[0].scope1).toBeNull();
    expect(result.monthly[0].intensity).toBeNull();
    expect(result.monthly[2].partialTotal).toBeNull();
    expect(result.quality.missingEnergyMonths).toHaveLength(11);
    data.energy[0].hvoL = 0;
    data.energy[0].dieselL = 0;
    expect(calculateGhg(data, emptyGhgSettings()).monthly[0].scope1).toBe(0);
    expect(
      calculateGhg(
        { energy: [], waste: [], wasteMonthly: [] },
        emptyGhgSettings()
      ).totals.partialTotal
    ).toBeNull();
  });
  it("uses actual transport date, corrected weight, code dedup and exactly one waste source", () => {
    const data = sample();
    data.waste.push({ ...guide, correctedKg: null, finalKg: 9000 });
    const selected = calculateGhg(
      data,
      { ...emptyGhgSettings(), wasteSource: "egar" },
      2026
    );
    expect(selected.quality.duplicates).toBe(1);
    expect(selected.monthly[0].scope3).toBeNull();
    expect(selected.monthly[1].scope3).toBeCloseTo(2 * 21.294);
    expect(selected.totals.scope3).toBeCloseTo(2 * 21.294);
    expect(
      calculateGhg(data, emptyGhgSettings(), 2026).totals.scope3
    ).toBeCloseTo(21.294 + 467);
    expect(deduplicateGhgWaste(data.waste).rows).toHaveLength(1);
  });
  it("does not treat unknown operations as disposal or invent transport dates", () => {
    const data = sample();
    data.waste = [
      { ...guide, operation: "X" },
      { ...guide, code: "PT20260101000002", date: null },
    ];
    const result = calculateGhg(data, {
      ...emptyGhgSettings(),
      wasteSource: "egar",
    });
    expect(result.totals.scope3).toBeNull();
    expect(result.quality.invalidOperations).toBe(1);
    expect(result.quality.missingDates).toBe(1);
  });
});
describe("GHG explicit XLSX import", () => {
  it.skipIf(!process.env.GHG_REFERENCE_WORKBOOK)(
    "validates an explicitly supplied private reference workbook in memory only",
    async () => {
      const path = process.env.GHG_REFERENCE_WORKBOOK!;
      const bytes = await readFile(path);
      const result = await parseGhgWorkbook(bytes, basename(path));
      expect(result.format).toBe("Inventario");
      expect(result.data.energy.length).toBeGreaterThan(0);
      expect(result.data.waste.length).toBeGreaterThan(0);
      expect(result.data.wasteMonthly.length).toBeGreaterThan(0);
      const summary = calculateGhg(result.data, emptyGhgSettings());
      expect(summary.totals.partialTotal).toBeGreaterThan(0);
      expect(summary.certified).toBe(false);
      expect(summary.totals.scope2Location).toBeNull();
      expect(summary.totals.scope2Market).toBeNull();
      expect(
        Buffer.byteLength(
          JSON.stringify({ ...emptyGhgWorkspace(), data: result.data }),
          "utf8"
        )
      ).toBeLessThan(55000);
      expect(mock.getDb).not.toHaveBeenCalled();
      expect(writes).toBe(0);
    }
  );
  it("parses activity inputs, ignores personal metadata and does not execute formulas", async () => {
    const preview = await parseGhgWorkbook(await workbook(), "Inventory.xlsx");
    expect(preview.counts).toEqual({ energy: 1, waste: 1, wasteMonthly: 0 });
    expect(preview.data.waste[0].date).toBe("2026-02-01");
    expect(JSON.stringify(preview.data)).not.toContain("personal");
    expect(JSON.stringify(preview.data)).not.toContain("Private name");
    expect(preview.warnings.some(w => w.includes("duplicados"))).toBe(true);
    expect(
      (
        await parseGhgWorkbook(
          await workbook({ formula: true }),
          "Inventory.xlsx"
        )
      ).data.energy[0].siteMwh
    ).toBeNull();
  });
  it("rejects example files, paths, invalid zip and negative inputs", async () => {
    const bytes = await workbook();
    await expect(
      parseGhgWorkbook(bytes, "Emissoes_Dados_exemplo.xlsx")
    ).rejects.toThrow(/exemplo/);
    await expect(
      parseGhgWorkbook(bytes, "/personal/Inventory.xlsx")
    ).rejects.toThrow();
    await expect(
      parseGhgWorkbook(Buffer.from("not a zip"), "Inventory.xlsx")
    ).rejects.toThrow();
    const book = new ExcelJS.Workbook();
    await book.xlsx.load(bytes as any);
    book.getWorksheet("Energia_FINOPS")!.getCell("C5").value = -1;
    await expect(
      parseGhgWorkbook(
        Buffer.from(await book.xlsx.writeBuffer()),
        "Inventory.xlsx"
      )
    ).rejects.toThrow(/negativa/);
  });
  it("supports Emissoes_Dados corrected weights and rejects reordered energy columns", async () => {
    const book = new ExcelJS.Workbook();
    const sheet = book.addWorksheet("energia");
    sheet.addRow([
      "mes",
      "ano",
      "energia_site_mwh",
      "energia_it_mwh",
      "it_blue_mwh",
      "it_warhol_mwh",
      "it_arctic_mwh",
      "pue",
      "it_load_kw",
      "hvo_l",
      "gasoleo_l",
    ]);
    sheet.addRow(["2026-01", 2026, 100, 80, 80, 0, 0, 1.25, 100, 100, 40]);
    const waste = book.addWorksheet("egar");
    waste.addRow([
      "codigo",
      "mes",
      "data_transporte",
      "operacao",
      "kg_final",
      "kg_estimado",
      "kg_corrigido",
    ]);
    waste.addRow([guide.code, "2026-01", "2026-02-01", "R12", 1000, 500, 2000]);
    const result = await parseGhgWorkbook(
      Buffer.from(await book.xlsx.writeBuffer()),
      "Emissoes_Dados.xlsx"
    );
    expect(result.format).toBe("Emissoes_Dados");
    expect(result.data.waste[0].correctedKg).toBe(2000);
    expect(
      calculateGhg(result.data, { ...emptyGhgSettings(), wasteSource: "egar" })
        .totals.scope3
    ).toBeCloseTo(42.588);
    sheet.getCell("C1").value = "energia_it_mwh";
    await expect(
      parseGhgWorkbook(
        Buffer.from(await book.xlsx.writeBuffer()),
        "Emissoes_Dados.xlsx"
      )
    ).rejects.toThrow(/Cabeçalho/);
  });
});
describe("GHG router boundaries and optimistic concurrency", () => {
  it("checks operation access before every read, no auto-seed", async () => {
    const result = await caller("op").workspace({ projectId: 10 });
    expect(access.assertOperationAccess).toHaveBeenCalledWith(
      expect.objectContaining({ role: "op" }),
      10
    );
    expect(result.version).toBe(0);
    expect(result.data.energy).toEqual([]);
    expect(writes).toBe(0);
  });
  it.each(["dono_obra", "pm", "op", "ee", "user"])(
    "forbids writes for %s even if injected guard is permissive",
    async role => {
      await expect(
        caller(role).saveSettings({
          projectId: 10,
          expectedVersion: 0,
          settings: emptyGhgSettings(),
        })
      ).rejects.toMatchObject({ code: "FORBIDDEN" });
      expect(mock.getDb).not.toHaveBeenCalled();
    }
  );
  it("operation guard denies admins outside project/module access", async () => {
    access.assertOperationAccess.mockRejectedValue(
      new TRPCError({ code: "FORBIDDEN" })
    );
    await expect(caller().workspace({ projectId: 10 })).rejects.toMatchObject({
      code: "FORBIDDEN",
    });
    await expect(
      caller().saveSettings({
        projectId: 10,
        expectedVersion: 0,
        settings: emptyGhgSettings(),
      })
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
    expect(mock.getDb).not.toHaveBeenCalled();
  });
  it("writes settings with version, audit and refuses stale version", async () => {
    const saved = await caller().saveSettings({
      projectId: 10,
      expectedVersion: 0,
      settings: emptyGhgSettings(),
    });
    expect(saved.version).toBe(1);
    expect(client.transaction).toHaveBeenCalledTimes(1);
    expect(transactionClient.execute).toHaveBeenCalledTimes(1);
    expect(transactionClient.insert).toHaveBeenCalledTimes(1);
    expect(transactionClient.insert).toHaveBeenCalledWith(auditLog);
    expect(auditWrites).toHaveBeenCalledTimes(1);
    expect(auditWrites).toHaveBeenCalledWith({
      userId: 1,
      userName: "Synthetic",
      action: "ghg.settings",
      entity: "operation_ghg",
      entityId: 10,
      oldValue: JSON.stringify({ version: 0 }),
      newValue: JSON.stringify({ version: 1, import: null }),
    });
    await expect(
      caller().saveSettings({
        projectId: 10,
        expectedVersion: 0,
        settings: emptyGhgSettings(),
      })
    ).rejects.toMatchObject({ code: "CONFLICT" });
    expect(writes).toBe(1);
    expect(auditWrites).toHaveBeenCalledTimes(1);
  });
  it("preview never persists; commit requires same hash, confirmation and current revision", async () => {
    const base64 = (await workbook()).toString("base64");
    const file = { projectId: 10, filename: "Inventory.xlsx", base64 };
    const preview = await caller().previewImport(file);
    expect(writes).toBe(0);
    expect(auditWrites).not.toHaveBeenCalled();
    const confirmation = {
      ...file,
      expectedVersion: preview.version,
      previewSha256: preview.sha256,
      confirmedProductionData: true as const,
      confirmedReplace: true as const,
    };
    await expect(
      caller().commitImport({ ...confirmation, previewSha256: "0".repeat(64) })
    ).rejects.toMatchObject({ code: "BAD_REQUEST" });
    expect(writes).toBe(0);
    const saved = await caller().commitImport(confirmation);
    expect(saved.version).toBe(1);
    expect(saved.imports[0].sha256).toBe(preview.sha256);
    expect(auditWrites).toHaveBeenCalledTimes(1);
    expect(auditWrites).toHaveBeenCalledWith({
      userId: 1,
      userName: "Synthetic",
      action: "ghg.import",
      entity: "operation_ghg",
      entityId: 10,
      oldValue: JSON.stringify({ version: 0 }),
      newValue: JSON.stringify({ version: 1, import: preview.sha256 }),
    });
    await expect(caller().commitImport(confirmation)).rejects.toMatchObject({
      code: "CONFLICT",
    });
    expect(writes).toBe(1);
    expect(auditWrites).toHaveBeenCalledTimes(1);
  });
  it("refuses implicit replacement and exceeds TEXT limit without writing", async () => {
    const base64 = (await workbook()).toString("base64");
    const file = { projectId: 10, filename: "Inventory.xlsx", base64 };
    const preview = await caller().previewImport(file);
    await expect(
      caller().commitImport({
        ...file,
        expectedVersion: 0,
        previewSha256: preview.sha256,
        confirmedProductionData: false,
        confirmedReplace: true,
      } as any)
    ).rejects.toMatchObject({ code: "BAD_REQUEST" });
    const oversized = emptyGhgWorkspace();
    oversized.version = 1;
    oversized.data.waste = Array.from({ length: 600 }, (_, index) => ({
      ...guide,
      code: `PT20260101${String(index).padStart(8, "0")}`,
    }));
    stored = { id: 1, value: JSON.stringify(oversized) };
    await expect(
      caller().saveSettings({
        projectId: 10,
        expectedVersion: 1,
        settings: emptyGhgSettings(),
      })
    ).rejects.toMatchObject({ code: "BAD_REQUEST" });
    expect(writes).toBe(0);
    expect(auditWrites).not.toHaveBeenCalled();
  });
  it("fails closed when database unavailable or workspace corrupt", async () => {
    mock.getDb.mockResolvedValue(null);
    await expect(caller().workspace({ projectId: 10 })).rejects.toMatchObject({
      code: "SERVICE_UNAVAILABLE",
    });
    mock.getDb.mockResolvedValue(client);
    stored = { id: 1, value: "bad json" };
    await expect(caller().workspace({ projectId: 10 })).rejects.toMatchObject({
      code: "INTERNAL_SERVER_ERROR",
    });
  });
});
