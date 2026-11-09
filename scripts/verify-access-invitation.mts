import 'dotenv/config';
import { eq, and, inArray } from 'drizzle-orm';
import { createHash } from 'node:crypto';
import assert from 'node:assert/strict';
import * as db from '../server/db';
import { invitations, accessRequests, users, projectUsers } from '../drizzle/schema';
import { applyApprovedAccessInvitation } from '../server/access-request-service';
const email = 'northstart-invite-test-20261109@example.invalid';
const database = await db.getDb();
assert(database, 'Database unavailable');
const [invitation] = await database.select().from(invitations).where(and(eq(invitations.email,email),eq(invitations.status,'pending')));
assert(invitation?.accessRequestId, 'Approved test invitation not found');
const token = 'c'.repeat(64);
await database.update(invitations).set({ tokenHash: createHash('sha256').update(token).digest('hex'), tokenExpiresAt: Date.now()+60000 }).where(eq(invitations.id,invitation.id));
const openId = 'access-invitation-integration-20261109';
let userId: number | undefined;
try {
  await db.upsertUser({ openId, email, name: 'TESTE reversível — convite', loginMethod: 'email', role: 'user', accountStatus: 'pending' });
  const user = await db.getUserByOpenId(openId); assert(user); userId=user.id;
  await assert.rejects(() => applyApprovedAccessInvitation(user.id,email,'d'.repeat(64)));
  assert.equal((await db.getUserById(user.id))?.accountStatus,'pending');
  await applyApprovedAccessInvitation(user.id,email,token);
  const active = await db.getUserById(user.id);
  assert.equal(active?.accountStatus,'active'); assert.equal(active?.role, invitation.role); assert.equal(active?.companyId,invitation.companyId);
  const scope = (await db.getUserProjects(user.id)).map(project => project.projectId);
  assert.deepEqual(scope.sort(),JSON.parse(invitation.projectIdsJson!).sort());
  await assert.rejects(() => applyApprovedAccessInvitation(user.id,email,token));
  console.log('PASS: invalid token rejected; valid token activates approved company/role/scope; reuse rejected. No real email sent.');
} finally {
  if (userId) { await database.delete(projectUsers).where(eq(projectUsers.userId,userId)); await database.delete(users).where(eq(users.id,userId)); }
  console.log('Temporary test account removed.');
}
process.exit(0);
