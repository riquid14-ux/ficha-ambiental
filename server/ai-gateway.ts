import { createHash, randomUUID } from "node:crypto";
import { TRPCError } from "@trpc/server";
import { auditLog } from "../drizzle/schema";
import { getDb } from "./db";
import { readApprovedAiConfig } from "./ai-policy";
import type { Message, ResponseFormat, InvokeResult } from "./_core/llm";

export type AiActor = { id: number };
export type AiPurpose = "standards_document" | "standards_joint_document" | "leed_material_document" | "weekly_import_preview" | "weekly_import_legacy";
export type AiEntity = "standards_checkpoints" | "leed_material_documents" | "projects";
export type AiInput = {
  purpose: AiPurpose;
  actor: AiActor | undefined;
  entity: AiEntity;
  entityId: number | null;
  checkpointIds?: string[];
  messages: Message[];
  responseFormat?: ResponseFormat;
  response_format?: ResponseFormat;
  reasoning?: Record<string, unknown>;
  maxTokens?: number;
  temperature?: number;
};
export type AiResponseEnvelope = InvokeResult;
export const AI_INACTIVE_MESSAGE = "A análise por IA não está ativa neste ambiente / AI analysis is not enabled in this environment.";
const unavailable = () => new TRPCError({ code: "PRECONDITION_FAILED", message: AI_INACTIVE_MESSAGE });
const auditFailure = () => new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "Auditoria de IA indisponível / AI audit unavailable." });
const upstreamFailure = () => new TRPCError({ code: "BAD_GATEWAY", message: "Não foi possível obter uma análise por IA / AI analysis unavailable." });

export function getApprovedAiConfig() {
  try {
    const config = readApprovedAiConfig();
    if (config.provider === "disabled") throw unavailable();
    return config;
  } catch { throw unavailable(); }
}

/** Acknowledged insert is mandatory; the legacy best-effort audit helper is not used. */
async function writeAudit(input: AiInput, action: "ai_request" | "ai_response", metadata: Record<string, unknown>) {
  try {
    const database = await getDb();
    if (!database) throw auditFailure();
    const acknowledgement = await database.insert(auditLog).values({
      userId: input.actor!.id, userName: null, action,
      entity: input.entity, entityId: input.entityId,
      oldValue: null, newValue: JSON.stringify(metadata), createdAt: new Date(),
    });
    if (acknowledgement[0]?.affectedRows !== 1) throw auditFailure();
  } catch { throw auditFailure(); }
}

/** One external attempt, no retry/fallback, no content/headers/error bodies in audit or public errors. */
export async function callApprovedAi(input: AiInput): Promise<AiResponseEnvelope> {
  const config = getApprovedAiConfig();
  if (!Number.isSafeInteger(input.actor?.id) || input.actor!.id <= 0 ||
      !["standards_document", "standards_joint_document", "leed_material_document", "weekly_import_preview", "weekly_import_legacy"].includes(input.purpose) ||
      !["standards_checkpoints", "leed_material_documents", "projects"].includes(input.entity) ||
      (input.entityId !== null && (!Number.isSafeInteger(input.entityId) || input.entityId <= 0))) throw unavailable();
  const payload = {
    model: config.deployment,
    messages: input.messages,
    ...(input.responseFormat !== undefined || input.response_format !== undefined ? { response_format: input.responseFormat ?? input.response_format } : {}),
    ...(input.reasoning !== undefined ? { reasoning: input.reasoning } : {}),
    ...(input.maxTokens !== undefined ? { max_tokens: input.maxTokens } : {}),
    ...(input.temperature !== undefined ? { temperature: input.temperature } : {}),
  };
  // Hash the exact serialized payload sent, including system prompt and JSON schema.
  // Counts are UTF-16 code units of serialized JSON; bytes are explicitly UTF-8.
  const body = JSON.stringify(payload);
  const correlationId = randomUUID();
  const common = { correlationId, purpose: input.purpose, actorId: input.actor!.id, entity: input.entity, entityId: input.entityId };
  await writeAudit(input, "ai_request", {
    ...common, timestamp: new Date().toISOString(), provider: config.provider,
    host: config.host, deployment: config.deployment,
    checkpointIds: input.checkpointIds,
    sha256: createHash("sha256").update(body, "utf8").digest("hex"),
    requestCharacters: body.length, requestBytes: Buffer.byteLength(body, "utf8"), characterUnit: "UTF-16 code units",
  });
  const started = Date.now();
  let result: AiResponseEnvelope | undefined;
  let status: "ok" | "error" = "error";
  let httpStatus: number | undefined;
  let responseCharacters = 0;
  try {
    const response = await fetch(config.url, {
      method: "POST", redirect: "error", signal: AbortSignal.timeout(60000),
      headers: { "content-type": "application/json", "api-key": config.apiKey }, body,
    });
    httpStatus = response.status;
    if (!response.ok) {
      await response.body?.cancel().catch(() => undefined);
      throw upstreamFailure();
    }
    const data: unknown = await response.json();
    if (!data || typeof data !== "object" || "error" in data || !("choices" in data) || !Array.isArray(data.choices)) throw upstreamFailure();
    result = data as AiResponseEnvelope;
    responseCharacters = JSON.stringify(data).length;
    status = "ok";
  } catch {
    // Deliberately discard upstream exceptions, body, statusText and stack.
    status = "error";
  }
  // A post-send failure is surfaced, never re-sent; HTTP and DB are not atomic.
  await writeAudit(input, "ai_response", { ...common, timestamp: new Date().toISOString(), status, httpStatus, durationMs: Date.now() - started, responseCharacters });
  if (status !== "ok" || !result) throw upstreamFailure();
  return result;
}
