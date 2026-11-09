import { describe, it, expect } from "vitest";
import { createHash } from "node:crypto";
import { validAccessInvitationToken } from "./access-invitation-token";
const token = "a".repeat(64);
const invitation = { accessRequestId: 1, status: "pending", tokenHash: createHash("sha256").update(token).digest("hex"), tokenExpiresAt: 2000 };
describe("approved invitation token", () => {
  it("accepts the matching pending invitation", () => expect(validAccessInvitationToken(invitation,token,1000)).toBe(true));
  it("rejects another token", () => expect(validAccessInvitationToken(invitation,"b".repeat(64),1000)).toBe(false));
  it("rejects expired invites at the exact deadline", () => expect(validAccessInvitationToken(invitation,token,2000)).toBe(false));
  it("rejects reuse after acceptance", () => expect(validAccessInvitationToken({ ...invitation, status: "accepted" },token,1000)).toBe(false));
  it("fails closed on missing or malformed hashes", () => { expect(validAccessInvitationToken(null,token)).toBe(false); expect(validAccessInvitationToken({ ...invitation, tokenHash: "short" },token,1000)).toBe(false); });
});
