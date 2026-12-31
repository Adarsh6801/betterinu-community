// Walks through the whole site in a real browser, against the LOCAL Supabase only.
// Needs: npm run db:start, npm run db:reset, npm run build, npm run start. Then: npm run test:e2e
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { mkdirSync, readFileSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";
import { chromium } from "playwright-core";

const env = Object.fromEntries(readFileSync(".env.local", "utf8").split(/\r?\n/).filter((l) => /^\w+=/.test(l))
  .map((l) => [l.slice(0, l.indexOf("=")), l.slice(l.indexOf("=") + 1)]));
assert.match(env.NEXT_PUBLIC_SUPABASE_URL, /^http:\/\/(127\.0\.0\.1|localhost):/, "This test only runs against a local Supabase.");

const site = "http://localhost:3000";
const shots = process.env.SHOTS;
if (shots) mkdirSync(shots, { recursive: true });
const started = new Date().toISOString();
const run = randomBytes(3).toString("hex");
const password = `Local-${randomBytes(8).toString("hex")}`;
const db = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.SUPABASE_SECRET_KEY, { auth: { persistSession: false } });
const must = ({ data, error }) => { if (error) throw new Error(error.message); return data; };

const browser = await chromium.launch({
  channel: process.env.BROWSER_CHANNEL || "msedge",
  args: ["--host-resolver-rules=MAP *.zoom.us ~NOTFOUND"], // never contacts the real Zoom
});
const problems = [];
let step = "";
const ok = (name) => { console.log("ok  ", name); step = name; };

async function open(viewport = { width: 1280, height: 850 }, timezoneId = "Asia/Kolkata") {
  const context = await browser.newContext({ viewport, acceptDownloads: true, timezoneId, locale: "en-US" });
  const page = await context.newPage();
  page.setDefaultTimeout(30_000);
  page.on("pageerror", (error) => problems.push(`${page.url()}: ${error.message}`));
  page.on("console", (m) => { if (m.type() === "error" && !/status of 40[34]|ERR_NAME_NOT_RESOLVED/.test(m.text())) problems.push(`${page.url()}: ${m.text()}`); });
  page.on("dialog", (dialog) => dialog.accept());
  return page;
}
const shot = (page, name) => shots && page.screenshot({ path: `${shots}/${name}.png`, fullPage: true });
const button = (scope, name) => scope.getByRole("button", { name, exact: true });
const panel = (page, heading) => page.locator("section.panel").filter({ has: page.getByRole("heading", { name: heading, exact: true }) });

async function account(name, role) {
  const email = `${name.split(" ")[0].toLowerCase()}-${run}@example.test`;
  const { user } = must(await db.auth.admin.createUser({ email, password, email_confirm: true, user_metadata: { full_name: name } }));
  must(await db.from("profiles").update({ audience: "professional", phone: "+919876543210" }).eq("id", user.id));
  if (role) must(await db.from("user_roles").insert({ user_id: user.id, role }));
  return { id: user.id, email, name };
}
async function signIn(page, person, next = "/my-sessions") {
  await page.goto(`${site}/sign-in?next=${next}`);
  await page.getByLabel("Email").fill(person.email);
  await page.getByLabel("Password").fill(password);
  await button(page, "Sign in").click();
  await page.waitForURL(site + next);
}
const inputTime = (days, hour) => {
  const day = new Date(Date.now() + days * 86_400_000).toLocaleDateString("en-CA", { timeZone: env.NEXT_PUBLIC_SITE_TIMEZONE });
  return `${day}T${hour}`;
};

const emailBefore = must(await db.from("email_settings").select("*").single());

/** Removes only what this run created, so accounts and sessions already there are left alone. */
async function cleanUp() {
  const people = must(await db.from("profiles").select("id").like("email", `%-${run}@example.test`));
  for (const { id } of people) {
    const files = must(await db.storage.from("task-submissions").list(id));
    if (files.length) must(await db.storage.from("task-submissions").remove(files.map((file) => `${id}/${file.name}`)));
    must(await db.auth.admin.deleteUser(id));
  }
  const made = must(await db.from("sessions").select("id, title").like("title", `%${run}`));
  // The test accounts are gone, so any registration left belongs to a real person who used the site meanwhile.
  const joined = new Set(must(await db.from("registrations").select("session_id").in("session_id", made.map((s) => s.id))).map((row) => row.session_id));
  for (const { id, title } of made.filter((s) => joined.has(s.id))) {
    must(await db.from("sessions").update({ status: "archived" }).eq("id", id));
    console.log(`KEPT  "${title}" is archived, not deleted: someone registered for it during the test.`);
  }
  const sessions = made.filter((s) => !joined.has(s.id)).map((s) => s.id);
  must(await db.from("schedules").delete().in("session_id", sessions));
  must(await db.from("sessions").delete().in("id", sessions));
  must(await db.from("batches").delete().eq("name", `Batch ${run}`));
  const designs = must(await db.from("certificate_templates").delete().eq("name", `Design ${run}`).select("layout"));
  for (const { layout } of designs) if (layout.logoPath) must(await db.storage.from("certificate-assets").remove([layout.logoPath]));
  must(await db.from("audit_log").delete().is("actor_id", null).gte("created_at", started));
  must(await db.from("email_settings").update(emailBefore).eq("id", true));
}

