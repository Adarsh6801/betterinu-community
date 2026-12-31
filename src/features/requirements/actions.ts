"use server";

import { revalidatePath } from "next/cache";
import { sendEmailsSoon } from "@/features/emails/after";
import { requireUser } from "@/lib/auth";
import { friendlyError } from "@/lib/errors";
import { createClient } from "@/lib/supabase/server";
import type { FormState } from "@/lib/types";

/** Answer fields are named "q:<question id>". */
const answersFrom = (form: FormData) => Object.fromEntries(
  [...form].filter(([key]) => key.startsWith("q:")).map(([key, value]) => [key.slice(2), String(value)]),
);

export async function submitQuiz(_: FormState, form: FormData): Promise<FormState> {
  await requireUser("/my-sessions");
  const supabase = await createClient();
  const { data, error } = await supabase
    .rpc("submit_quiz", { p_requirement: String(form.get("requirementId")), p_answers: answersFrom(form) }).single();
  if (error) return { error: friendlyError(error) };
  sendEmailsSoon();
  revalidatePath("/complete", "layout");
  const result = data as { score: number; passed: boolean; attempts_left: number };
  if (result.passed) return { ok: `You passed with ${result.score}%.` };
  return { error: `You scored ${result.score}%, which is below the pass mark. ${
    result.attempts_left ? `Attempts left: ${result.attempts_left}.` : "You have no attempts left."}` };
}

export async function submitFeedback(_: FormState, form: FormData): Promise<FormState> {
  await requireUser("/my-sessions");
  const supabase = await createClient();
  const { error } = await supabase.rpc("submit_feedback", {
    p_requirement: String(form.get("requirementId")), p_answers: answersFrom(form),
  });
  if (error) return { error: friendlyError(error) };
  sendEmailsSoon();
  revalidatePath("/complete", "layout");
  return { ok: "Thank you for your feedback." };
}

export async function submitTask(_: FormState, form: FormData): Promise<FormState> {
  await requireUser("/my-sessions");
  const supabase = await createClient();
  const { error } = await supabase.rpc("submit_task", {
    p_requirement: String(form.get("requirementId")), p_link: String(form.get("link") ?? ""),
    p_file_path: String(form.get("filePath") ?? ""), p_note: String(form.get("note") ?? ""),
  });
  if (error) return { error: friendlyError(error) };
  revalidatePath("/complete", "layout");
  return { ok: "Submitted. You will hear from us once it has been reviewed." };
}
