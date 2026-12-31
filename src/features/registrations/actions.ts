"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { sendEmailsSoon } from "@/features/emails/after";
import { isProfileComplete, requireUser, safePath } from "@/lib/auth";
import { friendlyError } from "@/lib/errors";
import { createClient } from "@/lib/supabase/server";
import type { FormState } from "@/lib/types";

export async function register(_: FormState, form: FormData): Promise<FormState> {
  const returnTo = safePath(form.get("returnTo"), "/sessions");
  const viewer = await requireUser(returnTo);
  if (!isProfileComplete(viewer.profile)) redirect(`/onboarding?next=${encodeURIComponent(returnTo)}`);
  const supabase = await createClient();
  const { error } = await supabase.rpc("register_for_schedule", { p_schedule: String(form.get("scheduleId")) });
  if (error) return { error: friendlyError(error) };
  sendEmailsSoon();
  revalidatePath("/", "layout");
  redirect("/my-sessions?registered=1");
}

export async function cancelRegistration(_: FormState, form: FormData): Promise<FormState> {
  await requireUser("/my-sessions");
  const supabase = await createClient();
  const { error } = await supabase.rpc("cancel_registration", { p_registration: String(form.get("registrationId")) });
  if (error) return { error: friendlyError(error) };
  revalidatePath("/", "layout");
  return { ok: "Registration cancelled." };
}
