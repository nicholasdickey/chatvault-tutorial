import type { Sql } from "postgres";

/** Called only from the authenticated platform deletion worker, never exposed
 * as an MCP tool. Identity scope originates from platform data, not tool args. */
export async function purgeChatVaultData(
  client: Sql,
  requestId: string,
  canonicalUserId: string,
) {
  if (!canonicalUserId || !/^[a-f0-9-]{36}$/i.test(requestId))
    throw new Error("Invalid deletion plan");
  return client.begin(async (tx) => {
    const [migration] =
      await tx`select to_regclass('chatvault_deleted_identities') as present`;
    if (!migration?.present)
      throw new Error("Deletion barrier migration required");
    // Every synchronous/async writer and merge takes the same owner lock via
    // DB triggers. Lock the canonical identity before discovering legacy rows.
    await tx`select pg_advisory_xact_lock(hashtextextended(${"chatvault-owner:" + canonicalUserId}, 0))`;
    const roots = [canonicalUserId];
    const rows = await tx`with recursive identities(user_id) as (
      select unnest(${roots}::text[])
      union select user_id from chatvault_deleted_identities where request_id = ${requestId}::uuid
      union select m.from_user_id from user_id_merges m join identities i on m.to_user_id = i.user_id
    ) select user_id from identities`;
    const ids = rows.map((row) => String(row.user_id)).sort();
    if (ids.length > 10000)
      throw new Error("Deletion identity scope too large");
    for (const id of ids)
      await tx`select pg_advisory_xact_lock(hashtextextended(${"chatvault-owner:" + id}, 0))`;
    // An inbound edge may have committed while we were acquiring alias locks.
    const incoming =
      await tx`select 1 from user_id_merges where to_user_id=any(${ids}::text[]) and not(from_user_id=any(${ids}::text[])) limit 1`;
    if (incoming.length) throw Error("Retry concurrent merge");
    const conflict =
      await tx`select 1 from user_id_merges where from_user_id = any(${ids}::text[]) and not(to_user_id = any(${ids}::text[])) limit 1`;
    if (conflict.length)
      throw new Error("Ambiguous deletion identity ownership");
    for (const id of ids)
      await tx`insert into chatvault_deleted_identities(user_id, request_id) values (${id}, ${requestId}::uuid) on conflict do nothing`;
    const chats =
      await tx`delete from chats where user_id = any(${ids}::text[]) returning id`;
    const topics =
      await tx`delete from topics where user_id = any(${ids}::text[]) returning id`;
    const jobs =
      await tx`delete from chat_save_jobs where user_id = any(${ids}::text[]) returning id`;
    // chat_topics and chat_save_job_turns are removed by existing FK cascades.
    await tx`delete from user_id_merges where from_user_id = any(${ids}::text[]) or to_user_id = any(${ids}::text[])`;
    const [remaining] = await tx`select
      (select count(*) from chats where user_id = any(${ids}::text[])) +
      (select count(*) from topics where user_id = any(${ids}::text[])) +
      (select count(*) from chat_save_jobs where user_id = any(${ids}::text[])) as total`;
    if (Number(remaining?.total ?? -1) !== 0)
      throw new Error("Vault deletion verification failed");
    return {
      ids,
      counts: {
        chats: chats.length,
        topics: topics.length,
        incompleteSaves: jobs.length,
      },
    };
  });
}
