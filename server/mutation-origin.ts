// Exact published aliases of this managed project, never wildcard hosting domains.
const MANAGED_PROJECT_ORIGINS = new Set([
  "https://ambientfich.co",
  "https://www.ambientfich.co",
  "https://ambientfich-7cdehgqy.manus.space",
  "https://startcampus-dcape-fca.manus.space",
]);

function strictOrigin(value: string): string | null {
  try {
    const url = new URL(value);
    if (
      !["http:", "https:"].includes(url.protocol) ||
      url.username ||
      url.password ||
      url.pathname !== "/" ||
      url.search ||
      url.hash
    )
      return null;
    return url.origin;
  } catch {
    return null;
  }
}

/** Compare an HTTP Origin with explicit deployment configuration, not spoofable forwarded hosts. */
export function isAllowedMutationOrigin(input: {
  origin: string;
  protocol: string;
  host?: string;
  publicBaseUrl?: string;
  corporate: boolean;
}): boolean {
  const origin = strictOrigin(input.origin);
  if (!origin) return false;
  const direct = input.host
    ? strictOrigin(`${input.protocol}://${input.host}`)
    : null;
  if (origin === direct) return true;
  if (input.publicBaseUrl) {
    try {
      const base = new URL(input.publicBaseUrl);
      if (
        ["http:", "https:"].includes(base.protocol) &&
        !base.username &&
        !base.password &&
        origin === base.origin
      )
        return true;
    } catch {
      /* Malformed configuration cannot grant a new origin. */
    }
  }
  return !input.corporate && MANAGED_PROJECT_ORIGINS.has(origin);
}
