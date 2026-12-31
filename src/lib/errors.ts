const messages: Record<string, string> = {
  not_admin: "Only admins can do this.",
  not_signed_in: "Please sign in first.",
  profile_incomplete: "Please complete your profile first.",
  schedule_not_found: "This session date is no longer available.",
  registration_closed: "Registration for this date has closed.",
  already_registered: "You have already registered for this date.",
  registered_for_other_date: "You are already registered for another date of this session. Cancel that one first to switch.",
  already_attended: "You have already attended this session, so you cannot register again. Contact the organiser if you need to.",
  schedule_full: "All seats for this date are taken.",
  registration_not_found: "That registration was not found.",
  too_late_to_cancel: "This session has already started, so it can no longer be cancelled.",
  not_registered: "You are not registered for this date.",
  schedule_closed: "This date has finished or was cancelled.",
  too_early: "The Join button opens 10 minutes before the start.",
  link_not_ready: "The meeting link has not been added yet. Please try again in a few minutes.",
  not_started: "You can finish attendance once the session has started.",
  attendance_not_finished: "Finish attendance for this date first.",
  revoke_certificate_first: "This person has a certificate from this date. Revoke it before marking them missed.",
  permit_not_needed: "This person has not attended yet, so they can register normally.",
  permit_exists: "This person already has an unused permission for this session.",
  cannot_change_own_role: "You cannot change your own admin access.",
  certificate_not_found: "That certificate was not found or is already revoked.",
  not_attended: "This opens once your attendance is confirmed.",
  requirement_locked: "Someone has already submitted this, so it can no longer be changed.",
  requirement_not_found: "This has changed. Reload the page and try again.",
  questions_required: "Add at least one question.",
  invalid_question: "Each quiz question needs at least two options and a correct answer.",
  already_passed: "You have already completed this.",
  waiting_for_review: "Your last submission is waiting for review.",
  deadline_passed: "The deadline for this has passed.",
  no_attempts_left: "You have used all your attempts.",
  answer_everything: "Please answer every question.",
  link_or_file_required: "Add a link or upload a file.",
  invalid_link: "Enter a full link starting with https://",
  invalid_file: "That file could not be used. Please upload it again.",
  session_not_found: "That session is no longer available.",
  batch_not_found: "That batch no longer exists.",
  too_many_posts: "You have posted a lot in the last hour. Please try again later.",
  discussion_not_found: "This was not found. It may have been deleted.",
  discussion_has_replies: "Others have replied, so this can no longer be deleted. Ask the Betterinu team if you need it removed.",
  title_required: "Write a title first.",
  invalid_tags: "Use up to 5 tags with English letters, numbers and + # . - only.",
  already_reviewed: "This submission has already been reviewed.",
};

type DbError = { message: string; code?: string };

/** Turns a database error into something a person can act on. */
export function friendlyError(error: DbError): string {
  const known = messages[error.message];
  if (known) return known;
  if (error.code === "23505") return "That already exists.";
  if (error.code === "23503") return "This is still in use, so it cannot be removed.";
  if (error.code === "23514") return "One of the values is not allowed. Please check the form.";
  console.error("Database error:", error.code, error.message);
  return "Something went wrong. Please try again.";
}
