"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { after } from "next/server";
import { emailLayout } from "@/features/emails/content";
import { emailsEnabled, sendNow } from "@/features/emails/settings";
import { getViewer, requireUser, safePath } from "@/lib/auth";
import { friendlyError } from "@/lib/errors";
import { normalizePhone } from "@/lib/phone";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import type { FormState } from "@/lib/types";
import { allowed, createResetLink, sendConfirmation } from "./links";

const email = z.email("Enter a valid email address.").max(254);
const password = z.string().min(8, "Use at least 8 characters for your password.").max(72, "Use 72 characters or fewer.");
// Certificates are printed in a font that covers these alphabets.
const personName = z.string().trim().normalize("NFC").min(2, "Enter your full name.").max(100)
  .regex(/^[\p{Script=Latin}\p{M}\p{N} .,'’()-]+$/u, "Write your name in English (Latin) letters, as it should appear on certificates.");

const phone = z.string().max(40).transform((value, context) => {
  const number = normalizePhone(value);
  if (!number) context.addIssue({ code: "custom", message: "Enter a valid phone number. Outside India, start with your country code, such as +971." });
  return number ?? "";
});

const problem = (error: z.ZodError): FormState => ({ error: error.issues[0].message });

export async function signIn(_: FormState, form: FormData): Promise<FormState> {
  const input = z.object({ email, password: z.string().min(1, "Enter your password.") }).safeParse(Object.fromEntries(form));
  if (!input.success) return problem(input.error);
  const next = safePath(form.get("next"));
  const supabase = await createClient();
  let { error } = await supabase.auth.signInWithPassword(input.data);
  // Supabase reports this only after the password was correct.
  if (error?.code === "email_not_confirmed") {
    const db = createAdminClient();
    const { data: profile } = await db.from("profiles").select("id, full_name").ilike("email", input.data.email.replace(/[\\%_]/g, "\\$&")).maybeSingle();
    if (await emailsEnabled()) {
      if (profile && (await allowed("confirm", input.data.email, 3, 60))) {
        try { await sendConfirmation({ ...input.data, full_name: profile.full_name }, next); } catch (cause) { console.error("Confirmation email failed:", cause); }
      }
      return { error: "Please confirm your email first. We have sent a new link to your inbox." };
    }
    // Email was turned off before they confirmed, so there is no link they could use.
    if (profile) {
      await db.auth.admin.updateUserById(profile.id, { email_confirm: true });
      ({ error } = await supabase.auth.signInWithPassword(input.data));
    }
  }
  if (error?.status === 429) return { error: "Too many attempts. Please wait a few minutes." };
  if (error) return { error: "The email or password is not correct." };
  redirect(next);
}

export async function signUp(_: FormState, form: FormData): Promise<FormState> {
  const input = z.object({ full_name: personName, email, phone, password }).safeParse(Object.fromEntries(form));
  if (!input.success) return problem(input.error);
  const next = safePath(form.get("next"));
  if (!(await allowed("signup", input.data.email, 5, 150))) return { error: "Too many attempts. Please try again in an hour." };
  const failed = { error: "We could not create your account. Please try again." };

  if (await emailsEnabled()) {
    try {
      await sendConfirmation(input.data, next);
    } catch (cause) {
      console.error("Sign-up error:", cause);
      return failed;
    }
    // The same message is shown for existing accounts, so nobody can test which emails are registered.
    return { ok: "Check your inbox and open the link we sent to confirm your email. Already have an account? Sign in instead." };
  }

  // Email is off, so the account is ready straight away.
  const { error } = await createAdminClient().auth.admin.createUser({
    email: input.data.email, password: input.data.password, email_confirm: true, user_metadata: { full_name: input.data.full_name, phone: input.data.phone },
  });
  if (error?.code === "email_exists" || error?.code === "user_already_exists") return { error: "This email already has an account. Please sign in." };
  if (error?.code === "weak_password") return { error: "That password is too easy to guess. Please choose another." };
  if (error) {
    console.error("Sign-up error:", error.code, error.message);
    return failed;
  }
  const supabase = await createClient();
  const signedIn = await supabase.auth.signInWithPassword({ email: input.data.email, password: input.data.password });
  redirect(signedIn.error ? "/sign-in" : next);
}

/** Runs when the button on the confirmation page is pressed, so email scanners cannot use up the link. */
export async function confirmLink(_: FormState, form: FormData): Promise<FormState> {
  const input = z.object({ token_hash: z.string().min(10).max(200), type: z.enum(["signup", "recovery"]) }).safeParse(Object.fromEntries(form));
  const expired = { error: "This link has expired or was already used. Please request a new one." };
  if (!input.success) return expired;
  const supabase = await createClient();
  const { error } = await supabase.auth.verifyOtp(input.data);
  if (error) return expired;
  redirect(safePath(form.get("next")));
}

/** Remembers the time zone of the person's device, so emails show their local time. */
export async function saveTimeZone(timeZone: string) {
  const viewer = await getViewer();
  if (!viewer || typeof timeZone !== "string" || timeZone.length > 64) return;
  try { new Intl.DateTimeFormat("en", { timeZone }); } catch { return; }
  const supabase = await createClient();
  await supabase.from("profiles").update({ time_zone: timeZone }).eq("id", viewer.id);
}

export async function signOut() {
  const supabase = await createClient();
  await supabase.auth.signOut({ scope: "local" });
  redirect("/");
}

/** The admin panel's own sign-in. Accounts without admin access are signed straight out again. */
export async function adminSignIn(_: FormState, form: FormData): Promise<FormState> {
  const input = z.object({ email, password: z.string().min(1, "Enter your password.") }).safeParse(Object.fromEntries(form));
  if (!input.success) return problem(input.error);
  const supabase = await createClient();
  const { data, error } = await supabase.auth.signInWithPassword(input.data);
  if (error?.code === "email_not_confirmed") return { error: "Confirm your email on the main website first." };
  if (error?.status === 429) return { error: "Too many attempts. Please wait a few minutes." };
  if (error) return { error: "The email or password is not correct." };
  const role = await supabase.from("user_roles").select("role").eq("user_id", data.user.id).maybeSingle();
  if (role.data?.role !== "admin") {
    await supabase.auth.signOut({ scope: "local" });
    return { error: "This account does not have admin access." };
  }
  redirect("/admin");
}

export async function adminSignOut() {
  const supabase = await createClient();
  await supabase.auth.signOut({ scope: "local" });
  redirect("/admin/login");
}

export async function requestPasswordReset(_: FormState, form: FormData): Promise<FormState> {
  const input = email.safeParse(form.get("email"));
  if (!input.success) return problem(input.error);
  if (!(await emailsEnabled())) return { error: "Please contact Betterinu for a reset link." };
  if (!(await allowed("reset", input.data, 3, 60))) return { error: "Too many attempts. Please try again in an hour." };
  // Runs after the reply, so the response time does not show whether the account exists.
  after(async () => {
    try {
      const url = await createResetLink(input.data);
      if (url) {
        await sendNow(input.data, emailLayout("Reset your password", "", ["Use this link to choose a new password. It works once and expires in an hour.",
          "If you did not ask for this, ignore this message."], { label: "Choose a new password", url }));
      }
    } catch (cause) {
      console.error("Password reset failed:", cause);
    }
  });
  return { ok: "If that email has an account, a reset link is on its way." };
}

export async function updatePassword(_: FormState, form: FormData): Promise<FormState> {
  await requireUser("/reset-password");
  const input = password.safeParse(form.get("password"));
  if (!input.success) return problem(input.error);
  const supabase = await createClient();
  const { error } = await supabase.auth.updateUser({ password: input.data });
  if (error) {
    return { error: error.code === "same_password" ? "Choose a password you have not used before." : "The password could not be changed. Request a new link and try again." };
  }
  redirect("/my-sessions");
}

export async function saveProfile(_: FormState, form: FormData): Promise<FormState> {
  const viewer = await requireUser("/profile");
  const input = z.object({
    full_name: personName,
    phone,
    audience: z.enum(["fresher", "professional"], "Choose whether you are a fresher or a professional."),
    linkedin_url: z.string().trim().max(300)
      .refine((v) => !v || /^https:\/\/([a-z]+\.)?linkedin\.com\//.test(v), "Your LinkedIn address should start with https://www.linkedin.com/")
      .transform((v) => v || null),
  }).safeParse({ full_name: form.get("full_name"), phone: form.get("phone"), audience: form.get("audience") ?? undefined, linkedin_url: form.get("linkedin_url") ?? "" });
  if (!input.success) return problem(input.error);
  const supabase = await createClient();
  const { error } = await supabase.from("profiles").update(input.data).eq("id", viewer.id);
  if (error) return { error: friendlyError(error) };
  revalidatePath("/", "layout");
  const next = form.get("next");
  if (next) redirect(safePath(next));
  return { ok: "Profile saved." };
}

export async function deleteAccount(_: FormState, form: FormData): Promise<FormState> {
  const viewer = await requireUser("/profile");
  if (viewer.isAdmin) return { error: "Ask another admin to remove your admin access before deleting your account." };
  if (String(form.get("confirm")).trim().toUpperCase() !== "DELETE") return { error: "Type DELETE to confirm." };
  const admin = createAdminClient();
  const files = await admin.storage.from("task-submissions").list(viewer.id, { limit: 1000 });
  if (files.data?.length) {
    await admin.storage.from("task-submissions").remove(files.data.map((file) => `${viewer.id}/${file.name}`));
  }
  const { error } = await admin.auth.admin.deleteUser(viewer.id);
  if (error) return { error: "Your account could not be deleted. Please contact the organiser." };
  const supabase = await createClient();
  await supabase.auth.signOut({ scope: "local" });
  redirect("/?deleted=1");
}
