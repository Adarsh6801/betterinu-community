export type Audience = "fresher" | "professional";
export type SessionType = "webinar" | "workshop";
export type RegistrationStatus = "registered" | "attended" | "missed" | "cancelled";
export type RequirementType = "quiz" | "task" | "feedback";
export type SubmissionStatus = "passed" | "failed" | "pending" | "changes_requested";

export type Profile = {
  id: string; email: string; full_name: string; audience: Audience | null; linkedin_url: string | null; phone: string | null; is_student: boolean; time_zone: string | null; created_at: string;
};
export type Tag = { id: string; name: string; slug: string };
export type Schedule = {
  id: string; session_id: string; starts_at: string; ends_at: string; seat_limit: number;
  status: "scheduled" | "completed" | "cancelled"; attendance_finished_at: string | null;
};
export type Session = {
  id: string; type: SessionType; title: string; slug: string; summary: string; description: string; speaker: string;
  image_path: string | null; status: "draft" | "published" | "archived"; certificate_template_id: string | null;
};
export type Registration = {
  id: string; user_id: string; session_id: string; schedule_id: string; status: RegistrationStatus;
  join_clicked_at: string | null; attended_at: string | null; created_at: string;
};
export type Question = {
  id: string; requirement_id: string; kind: "choice" | "text" | "rating"; prompt: string; options: string[]; position: number;
};
export type Requirement = {
  id: string; session_id: string; type: RequirementType; instructions: string; pass_mark: number;
  max_attempts: number; deadline_days: number | null; questions: Question[];
};
export type Submission = {
  id: string; user_id: string; registration_id: string; requirement_id: string; attempt: number; answers: Record<string, string>;
  link: string | null; file_path: string | null; score: number | null; status: SubmissionStatus;
  reviewer_comment: string | null; created_at: string;
};
/** What a form action reports back to the page. */
export type FormState = { error?: string; ok?: string } | null;
