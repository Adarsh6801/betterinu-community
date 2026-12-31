import { beforeAll, describe, expect, it } from "vitest";
import { createWorld } from "./helpers";
import { normalizePhone } from "../src/lib/phone";

let w: Awaited<ReturnType<typeof createWorld>>;
let admin: string, asker: string, other: string;
beforeAll(async () => {
  w = await createWorld();
  [admin, asker, other] = [await w.admin(), await w.person("Asker"), await w.person("Other")];
});
const ask = async (who: string) => (await w.as(who, "select public.start_discussion('How do I start?', 'Help', null, 'doubts') id"))[0].id as string;
const reply = (who: string, id: string, mentions: string | null = null) => w.as(who, "select public.reply_to_discussion($1, 'Text', $2)", [id, mentions]);
const waiting = async (id: string) => (await w.one("select needs_reply from public.discussions where id = $1", [id])).needs_reply;

describe("phone numbers", () => {
  it("accept common ways of writing them", () => {
    expect(["98765 43210", "098765-43210", "+91 98765 43210", "919876543210", "0091 9876543210"].map(normalizePhone)).toEqual(Array(5).fill("+919876543210"));
    expect(normalizePhone("+1 (415) 555-2671")).toBe("+14155552671");
    expect(["12345", "abc", "", "+0123456789", "5876543210"].map(normalizePhone)).toEqual(Array(5).fill(null));
  });
  it("are needed before registering", async () => {
    const person = await w.person();
    const date = await w.schedule(await w.session());
    await w.db.query("update public.profiles set phone = null where id = $1", [person]);
    await expect(w.register(person, date)).rejects.toThrow(/profile_incomplete/);
    await w.as(person, "update public.profiles set phone = '+14155552671' where id = $1", [person]);
    await w.register(person, date);
  });
  it("are copied from sign-up, and a bad one does not block the account", async () => {
    const add = (phone: string) => w.one("insert into auth.users (email, raw_user_meta_data) values ('p@example.test', $1) returning id", [JSON.stringify({ phone })]);
    const phone = async (id: string) => (await w.one("select phone from public.profiles where id = $1", [id])).phone;
    expect(await phone((await add("+919876543210")).id)).toBe("+919876543210");
    expect(await phone((await add("nonsense")).id)).toBeNull();
  });
});

describe("students and batches", () => {
  it("only admins decide who is a Betterinu student", async () => {
    await expect(w.as(asker, "update public.profiles set is_student = true where id = $1", [asker])).rejects.toThrow(/permission denied/);
    await expect(w.as(asker, "select public.admin_set_students(array[$1]::uuid[], true)", [asker])).rejects.toThrow(/not_admin/);
    expect((await w.as(admin, "select public.admin_set_students(array[$1, $2]::uuid[], true) n", [asker, other]))[0].n).toBe(2);
    expect((await w.as(admin, "select public.admin_set_students(array[$1]::uuid[], false) n", [other]))[0].n).toBe(1);
  });
  it("people see only the batches they are in", async () => {
    const batch = (await w.as(admin, "insert into public.batches (name) values ('Jan 2027') returning id"))[0].id;
    await expect(w.as(asker, "insert into public.batches (name) values ('Mine')")).rejects.toThrow(/row-level security/);
    await expect(w.as(asker, "select public.admin_change_batch($1, array[$2]::uuid[], true)", [batch, asker])).rejects.toThrow(/not_admin/);
    const add = () => w.as(admin, "select public.admin_change_batch($1, array[$2]::uuid[], true) n", [batch, asker]);
    expect((await add())[0].n).toBe(1);
    expect((await add())[0].n).toBe(0);
    expect(await w.as(asker, "select * from public.batches")).toHaveLength(1);
    expect(await w.as(other, "select * from public.batches")).toHaveLength(0);
    expect(await w.as(other, "select * from public.batch_members")).toHaveLength(0);
  });
});

