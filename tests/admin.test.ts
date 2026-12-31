import { beforeAll, describe, expect, it } from "vitest";
import { createWorld } from "./helpers";

describe("admin totals", () => {
  let world: Awaited<ReturnType<typeof createWorld>>;
  beforeAll(async () => { world = await createWorld(); });
  it("are refused for everyone who is not an admin", async () => {
    const user = (await world.one("insert into auth.users (email) values ('u@example.test') returning id")).id;
    await expect(world.as(user, "select * from public.admin_schedule_totals('{}')")).rejects.toThrow(/not_admin/);
    await expect(world.as(user, "select * from public.admin_daily_registrations(14, 'Asia/Kolkata')")).rejects.toThrow(/not_admin/);
    await expect(world.as(null, "select * from public.admin_daily_registrations(14, 'Asia/Kolkata')")).rejects.toThrow(/permission denied/);
  });
  it("give one row for every day, even without registrations", async () => {
    const admin = (await world.one("insert into auth.users (email) values ('a@example.test') returning id")).id;
    await world.db.query("insert into public.user_roles (user_id, role) values ($1, 'admin')", [admin]);
    expect(await world.as(admin, "select * from public.admin_daily_registrations(14, 'Asia/Kolkata')")).toHaveLength(14);
  });
});
