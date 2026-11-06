/** Pure configuration policy shared by startup and the audited gateway. */
export type ApprovedAiConfig =
  | { provider: "disabled" }
  | { provider: "azure_openai"; host: string; deployment: string; apiVersion: string; apiKey: string; url: string };

export function aiConfigurationIssues(env: NodeJS.ProcessEnv): string[] {
  if (env.AI_PROVIDER === "disabled") return [];
  if (env.AI_PROVIDER !== "azure_openai") return ["AI_PROVIDER"];
  const issues: string[] = [];
  for (const name of ["AZURE_OPENAI_ENDPOINT", "AZURE_OPENAI_DEPLOYMENT", "AZURE_OPENAI_API_VERSION", "AZURE_OPENAI_API_KEY", "AI_ALLOWED_HOSTS"] as const) {
    if (!env[name]?.trim()) issues.push(name);
  }
  const hosts = (env.AI_ALLOWED_HOSTS || "").split(",").map(host => host.trim().toLowerCase());
  if (hosts.some(host => !/^(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+[a-z0-9](?:[a-z0-9-]*[a-z0-9])?$/.test(host))) issues.push("AI_ALLOWED_HOSTS");
  try {
    const endpoint = new URL(env.AZURE_OPENAI_ENDPOINT || "");
    // Approved resource origin only: no custom ports, base paths or URL credentials.
    if (endpoint.protocol !== "https:" || endpoint.username || endpoint.password || endpoint.search || endpoint.hash || endpoint.port || endpoint.pathname !== "/" || !hosts.includes(endpoint.hostname)) issues.push("AZURE_OPENAI_ENDPOINT");
    // URL canonicalisation must not hide query/fragment delimiters or a non-root base path.
    if (!/^https:\/\/[^/?#]+\/?$/.test(env.AZURE_OPENAI_ENDPOINT || "")) issues.push("AZURE_OPENAI_ENDPOINT");
  } catch { issues.push("AZURE_OPENAI_ENDPOINT"); }
  for (const name of ["AZURE_OPENAI_DEPLOYMENT", "AZURE_OPENAI_API_VERSION"] as const) {
    const value = env[name] || "";
    if (value !== value.trim() || value.length > 255 || /[\u0000-\u001f\u007f]/.test(value) || value === "." || value === "..") issues.push(name);
  }
  return Array.from(new Set(issues));
}

export function readApprovedAiConfig(env: NodeJS.ProcessEnv = process.env): ApprovedAiConfig {
  if (aiConfigurationIssues(env).length) throw new Error("Invalid approved AI configuration");
  if (env.AI_PROVIDER === "disabled") return { provider: "disabled" };
  const endpoint = new URL(env.AZURE_OPENAI_ENDPOINT!);
  const deployment = env.AZURE_OPENAI_DEPLOYMENT!;
  const apiVersion = env.AZURE_OPENAI_API_VERSION!;
  const url = new URL(`/openai/deployments/${encodeURIComponent(deployment)}/chat/completions`, endpoint);
  url.searchParams.set("api-version", apiVersion);
  if (url.protocol !== "https:" || url.host !== endpoint.host || url.username || url.password || url.hash || url.searchParams.size !== 1) throw new Error("Invalid approved AI destination");
  return { provider: "azure_openai", host: url.hostname, deployment, apiVersion, apiKey: env.AZURE_OPENAI_API_KEY!, url: url.href };
}
