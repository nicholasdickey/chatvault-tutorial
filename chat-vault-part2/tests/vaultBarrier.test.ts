import { it, describe, afterAll, expect } from "@jest/globals";
import postgres from "postgres";
import { randomUUID } from "node:crypto";
import { purgeChatVaultData } from "../src/lifecycle/purge.js";
const uri = process.env.DATABASE_URL || "";
const parsed = new URL(uri);
const enabled = process.env.DELETION_BACKEND_TESTS === "1";
if (
  enabled &&
  (!["localhost", "127.0.0.1"].includes(parsed.hostname) ||
    !parsed.pathname.startsWith("/deletion_"))
)
  throw Error("Isolated vault test DB required");
(enabled ? describe : describe.skip)("vault purge", () => {
  const sql = postgres(uri, { max: 4 });
  afterAll(async () => {
    await sql.end({ timeout: 2 });
  });
  it("purges aliases, topics, embeddings and incomplete saves, fences stale writers and retries idempotently", async () => {
    const owner = randomUUID(),
      alias = randomUUID(),
      other = randomUUID(),
      request = randomUUID();
    await sql`insert into user_id_merges(from_user_id,to_user_id) values(${alias},${owner})`;
    const [chat] =
      await sql`insert into chats(user_id,title,turns,embedding) values(${alias},'synthetic owned chat','[]',array_fill(0::real,array[1536])::vector) returning id`;
    const [topic] =
      await sql`insert into topics(user_id,name,name_norm,embedding) values(${owner},'synthetic topic','topic',array_fill(0::real,array[1536])::vector) returning id`;
    const [job] =
      await sql`insert into chat_save_jobs(user_id,title) values(${alias},'synthetic incomplete save') returning id`;
    await sql`insert into chat_topics(chat_id,topic_id) values(${chat!.id},${topic!.id})`;
    await sql`insert into chat_save_job_turns(job_id,turn_index,prompt,response) values(${job!.id},0,'synthetic prompt','synthetic response')`;
    await sql`insert into chats(turns,user_id,title) values('[]',${other},'synthetic other account')`;
    const result = await purgeChatVaultData(sql, request, owner);
    expect(result.counts).toEqual({ chats: 1, topics: 1, incompleteSaves: 1 });
    expect(result.ids).toContain(alias);
    expect(
      Number(
        (
          await sql`select count(*) n from chat_topics where chat_id=${chat!.id}`
        )[0]?.n,
      ),
    ).toBe(0);
    expect(
      Number(
        (
          await sql`select count(*) n from chat_save_job_turns where job_id=${job!.id}`
        )[0]?.n,
      ),
    ).toBe(0);
    for (const id of [owner, alias]) {
      await expect(
        sql`insert into chats(turns,user_id,title) values('[]',${id},'stale write')`,
      ).rejects.toMatchObject({ code: "42501" });
      await expect(
        sql`insert into topics(user_id,name,name_norm) values(${id},'stale topic','topic')`,
      ).rejects.toMatchObject({ code: "42501" });
      await expect(
        sql`insert into chat_save_jobs(user_id,title) values(${id},'stale save job')`,
      ).rejects.toMatchObject({ code: "42501" });
    }
    await expect(
      sql`insert into user_id_merges(from_user_id,to_user_id) values(${randomUUID()},${owner})`,
    ).rejects.toMatchObject({ code: "42501" });
    expect((await purgeChatVaultData(sql, request, owner)).ids).toContain(
      alias,
    );
    expect(
      Number(
        (await sql`select count(*) n from chats where user_id=${other}`)[0]?.n,
      ),
    ).toBe(1);
    await sql`insert into chats(turns,user_id,title) values('[]',${other},'still writable')`;
  });
  it("waits for a save already writing, then removes its committed row", async () => {
    const owner = randomUUID(),
      request = randomUUID();
    let release!: () => void, entered!: () => void;
    const gate = new Promise<void>((resolve) => (release = resolve)),
      ready = new Promise<void>((resolve) => (entered = resolve));
    const writer = sql.begin(async (tx) => {
      await tx`select pg_advisory_xact_lock(hashtextextended(${"chatvault-owner:" + owner},0))`;
      entered();
      await gate;
      await tx`insert into chats(turns,user_id,title) values('[]',${owner},'in-flight synthetic save')`;
    });
    await ready;
    let completed = false;
    const deleting = purgeChatVaultData(sql, request, owner).then((result) => {
      completed = true;
      return result;
    });
    try {
      await new Promise((resolve) => setTimeout(resolve, 30));
      expect(completed).toBe(false);
    } finally {
      release();
    }
    await writer;
    await deleting;
    expect(
      Number(
        (await sql`select count(*) n from chats where user_id=${owner}`)[0]?.n,
      ),
    ).toBe(0);
  });
});
