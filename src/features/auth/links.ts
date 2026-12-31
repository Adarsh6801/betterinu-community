import "server-only";
import { headers } from "next/headers";
import { emailLayout } from "@/features/emails/content";
import { sendNow } from "@/features/emails/settings";
import { siteUrl } from "@/lib/env";
import { createAdminClient } from "@/lib/supabase/admin";

const link = (token: string, type: "signup" | "recovery", next: string) =>
  `${siteUrl}/auth/confirm?${new URLSearchParams({ token_hash: token, type, next })}`;

/** Creates the unconfirmed account and emails its link. Returns false when the email already has an account. */
export async function sendConfirmation(input: { email: string; password: string; full_name: string; phone?: string }, next: string) {
  const db = createAdminClient();
  const create = () => db.auth.admin.generateLink({
    type: "signup", email: input.email, password: input.password, options: { data: { full_name: input.full_name, ...(input.phone && { phone: input.phone }) } },
  });
  const { data, error } = await create();
  if (error?.code === "email_exists" || error?.code === "user_already_exists") return false;
  if (error) throw error;
  // An earlier unconfirmed sign-up with this email may have used another password. The latest one wins.
  // Setting a password cancels earlier links, so the link that is emailed is made afterwards.
  const updated = await db.auth.admin.updateUserById(data.user.id, { password: input.password });
  if (updated.error) throw updated.error;
  const final = await create();
  if (final.error) throw final.error;
  await sendNow(input.email, emailLayout("Confirm your email", input.full_name,
    ["Confirm your email address to finish creating your account.", "If you did not ask for this, ignore this message."],
    { label: "Confirm my email", url: link(final.data.properties.hashed_token, "signup", next) }));
  return true;
}

/** A one-time link for choosing a new password, or null when nobody has this email. */
export async function createResetLink(email: string) {
  const { data, error } = await createAdminClient().auth.admin.generateLink({ type: "recovery", email });
  if (error?.code === "user_not_found") return null;
  if (error) throw error;
  return link(data.properties.hashed_token, "recovery", "/reset-password/new");
}

/** Limits how often one address or one network can do something in an hour. */
export async function allowed(action: string, email: string, perEmail: number, perNetwork: number) {
  const db = createAdminClient();
  const ip = (await headers()).get("x-forwarded-for")?.split(",")[0].trim();
  const checks = [[`${action}:${email.toLowerCase()}`, perEmail], ...(ip ? [[`${action}:ip:${ip}`, perNetwork]] : [])];
  for (const [p_key, p_limit] of checks) {
    const { data, error } = await db.rpc("allow_attempt", { p_key, p_limit });
    if (error) throw new Error(error.message);
    if (!data) return false;
  }
  return true;
}
