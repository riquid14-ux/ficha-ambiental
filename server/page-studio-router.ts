import { TRPCError } from "@trpc/server";
import { z } from "zod";
import { eq, sql } from "drizzle-orm";
import { partnerAllowedProcedure, router } from "./_core/trpc";
import * as db from "./db";
import { appSettings, auditLog } from "../drizzle/schema";
import { emptyPageDocument, operationPagesSchema, pageDocumentSchema, studioRouteSchema, type PageDocument, type OperationPage } from "../shared/page-studio";

type Actor = { id: number; role: string; name?: string | null; email?: string | null };
type Dependencies = {
  assertPageAccess: (user: any, projectId: number | null, route: string) => Promise<unknown>;
  assertOperationAccess: (user: any, projectId: number) => Promise<unknown>;
  assertAdminOnly: (user: { role: string }) => void;
};
type Snapshot<T> = { revision: number; value: T; updatedAt: string | null; updatedBy: number | null };
const projectInput = z.object({ projectId: z.number().int().positive().nullable() });
const pageInput = projectInput.extend({ route: studioRouteSchema });
const revisionSchema = z.number().int().nonnegative().max(2_000_000_000);
const pageKey = (projectId: number | null, route: string) => `studio_page:${projectId ?? "all"}:${route}`;
const pagesKey = (projectId: number) => `studio_pages:${projectId}`;

function decode<T>(raw: string | null | undefined, schema: z.ZodType<T>, fallback: T): Snapshot<T> {
  if (raw == null) return { revision: 0, value: fallback, updatedAt: null, updatedBy: null };
  try {
    const record = JSON.parse(raw);
    return z.object({ revision: revisionSchema, value: schema, updatedAt: z.string().datetime().nullable(), updatedBy: z.number().int().positive().nullable() }).strict().parse(record) as Snapshot<T>;
  } catch {
    throw new TRPCError({ code: "PRECONDITION_FAILED", message: "Conteúdo guardado inválido. Peça ao administrador para rever a configuração sem a substituir." });
  }
}
async function read<T>(key: string, schema: z.ZodType<T>, fallback: T): Promise<Snapshot<T>> {
  const database = await db.getDb();
  if (!database) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
  const rows = await database.select({ value: appSettings.value }).from(appSettings).where(eq(appSettings.key, key)).limit(1);
  return decode(rows[0]?.value, schema, fallback);
}
async function save<T>(key: string, schema: z.ZodType<T>, fallback: T, value: T, expectedRevision: number, user: Actor): Promise<Snapshot<T>> {
  const database = await db.getDb();
  if (!database) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
  const validated = schema.parse(value);
  const initial = { revision: 0, value: fallback, updatedAt: null, updatedBy: null };
  return database.transaction(async tx => {
    // INSERT IGNORE + row lock serialize concurrent first saves as well as edits.
    await tx.execute(sql`INSERT IGNORE INTO app_settings (\`key\`, value) VALUES (${key}, ${JSON.stringify(initial)})`);
    const locked = await tx.select({ value: appSettings.value }).from(appSettings).where(eq(appSettings.key, key)).limit(1).for("update");
    const previous = decode(locked[0]?.value, schema, fallback);
    if (previous.revision !== expectedRevision) throw new TRPCError({ code: "CONFLICT", message: "Outro administrador alterou esta página. O seu rascunho foi preservado; recarregue a versão atual antes de guardar." });
    const next: Snapshot<T> = { revision: previous.revision + 1, value: validated, updatedAt: new Date().toISOString(), updatedBy: user.id };
    const encoded = JSON.stringify(next);
    if (Buffer.byteLength(encoded, "utf8") > 60_000) throw new TRPCError({ code: "PAYLOAD_TOO_LARGE", message: "Conteúdo demasiado extenso para esta página." });
    await tx.update(appSettings).set({ value: encoded }).where(eq(appSettings.key, key));
    await tx.insert(auditLog).values({ userId: user.id, userName: user.name || user.email || null, action: "page_studio_saved", entity: "app_settings", oldValue: JSON.stringify({ key, revision: previous.revision }), newValue: encoded });
    return next;
  });
}
function pageResponse(snapshot: Snapshot<PageDocument>) { const { value, ...metadata } = snapshot; return { ...metadata, document: value }; }
function pagesResponse(snapshot: Snapshot<OperationPage[]>) { const { value, ...metadata } = snapshot; return { ...metadata, pages: value }; }

export function createPageStudioRouter(deps: Dependencies) {
  async function assertPage(user: Actor, projectId: number | null, route: string) {
    await deps.assertPageAccess(user, projectId, route);
    if (route.startsWith("/operacao/p/")) {
      if (!projectId) throw new TRPCError({ code: "FORBIDDEN" });
      const pages = await read(pagesKey(projectId), operationPagesSchema, []);
      const page = pages.value.find(p => `/operacao/p/${p.slug}` === route);
      if (!page || (!page.enabled && user.role !== "admin")) throw new TRPCError({ code: "NOT_FOUND", message: "Aba não disponível." });
    }
  }
  return router({
    getPage: partnerAllowedProcedure.input(pageInput).query(async ({ ctx, input }) => {
      await assertPage(ctx.user, input.projectId, input.route);
      return pageResponse(await read(pageKey(input.projectId, input.route), pageDocumentSchema, emptyPageDocument()));
    }),
    savePage: partnerAllowedProcedure.input(pageInput.extend({ expectedRevision: revisionSchema, document: pageDocumentSchema })).mutation(async ({ ctx, input }) => {
      deps.assertAdminOnly(ctx.user);
      await assertPage(ctx.user, input.projectId, input.route);
      return pageResponse(await save(pageKey(input.projectId, input.route), pageDocumentSchema, emptyPageDocument(), input.document, input.expectedRevision, ctx.user));
    }),
    listOperationPages: partnerAllowedProcedure.input(z.object({ projectId: z.number().int().positive() })).query(async ({ ctx, input }) => {
      await deps.assertOperationAccess(ctx.user, input.projectId);
      const snapshot = await read(pagesKey(input.projectId), operationPagesSchema, []);
      return pagesResponse({ ...snapshot, value: ctx.user.role === "admin" ? snapshot.value : snapshot.value.filter(page => page.enabled) });
    }),
    saveOperationPages: partnerAllowedProcedure.input(z.object({ projectId: z.number().int().positive(), expectedRevision: revisionSchema, pages: operationPagesSchema })).mutation(async ({ ctx, input }) => {
      deps.assertAdminOnly(ctx.user);
      await deps.assertOperationAccess(ctx.user, input.projectId);
      return pagesResponse(await save(pagesKey(input.projectId), operationPagesSchema, [], input.pages, input.expectedRevision, ctx.user));
    }),
  });
}
