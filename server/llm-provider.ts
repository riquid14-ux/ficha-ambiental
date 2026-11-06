import { callApprovedAi, type AiInput } from "./ai-gateway";

export interface LLMMessage { role: "system" | "user" | "assistant"; content: string }
export interface LLMResponse { content: string; provider: "azure_openai" }
/** Compatibility only: AI_PROVIDER policy and mandatory audit live in the sole gateway. */
export async function callLLM(messages: LLMMessage[], maxTokens: number = 16384, context?: Pick<AiInput, "purpose" | "actor" | "entity" | "entityId">): Promise<LLMResponse> {
  const response = await callApprovedAi({
    purpose: context?.purpose ?? "weekly_import_preview", actor: context?.actor,
    entity: context?.entity ?? "projects", entityId: context?.entityId ?? null,
    messages, maxTokens, temperature: 0.1,
  });
  const content = response.choices?.[0]?.message?.content;
  return { content: typeof content === "string" ? content : "", provider: "azure_openai" };
}
