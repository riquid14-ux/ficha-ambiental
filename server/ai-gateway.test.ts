import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
const mocks = vi.hoisted(() => ({ db: vi.fn(), insert: vi.fn(), values: vi.fn(), fetch: vi.fn() }));
vi.mock("./db", () => ({ getDb: mocks.db }));
import { callApprovedAi, type AiInput } from "./ai-gateway";
import { aiConfigurationIssues } from "./ai-policy";
import { callLLM } from "./llm-provider";
import { invokeLLM, listLLMModels } from "./_core/llm";
import { documentReviewError } from "../client/src/components/standards/standards-document-review-text";
const config = {
  AI_PROVIDER: "azure_openai", AI_ALLOWED_HOSTS: "approved.example",
  AZURE_OPENAI_ENDPOINT: "https://approved.example", AZURE_OPENAI_DEPLOYMENT: "IT deployment/one",
  AZURE_OPENAI_API_VERSION: "test-version+1", AZURE_OPENAI_API_KEY: "test-key",
};
const input: AiInput = {
  purpose: "standards_document", actor: { id: 42 }, entity: "standards_checkpoints", entityId: null,
  checkpointIds: ["iso:checkpoint"],
  messages: [{ role: "system", content: "SYNTHETIC SYSTEM SECRET" }, { role: "user", content: "SYNTHETIC DOCUMENT 😀 https://private.example/file" }],
  reasoning: { effort: "medium" },
  response_format: { type: "json_schema", json_schema: { name: "test", strict: true, schema: { type: "object", additionalProperties: false, properties: {}, required: [] } } },
};
const envelope = { id: "test-response", created: 1, model: "IT deployment/one", choices: [{ index: 0, finish_reason: "stop", message: { role: "assistant", content: "SYNTHETIC RESPONSE", tool_calls: [] } }] };
beforeEach(() => {
  vi.resetAllMocks();
  for (const [key, value] of Object.entries(config)) vi.stubEnv(key, value);
  // Legacy configurations cannot select or act as fallback transports.
  vi.stubEnv("LLM_PROVIDER", "auto"); vi.stubEnv("GEMINI_API_KEY", "test-key");
  vi.stubEnv("BUILT_IN_FORGE_API_URL", "https://forge.manus.im"); vi.stubEnv("BUILT_IN_FORGE_API_KEY", "test-key");
  vi.stubGlobal("fetch", mocks.fetch);
  mocks.insert.mockReturnValue({ values: mocks.values }); mocks.values.mockResolvedValue([{ affectedRows: 1 }]);
  mocks.db.mockResolvedValue({ insert: mocks.insert }); mocks.fetch.mockResolvedValue(new Response(JSON.stringify(envelope), { status: 200 }));
});
afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); vi.restoreAllMocks(); });
const audits = () => mocks.values.mock.calls.map(call => call[0]);

