import { beforeAll, describe, expect, it } from "vitest";
import { createWorld } from "./helpers";

let w: Awaited<ReturnType<typeof createWorld>>;
let admin: string;
beforeAll(async () => { w = await createWorld(); admin = await w.admin(); });

const save = (session: string, type: string, questions: object[] = [], enabled = true, deadline: number | null = null) =>
  w.as(admin, "select public.admin_save_requirement($1, $2, $3, 'Do this', 60, 2, $4, $5)",
    [session, type, enabled, deadline, JSON.stringify(questions)]);
const quiz = [
  { kind: "choice", prompt: "1+1", options: ["1", "2"], correct_index: 1 },
  { kind: "choice", prompt: "2+2", options: ["4", "5"], correct_index: 0 },
];
async function requirement(session: string, type: string) {
  const { id } = await w.one("select id from public.requirements where session_id = $1 and type = $2", [session, type]);
  const questions = (await w.db.query<any>("select id from public.questions where requirement_id = $1 order by position", [id])).rows;
  return { id, questions: questions.map((q) => q.id as string) };
}
async function attend(session: string, attended = true) {
  const user = await w.person();
  const schedule = await w.schedule(session);
  const registration = await w.register(user, schedule);
  await w.move(schedule, -40);
  await w.finish(admin, schedule, attended ? [registration] : []);
  return { user, registration, schedule };
}
const answerQuiz = async (user: string, id: string, answers: Record<string, string>) =>
  (await w.as(user, "select * from public.submit_quiz($1, $2)", [id, JSON.stringify(answers)]))[0];

describe("certificates", () => {
  it("are issued on attendance alone when there are no conditions", async () => {
    const { user } = await attend(await w.session());
    expect(await w.certificates(user)).toHaveLength(1);
  });

  it("are not issued to people who missed it", async () => {
    const { user } = await attend(await w.session(), false);
    expect(await w.certificates(user)).toHaveLength(0);
  });

  it("wait for every selected condition", async () => {
    const session = await w.session();
    await save(session, "quiz", quiz);
    await save(session, "feedback", [{ kind: "rating", prompt: "Rate it" }, { kind: "text", prompt: "Why?" }]);
    await save(session, "task");
    const { user } = await attend(session);
    const [q, f, t] = [await requirement(session, "quiz"), await requirement(session, "feedback"), await requirement(session, "task")];

    expect(await answerQuiz(user, q.id, { [q.questions[0]]: "1", [q.questions[1]]: "1" }))
      .toMatchObject({ score: 50, passed: false, attempts_left: 1 });
    expect(await answerQuiz(user, q.id, { [q.questions[0]]: "1", [q.questions[1]]: "0" })).toMatchObject({ score: 100, passed: true });
    await expect(answerQuiz(user, q.id, {})).rejects.toThrow("already_passed");

    const feedback = (answers: object) =>
      w.as(user, "select public.submit_feedback($1, $2)", [f.id, JSON.stringify(answers)]);
    await expect(feedback({ [f.questions[0]]: "9", [f.questions[1]]: "ok" })).rejects.toThrow("answer_everything");
    await feedback({ [f.questions[0]]: "5", [f.questions[1]]: "ok" });

    const task = () => w.as(user, "select public.submit_task($1, 'https://example.test/x', null, '')", [t.id]);
    const review = async (approve: boolean) => {
      const { id } = await w.one("select id from public.submissions where requirement_id = $1 and status = 'pending'", [t.id]);
      return w.as(admin, "select public.admin_review_task($1, $2, 'Note')", [id, approve]);
    };
    await task();
    await expect(task()).rejects.toThrow("waiting_for_review");
    await review(false);
    await task();
    expect(await w.certificates(user)).toHaveLength(0);
    await review(true);
    expect(await w.certificates(user)).toHaveLength(1);
  });

  it("keep their name and design when these change, until reissued", async () => {
    const session = await w.session();
    const { user } = await attend(session);
    await w.db.query("update public.certificate_templates set layout = '{\"version\": 2}'");
    await w.db.query("update public.profiles set full_name = 'New Name' where id = $1", [user]);
    const [before] = await w.certificates(user);
    expect(before.layout.version).toBe(1);
    await w.as(admin, "select public.admin_reissue_certificate($1)", [before.id]);
    const valid = (await w.certificates(user)).filter((c) => !c.revoked_at);
    expect(valid).toHaveLength(1);
    expect(valid[0]).toMatchObject({ recipient_name: "New Name", layout: { version: 2 } });
    const [old] = await w.as(null, "select * from public.verify_certificate($1)", [before.public_id]);
    expect(old.revoked).toBe(true);
  });

  it("are not silently replaced after being revoked", async () => {
    const session = await w.session();
    const { user } = await attend(session);
    const [certificate] = await w.certificates(user);
    await w.as(admin, "select public.admin_revoke_certificate($1, 'Mistake')", [certificate.id]);
    await w.as(admin, "select public.admin_issue_missing_certificates($1)", [session]);
    expect((await w.certificates(user)).filter((c) => !c.revoked_at)).toHaveLength(0);
  });

  it("can be issued later when a design is chosen late", async () => {
    const session = await w.session({ template: false });
    const { user } = await attend(session);
    expect(await w.certificates(user)).toHaveLength(0);
    await w.db.query("update public.sessions set certificate_template_id = (select id from public.certificate_templates limit 1) where id = $1", [session]);
    await w.as(admin, "select public.admin_issue_missing_certificates($1)", [session]);
    expect(await w.certificates(user)).toHaveLength(1);
  });
});

