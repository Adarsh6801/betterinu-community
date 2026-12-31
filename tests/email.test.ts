import { beforeAll, describe, expect, it } from "vitest";
import { createWorld } from "./helpers";

describe("email switch", () => {
  let world: Awaited<ReturnType<typeof createWorld>>;
  beforeAll(async () => { world = await createWorld(); });
  const queue = (key: string, user: string) => world.db.query("insert into public.email_outbox (dedupe_key, user_id, kind) values ($1, $2, 'attended')", [key, user]);
  const total = async () => Number((await world.one("select count(*) as n from public.email_outbox")).n);

  it("queues only while on, and drops waiting emails when turned off", async () => {
    const user = (await world.one("insert into auth.users (email) values ('a@example.test') returning id")).id;
    await queue("one", user);
    expect(await total()).toBe(1);
    await world.db.exec("update public.email_settings set enabled = false");
    expect(await total()).toBe(0);
    await queue("two", user);
    expect(await total()).toBe(0);
    await expect(world.as(user, "select * from public.email_settings")).rejects.toThrow(/permission denied/);
    await expect(world.as(user, "select public.allow_attempt('x', 1)")).rejects.toThrow(/permission denied/);
  });
  it("cannot be turned on without settings", async () => {
    await expect(world.db.exec("update public.email_settings set host = '', enabled = true")).rejects.toThrow(/check constraint/);
  });
  it("limits repeated attempts", async () => {
    const attempt = async () => (await world.one("select public.allow_attempt('k', 2) as ok")).ok;
    expect([await attempt(), await attempt(), await attempt()]).toEqual([true, true, false]);
  });
});
