import { createHash, timingSafeEqual } from "node:crypto";
export function validAccessInvitationToken(invite: { accessRequestId: number | null; status: string; tokenHash: string | null; tokenExpiresAt: number | null } | null, token: string, now = Date.now()): boolean {
  if (!invite?.accessRequestId || invite.status !== "pending" || !invite.tokenHash || !/^[a-f0-9]{64}$/.test(invite.tokenHash) || !/^[a-f0-9]{64}$/.test(token) || !invite.tokenExpiresAt || invite.tokenExpiresAt <= now) return false;
  return timingSafeEqual(Buffer.from(invite.tokenHash, "hex"), createHash("sha256").update(token).digest());
}