describe("approved AI boundary", () => {
  it.each(["", "disabled", "auto", "gemini", "manus", "unknown"])("provider %s fails closed without fetch/audit", async provider => {
    vi.stubEnv("AI_PROVIDER", provider);
    await expect(callApprovedAi(input)).rejects.toMatchObject({ code: "PRECONDITION_FAILED" });
    expect(mocks.fetch).not.toHaveBeenCalled(); expect(mocks.db).not.toHaveBeenCalled();
  });
  it.each(Object.keys(config).filter(key => key !== "AI_PROVIDER"))("missing %s blocks egress", async key => {
    vi.stubEnv(key, ""); await expect(callApprovedAi(input)).rejects.toMatchObject({ code: "PRECONDITION_FAILED" }); expect(mocks.fetch).not.toHaveBeenCalled();
  });
  it.each([
    "http://approved.example", "https://approved.example.evil", "https://evilapproved.example", "https://user:pass@approved.example", "https://approved.example?secret=1", "https://approved.example#fragment", "https://approved.example?", "https://approved.example#", "https://approved.example:8443", "https://approved.example/base", "https://approved.example/base/..",
  ])("rejects unsafe endpoint %s", async endpoint => {
    vi.stubEnv("AZURE_OPENAI_ENDPOINT", endpoint); await expect(callApprovedAi(input)).rejects.toMatchObject({ code: "PRECONDITION_FAILED" }); expect(mocks.fetch).not.toHaveBeenCalled();
  });
  it("rejects wildcard/URL allowlists and anonymous internal calls", async () => {
    for (const hosts of ["*.example", "https://approved.example", "approved.example,"]) {
      vi.stubEnv("AI_ALLOWED_HOSTS", hosts); await expect(callApprovedAi(input)).rejects.toMatchObject({ code: "PRECONDITION_FAILED" });
    }
    vi.stubEnv("AI_ALLOWED_HOSTS", config.AI_ALLOWED_HOSTS);
    await expect(callApprovedAi({ ...input, actor: undefined })).rejects.toMatchObject({ code: "PRECONDITION_FAILED" }); expect(mocks.fetch).not.toHaveBeenCalled();
  });
  it("preserves messages/schema/reasoning, full envelope, absent token budget, encoded URL and audit order", async () => {
    const events: string[] = [];
    mocks.values.mockImplementation(async row => { events.push(row.action); return [{ affectedRows: 1 }]; });
    mocks.fetch.mockImplementation(async () => { events.push("fetch"); return new Response(JSON.stringify(envelope)); });
    expect(await callApprovedAi(input)).toEqual(envelope);
    expect(events).toEqual(["ai_request", "fetch", "ai_response"]);
    const [url, init] = mocks.fetch.mock.calls[0];
    expect(url).toBe("https://approved.example/openai/deployments/IT%20deployment%2Fone/chat/completions?api-version=test-version%2B1");
    expect(init.redirect).toBe("error"); expect(init.signal).toBeInstanceOf(AbortSignal);
    const sent = JSON.parse(init.body);
    expect(sent).toEqual({ model: config.AZURE_OPENAI_DEPLOYMENT, messages: input.messages, response_format: input.response_format, reasoning: input.reasoning });
    expect(sent).not.toHaveProperty("max_tokens");
    const [request, response] = audits().map(row => JSON.parse(row.newValue));
    expect(request.sha256).toBe(createHash("sha256").update(init.body).digest("hex"));
    expect(request.requestCharacters).toBe(init.body.length); expect(request.requestBytes).toBe(Buffer.byteLength(init.body));
    expect(request.correlationId).toBe(response.correlationId); expect(request.actorId).toBe(42);
    expect(response).toMatchObject({ status: "ok", responseCharacters: JSON.stringify(envelope).length });
    const log = JSON.stringify(audits());
    for (const sensitive of ["SYNTHETIC SYSTEM SECRET", "SYNTHETIC DOCUMENT", "SYNTHETIC RESPONSE", "private.example", "test-key"]) expect(log).not.toContain(sensitive);
    expect(audits()[0]).toMatchObject({ userId: 42, userName: null, entity: "standards_checkpoints", entityId: null });
  });
  it("forwards camelCase JSON schema and exact explicit import token budget", async () => {
    await callApprovedAi({ ...input, response_format: undefined, responseFormat: input.response_format, maxTokens: 16384, temperature: 0.1 });
    expect(JSON.parse(mocks.fetch.mock.calls[0][1].body)).toMatchObject({ max_tokens: 16384, temperature: 0.1, response_format: input.response_format });
  });
  it.each([301, 302, 307, 308, 400, 429, 500, 503])("upstream %s has one attempt, sanitized error and correlated response audit", async status => {
    const log = vi.spyOn(console, "warn"); const errorLog = vi.spyOn(console, "error");
    mocks.fetch.mockResolvedValue(new Response("SYNTHETIC DOCUMENT test-key", { status, headers: { location: "https://evil.example" } }));
    await expect(callApprovedAi(input)).rejects.toMatchObject({ code: "BAD_GATEWAY", message: "Não foi possível obter uma análise por IA / AI analysis unavailable." });
    expect(mocks.fetch).toHaveBeenCalledTimes(1); expect(new URL(mocks.fetch.mock.calls[0][0]).hostname).toBe("approved.example");
    expect(JSON.parse(audits()[1].newValue)).toMatchObject({ status: "error", httpStatus: status });
    expect(JSON.stringify(audits())).not.toContain("SYNTHETIC DOCUMENT"); expect(log).not.toHaveBeenCalled(); expect(errorLog).not.toHaveBeenCalled();
  });
  it.each(["network", "timeout", "invalid-json", "error-envelope"])("%s failure never retries", async failure => {
    if (failure === "network" || failure === "timeout") mocks.fetch.mockRejectedValue(new Error("SYNTHETIC DOCUMENT test-key"));
    else mocks.fetch.mockResolvedValue(new Response(failure === "invalid-json" ? "SYNTHETIC DOCUMENT" : JSON.stringify({ error: "SYNTHETIC DOCUMENT" })));
    await expect(callApprovedAi(input)).rejects.toMatchObject({ code: "BAD_GATEWAY" }); expect(mocks.fetch).toHaveBeenCalledTimes(1); expect(audits()).toHaveLength(2);
  });
  it.each(["no-db", "db-error", "insert-error", "no-op"])("request audit %s blocks all fetch", async failure => {
    if (failure === "no-db") mocks.db.mockResolvedValue(null);
    if (failure === "db-error") mocks.db.mockRejectedValue(new Error("test-key"));
    if (failure === "insert-error") mocks.values.mockRejectedValue(new Error("SYNTHETIC DOCUMENT"));
    if (failure === "no-op") mocks.values.mockResolvedValue([{ affectedRows: 0 }]);
    await expect(callApprovedAi(input)).rejects.toMatchObject({ code: "INTERNAL_SERVER_ERROR", message: "Auditoria de IA indisponível / AI audit unavailable." }); expect(mocks.fetch).not.toHaveBeenCalled();
  });
  it.each([true, false])("response audit fails after upstream success=%s without a second external call", async success => {
    if (!success) mocks.fetch.mockRejectedValue(new Error("network"));
    mocks.values.mockResolvedValueOnce([{ affectedRows: 1 }]).mockRejectedValueOnce(new Error("SYNTHETIC RESPONSE test-key"));
    await expect(callApprovedAi(input)).rejects.toMatchObject({ code: "INTERNAL_SERVER_ERROR" }); expect(mocks.fetch).toHaveBeenCalledTimes(1);
  });
  it("compatibility delegates once and cannot bypass disabled/missing actor", async () => {
    expect(await callLLM([{ role: "user", content: "test" }], 16384, { purpose: "weekly_import_preview", actor: { id: 42 }, entity: "projects", entityId: 3 })).toEqual({ content: "SYNTHETIC RESPONSE", provider: "azure_openai" });
    vi.stubEnv("AI_PROVIDER", "disabled"); await expect(callLLM([{ role: "user", content: "test" }])).rejects.toMatchObject({ code: "PRECONDITION_FAILED" }); expect(mocks.fetch).toHaveBeenCalledTimes(1);
  });
  it("legacy core invocation and catalogue are blocked even with explicit legacy URLs", async () => {
    await expect(invokeLLM({ messages: input.messages })).rejects.toMatchObject({ code: "PRECONDITION_FAILED" }); await expect(listLLMModels()).rejects.toMatchObject({ code: "PRECONDITION_FAILED" }); expect(mocks.fetch).not.toHaveBeenCalled();
  });
  it("corporate policy accepts only disabled or fully approved Azure", () => {
    expect(aiConfigurationIssues({})).toEqual(["AI_PROVIDER"]); expect(aiConfigurationIssues({ AI_PROVIDER: "disabled" })).toEqual([]);
    expect(aiConfigurationIssues(config)).toEqual([]); expect(aiConfigurationIssues({ ...config, AZURE_OPENAI_API_KEY: "" })).toContain("AZURE_OPENAI_API_KEY");
  });
  it.each(["pt", "en"])("PT/EN manual guidance remains honest (%s)", language => {
    const message = documentReviewError({ data: { code: "PRECONDITION_FAILED" } }, language);
    expect(message).toContain(language === "en" ? "manual review" : "revisão manual"); expect(message).toContain(language === "en" ? "current evidence" : "evidência atual");
  });
  it("all five feature invocations use the gateway and no executable legacy model helper", () => {
    const standards = readFileSync("server/standards-analysis.ts", "utf8"); const leed = readFileSync("server/leed-material-analysis.ts", "utf8"); const router = readFileSync("server/routers.ts", "utf8");
    expect(standards.match(/await callApprovedAi\(/g)).toHaveLength(2); expect(leed.match(/await callApprovedAi\(/g)).toHaveLength(1); expect(router.match(/await callApprovedAi\(/g)).toHaveLength(2);
    for (const code of [standards, leed, router]) { expect(code).not.toContain("invokeLLM"); expect(code).not.toContain("callLLM"); }
  });
});
