import { createHash } from "node:crypto";
import ExcelJS from "exceljs";
import yauzl from "yauzl";
import { TRPCError } from "@trpc/server";
import { eq, sql } from "drizzle-orm";
import { z } from "zod";
import { appSettings, auditLog } from "../drizzle/schema";
import * as db from "./db";
import { protectedProcedure, router } from "./_core/trpc";
import type { TrpcContext } from "./_core/context";
import {
  calculateGhg,
  deduplicateGhgWaste,
  emptyGhgWorkspace,
  ghgDataSchema,
  ghgSettingsSchema,
  type GhgData,
  type GhgImportMeta,
  type GhgWorkspace,
} from "../shared/ghg";

type User = NonNullable<TrpcContext["user"]>;
export type GhgAccess = {
  assertOperationAccess(user: User, projectId: number): Promise<unknown>;
  assertAdminOnly(user: User): unknown;
};
const projectInput = z.strictObject({
  projectId: z.number().int().positive().max(2147483647),
});
const importInput = projectInput.extend({
  filename: z.string().min(1).max(180),
  base64: z.string().min(4).max(2800000),
});
const keyFor = (id: number) => `ghg_v1_project_${id}`;
const bad = (message: string): never => {
  throw new TRPCError({ code: "BAD_REQUEST", message });
};
async function database() {
  const database = await db.getDb();
  if (!database)
    throw new TRPCError({
      code: "SERVICE_UNAVAILABLE",
      message: "Base de dados indisponível / Database unavailable",
    });
  return database;
}
export async function readGhgWorkspace(
  projectId: number
): Promise<GhgWorkspace> {
  const databaseClient = await database();
  const [row] = await databaseClient
    .select()
    .from(appSettings)
    .where(eq(appSettings.key, keyFor(projectId)))
    .limit(1);
  if (!row) return emptyGhgWorkspace();
  try {
    const parsed = JSON.parse(row.value || "");
    if (
      parsed.schemaVersion !== 1 ||
      !Number.isInteger(parsed.version) ||
      parsed.version < 1 ||
      !Array.isArray(parsed.imports)
    )
      throw new Error("Invalid workspace");
    return {
      ...parsed,
      settings: ghgSettingsSchema.parse(parsed.settings),
      data: ghgDataSchema.parse(parsed.data),
    };
  } catch {
    throw new TRPCError({
      code: "INTERNAL_SERVER_ERROR",
      message:
        "Inventário inválido; não foi reposto / Invalid inventory; not reset",
    });
  }
}
async function persist(
  projectId: number,
  expectedVersion: number,
  user: User,
  action: string,
  change: (current: GhgWorkspace) => GhgWorkspace
) {
  const client = await database();
  const result = await client.transaction(async tx => {
    // Serialize first saves before taking a row lock: locking an absent key
    // first can deadlock concurrent inserts under InnoDB REPEATABLE READ.
    // This placeholder is never committed alone; every failure rolls it back.
    await tx.execute(
      sql`INSERT IGNORE INTO app_settings (\`key\`, value) VALUES (${keyFor(projectId)}, ${JSON.stringify(emptyGhgWorkspace())})`
    );
    const [row] = await tx
      .select()
      .from(appSettings)
      .where(eq(appSettings.key, keyFor(projectId)))
      .limit(1)
      .for("update");
    if (!row)
      throw new TRPCError({
        code: "INTERNAL_SERVER_ERROR",
        message: "Inventory lock unavailable",
      });
    const current = JSON.parse(row.value || "") as GhgWorkspace;
    if (current.schemaVersion !== 1 || current.version !== expectedVersion)
      throw new TRPCError({
        code: "CONFLICT",
        message:
          "Inventário alterado. Atualize a página / Inventory changed. Refresh the page",
      });
    const next = change(current);
    next.version = current.version + 1;
    next.updatedAt = new Date().toISOString();
    const value = JSON.stringify(next);
    // app_settings.value is TEXT, not LONGTEXT. Keep below its UTF-8 byte limit.
    if (Buffer.byteLength(value, "utf8") > 55000)
      bad(
        "Inventário excede 55 KB nesta instalação / Inventory exceeds 55 KB on this installation"
      );
    await tx
      .update(appSettings)
      .set({ value })
      .where(eq(appSettings.id, row.id));
    // A failed audit must roll back the inventory too. Only versions/hashes,
    // never confidential rows or file paths, are copied to the audit trail.
    await tx.insert(auditLog).values({
      userId: user.id,
      userName: user.name || null,
      action,
      entity: "operation_ghg",
      entityId: projectId,
      oldValue: JSON.stringify({ version: expectedVersion }),
      newValue: JSON.stringify({
        version: next.version,
        import: next.imports.at(-1)?.sha256 ?? null,
      }),
    });
    return next;
  });
  return result;
}
async function validateZip(bytes: Buffer) {
  await new Promise<void>((resolve, reject) =>
    yauzl.fromBuffer(bytes, { lazyEntries: true }, (error, zip) => {
      if (error || !zip) {
        reject(new Error("XLSX inválido / Invalid XLSX"));
        return;
      }
      let size = 0,
        entries = 0;
      const fail = () => {
        zip.close();
        reject(
          new Error(
            "XLSX demasiado grande ou inseguro / XLSX too large or unsafe"
          )
        );
      };
      zip.on("error", reject);
      zip.on("end", resolve);
      zip.on("entry", entry => {
        size += entry.uncompressedSize;
        entries++;
        if (
          size > 16000000 ||
          entries > 500 ||
          /(^|\/)\.\.(\/|$)|vbaProject\.bin$|externalLinks\//i.test(
            entry.fileName
          ) ||
          entry.generalPurposeBitFlag & 1
        ) {
          fail();
          return;
        }
        zip.readEntry();
      });
      zip.readEntry();
    })
  );
}
function value(raw: ExcelJS.CellValue): unknown {
  if (raw && typeof raw === "object" && "formula" in raw)
    return raw.result ?? null;
  if (raw && typeof raw === "object" && "sharedFormula" in raw)
    return raw.result ?? null;
  if (raw && typeof raw === "object" && "richText" in raw)
    return raw.richText.map(x => x.text).join("");
  if (raw && typeof raw === "object" && "text" in raw) return raw.text;
  return raw;
}
function numeric(raw: ExcelJS.CellValue): number | null {
  const v = value(raw);
  if (v === null || v === undefined || v === "") return null;
  if (typeof v !== "number" || !Number.isFinite(v) || v < 0 || v > 1e12)
    bad(
      "Quantidade não numérica, negativa ou inválida / Invalid numeric quantity"
    );
  return v as number;
}
function text(raw: ExcelJS.CellValue): string {
  return String(value(raw) ?? "").trim();
}
function actualDate(raw: ExcelJS.CellValue): string | null {
  const v = value(raw);
  const str =
    v instanceof Date
      ? v.toISOString().slice(0, 10)
      : String(v ?? "")
          .trim()
          .replaceAll("/", "-");
  if (!str) return null;
  if (
    !/^20\d{2}-\d{2}-\d{2}$/.test(str) ||
    !Number.isFinite(Date.parse(str)) ||
    new Date(str).toISOString().slice(0, 10) !== str
  )
    bad("Data de transporte inválida / Invalid transport date");
  return str;
}
export async function parseGhgWorkbook(bytes: Buffer, filename: string) {
  if (!/\.xlsx$/i.test(filename) || /[\\/\x00-\x1f]/.test(filename))
    bad("Selecione um ficheiro .xlsx / Select an .xlsx file");
  if (/exemplo|example|demo/i.test(filename))
    bad(
      "Ficheiro de exemplo não é produção / Example file is not production data"
    );
  if (
    bytes.length > 2000000 ||
    bytes.length < 4 ||
    bytes[0] !== 0x50 ||
    bytes[1] !== 0x4b
  )
    bad("XLSX inválido ou superior a 2 MB / Invalid XLSX or exceeds 2 MB");
  try {
    await validateZip(bytes);
  } catch {
    bad("XLSX inseguro ou inválido / Unsafe or invalid XLSX");
  }
  const workbook = new ExcelJS.Workbook();
  try {
    await workbook.xlsx.load(bytes as any);
  } catch {
    bad("Não foi possível ler XLSX / Could not read XLSX");
  }
  const data: GhgData = { energy: [], waste: [], wasteMonthly: [] };
  const warnings = [
    "Importação manual de referência; não demonstra ligação em direto / Manual reference import; does not establish a live connection",
    "Substitui o inventário anterior após confirmação / Replaces prior inventory on confirmation",
  ];
  const inventory =
    !!workbook.getWorksheet("Energia_FINOPS") ||
    !!workbook.getWorksheet("Residuos_eGAR") ||
    !!workbook.getWorksheet("Residuos_FINOPS");
  const energy = workbook.getWorksheet(
    inventory ? "Energia_FINOPS" : "energia"
  );
  const waste = workbook.getWorksheet(inventory ? "Residuos_eGAR" : "egar");
  const wasteMonthly = workbook.getWorksheet("Residuos_FINOPS");
  if (!energy && !waste && !wasteMonthly)
    bad(
      "Formato não reconhecido: Inventario ou Emissoes_Dados / Unrecognised workbook format"
    );
  for (const sheet of [energy, waste, wasteMonthly])
    if (sheet && (sheet.rowCount > 3100 || sheet.columnCount > 50))
      bad(
        "Limite de linhas ou colunas excedido / Row or column limit exceeded"
      );
  const requiredHeaders = (
    sheet: ExcelJS.Worksheet | undefined,
    row: number,
    expected: Record<number, string>
  ) => {
    if (!sheet) return;
    for (const [column, label] of Object.entries(expected)) {
      if (text(sheet.getRow(row).getCell(Number(column)).value) !== label)
        bad(
          `Cabeçalho inesperado em ${sheet.name}: ${label} / Unexpected column header`
        );
    }
  };
  requiredHeaders(
    energy,
    inventory ? 4 : 1,
    inventory
      ? {
          1: "Mês",
          3: "Energia site (MWh)",
          4: "Energia IT (MWh)",
          8: "PUE",
          10: "HVO (L)",
          11: "Gasóleo (L)",
        }
      : {
          1: "mes",
          3: "energia_site_mwh",
          4: "energia_it_mwh",
          8: "pue",
          10: "hvo_l",
          11: "gasoleo_l",
        }
  );
  requiredHeaders(
    waste,
    inventory ? 4 : 1,
    inventory
      ? {
          1: "Código e-GAR",
          3: "Data transporte",
          9: "Operação",
          13: "kg estimado",
          14: "kg final",
        }
      : { 1: "codigo" }
  );
  requiredHeaders(wasteMonthly, 4, {
    1: "Mês",
    3: "Desviado de aterro (t)",
    4: "Biodegradável para aterro (t)",
    5: "Outros para aterro (t)",
  });
  let transportMonthCorrections = 0;
  if (energy)
    for (let i = inventory ? 5 : 2; i <= energy.rowCount; i++) {
      const row = energy.getRow(i);
      const month = text(row.getCell(1).value);
      if (!/^20\d{2}-\d{2}$/.test(month)) continue;
      data.energy.push({
        month,
        siteMwh: numeric(row.getCell(3).value),
        itMwh: numeric(row.getCell(4).value),
        pue: numeric(row.getCell(8).value),
        hvoL: numeric(row.getCell(10).value),
        dieselL: numeric(row.getCell(11).value),
      });
    }
  if (waste) {
    const headers = new Map<string, number>();
    if (!inventory)
      waste
        .getRow(1)
        .eachCell((cell, col) => headers.set(text(cell.value), col));
    if (
      !inventory &&
      ["data_transporte", "operacao", "kg_final", "kg_estimado"].some(
        header => !headers.has(header)
      )
    )
      bad("Cabeçalhos e-GAR incompletos / Incomplete e-GAR headers");
    for (let i = inventory ? 5 : 2; i <= waste.rowCount; i++) {
      const row = waste.getRow(i);
      const code = text(row.getCell(1).value).toUpperCase();
      if (!code.startsWith("PT")) continue;
      const get = (name: string, fallback: number) =>
        row.getCell(inventory ? fallback : headers.get(name) || 50).value;
      const correctedColumn =
        headers.get("kg_corrigido") || headers.get("kg_final_corrigido");
      const date = actualDate(get("data_transporte", 3));
      if (date && text(get("mes", 2)) !== date.slice(0, 7))
        transportMonthCorrections++;
      data.waste.push({
        code,
        date,
        operation: text(get("operacao", 9)).toUpperCase(),
        correctedKg: correctedColumn
          ? numeric(row.getCell(correctedColumn).value)
          : null,
        finalKg: numeric(get("kg_final", 14)),
        estimatedKg: numeric(get("kg_estimado", 13)),
      });
    }
  }
  if (wasteMonthly)
    for (let i = 5; i <= wasteMonthly.rowCount; i++) {
      const row = wasteMonthly.getRow(i);
      const month = text(row.getCell(1).value);
      if (!/^20\d{2}-\d{2}$/.test(month)) continue;
      const d = numeric(row.getCell(4).value),
        o = numeric(row.getCell(5).value);
      data.wasteMonthly.push({
        month,
        recoveryT: numeric(row.getCell(3).value),
        disposalT: d !== null && o !== null ? d + o : null,
      });
    }
  const validation = ghgDataSchema.safeParse(data);
  if (!validation.success)
    bad("Dados fora do contrato GHG / Data outside GHG contract");
  for (const rows of [data.energy, data.wasteMonthly])
    if (new Set(rows.map(r => r.month)).size !== rows.length)
      bad(
        "Meses duplicados: reconcilie a fonte / Duplicate months: reconcile source"
      );
  if (!data.energy.length && !data.waste.length && !data.wasteMonthly.length)
    bad("Sem linhas válidas / No valid rows");
  const dedup = deduplicateGhgWaste(data.waste);
  if (dedup.duplicates)
    warnings.push(
      `${dedup.duplicates} códigos e-GAR duplicados: peso corrigido/final preferido; empate usa última linha / Duplicate codes: corrected/final weight preferred; last row wins ties`
    );
  if (transportMonthCorrections)
    warnings.push(
      "Mês e-GAR recalculado pela data efetiva do transporte / e-GAR month recalculated from actual transport date"
    );
  // Deliberately ignore formulas, cached emissions, paths, operators, personal names, logs and claimed connection states.
  warnings.push(
    "Fatores FIN-OPS preservados; fatores/fórmulas do ficheiro não são executados / FIN-OPS factors preserved; workbook factors/formulas are not executed"
  );
  const sha256 = createHash("sha256").update(bytes).digest("hex");
  return {
    data,
    sha256,
    format: inventory ? "Inventario" : "Emissoes_Dados",
    warnings,
    counts: {
      energy: data.energy.length,
      waste: dedup.rows.length,
      wasteMonthly: data.wasteMonthly.length,
    },
  };
}
export function createGhgRouter(access: GhgAccess) {
  async function authorize(user: User, projectId: number, write = false) {
    if (write) {
      if (user.role !== "admin") throw new TRPCError({ code: "FORBIDDEN" });
      await access.assertAdminOnly(user);
    }
    await access.assertOperationAccess(user, projectId);
  }
  async function parsed(input: z.infer<typeof importInput>) {
    if (
      !/^[A-Za-z0-9+/]*={0,2}$/.test(input.base64) ||
      input.base64.length % 4 !== 0
    )
      bad("Base64 inválido / Invalid base64");
    return parseGhgWorkbook(
      Buffer.from(input.base64, "base64"),
      input.filename
    );
  }
  return router({
    workspace: protectedProcedure
      .input(
        projectInput.extend({
          year: z.number().int().min(2000).max(2099).optional(),
        })
      )
      .query(async ({ ctx, input }) => {
        await authorize(ctx.user, input.projectId);
        const state = await readGhgWorkspace(input.projectId);
        return {
          ...state,
          summary: calculateGhg(state.data, state.settings, input.year),
        };
      }),
    previewImport: protectedProcedure
      .input(importInput)
      .mutation(async ({ ctx, input }) => {
        await authorize(ctx.user, input.projectId, true);
        const state = await readGhgWorkspace(input.projectId),
          preview = await parsed(input);
        return {
          version: state.version,
          ...preview,
          summary: calculateGhg(preview.data, state.settings),
        };
      }),
    commitImport: protectedProcedure
      .input(
        importInput.extend({
          expectedVersion: z.number().int().nonnegative(),
          previewSha256: z.string().regex(/^[a-f0-9]{64}$/),
          confirmedProductionData: z.literal(true),
          confirmedReplace: z.literal(true),
        })
      )
      .mutation(async ({ ctx, input }) => {
        await authorize(ctx.user, input.projectId, true);
        const preview = await parsed(input);
        if (preview.sha256 !== input.previewSha256)
          bad("Ficheiro alterado após revisão / File changed after preview");
        return persist(
          input.projectId,
          input.expectedVersion,
          ctx.user,
          "ghg.import",
          current => {
            const meta: GhgImportMeta = {
              filename: input.filename,
              sha256: preview.sha256,
              importedAt: new Date().toISOString(),
              importedBy: ctx.user.id,
              format: preview.format,
              counts: preview.counts,
              warnings: preview.warnings,
            };
            return {
              ...current,
              data: preview.data,
              imports: [...current.imports, meta].slice(-5),
            };
          }
        );
      }),
    saveSettings: protectedProcedure
      .input(
        projectInput.extend({
          expectedVersion: z.number().int().nonnegative(),
          settings: ghgSettingsSchema,
        })
      )
      .mutation(async ({ ctx, input }) => {
        await authorize(ctx.user, input.projectId, true);
        return persist(
          input.projectId,
          input.expectedVersion,
          ctx.user,
          "ghg.settings",
          current => ({ ...current, settings: input.settings })
        );
      }),
  });
}
export type GhgRouter = ReturnType<typeof createGhgRouter>;
