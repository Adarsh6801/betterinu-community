"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { defaultLayout, layoutSchema } from "@/features/certificates/layout";
import { createResetLink } from "@/features/auth/links";
import { emailLayout } from "@/features/emails/content";
import { createMailer, encryptPassword, getEmailSettings, sendNow } from "@/features/emails/settings";
import { createAdminClient } from "@/lib/supabase/admin";
import { sendEmailsSoon } from "@/features/emails/after";
import { requireAdmin } from "@/lib/auth";
import { siteTimeZone } from "@/lib/env";
import { friendlyError } from "@/lib/errors";
import { createClient } from "@/lib/supabase/server";
import { fromLocalInput } from "@/lib/time";
import type { FormState } from "@/lib/types";

const problem = (error: z.ZodError): FormState => ({ error: error.issues[0].message });
const slugify = (text: string) => text.normalize("NFKD").replace(/\p{M}/gu, "").toLowerCase()
  .replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 80).replace(/-+$/, "");
const text = (form: FormData, name: string) => String(form.get(name) ?? "").trim();

/** Runs one database action as the signed-in admin. The database checks the role again. */
async function run(name: string, args: Record<string, unknown>) {
  await requireAdmin();
  const supabase = await createClient();
  const { data, error } = await supabase.rpc(name, args);
  if (!error) {
    sendEmailsSoon();
    revalidatePath("/", "layout");
  }
  return { data, error: error && friendlyError(error) };
}

const imagePath = z.string().regex(/^[\w-]+\.(png|jpg|jpeg|webp)$/i).nullable();

export async function saveSession(_: FormState, form: FormData): Promise<FormState> {
  await requireAdmin();
  const input = z.object({
    type: z.enum(["webinar", "workshop"], "Choose webinar or workshop."),
    title: z.string().min(3, "Enter a title of at least 3 characters.").max(140, "Use a title of 140 characters or fewer."),
    summary: z.string().max(300, "Use a summary of 300 characters or fewer."),
    description: z.string().max(20_000), speaker: z.string().max(200),
    status: z.enum(["draft", "published", "archived"]),
    image_path: imagePath,
    certificate_template_id: z.uuid().nullable(),
  }).safeParse({
    type: form.get("type") ?? undefined, title: text(form, "title"), summary: text(form, "summary"), description: text(form, "description"),
    speaker: text(form, "speaker"), status: form.get("status") ?? "draft", image_path: text(form, "image_path") || null,
    certificate_template_id: text(form, "certificate_template_id") || null,
  });
  if (!input.success) return problem(input.error);
  const supabase = await createClient();
  let id = text(form, "id");
  if (id) {
    const { error } = await supabase.from("sessions").update(input.data).eq("id", id);
    if (error) return { error: friendlyError(error) };
  } else {
    const base = slugify(input.data.title) || "session";
    const insert = (slug: string) => supabase.from("sessions").insert({ ...input.data, slug }).select("id").single();
    let result = await insert(base);
    if (result.error?.code === "23505") result = await insert(`${base}-${crypto.randomUUID().slice(0, 6)}`);
    if (result.error) return { error: friendlyError(result.error) };
    id = result.data.id;
  }
  const tags = form.getAll("tags").map(String);
  const removed = await supabase.from("session_tags").delete().eq("session_id", id);
  const added = tags.length ? await supabase.from("session_tags").insert(tags.map((tag_id) => ({ session_id: id, tag_id }))) : null;
  if (removed.error || added?.error) return { error: "The session was saved, but its tags were not. Please save again." };
  revalidatePath("/", "layout");
  if (!form.get("id")) redirect(`/admin/sessions/${id}?tab=conditions`);
  return { ok: "Session saved." };
}

export async function addTag(_: FormState, form: FormData): Promise<FormState> {
  await requireAdmin();
  const name = text(form, "name");
  const slug = slugify(name);
  if (!slug || name.length > 40) return { error: "Enter a tag name of up to 40 characters." };
  const supabase = await createClient();
  const { error } = await supabase.from("tags").insert({ name, slug });
  if (error) return { error: friendlyError(error) };
  revalidatePath("/", "layout");
  return { ok: `Added ${name}.` };
}

