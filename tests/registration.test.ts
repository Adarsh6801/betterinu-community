import { beforeAll, describe, expect, it } from "vitest";
import { createWorld } from "./helpers";

let w: Awaited<ReturnType<typeof createWorld>>;
let admin: string;
beforeAll(async () => { w = await createWorld(); admin = await w.admin(); });

/** A person who attended one date, plus a second date they might register for. */
async function attendedOnce() {
  const user = await w.person();
  const session = await w.session();
  const first = await w.schedule(session);
  const registration = await w.register(user, first);
  await w.move(first, -40);
  await w.finish(admin, first, [registration]);
  return { user, session, first, registration, second: await w.schedule(session, 600) };
}

describe("one-time attendance", () => {
  it("blocks someone who attended", async () => {
    const { user, second } = await attendedOnce();
    await expect(w.register(user, second)).rejects.toThrow("already_attended");
  });

  it("lets someone who missed it register again", async () => {
    const user = await w.person();
    const session = await w.session();
    const first = await w.schedule(session);
    const registration = await w.register(user, first);
    await w.move(first, -40);
    await w.finish(admin, first, []);
    expect(await w.status(registration)).toBe("missed");
    await w.register(user, await w.schedule(session, 600));
  });

  it("does not count clicking Join as attending", async () => {
    const user = await w.person();
    const session = await w.session();
    const first = await w.schedule(session, 5);
    const registration = await w.register(user, first);
    await w.as(user, "select public.open_join($1)", [first]);
    expect(await w.status(registration)).toBe("registered");
  });

  it("allows an admin's permission exactly once", async () => {
    const { user, session, second } = await attendedOnce();
    await w.as(admin, "select public.admin_permit_again($1, $2, 'Lost connection')", [user, session]);
    const again = await w.register(user, second);
    await w.move(second, -40);
    await w.finish(admin, second, [again]);
    await expect(w.register(user, await w.schedule(session, 900))).rejects.toThrow("already_attended");
    expect(await w.certificates(user)).toHaveLength(1);
  });

  it("returns the permission when the second date is cancelled or missed", async () => {
    const { user, session, second } = await attendedOnce();
    await w.as(admin, "select public.admin_permit_again($1, $2, 'Lost connection')", [user, session]);
    const again = await w.register(user, second);
    await w.as(user, "select public.cancel_registration($1)", [again]);
    await w.register(user, second);
    await w.move(second, -40);
    await w.finish(admin, second, []);
    await w.register(user, await w.schedule(session, 900));
  });

  it("cannot be avoided by joining and then cancelling", async () => {
    const user = await w.person();
    const schedule = await w.schedule(await w.session(), 5);
    const registration = await w.register(user, schedule);
    await w.as(user, "select public.open_join($1)", [schedule]);
    await expect(w.as(user, "select public.cancel_registration($1)", [registration])).rejects.toThrow("too_late_to_cancel");
  });

  it("frees everyone when a date is cancelled by an admin", async () => {
    const user = await w.person();
    const session = await w.session();
    const first = await w.schedule(session);
    const registration = await w.register(user, first);
    await w.as(admin, "select public.admin_cancel_schedule($1)", [first]);
    expect(await w.status(registration)).toBe("cancelled");
    await w.register(user, await w.schedule(session, 600));
  });
});

describe("registering", () => {
  it("allows only one active date per session", async () => {
    const user = await w.person();
    const session = await w.session();
    await w.register(user, await w.schedule(session));
    await expect(w.register(user, await w.schedule(session, 600))).rejects.toThrow("registered_for_other_date");
  });

  it("stops at the seat limit and frees cancelled seats", async () => {
    const schedule = await w.schedule(await w.session(), 60, 1);
    const [a, b] = [await w.person(), await w.person()];
    const first = await w.register(a, schedule);
    await expect(w.register(b, schedule)).rejects.toThrow("schedule_full");
    await w.as(a, "select public.cancel_registration($1)", [first]);
    await w.register(b, schedule);
  });

  it("needs a complete profile, a published session and an open date", async () => {
    const session = await w.session();
    const user = await w.person();
    await w.db.query("update public.profiles set audience = null where id = $1", [user]);
    await expect(w.register(user, await w.schedule(session))).rejects.toThrow("profile_incomplete");
    const ready = await w.person();
    await expect(w.register(ready, await w.schedule(session, -100))).rejects.toThrow("registration_closed");
    const later = await w.schedule(session, 60);
    await w.db.query("update public.sessions set status = 'draft' where id = $1", [session]);
    await expect(w.register(ready, later)).rejects.toThrow("schedule_not_found");
  });
});

describe("the Zoom link", () => {
  it("opens only for registered users near the start", async () => {
    const [user, stranger] = [await w.person(), await w.person()];
    const schedule = await w.schedule(await w.session(), 60);
    await w.register(user, schedule);
    const open = (who: string | null) => w.as(who, "select public.open_join($1) url", [schedule]);
    await expect(open(user)).rejects.toThrow("too_early");
    await w.move(schedule, 9);
    expect((await open(user))[0].url).toContain("zoom.us");
    await expect(open(stranger)).rejects.toThrow("not_registered");
    await expect(open(null)).rejects.toThrow("permission denied");
    await w.move(schedule, -20);
    expect((await open(user))[0].url).toContain("zoom.us"); // rejoining works
    await w.move(schedule, -70);
    await expect(open(user)).rejects.toThrow("schedule_closed");
  });

  it("cannot be read from the table", async () => {
    const user = await w.person();
    await w.register(user, await w.schedule(await w.session()));
    expect(await w.as(user, "select * from public.zoom_meetings")).toEqual([]);
    await expect(w.as(null, "select * from public.zoom_meetings")).rejects.toThrow("permission denied");
  });
});

describe("attendance corrections", () => {
  it("refuses to finish before the start or twice", async () => {
    const schedule = await w.schedule(await w.session());
    await expect(w.finish(admin, schedule, [])).rejects.toThrow("not_started");
    await w.move(schedule, -40);
    await w.finish(admin, schedule, []);
    await expect(w.finish(admin, schedule, [])).rejects.toThrow("schedule_closed");
  });

  it("warns when the person has already registered for a newer date", async () => {
    const user = await w.person();
    const session = await w.session();
    const first = await w.schedule(session);
    const registration = await w.register(user, first);
    await w.move(first, -40);
    await w.finish(admin, first, []);
    await w.register(user, await w.schedule(session, 600));
    const [row] = await w.as(admin, "select public.admin_correct_attendance($1, true) warn", [registration]);
    expect(row.warn).toBe(true);
    expect(await w.status(registration)).toBe("attended");
  });

  it("needs the certificate revoked before marking someone missed", async () => {
    const { user, registration } = await attendedOnce();
    const correct = () => w.as(admin, "select public.admin_correct_attendance($1, false)", [registration]);
    await expect(correct()).rejects.toThrow("revoke_certificate_first");
    const [certificate] = await w.certificates(user);
    await w.as(admin, "select public.admin_revoke_certificate($1, 'Mistake')", [certificate.id]);
    await correct();
    expect(await w.status(registration)).toBe("missed");
  });
});