describe("conditions", () => {
  it("stop after the allowed number of attempts", async () => {
    const session = await w.session();
    await save(session, "quiz", quiz);
    const { user } = await attend(session);
    const { id } = await requirement(session, "quiz");
    await answerQuiz(user, id, {});
    await answerQuiz(user, id, {});
    await expect(answerQuiz(user, id, {})).rejects.toThrow("no_attempts_left");
  });

  it("lock once someone has submitted", async () => {
    const session = await w.session();
    await save(session, "quiz", quiz);
    const { user } = await attend(session);
    await answerQuiz(user, (await requirement(session, "quiz")).id, {});
    await expect(save(session, "quiz", quiz)).rejects.toThrow("requirement_locked");
    await expect(save(session, "quiz", [], false)).rejects.toThrow("requirement_locked");
  });

  it("respect the deadline", async () => {
    const session = await w.session();
    await save(session, "task", [], true, 1);
    const { user, schedule } = await attend(session);
    await w.db.query("update public.schedules set attendance_finished_at = now() - interval '2 days' where id = $1", [schedule]);
    const { id } = await requirement(session, "task");
    await expect(w.as(user, "select public.submit_task($1, 'https://example.test', null, '')", [id])).rejects.toThrow("deadline_passed");
  });

  it("reject broken questions, unsafe links and other people's files", async () => {
    const session = await w.session();
    await expect(save(session, "quiz", [{ kind: "choice", prompt: "x", options: ["a", "b"], correct_index: 5 }])).rejects.toThrow("invalid_question");
    await expect(save(session, "quiz", [{ kind: "choice", prompt: "x", options: ["a", "b"] }])).rejects.toThrow("invalid_question");
    await expect(save(session, "quiz", [])).rejects.toThrow("questions_required");
    await save(session, "task");
    const { user } = await attend(session);
    const { id } = await requirement(session, "task");
    await expect(w.as(user, "select public.submit_task($1, 'javascript:alert(1)', null, '')", [id])).rejects.toThrow("invalid_link");
    await expect(w.as(user, "select public.submit_task($1, null, 'someone-else/file.pdf', '')", [id])).rejects.toThrow("invalid_file");
  });
});

describe("access", () => {
  it("hides questions before attending and correct answers always", async () => {
    const session = await w.session();
    await save(session, "quiz", quiz);
    const outsider = await w.person();
    const { user } = await attend(session);
    const read = (who: string, table: string) => w.as(who, `select * from public.${table}`);
    expect((await read(outsider, "questions")).length).toBe(0);
    expect((await read(user, "questions")).length).toBeGreaterThan(0);
    expect(await read(user, "answer_keys")).toEqual([]);
  });

  it("shows people only their own data", async () => {
    const { user } = await attend(await w.session());
    for (const table of ["registrations", "certificates", "submissions", "attendance_permits"]) {
      const rows = await w.as(user, `select user_id from public.${table}`);
      expect(rows.every((row) => row.user_id === user)).toBe(true);
    }
    expect(await w.as(user, "select id from public.profiles")).toEqual([{ id: user }]);
    expect(await w.as(user, "select * from public.audit_log")).toEqual([]);
    for (const table of ["profiles", "registrations", "certificates", "email_outbox"]) {
      await expect(w.as(null, `select * from public.${table}`)).rejects.toThrow("permission denied");
    }
  });

  it("stops users changing protected records directly", async () => {
    const { user } = await attend(await w.session());
    for (const sql of [
      "update public.registrations set status = 'attended'",
      "update public.submissions set status = 'passed'",
      "insert into public.user_roles (user_id, role) values (auth.uid(), 'admin')",
      "update public.profiles set email = 'x@example.test'",
      "delete from public.certificates",
      "select * from public.claim_emails(10)",
      "select private.issue_certificate(auth.uid(), auth.uid())",
    ]) await expect(w.as(user, sql)).rejects.toThrow("permission denied");
    await expect(w.as(user, "insert into public.sessions (type, title, slug) values ('webinar', 'Hello', 'hello')")).rejects.toThrow("row-level security");
  });

  it("refuses every admin action to normal users", async () => {
    const user = await w.person();
    const id = "00000000-0000-4000-8000-000000000000";
    for (const call of [
      `admin_set_admin('${user}', true)`, `admin_permit_again('${id}', '${id}', 'reason')`,
      `admin_finish_attendance('${id}', '{}')`, `admin_correct_attendance('${id}', true)`,
      `admin_cancel_schedule('${id}')`, `admin_save_schedule(null, '${id}', now(), now(), 1, null)`,
      `admin_save_requirement('${id}', 'quiz', true, '', 60, 1, null, '[]')`, `admin_review_task('${id}', true, '')`,
      `admin_issue_missing_certificates('${id}')`, `admin_revoke_certificate('${id}', '')`, `admin_reissue_certificate('${id}')`,
    ]) await expect(w.as(user, `select public.${call}`), call).rejects.toThrow("not_admin");
  });

  it("queues each reminder once, only for active registrations", async () => {
    const session = await w.session();
    const schedule = await w.schedule(session, 3000);
    const user = await w.person();
    const registration = await w.register(user, schedule);
    await w.db.query("update public.registrations set created_at = now() - interval '3 days' where id = $1", [registration]);
    await w.move(schedule, 600);
    await w.db.exec("select public.queue_reminders(); select public.queue_reminders();");
    const kinds = async () => (await w.db.query<any>("select kind from public.email_outbox where user_id = $1 order by kind", [user])).rows.map((r) => r.kind);
    expect(await kinds()).toEqual(["registered", "reminder_day"]);
    await w.move(schedule, 30);
    await w.db.exec("select public.queue_reminders()");
    expect(await kinds()).toEqual(["registered", "reminder_day", "reminder_hour"]);
  });
});
