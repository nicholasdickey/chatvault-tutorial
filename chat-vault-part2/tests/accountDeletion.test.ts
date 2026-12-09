import { afterAll, beforeAll, describe, expect, it } from '@jest/globals';
import { randomUUID } from 'node:crypto';
import { sql } from 'drizzle-orm';
import { db, closeDatabaseConnection } from '../src/db/index.js';
import { resolveDeclaredUserIdWithMerge } from '../src/user/userMerge.js';

const enabled = process.env.DELETION_BACKEND_TESTS === '1';
const uri = new URL(process.env.DATABASE_URL || 'http://invalid');
if (enabled && (!['localhost', '127.0.0.1'].includes(uri.hostname) || !uri.pathname.startsWith('/deletion_'))) {
    throw new Error('Isolated loopback deletion database required');
}
const oldFlag = process.env.CUSTOMER_DELETION_GUARDS_ENABLED;
const ids: string[] = [];
(enabled ? describe : describe.skip)('deleted identity canonical mapping', () => {
beforeAll(() => { process.env.CUSTOMER_DELETION_GUARDS_ENABLED = '1'; });
afterAll(async () => {
    for (const id of ids) await db.execute(sql`delete from chatvault_deleted_identities where user_id=${id}`);
    if (oldFlag === undefined) delete process.env.CUSTOMER_DELETION_GUARDS_ENABLED;
    else process.env.CUSTOMER_DELETION_GUARDS_ENABLED = oldFlag;
    await closeDatabaseConnection();
});
async function erasedId() {
    const id = `test-${randomUUID()}`;
    await db.execute(sql`insert into chatvault_deleted_identities(user_id,request_id) values (${id},${randomUUID()}::uuid)`);
    ids.push(id);
    return id;
}

    it('starts a fresh verified vault without restoring an erased alias', async () => {
        const declared = await erasedId(), canonical = `fresh-${randomUUID()}`;
        const result = await resolveDeclaredUserIdWithMerge({ userId: declared, title: 'example' }, { 'x-a6-canonical-user-id': canonical });
        expect(result).toEqual({ userId: canonical, title: 'example' });
        const mappings = await db.execute(sql`select 1 from user_id_merges where from_user_id=${declared}`);
        expect(mappings).toHaveLength(0);
    });
    it('rejects an erased trusted identity', async () => {
        const canonical = await erasedId();
        await expect(resolveDeclaredUserIdWithMerge({ userId: `fresh-${randomUUID()}` }, { 'x-a6-canonical-user-id': canonical })).rejects.toThrow('Vault access has been deleted');
    });
    it('requires a trusted canonical identity before rewriting', async () => {
        const args = { userId: await erasedId() };
        expect(await resolveDeclaredUserIdWithMerge(args, {})).toBe(args);
    });
});
