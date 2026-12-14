import { CHAT_SAVE_QUEUE, getRedis } from "../utils/redis.js";
export const sweepQueue = `
if redis.call('LLEN',KEYS[1])>10000 then return -1 end
local owners={}
for _,id in ipairs(cjson.decode(ARGV[1])) do owners[id]=true end
for _,raw in ipairs(redis.call('LRANGE',KEYS[1],0,-1)) do
 local ok,p=pcall(cjson.decode,raw)
 if not ok or type(p)~='table' then return -1 end
 if owners[p.userId] or owners[p.fromUserId] or owners[p.toUserId] then
  redis.call('LREM',KEYS[1],0,raw)
  if type(p.jobId)=='string' then redis.call('DEL','chatvault:job:'..p.jobId) end
 end
end
return 1`;
export async function clearPrivateData(ids: string[], redis = getRedis()) {
  for (const id of ids) await redis.set("chatvault:deleted:" + id, 1);
  for (const key of [CHAT_SAVE_QUEUE, CHAT_SAVE_QUEUE + ":dlq"]) {
    if (
      (await redis.eval<[string], number>(
        sweepQueue,
        [key],
        [JSON.stringify(ids)],
      )) !== 1
    )
      throw Error("Queue unavailable");
  }
  let cursor: number | string = 0;
  const owners = new Set(ids);
  do {
    const page: [number | string, string[]] = await redis.scan(cursor, {
      match: "chatvault:export:v1:*",
      count: 100,
    });
    cursor = page[0];
    if (!page[1].length) continue;
    const records = await redis.mget(...page[1]);
    for (const [index, raw] of records.entries()) {
      if (raw === null) continue;
      const record = typeof raw === "string" ? JSON.parse(raw) : raw;
      if (typeof record?.canonicalUserId !== "string")
        throw Error("Invalid export record");
      if (owners.has(record.canonicalUserId)) await redis.del(page[1][index]);
    }
  } while (String(cursor) !== "0");
}