try {
  // --- its own future session, so sessions already there are never used
  const sample = must(await db.from("sessions").insert({ type: "webinar", title: `Sample webinar ${run}`, slug: `sample-${run}`, summary: "A short sample.", status: "published" }).select("id, slug").single());
  const sampleStart = Date.now() + 400 * 86_400_000;
  must(await db.from("schedules").insert({ session_id: sample.id, starts_at: new Date(sampleStart), ends_at: new Date(sampleStart + 2_100_000), seat_limit: 95 }));

  // --- sign up with email turned off, complete profile, register
  must(await db.from("email_settings").update({ enabled: false, host: "", username: "", password_encrypted: "", from_address: "" }).eq("id", true));
  const newcomer = await open();
  await newcomer.goto(`${site}/sessions/${sample.slug}`);
  await newcomer.getByRole("link", { name: "Sign in to register" }).click();
  await newcomer.getByRole("link", { name: "Create an account" }).click();
  await shot(newcomer, "sign-up");
  const newEmail = `new-${run}@example.test`;
  await newcomer.getByLabel("Full name").fill("Nia Newcomer");
  await newcomer.getByLabel("Email").fill(newEmail);
  await newcomer.getByLabel("Phone number").fill("12345");
  await newcomer.getByLabel("Password").fill(password);
  await button(newcomer, "Create account").click();
  await newcomer.getByText("Enter a valid phone number").waitFor();
  await newcomer.getByLabel("Phone number").fill("98765 43210");
  await button(newcomer, "Create account").click();
  await newcomer.waitForURL(`${site}/sessions/${sample.slug}`);
  assert.equal(must(await db.from("profiles").select("phone").eq("email", newEmail).single()).phone, "+919876543210");
  ok("sign up with a phone number, without email confirmation while email is off");
  await button(newcomer, "Register").click();
  await newcomer.waitForURL((url) => url.pathname === "/onboarding");
  await newcomer.getByLabel("Fresher").check();
  await button(newcomer, "Continue").click();
  await newcomer.waitForURL(`${site}/sessions/${sample.slug}`);
  await button(newcomer, "Register").click();
  await newcomer.getByText("You are registered. The Join").waitFor();
  await newcomer.waitForTimeout(1100);
  await shot(newcomer, "my-sessions");
  ok("complete profile and register");
  await button(newcomer, "Cancel").click();
  await newcomer.getByText("You have no upcoming sessions").waitFor();
  ok("cancel a registration");

  await newcomer.goto(`${site}/reset-password`);
  await newcomer.getByText("ask for a password reset link").waitFor();
  assert.equal(must(await db.from("email_outbox").select("id").gte("created_at", started)).length, 0, "Nothing is queued while email is off");
  ok("no emails are queued while email is off");

  // --- admin creates a session with every condition
  const [adminUser, ravi, meera] = [await account("Asha Admin", "admin"), await account("Ravi Kumar"), await account("Meera Nair")];
  const admin = await open();
  await admin.goto(`${site}/admin`);
  await admin.waitForURL(`${site}/admin/login`);
  await shot(admin, "admin-login");
  const adminLogin = async (person) => {
    await admin.getByLabel("Email").fill(person.email);
    await admin.getByLabel("Password").fill(password);
    await button(admin, "Sign in").click();
  };
  await adminLogin(ravi);
  await admin.getByText("does not have admin access").waitFor();
  await adminLogin(adminUser);
  await admin.waitForURL(`${site}/admin`);
  assert.equal(await admin.getByRole("link", { name: "C-KIT programs" }).count(), 0, "The panel has no public footer");
  ok("admin panel has its own sign-in and refuses normal users");
  await admin.goto(`${site}/admin/sessions/new`);
  const title = `Prompting workshop ${run}`;
  await admin.getByLabel("Workshop").check();
  await admin.getByLabel("Title", { exact: true }).fill(title);
  await admin.getByLabel("Short summary").fill("Write prompts that work.");
  await admin.getByLabel("Description").fill("Hands-on practice.\nBring a laptop.");
  await admin.getByLabel("Professionals").check();
  await admin.getByLabel("Certificate design").selectOption({ label: "Classic" });
  await admin.getByLabel("Visibility").selectOption("published");
  await button(admin, "Create session").click();
  await admin.waitForURL(/\/admin\/sessions\/[0-9a-f-]{36}\?tab=conditions$/);
  const adminSession = admin.url().split("?")[0];
  ok("admin creates a session");

  await admin.goto(`${adminSession}?tab=conditions`);
  const quiz = admin.locator("form").filter({ has: admin.locator('input[name="type"][value="quiz"]') });
  await quiz.getByLabel("Short quiz").check();
  await button(quiz, "Add question").click();
  await quiz.getByLabel("Question 1").fill("What helps a prompt most?");
  await quiz.getByLabel("Option 1", { exact: true }).fill("Clear instructions");
  await quiz.getByLabel("Option 2", { exact: true }).fill("Capital letters");
  await quiz.getByLabel("Option 1 is correct").check();
  await button(quiz, "Save short quiz").click();
  await quiz.getByText("Condition saved.").waitFor();
  const task = admin.locator("form").filter({ has: admin.locator('input[name="type"][value="task"]') });
  await task.getByLabel("Hands-on task").check();
  await task.getByLabel("What should people do?").fill("Write three prompts and upload them.");
  await button(task, "Save hands-on task").click();
  await task.getByText("Condition saved.").waitFor();
  const feedback = admin.locator("form").filter({ has: admin.locator('input[name="type"][value="feedback"]') });
  await feedback.getByLabel("Feedback").check();
  await button(feedback, "Add rating question").click();
  await feedback.getByLabel(/Question 1/).fill("How useful was it?");
  await button(feedback, "Save feedback").click();
  await feedback.getByText("Condition saved.").waitFor();
  ok("admin adds a quiz, task and feedback");

  // The session itself has no dates. They are added from Schedule.
  async function addDates(...times) {
    await admin.goto(adminSession);
    await admin.getByRole("link", { name: "Schedule this session" }).click();
    for (const [index, time] of times.entries()) {
      if (index) await button(admin, "Add another date").click();
      await admin.getByLabel(`Date and time ${index + 1}`).fill(time);
      await admin.getByLabel(`Zoom link ${index + 1}`).fill("https://us05web.zoom.us/j/8888888?pwd=secretcode");
    }
    await shot(admin, "schedule-new");
    await button(admin, times.length === 1 ? "Schedule 1 date" : `Schedule ${times.length} dates`).click();
  }
  const day = 20 + Math.floor(Math.random() * 300);
  await addDates(inputTime(day, "10:00"));
  await admin.getByText("Scheduled 1 date.").waitFor();
  await addDates(inputTime(day, "10:15"));
  await admin.getByText("Date 1 overlaps with").waitFor();
  assert.equal(must(await db.from("schedules").select("id").eq("session_id", adminSession.split("/").pop())).length, 1);
  await button(admin, "Add another date").click();
  assert.equal(await admin.getByLabel("Date and time 2").inputValue(), inputTime(day + 1, "10:15"), "The next date starts one day later");
  await admin.goto(adminSession);
  assert.equal(await admin.getByRole("link", { name: /^Dates/ }).count(), 0);
  await shot(admin, "admin-session");
  await admin.goto(`${adminSession}?tab=conditions`);
  await shot(admin, "admin-conditions");
  ok("admin schedules a date; overlapping dates are refused");
  const sessionId = adminSession.split("/").pop();
  const [first] = must(await db.from("schedules").select("*").eq("session_id", sessionId));
  assert.equal(new Date(first.starts_at).toLocaleString("en-GB", { timeZone: env.NEXT_PUBLIC_SITE_TIMEZONE, hour: "2-digit", minute: "2-digit" }), "10:00");
  const slug = must(await db.from("sessions").select("slug").eq("id", sessionId).single()).slug;

  // --- two people register; one joins
  const raviPage = await open();
  const meeraPage = await open({ width: 390, height: 844 });
  for (const [page, person] of [[raviPage, ravi], [meeraPage, meera]]) {
    await signIn(page, person, `/sessions/${slug}`);
    await button(page, "Register").click();
    await page.waitForURL(/my-sessions\?registered/);
  }
  await raviPage.goto(`${site}/sessions/${slug}`);
  await raviPage.getByText("Registered", { exact: true }).waitFor();
  await shot(raviPage, "session-registered");
  await raviPage.goto(`${site}/sessions`);
  assert.equal(await raviPage.getByRole("article").filter({ hasText: title }).getByText("Registered", { exact: true }).count(), 1);
  assert.equal(await raviPage.getByText("Registered", { exact: true }).count(), 1, "Only the registered session carries the tag");
  await shot(raviPage, "sessions-registered");
  ok("registered sessions are marked");
  await raviPage.goto(`${site}/join/${first.id}`);
  await raviPage.getByText("The Join button opens in").waitFor();
  assert.ok(!(await raviPage.content()).includes("secretcode"), "The Zoom link must not be in the page");
  const early = await raviPage.request.post(`${site}/api/join/${first.id}`, { maxRedirects: 0 });
  assert.match(early.headers().location, /error=too_early/);
  await shot(raviPage, "join-early");
  ok("Zoom link stays hidden before the start");
  must(await db.from("schedules").update({ starts_at: new Date(Date.now() - 300_000), ends_at: new Date(Date.now() + 1_800_000) }).eq("id", first.id));
  const outsider = await open();
  const denied = await outsider.request.post(`${site}/api/join/${first.id}`, { maxRedirects: 0 });
  assert.doesNotMatch(denied.headers().location, /zoom\.us/);
  const stranger = await newcomer.request.post(`${site}/api/join/${first.id}`, { maxRedirects: 0 });
  assert.match(stranger.headers().location, /error=not_registered/);
  await raviPage.reload();
  await shot(raviPage, "join-open");
  const [zoom] = await Promise.all([
    raviPage.waitForRequest(/zoom\.us/), button(raviPage, "Join on Zoom").click({ noWaitAfter: true }),
  ]);
  assert.equal(zoom.url(), "https://us05web.zoom.us/j/8888888?pwd=secretcode");
  ok("only the registered person reaches Zoom");

  // --- attendance
  await admin.goto(`${site}/admin/schedules/${first.id}`);
  await button(admin, "Select all who clicked Join").click();
  await admin.getByText("1 of 2 ticked").waitFor();
  await shot(admin, "attendance");
  await button(admin, "Finish attendance").click();
  await admin.getByRole("link", { name: "Attended 1" }).waitFor();
  await admin.getByRole("link", { name: "Missed 1" }).waitFor();
  await shot(admin, "attendance-finished");
  const csv = await (await admin.request.get(`${site}/api/admin/schedules/${first.id}`)).text();
  assert.ok(csv.includes(ravi.email) && csv.includes("missed"));
  ok("admin finishes attendance and downloads the list");

  // --- quiz, task, feedback
  await raviPage.goto(`${site}/my-sessions`);
  await raviPage.getByRole("link", { name: "Steps and certificate" }).click();
  await raviPage.getByLabel("Capital letters").check();
  await button(raviPage, "Submit answers").click();
  await raviPage.getByText("You scored 0%").waitFor();
  await raviPage.getByLabel("Clear instructions").check();
  await shot(raviPage, "steps");
  await button(raviPage, "Submit answers").click();
  await panel(raviPage, "Quiz").getByText("Passed").waitFor();
  await raviPage.getByLabel("Or upload a file").setInputFiles({ name: "prompts.txt", mimeType: "text/plain", buffer: Buffer.from("three prompts") });
  await raviPage.getByText("Saved: prompts.txt").waitFor();
  await button(raviPage, "Submit task").click();
  await panel(raviPage, "Hands-on task").getByText("Waiting for review").waitFor();
  await raviPage.getByLabel("5", { exact: true }).check();
  await button(raviPage, "Send feedback").click();
  await panel(raviPage, "Feedback").getByText("Passed").waitFor();
  assert.equal(await raviPage.getByText("Your certificate is ready").count(), 0);
  ok("user completes the quiz, task and feedback");

  await admin.goto(`${site}/admin/submissions`);
  const review = admin.getByRole("listitem").filter({ hasText: title });
  const [file] = await Promise.all([admin.waitForEvent("download"), review.getByRole("link", { name: "Download file" }).click()]);
  assert.equal(readFileSync(await file.path(), "utf8"), "three prompts");
  await shot(admin, "reviews");
  await review.getByLabel("Approve").check();
  await button(review, "Send review").click();
  await review.waitFor({ state: "detached" });
  ok("admin downloads and approves the task");

  // --- certificate
  await raviPage.goto(`${site}/certificates`);
  await shot(raviPage, "certificates");
  await raviPage.getByRole("link", { name: title }).click();
  await raviPage.waitForURL(/\/certificates\/[0-9a-f-]{36}$/);
  await raviPage.getByRole("img", { name: `Certificate for Ravi Kumar, ${title}` }).waitFor();
  assert.equal(await raviPage.locator("svg[role=img] text", { hasText: "Ravi Kumar" }).count(), 1);
  await raviPage.waitForTimeout(600);
  await shot(raviPage, "certificate");
  assert.equal((await meeraPage.request.get(raviPage.url())).status(), 404, "Only its owner can view a certificate");
  const [pdf] = await Promise.all([raviPage.waitForEvent("download"), raviPage.getByRole("link", { name: "Download PDF" }).click()]);
  const bytes = readFileSync(await pdf.path());
  assert.equal(bytes.subarray(0, 5).toString(), "%PDF-");
  if (shots) await pdf.saveAs(`${shots}/certificate.pdf`);
  const certificateUrl = await raviPage.getByRole("link", { name: "Download PDF" }).getAttribute("href");
  assert.equal((await meeraPage.request.get(site + certificateUrl)).status(), 404);
  const verify = await raviPage.getByRole("link", { name: "Verification page" }).getAttribute("href");
  await outsider.goto(site + verify);
  await outsider.getByText("This certificate is genuine.").waitFor();
  await outsider.getByText("Ravi Kumar").waitFor();
  await shot(outsider, "verify");
  ok("certificate downloads for its owner only and can be verified by anyone");

  // --- one-time rule
  await raviPage.goto(`${site}/sessions`);
  await raviPage.getByRole("article").filter({ hasText: title }).getByText("Attended", { exact: true }).waitFor();
  await addDates(inputTime(day + 1, "10:00"), inputTime(day + 2, "10:00"));
  await admin.getByText("Scheduled 2 dates.").waitFor();
  await raviPage.goto(`${site}/sessions/${slug}`);
  await raviPage.getByText("You have already attended this session").waitFor();
  assert.equal(await button(raviPage, "Register").count(), 0);
  await meeraPage.goto(`${site}/sessions/${slug}`);
  await shot(meeraPage, "session-mobile");
  assert.equal(await button(meeraPage, "Register").count(), 2);
  await button(meeraPage, "Register").first().click();
  await meeraPage.waitForURL(/my-sessions\?registered/);
  await shot(meeraPage, "my-sessions-mobile");
  ok("attended is blocked; missed can register again");
  await admin.goto(`${site}/admin/schedules/${first.id}`);
  const row = admin.getByRole("row").filter({ hasText: ravi.email });
  await row.getByText("Allow to attend again").click();
  await row.getByLabel("Reason").fill("Lost connection");
  await button(row, "Allow once").click();
  await row.getByText("Allowed to attend again").waitFor();
  await raviPage.reload();
  await button(raviPage, "Register").first().click();
  await raviPage.waitForURL(/my-sessions\?registered/);
  ok("admin permission allows one more registration");

  // --- students and batches
  await admin.goto(`${site}/admin/batches`);
  await admin.getByLabel("Name", { exact: true }).fill(`Batch ${run}`);
  await button(admin, "Create batch").click();
  await admin.waitForURL(/\/admin\/batches\/[0-9a-f-]{36}$/);
  const batchUrl = admin.url();
  await admin.goto(`${site}/admin/users?q=${run}`);
  await button(admin, "Apply to ticked").waitFor();
  for (const [change, done] of [["student", "Changed 2 people."], ["add", "Added 2 people to the batch."]]) {
    for (const person of [ravi, meera]) await admin.getByLabel(`Tick ${person.name}`).check();
    await admin.getByLabel("What to change").selectOption(change);
    if (change === "add") await admin.getByLabel("Batch", { exact: true }).selectOption({ label: `Batch ${run}` });
    await button(admin, "Apply to ticked").click();
    await admin.getByText(done).waitFor();
  }
  await shot(admin, "users-bulk");
  await admin.goto(batchUrl);
  await admin.getByText("1 to 2 of 2").waitFor();
  await shot(admin, "batch");
  await button(admin.getByRole("row").filter({ hasText: meera.email }), "Remove").click();
  await admin.getByText("1 to 1 of 1").waitFor();
  await raviPage.goto(`${site}/profile`);
  await raviPage.getByText("Betterinu student").waitFor();
  await raviPage.getByText(`Batch: Batch ${run}`).waitFor();
  ok("admin marks Betterinu students and puts them in a batch");

  // --- discussions
  await outsider.goto(`${site}/discussions`);
  await outsider.waitForURL((url) => url.pathname === "/sign-in");
  await raviPage.goto(`${site}/sessions/${slug}`);
  await raviPage.getByRole("link", { name: "Ask about this session" }).click();
  const question = `Which laptop do I need? ${run}`;
  const editor = (page, label) => page.getByRole("textbox", { name: label, exact: true });
  const comment = (page, text) => page.locator("[data-comment]").filter({ hasText: text }).last();
  assert.equal(await raviPage.getByLabel("Related session (optional)").locator("option:checked").innerText(), title);
  assert.equal(await raviPage.getByRole("radio", { name: "Doubts" }).isChecked(), true);
  await raviPage.getByLabel("Title").fill(question);
  await editor(raviPage, "Your post").fill("Is **8 GB** enough?\n<b>Thanks</b> [x](javascript:alert(1)) ![pic](https://example.test/a.png)\n\n```js\nconst ram = 8; // GB\n```");
  await raviPage.getByLabel("Tags (optional)").fill("Laptop, bad tag!");
  await button(raviPage, "Publish post").click();
  await raviPage.getByText("Tags can use English letters").waitFor();
  await raviPage.getByLabel("Tags (optional)").fill(`Laptop, set up, t${run}`);
  await shot(raviPage, "new-post");
  await button(raviPage, "Preview").click();
  await raviPage.locator(".prose strong", { hasText: "8 GB" }).waitFor();
  await button(raviPage, "Publish post").click();
  await raviPage.waitForURL(/\/discussions\/[0-9a-f-]{36}$/);
  await raviPage.getByRole("heading", { level: 1, name: question }).waitFor();
  const threadPath = new URL(raviPage.url()).pathname;
  // Text people write is never run as HTML, and pictures from other sites are not loaded.
  assert.equal(await raviPage.locator(".prose b, .prose img").count(), 0);
  assert.equal(await raviPage.locator('.prose a[href^="javascript"]').count(), 0);
  assert.ok(await raviPage.locator(".prose pre .hljs-keyword").count());
  ok("a user publishes a post with code and tags");

  // Another user finds it, votes and comments.
  await newcomer.goto(`${site}/discussions?tag=t${run}`);
  assert.ok(!(await newcomer.content()).includes(ravi.email) && !(await newcomer.content()).includes("9876543210"), "Contact details must not reach other users");
  await shot(newcomer, "feed-tag");
  await newcomer.getByRole("link", { name: question }).click();
  await newcomer.waitForURL(site + threadPath);
  const votes = (page) => page.getByRole("group", { name: "Votes" });
  await votes(newcomer).first().getByLabel("Vote up").click();
  await newcomer.waitForTimeout(700);
  await editor(newcomer, "Write a comment").fill("I use 8 GB and it works.");
  await button(newcomer, "Comment").click();
  await comment(newcomer, "I use 8 GB").waitFor();
  assert.equal(await editor(newcomer, "Write a comment").inputValue(), "");
  await newcomer.getByLabel("More options").click();
  assert.equal(await newcomer.getByRole("button", { name: /Delete post|resolved|Pin/ }).count(), 0);
  await newcomer.reload();
  assert.equal(await votes(newcomer).first().locator("[data-score]").innerText(), "1");
  assert.equal(await votes(newcomer).first().getByLabel("Vote up").getAttribute("aria-pressed"), "true");
  assert.equal((await newcomer.request.get(`${site}${threadPath}/edit`)).status(), 404, "Only the author can edit");

  // The team answers from the admin panel, and pins the post.
  await admin.goto(`${site}/admin/discussions`);
  await shot(admin, "admin-discussions");
  await admin.getByRole("link", { name: question }).click();
  await admin.getByRole("button", { name: /^Reply to / }).first().click();
  await admin.getByRole("textbox", { name: /^Reply to / }).fill("Yes, 8 GB is enough.");
  await button(admin, "Post reply").click();
  await comment(admin, "Yes, 8 GB is enough.").getByText("Betterinu team").waitFor();
  await admin.getByLabel("More options").click();
  await button(admin, "Pin post").click();
  await admin.getByText("Pinned", { exact: true }).waitFor();
  await shot(admin, "admin-thread");
  const saved = must(await db.from("discussions").select("needs_reply, score, view_count, pinned, category").eq("id", threadPath.split("/").pop()).single());
  assert.deepEqual(saved, { needs_reply: false, score: 1, view_count: 3, pinned: true, category: "doubts" });

  // The author replies to a reply, which tags that person, then edits and resolves the post.
  await raviPage.reload();
  await button(raviPage, "Reply to Asha Admin").click();
  await editor(raviPage, "Reply to Asha Admin").fill("Thank you!");
  await button(raviPage, "Post reply").click();
  await comment(raviPage, "Thank you!").getByText("@Asha Admin").waitFor();
  await raviPage.getByRole("heading", { name: "Comments (3)" }).waitFor();
  await votes(raviPage).nth(1).getByLabel("Vote down").click();
  assert.equal(await votes(raviPage).nth(1).locator("[data-score]").innerText(), "-1");
  await raviPage.waitForTimeout(700);
  await votes(raviPage).nth(1).getByLabel("Vote down").click();
  await raviPage.waitForTimeout(700);
  await raviPage.evaluate(() => scrollTo(0, 0));
  await shot(raviPage, "thread");
  await comment(raviPage, "Thank you!").getByRole("button", { name: "Delete" }).click();
  await raviPage.getByRole("heading", { name: "Comments (2)" }).waitFor();
  await raviPage.getByLabel("More options").click();
  await raviPage.getByRole("link", { name: "Edit post" }).click();
  await raviPage.getByLabel("Title").fill(`${question} Edited`);
  await button(raviPage, "Save changes").click();
  await raviPage.getByRole("heading", { level: 1, name: `${question} Edited` }).waitFor();
  await raviPage.getByText("Edited", { exact: true }).waitFor();
  await raviPage.getByLabel("More options").click();
  await button(raviPage, "Mark as resolved").click();
  await raviPage.getByText("Resolved", { exact: true }).waitFor();
  await raviPage.goto(`${site}/discussions?view=mine&sort=votes&category=doubts&q=${run}`);
  await raviPage.getByRole("link", { name: question }).waitFor();
  await raviPage.goto(`${site}/discussions`);
  await shot(raviPage, "discussions");
  await raviPage.goto(site);
  await raviPage.getByRole("heading", { name: "Latest posts" }).waitFor();
  await raviPage.waitForTimeout(1100);
  await shot(raviPage, "home-member");
  await meeraPage.goto(site + threadPath);
  assert.equal(await meeraPage.evaluate(() => document.documentElement.scrollWidth > innerWidth), false, "The discussion must fit a phone");
  await shot(meeraPage, "thread-mobile");
  ok("people vote, comment, reply, edit and resolve; admins pin; contact details stay private");

  // --- certificate design
  await admin.goto(`${site}/admin/templates`);
  await button(admin, "New design").click();
  await admin.waitForURL(/\/admin\/templates\/[0-9a-f-]{36}$/);
  await admin.getByLabel("Name", { exact: true }).fill(`Design ${run}`);
  await admin.getByLabel("Style").selectOption("band");
  await admin.getByLabel("Line 1", { exact: true }).fill("Certificate of Achievement");
  const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64");
  await admin.getByLabel("Logo", { exact: true }).setInputFiles({ name: "logo.png", mimeType: "image/png", buffer: png });
  await admin.getByText("Saved: logo.png").waitFor();
  await button(admin, "Save design").click();
  await admin.getByText("Design saved.").waitFor();
  await shot(admin, "template");
  const preview = await admin.request.get(admin.url().replace("/admin/", "/api/admin/"));
  assert.equal((await preview.body()).subarray(0, 5).toString(), "%PDF-");
  ok("admin edits a certificate design");

  // --- access and remaining pages
  for (const path of ["/admin", "/admin/users", `/admin/schedules/${first.id}`]) {
    assert.equal((await raviPage.request.get(site + path)).status(), 404, `${path} must be hidden from users`);
  }
  assert.equal((await raviPage.request.get(`${site}/api/admin/schedules/${first.id}`)).status(), 404);
  for (const [name, path] of [["dashboard", "/admin"], ["users", `/admin/users?q=${run}`], ["activity", "/admin/activity"], ["admin-sessions", `/admin/sessions?q=${run}`],
    ["schedule", "/admin/schedules"], ["registrations", `/admin/registrations?q=${run}&status=attended`], ["issued", `/admin/certificates?q=${run}`], ["tags", "/admin/tags"],
    ["designs", "/admin/templates"], ["user", `/admin/users/${ravi.id}`], ["batches", "/admin/batches"], ["date", `/admin/schedules/${first.id}`]]) {
    assert.equal((await admin.goto(site + path)).status(), 200);
    await shot(admin, name);
    const cut = await admin.evaluate(() => [...document.querySelectorAll("main table")].some((t) => t.scrollWidth > t.parentElement.clientWidth + 1));
    assert.equal(cut, false, `A table is cut off on ${path}`);
  }
  await admin.goto(`${site}/admin/registrations?q=${ravi.email}&session=${sessionId}`);
  await admin.getByText("1 to 2 of 2").waitFor();
  await admin.goto(`${site}/admin/registrations?q=ravi_${run}`);
  await admin.getByText("No registrations match.").waitFor();
  ok("admin lists can be searched and filtered");
  await admin.setViewportSize({ width: 390, height: 844 });
  await admin.goto(`${site}/admin`);
  assert.equal(await admin.evaluate(() => document.documentElement.scrollWidth > innerWidth), false, "The panel must not scroll sideways on a phone");
  await shot(admin, "dashboard-mobile");
  await button(admin, "Menu").click();
  await admin.getByRole("link", { name: "Activity log" }).waitFor();
  await admin.setViewportSize({ width: 1280, height: 850 });

  // --- admin makes a reset link for someone who forgot their password
  await admin.goto(`${site}/admin/users?q=${newEmail}`);
  await admin.getByRole("link", { name: "Nia Newcomer" }).click();
  await button(admin, "Password reset link").click();
  const resetUrl = (await admin.getByText("Send this link to the person privately").innerText()).match(/https?:\S+/)[0];
  const forgot = await open();
  await forgot.goto(resetUrl);
  await button(forgot, "Continue").click();
  await forgot.getByLabel("New password").fill(`${password}-new`);
  await button(forgot, "Save password").click();
  await forgot.waitForURL(`${site}/my-sessions`);
  await forgot.goto(resetUrl);
  await button(forgot, "Continue").click();
  await forgot.getByText("already used").waitFor();
  ok("admin reset link works once");

  // --- each visitor sees their own local time
  const instant = must(await db.from("schedules").select("starts_at").eq("session_id", sample.id).order("starts_at").limit(1).single()).starts_at;
  const shown = async (zone) => {
    const page = await open(undefined, zone);
    await page.goto(`${site}/sessions/${sample.slug}`);
    await page.waitForLoadState("networkidle");
    const text = await page.locator("section time").first().innerText();
    const clock = new Date(instant).toLocaleTimeString("en-US", { timeZone: zone, hour: "numeric", minute: "2-digit" });
    assert.equal(text.toLowerCase().replace(/\s/g, "").includes(clock.toLowerCase().replace(/\s/g, "")), true, `${zone}: ${text} should contain ${clock}`);
    await page.context().close();
    return text;
  };
  const [india, newYork, dubai] = [await shown("Asia/Kolkata"), await shown("America/New_York"), await shown("Asia/Dubai")];
  assert.match(india, / IST$/);
  assert.match(newYork, / E[SD]T$/);
  console.log("      India:", india, "| New York:", newYork, "| Dubai:", dubai);
  assert.equal(must(await db.from("profiles").select("time_zone").eq("id", ravi.id).single()).time_zone.replace("Calcutta", "Kolkata"), "Asia/Kolkata");
  ok("times follow each visitor's own time zone");

  await admin.goto(`${site}/admin/email`);
  await admin.getByLabel("Send emails from this website").check();
  await button(admin, "Save email settings").click();
  await admin.getByText("Fill in the server").waitFor();
  await shot(admin, "email-settings");
  assert.equal((await raviPage.request.get(`${site}/admin/email`)).status(), 404);
  ok("email cannot be turned on without working settings");

  await outsider.goto(site);
  await outsider.waitForTimeout(1200);
  await shot(outsider, "home");
  await outsider.goto(`${site}/sessions/${sample.slug}`);
  await shot(outsider, "session");
  await outsider.goto(`${site}/sign-in`);
  await shot(outsider, "sign-in");
  await outsider.goto(`${site}/sessions?q=nothing-${run}`);
  await outsider.getByText("No sessions match.").waitFor();
  await outsider.goto(`${site}/sessions?type=workshop&tag=professionals`);
  await shot(outsider, "sessions");
  await raviPage.goto(`${site}/my-sessions`);
  await raviPage.getByRole("link", { name: "View certificate" }).first().waitFor();
  await raviPage.waitForTimeout(1100);
  await shot(raviPage, "my-sessions-full");
  await raviPage.setViewportSize({ width: 390, height: 844 });
  for (const [name, path] of [["sessions", "/sessions"], ["my-sessions", "/my-sessions"], ["certificates", "/certificates"], ["discussions", "/discussions"]]) {
    await raviPage.goto(site + path);
    assert.equal(await raviPage.evaluate(() => document.documentElement.scrollWidth > innerWidth), false, `${path} must fit a phone`);
    await shot(raviPage, `phone-${name}`);
  }
  ok("the main pages fit a phone");
  await meeraPage.goto(site);
  await meeraPage.waitForTimeout(1200);
  await shot(meeraPage, "home-mobile");
  assert.equal(await meeraPage.evaluate(() => document.documentElement.scrollWidth > innerWidth), false, "Page must not scroll sideways on a phone");
  await button(meeraPage, "Menu").click();
  await meeraPage.getByRole("link", { name: "Certificates" }).waitFor();
  if (shots) await meeraPage.screenshot({ path: `${shots}/menu-mobile.png` });
  ok("admin pages are hidden from users; phone menu works");

  await outsider.goto(`${site}/sign-in?next=//evil.example`);
  assert.equal(await outsider.locator('input[name="next"]').first().inputValue(), "/discussions");
  await meeraPage.goto(`${site}/profile`);
  await meeraPage.getByText("Delete my account").click();
  await meeraPage.getByLabel("Type DELETE to confirm").fill("DELETE");
  await button(meeraPage, "Delete permanently").click();
  await meeraPage.getByText("Your account has been deleted.").waitFor();
  assert.equal(must(await db.from("profiles").select("id").eq("id", meera.id)).length, 0);
  ok("unsafe return links are ignored; a user can delete their account");

  assert.deepEqual(problems, [], "No errors in the browser console");
  console.log("\nEverything passed.");
} catch (error) {
  console.error(`\nFAILED after "${step}"\n`, error.message, problems);
  for (const [i, context] of browser.contexts().entries()) for (const page of context.pages()) if (shots) await page.screenshot({ path: `${shots}/failed-${i}.png` });
  process.exitCode = 1;
} finally {
  await browser.close();
  await cleanUp();
}