describe("discussions", () => {
  it("waits for the team until an admin answers, and again after a follow-up", async () => {
    const id = await ask(asker);
    await reply(other, id);
    expect(await waiting(id)).toBe(true);
    await reply(admin, id, asker);
    expect(await waiting(id)).toBe(false);
    await w.as(asker, "select public.resolve_discussion($1, true)", [id]);
    await reply(asker, id);
    expect(await w.one("select needs_reply, resolved from public.discussions where id = $1", [id])).toEqual({ needs_reply: true, resolved: false });
  });
  it("is closed to visitors and cannot be written to directly", async () => {
    await expect(w.as(null, "select * from public.discussions")).rejects.toThrow(/permission denied/);
    await expect(w.as(null, "select public.start_discussion('Hello there', 'x', null)")).rejects.toThrow(/permission denied/);
    await expect(w.as(other, "insert into public.discussions (author_id, title, body) values ($1, 'Fake post', 'x')", [asker])).rejects.toThrow(/permission denied/);
  });
  it("only shows names and tags of people who posted", async () => {
    await ask(asker);
    const quiet = await w.person("Quiet");
    const rows = await w.as(other, "select * from public.discussion_people(array[$1, $2]::uuid[])", [asker, quiet]);
    expect(rows).toEqual([{ id: asker, full_name: "Asker", is_admin: false, is_student: true }]);
  });
  it("can be deleted or resolved only by its author or an admin", async () => {
    const id = await ask(asker);
    await expect(w.as(other, "select public.delete_discussion($1)", [id])).rejects.toThrow(/discussion_not_found/);
    await expect(w.as(other, "select public.resolve_discussion($1, true)", [id])).rejects.toThrow(/discussion_not_found/);
    await reply(other, id);
    await expect(w.as(asker, "select public.delete_discussion($1)", [id])).rejects.toThrow(/discussion_has_replies/);
    const mine = (await w.one("select id from public.discussion_replies where discussion_id = $1", [id])).id;
    await expect(w.as(asker, "select public.delete_reply($1)", [mine])).rejects.toThrow(/discussion_not_found/);
    await w.as(admin, "select public.delete_discussion($1)", [id]);
  });
  it("counts one vote per person, up or down, and keeps who voted private", async () => {
    const id = await ask(asker);
    await reply(other, id);
    const replyId = (await w.one("select id from public.discussion_replies where discussion_id = $1", [id])).id;
    const scores = async () => [(await w.one("select score n from public.discussions where id = $1", [id])).n, (await w.one("select score n from public.discussion_replies where id = $1", [replyId])).n];
    const vote = (who: string | null, value: number) => w.as(who, "select public.vote($1, null, $2)", [id, value]);
    await vote(asker, 1); await vote(asker, 1); await vote(other, 1);
    await w.as(asker, "select public.vote(null, $1, -1)", [replyId]);
    expect(await scores()).toEqual([2, -1]);
    await vote(other, -1);
    expect(await scores()).toEqual([0, -1]);
    await vote(other, 0); await vote(other, 0);
    expect(await scores()).toEqual([1, -1]);
    expect(await w.as(other, "select * from public.discussion_votes")).toEqual([]);
    const leaving = await w.person("Leaving");
    await vote(leaving, -1);
    await w.db.query("delete from auth.users where id = $1", [leaving]);
    expect(await scores()).toEqual([1, -1]);
    await expect(vote(null, 1)).rejects.toThrow(/permission denied/);
    await expect(vote(other, 5)).rejects.toThrow(/discussion_not_found/);
    await expect(w.as(other, "insert into public.discussion_votes (user_id, discussion_id) values ($1, $2)", [asker, id])).rejects.toThrow(/permission denied/);
    await expect(w.as(other, "update public.discussions set score = 99")).rejects.toThrow(/permission denied/);
    await expect(w.as(other, "select public.vote(gen_random_uuid(), null, 1)")).rejects.toThrow(/discussion_not_found/);
  });
  it("counts each reader once", async () => {
    const id = await ask(asker);
    for (const who of [asker, other, other]) await w.as(who, "select public.view_discussion($1)", [id]);
    expect((await w.one("select view_count n from public.discussions where id = $1", [id])).n).toBe(2);
    await expect(w.as(other, "select * from public.discussion_views")).rejects.toThrow(/permission denied/);
  });
  it("needs a title and tidy tags, and only the author can edit", async () => {
    const start = (title: string | null, tags: string[], category = "projects") => w.as(asker, "select public.start_discussion($1, 'Text', null, $2, $3) id", [title, category, tags]);
    await expect(start(" ", [])).rejects.toThrow(/title_required/);
    await expect(start("A fine title", ["no spaces"])).rejects.toThrow(/invalid_tags/);
    await expect(start("A fine title", ["a", "b", "c", "d", "e", "f"])).rejects.toThrow(/invalid_tags/);
    await expect(start("A fine title", [], "nonsense")).rejects.toThrow(/check constraint/);
    const id = (await start("A fine title", [" React ", "react", "c++"]))[0].id;
    expect(await w.one("select tags, needs_reply from public.discussions where id = $1", [id])).toEqual({ tags: ["c++", "react"], needs_reply: false });
    expect(await w.as(other, "select * from public.popular_tags()")).toEqual([{ tag: "c++", posts: 1 }, { tag: "react", posts: 1 }]);
    const edit = (who: string) => w.as(who, "select public.edit_discussion($1, 'A new title', 'New', null, 'doubts', '{}')", [id]);
    await expect(edit(other)).rejects.toThrow(/discussion_not_found/);
    await expect(edit(admin)).rejects.toThrow(/discussion_not_found/);
    await edit(asker);
    expect(await w.one("select title, needs_reply, edited_at is not null edited from public.discussions where id = $1", [id])).toEqual({ title: "A new title", needs_reply: true, edited: true });
  });
  it("only admins pin posts", async () => {
    const id = await ask(asker);
    await expect(w.as(asker, "select public.admin_pin_discussion($1, true)", [id])).rejects.toThrow(/not_admin/);
    await w.as(admin, "select public.admin_pin_discussion($1, true)", [id]);
    expect((await w.one("select pinned from public.discussions where id = $1", [id])).pinned).toBe(true);
  });
  it("keeps replies one level under a comment, and protects other people's replies", async () => {
    const id = await ask(asker), elsewhere = await ask(asker);
    const under = async (who: string, parent: string | null, post = id) => (await w.as(who, "select public.reply_to_discussion($1, 'Text', null, $2) id", [post, parent]))[0].id;
    const comment = await under(other, null);
    const answer = await under(asker, comment);
    await expect(under(other, answer)).rejects.toThrow(/discussion_not_found/);
    await expect(under(other, comment, elsewhere)).rejects.toThrow(/discussion_not_found/);
    await expect(w.as(other, "select public.delete_reply($1)", [comment])).rejects.toThrow(/discussion_has_replies/);
    await w.as(admin, "select public.delete_reply($1)", [comment]);
    expect((await w.one("select count(*)::int n from public.discussion_replies where discussion_id = $1", [id])).n).toBe(0);
  });
  it("can only tag people in the discussion, and limits how much one person posts", async () => {
    const id = await ask(other);
    await expect(reply(other, id, admin)).rejects.toThrow(/discussion_not_found/);
    const busy = await w.person("Busy");
    for (let i = 0; i < 30; i++) await reply(busy, id);
    await expect(reply(busy, id)).rejects.toThrow(/too_many_posts/);
  });
});

describe("scheduling one session on several dates", () => {
  const dates = (...days: number[]) => JSON.stringify(days.map((d) => ({ starts_at: new Date(Date.now() + d * 864e5), ends_at: new Date(Date.now() + d * 864e5 + 18e5), url: "" })));
  it("creates all dates or none", async () => {
    const id = await w.session();
    const total = async () => Number((await w.one("select count(*) n from public.schedules where session_id = $1", [id])).n);
    await expect(w.as(asker, "select public.admin_schedule_dates($1, 10, $2)", [id, dates(1)])).rejects.toThrow(/not_admin/);
    await expect(w.as(admin, "select public.admin_schedule_dates($1, 10, $2)", [id, dates(1).replace("}]", '},{"starts_at":"2030-01-02","ends_at":"2030-01-01"}]')])).rejects.toThrow();
    expect(await total()).toBe(0);
    await w.as(admin, "select public.admin_schedule_dates($1, 10, $2)", [id, dates(1, 2, 3)]);
    expect(await total()).toBe(3);
  });
});