export async function deleteTag(_: FormState, form: FormData): Promise<FormState> {
  await requireAdmin();
  const supabase = await createClient();
  const { error } = await supabase.from("tags").delete().eq("id", text(form, "id"));
  if (error) return { error: friendlyError(error) };
  revalidatePath("/", "layout");
  return null;
}

const eventSchema = z.object({
  minutes: z.coerce.number().int().min(5, "Use at least 5 minutes.").max(720, "Use 12 hours or less."),
  seats: z.coerce.number().int().min(1, "Allow at least one seat.").max(1000, "Use 1000 seats or fewer."),
});
const zoomUrl = z.string().max(1000).refine((v) => !v || /^https:\/\/([a-z0-9-]+\.)*(zoom\.us|zoom\.com)\//i.test(v), "Paste the full Zoom link, starting with https:// and containing zoom.us");

/** One free Zoom account can host one meeting at a time, so dates may not overlap. */
async function findOverlap(starts: Date, ends: Date, except?: string) {
  const supabase = await createClient();
  let query = supabase.from("schedules").select("id, sessions(title)").eq("status", "scheduled")
    .lt("starts_at", ends.toISOString()).gt("ends_at", starts.toISOString()).limit(1);
  if (except) query = query.neq("id", except);
  const { data, error } = await query;
  if (error) return friendlyError(error);
  return data.length ? `overlaps with "${(data[0].sessions as unknown as { title: string }).title}". One Zoom account can host only one meeting at a time.` : null;
}

/** Puts one session on one or more dates. Either every date is saved or none. */
export async function scheduleSession(_: FormState, form: FormData): Promise<FormState> {
  await requireAdmin();
  const session = z.uuid("Choose a session.").safeParse(text(form, "session_id"));
  if (!session.success) return problem(session.error);
  const event = eventSchema.safeParse({ minutes: form.get("minutes"), seats: form.get("seats") });
  if (!event.success) return problem(event.error);
  const urls = form.getAll("join_url").map((value) => String(value).trim());
  const times = form.getAll("starts_at").map(String);
  if (!times.length || times.length > 30) return { error: "Add between 1 and 30 dates." };
  const dates: { starts: Date; ends: Date; url: string }[] = [];
  for (const [index, time] of times.entries()) {
    const name = `Date ${index + 1}`;
    const starts = fromLocalInput(time, siteTimeZone);
    if (!starts) return { error: `${name}: choose a date and time.` };
    if (starts.getTime() < Date.now()) return { error: `${name}: choose a time in the future.` };
    const url = zoomUrl.safeParse(urls[index] ?? "");
    if (!url.success) return { error: `${name}: ${url.error.issues[0].message}` };
    const ends = new Date(starts.getTime() + event.data.minutes * 60_000);
    const same = dates.findIndex((date) => date.starts < ends && date.ends > starts);
    if (same >= 0) return { error: `${name} overlaps with date ${same + 1}.` };
    const clash = await findOverlap(starts, ends);
    if (clash) return { error: `${name} ${clash}` };
    dates.push({ starts, ends, url: url.data });
  }
  const { data, error } = await run("admin_schedule_dates", {
    p_session: session.data, p_seats: event.data.seats,
    p_dates: dates.map((date) => ({ starts_at: date.starts.toISOString(), ends_at: date.ends.toISOString(), url: date.url })),
  });
  if (error) return { error };
  redirect(`/admin/schedules?session=${session.data}&added=${data}`);
}

export async function saveSchedule(_: FormState, form: FormData): Promise<FormState> {
  await requireAdmin();
  const starts = fromLocalInput(text(form, "starts_at"), siteTimeZone);
  if (!starts) return { error: "Choose a date and time." };
  const input = eventSchema.extend({ url: zoomUrl }).safeParse({ minutes: form.get("minutes"), seats: form.get("seats"), url: text(form, "join_url") });
  if (!input.success) return problem(input.error);
  const id = z.uuid("That date was not found.").safeParse(text(form, "id"));
  if (!id.success) return problem(id.error);
  const ends = new Date(starts.getTime() + input.data.minutes * 60_000);

  const clash = await findOverlap(starts, ends, id.data);
  if (clash) return { error: `This ${clash}` };
  const { error } = await run("admin_save_schedule", {
    p_id: id.data, p_session: text(form, "session_id"), p_starts: starts.toISOString(), p_ends: ends.toISOString(),
    p_seats: input.data.seats, p_url: input.data.url,
  });
  if (error) return { error };
  return { ok: `Date saved.${input.data.minutes > 40 ? " Free Zoom meetings end after 40 minutes, so plan to restart the meeting." : ""}${input.data.url ? "" : " Remember to add the Zoom link before it starts."}` };
}

export async function cancelSchedule(_: FormState, form: FormData): Promise<FormState> {
  const { error } = await run("admin_cancel_schedule", { p_schedule: text(form, "id") });
  return error ? { error } : { ok: "Date cancelled. Registered people can choose another date." };
}

export async function finishAttendance(_: FormState, form: FormData): Promise<FormState> {
  const { error } = await run("admin_finish_attendance", {
    p_schedule: text(form, "id"), p_attended: form.getAll("attended").map(String),
  });
  return error ? { error } : { ok: "Attendance finished." };
}

export async function correctAttendance(_: FormState, form: FormData): Promise<FormState> {
  const { data, error } = await run("admin_correct_attendance", {
    p_registration: text(form, "id"), p_attended: form.get("attended") === "true",
  });
  if (error) return { error };
  return data ? { ok: "Corrected. This person is also registered for another date, so check whether that is still needed." } : { ok: "Corrected." };
}

export async function permitAgain(_: FormState, form: FormData): Promise<FormState> {
  const reason = text(form, "reason");
  if (reason.length < 3) return { error: "Enter a short reason." };
  const { error } = await run("admin_permit_again", { p_user: text(form, "user_id"), p_session: text(form, "session_id"), p_reason: reason });
  return error ? { error } : { ok: "They can now register for this session once more." };
}

const questionsSchema = z.array(z.object({
  kind: z.enum(["choice", "text", "rating"]),
  prompt: z.string().trim().min(1, "Every question needs some text.").max(1000),
  options: z.array(z.string().trim().min(1, "Fill in or remove empty options.").max(500)).max(10),
  correct_index: z.number().int().min(0).optional(),
})).max(100, "Use 100 questions or fewer.");

export async function saveRequirement(_: FormState, form: FormData): Promise<FormState> {
  let raw: unknown;
  try { raw = JSON.parse(text(form, "questions") || "[]"); } catch { return { error: "The questions could not be read. Reload and try again." }; }
  const questions = questionsSchema.safeParse(raw);
  if (!questions.success) return problem(questions.error);
  const numbers = z.object({
    pass_mark: z.coerce.number().int().min(1, "The pass mark must be 1 to 100.").max(100, "The pass mark must be 1 to 100."),
    max_attempts: z.coerce.number().int().min(1, "Allow 1 to 20 attempts.").max(20, "Allow 1 to 20 attempts."),
    deadline_days: z.preprocess((v) => v || null, z.coerce.number().int().min(1).max(365).nullable()),
  }).safeParse({ pass_mark: form.get("pass_mark") ?? 60, max_attempts: form.get("max_attempts") ?? 3, deadline_days: form.get("deadline_days") });
  if (!numbers.success) return problem(numbers.error);
  const enabled = form.get("enabled") === "on";
  const { error } = await run("admin_save_requirement", {
    p_session: text(form, "session_id"), p_type: text(form, "type"), p_enabled: enabled, p_instructions: text(form, "instructions"),
    p_pass_mark: numbers.data.pass_mark, p_max_attempts: numbers.data.max_attempts, p_deadline_days: numbers.data.deadline_days,
    p_questions: enabled ? questions.data : [],
  });
  return error ? { error } : { ok: enabled ? "Condition saved." : "Not required for this session." };
}

export async function reviewTask(_: FormState, form: FormData): Promise<FormState> {
  const approve = form.get("decision") === "approve";
  const comment = text(form, "comment");
  if (!approve && !comment) return { error: "Explain what needs to change." };
  const { error } = await run("admin_review_task", { p_submission: text(form, "id"), p_approve: approve, p_comment: comment });
  return error ? { error } : { ok: "Review sent." };
}

export async function issueMissing(_: FormState, form: FormData): Promise<FormState> {
  const { data, error } = await run("admin_issue_missing_certificates", { p_session: text(form, "session_id") });
  return error ? { error } : { ok: data ? `Issued ${data} certificate${data === 1 ? "" : "s"}.` : "Everyone who qualifies already has a certificate." };
}

export async function revokeCertificate(_: FormState, form: FormData): Promise<FormState> {
  const { error } = await run("admin_revoke_certificate", { p_certificate: text(form, "id"), p_reason: text(form, "reason") });
  return error ? { error } : { ok: "Certificate revoked." };
}

export async function reissueCertificate(_: FormState, form: FormData): Promise<FormState> {
  const { error } = await run("admin_reissue_certificate", { p_certificate: text(form, "id") });
  return error ? { error } : { ok: "A new certificate replaces the old one." };
}

export async function setAdmin(_: FormState, form: FormData): Promise<FormState> {
  const { error } = await run("admin_set_admin", { p_user: text(form, "user_id"), p_admin: form.get("admin") === "true" });
  return error ? { error } : { ok: "Access updated." };
}

export async function saveBatch(_: FormState, form: FormData): Promise<FormState> {
  await requireAdmin();
  const name = text(form, "name");
  if (!name || name.length > 80) return { error: "Enter a batch name of up to 80 characters." };
  const values = { name, description: text(form, "description").slice(0, 500) };
  const supabase = await createClient();
  const id = text(form, "id");
  const { data, error } = id ? await supabase.from("batches").update(values).eq("id", id).select("id").single()
    : await supabase.from("batches").insert(values).select("id").single();
  if (error) return { error: error.code === "23505" ? "A batch with this name already exists." : friendlyError(error) };
  revalidatePath("/", "layout");
  if (!id) redirect(`/admin/batches/${data.id}`);
  return { ok: "Batch saved." };
}

export async function deleteBatch(_: FormState, form: FormData): Promise<FormState> {
  const viewer = await requireAdmin();
  const supabase = await createClient();
  const { data, error } = await supabase.from("batches").delete().eq("id", text(form, "id")).select("id, name").maybeSingle();
  if (error) return { error: friendlyError(error) };
  if (data) await log(viewer.id, "deleted_batch", "batch", data.id, { batch: data.name });
  revalidatePath("/", "layout");
  redirect("/admin/batches");
}

/** Marks people as Betterinu students, or moves them in and out of a batch. */
export async function changeUsers(_: FormState, form: FormData): Promise<FormState> {
  const users = z.array(z.uuid()).min(1, "Tick at least one person in the list.").safeParse(form.getAll("users"));
  if (!users.success) return problem(users.error);
  const change = text(form, "change");
  const people = (total: number) => `${total} ${total === 1 ? "person" : "people"}`;
  if (change === "student" || change === "not_student") {
    const { data, error } = await run("admin_set_students", { p_users: users.data, p_student: change === "student" });
    return error ? { error } : { ok: `Changed ${people(data)}.` };
  }
  if (change !== "add" && change !== "remove") return { error: "Choose a change." };
  const batch = z.uuid("Choose a batch.").safeParse(text(form, "batch_id"));
  if (!batch.success) return problem(batch.error);
  const { data, error } = await run("admin_change_batch", { p_batch: batch.data, p_users: users.data, p_add: change === "add" });
  return error ? { error } : { ok: change === "add" ? `Added ${people(data)} to the batch.` : `Removed ${people(data)} from the batch.` };
}

export async function createTemplate() {
  await requireAdmin();
  const supabase = await createClient();
  const { data, error } = await supabase.from("certificate_templates")
    .insert({ name: "New certificate", layout: defaultLayout }).select("id").single();
  if (error) throw new Error(error.message);
  redirect(`/admin/templates/${data.id}`);
}

export async function saveTemplate(_: FormState, form: FormData): Promise<FormState> {
  await requireAdmin();
  const name = text(form, "name");
  if (!name || name.length > 100) return { error: "Enter a name of up to 100 characters." };
  let raw: unknown;
  try { raw = JSON.parse(text(form, "layout")); } catch { return { error: "The design could not be read. Reload and try again." }; }
  const layout = layoutSchema.safeParse(raw);
  if (!layout.success) return { error: "Check the design: sizes must be 6 to 80 and positions 0 to 595." };
  const supabase = await createClient();
  const { error } = await supabase.from("certificate_templates")
    .update({ name, layout: layout.data, updated_at: new Date().toISOString() }).eq("id", text(form, "id"));
  if (error) return { error: friendlyError(error) };
  revalidatePath("/admin", "layout");
  return { ok: "Design saved. Certificates already issued stay as they were." };
}

export async function deleteTemplate(_: FormState, form: FormData): Promise<FormState> {
  await requireAdmin();
  const supabase = await createClient();
  const { error } = await supabase.from("certificate_templates").delete().eq("id", text(form, "id"));
  if (error) return { error: friendlyError(error) };
  redirect("/admin/templates");
}

async function log(actor: string, action: string, entity: string, entityId: string | null, details: Record<string, unknown> = {}) {
  await createAdminClient().from("audit_log").insert({ actor_id: actor, action, entity, entity_id: entityId, details });
}

export async function saveEmailSettings(_: FormState, form: FormData): Promise<FormState> {
  const viewer = await requireAdmin();
  const enabled = form.get("enabled") === "on";
  const input = z.object({
    host: z.string().toLowerCase().max(253).regex(/^[a-z0-9.-]*$/, "Enter only the server name, such as smtp.gmail.com"),
    port: z.coerce.number().refine((port) => [465, 587, 2525].includes(port), "Choose a port from the list."),
    username: z.string().max(254),
    from_name: z.string().min(1, "Enter the sender name.").max(80).regex(/^[^\r\n]*$/),
    from_address: z.union([z.literal(""), z.email("Enter a valid sender email.")]),
  }).safeParse({ host: text(form, "host"), port: form.get("port"), username: text(form, "username"),
    from_name: text(form, "from_name"), from_address: text(form, "from_address") });
  if (!input.success) return problem(input.error);
  const old = await getEmailSettings();
  const password = String(form.get("password") ?? "").trim();
  // A saved password is never sent to a different server than the one it was entered for.
  const moved = old.host !== input.data.host || old.username !== input.data.username;
  // Google shows app passwords with spaces that are not part of the password.
  const clean = input.data.host === "smtp.gmail.com" ? password.replace(/\s/g, "") : password;
  const settings = { ...input.data, enabled, password_encrypted: clean ? encryptPassword(clean) : moved ? "" : old.password_encrypted };
  if (enabled) {
    if (!settings.host || !settings.username || !settings.from_address) return { error: "Fill in the server, username and sender email before turning email on." };
    if (!settings.password_encrypted) return { error: "Enter the SMTP password." };
    try {
      const mailer = createMailer(settings);
      await mailer.verify();
      mailer.close();
    } catch (cause) {
      const code = (cause as { code?: string }).code;
      console.error("SMTP check failed:", code);
      return { error: code === "EAUTH" ? "The mail server refused the username or password. For Gmail, use an app password. Nothing was changed."
        : "We could not connect to that mail server. Check the server name and port. Nothing was changed." };
    }
  }
  const { error } = await createAdminClient().from("email_settings").update({ ...settings, updated_at: new Date().toISOString() }).eq("id", true);
  if (error) return { error: friendlyError(error) };
  await log(viewer.id, enabled ? "turned_on_email" : "turned_off_email", "email_settings", null, { host: settings.host });
  revalidatePath("/", "layout");
  return { ok: enabled ? "Connected. The website now sends emails." : "Saved. The website will not send any emails." };
}

export async function sendTestEmail(): Promise<FormState> {
  const viewer = await requireAdmin();
  try {
    await sendNow(viewer.profile.email, emailLayout("Test email from Betterinu", viewer.profile.full_name, ["Your email settings are working."]));
  } catch (cause) {
    console.error("Test email failed:", (cause as { code?: string }).code ?? cause);
    return { error: "The test email could not be sent. Check the sender email and try again." };
  }
  return { ok: `Sent to ${viewer.profile.email}. Check the spam folder too.` };
}

export async function makeResetLink(_: FormState, form: FormData): Promise<FormState> {
  const viewer = await requireAdmin();
  const db = createAdminClient();
  const id = text(form, "user_id");
  const [user, role] = await Promise.all([
    db.from("profiles").select("email").eq("id", id).maybeSingle(), db.from("user_roles").select("role").eq("user_id", id).maybeSingle(),
  ]);
  if (!user.data) return { error: "This account no longer exists." };
  if (role.error || role.data) return { error: "For safety, reset links cannot be made for another admin." };
  const url = await createResetLink(user.data.email);
  if (!url) return { error: "This account no longer exists." };
  await log(viewer.id, "made_password_reset_link", "profile", id, { email: user.data.email });
  return { ok: `Send this link to the person privately. It works once: ${url}` };
}
