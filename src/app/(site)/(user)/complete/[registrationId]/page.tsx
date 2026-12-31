import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ActionForm } from "@/components/action-form";
import { FileUpload } from "@/components/file-upload";
import { LocalTime } from "@/components/local-time";
import { Badge, PageHeader } from "@/components/ui";
import { submitFeedback, submitQuiz, submitTask } from "@/features/requirements/actions";
import { requireUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import type { Question, Registration, Requirement, Schedule, Session, Submission } from "@/lib/types";

export const metadata: Metadata = { title: "Steps and certificate" };

const order = ["quiz", "task", "feedback"];
const titles = { quiz: "Quiz", task: "Hands-on task", feedback: "Feedback" };

function Answer({ question, number }: { question: Question; number: number }) {
  const name = `q:${question.id}`;
  if (question.kind === "text") {
    return <label className="field">{number}. {question.prompt}<textarea className="input" name={name} rows={3} maxLength={5000} required /></label>;
  }
  const options = question.kind === "rating" ? ["1", "2", "3", "4", "5"] : question.options;
  return (
    <fieldset className="field">
      <legend className="mb-2">{number}. {question.prompt}</legend>
      <div className={question.kind === "rating" ? "flex flex-wrap gap-4" : "grid gap-2"}>
        {options.map((option, index) => (
          <label key={index} className="flex items-start gap-2 font-normal">
            <input type="radio" name={name} value={question.kind === "rating" ? option : index} required className="mt-0.5 size-4 accent-brand" />{option}
          </label>
        ))}
      </div>
      {question.kind === "rating" && <span className="hint">1 is poor, 5 is excellent.</span>}
    </fieldset>
  );
}

export default async function Complete({ params }: { params: Promise<{ registrationId: string }> }) {
  const { registrationId } = await params;
  const viewer = await requireUser(`/complete/${registrationId}`);
  const supabase = await createClient();
  const { data } = await supabase.from("registrations").select("*, schedules!inner(*, sessions!inner(*))")
    .eq("id", registrationId).eq("user_id", viewer.id).eq("status", "attended").maybeSingle();
  if (!data) notFound();
  const { schedules: { sessions: session, ...schedule } } = data as unknown as Registration & { schedules: Schedule & { sessions: Session } };
  const [requirementRows, submissionRows, certificate] = await Promise.all([
    supabase.from("requirements").select("*, questions(*)").eq("session_id", session.id),
    supabase.from("submissions").select("*").eq("user_id", viewer.id).order("attempt", { ascending: false }),
    supabase.from("certificates").select("id").eq("user_id", viewer.id).eq("session_id", session.id).is("revoked_at", null).maybeSingle(),
  ]);
  if (requirementRows.error || submissionRows.error) throw new Error("Could not load the steps.");
  const requirements = (requirementRows.data as Requirement[]).sort((a, b) => order.indexOf(a.type) - order.indexOf(b.type));
  const submissions = submissionRows.data as Submission[];

  function step(requirement: Requirement) {
    const latest = submissions.find((s) => s.requirement_id === requirement.id);
    const questions = [...requirement.questions].sort((a, b) => a.position - b.position);
    const attemptsLeft = requirement.max_attempts - (latest?.attempt ?? 0);
    const deadline = requirement.deadline_days && schedule.attendance_finished_at
      ? new Date(Date.parse(schedule.attendance_finished_at) + requirement.deadline_days * 86_400_000).toISOString() : null;
    const late = deadline && !latest && Date.parse(deadline) < Date.now();
    const id = <input type="hidden" name="requirementId" value={requirement.id} />;
    const open = !late && latest?.status !== "passed" && latest?.status !== "pending" && (requirement.type !== "quiz" || attemptsLeft > 0);
    return (
      <section key={requirement.id} className="panel">
        <div className="flex items-center justify-between gap-3"><h2>{titles[requirement.type]}</h2>{latest && <Badge value={latest.status} />}</div>
        {requirement.instructions && <p className="mt-3 max-w-prose whitespace-pre-line">{requirement.instructions}</p>}
        {deadline && latest?.status !== "passed" && <p className="mt-2 text-sm text-muted">Due by <LocalTime iso={deadline} /></p>}
        {late && <p className="notice notice-error mt-4">The deadline has passed. Contact the organiser if you still need to submit.</p>}
        {requirement.type === "quiz" && <p className="mt-2 text-sm text-muted">Pass mark {requirement.pass_mark}%. {latest?.score != null && `Your last score: ${latest.score}%. `}{latest?.status !== "passed" && `Attempts left: ${Math.max(0, attemptsLeft)}.`}</p>}
        {latest?.reviewer_comment && <p className="notice notice-warn mt-4 whitespace-pre-line"><strong>Reviewer: </strong>{latest.reviewer_comment}</p>}
        {open && (
          <div className="mt-5">
            {requirement.type === "task" ? (
              <ActionForm key={latest?.id} action={submitTask} submit="Submit task">
                {id}
                <label className="field">Link to your work<input className="input" type="url" name="link" placeholder="https://" /></label>
                <FileUpload name="filePath" label="Or upload a file" bucket="task-submissions" folder={viewer.id} maxMb={10}
                  accept=".pdf,.png,.jpg,.jpeg,.txt,.csv,.zip,.json,.ipynb,.docx,.pptx,.xlsx" hint="Up to 10 MB. Zip several files together." />
                <label className="field">Note (optional)<textarea className="input" name="note" rows={3} maxLength={5000} /></label>
              </ActionForm>
            ) : (
              <ActionForm action={requirement.type === "quiz" ? submitQuiz : submitFeedback} submit={requirement.type === "quiz" ? "Submit answers" : "Send feedback"} className="grid gap-6">
                {id}{questions.map((question, index) => <Answer key={question.id} question={question} number={index + 1} />)}
              </ActionForm>
            )}
          </div>
        )}
      </section>
    );
  }

  return (
    <div className="mx-auto max-w-2xl">
      <PageHeader title={session.title}>You attended on <LocalTime iso={schedule.starts_at} /></PageHeader>
      <div className="grid gap-6">
        {certificate.data ? (
          <section className="panel border-brand bg-brand-soft">
            <h2>Your certificate is ready</h2>
            <div className="mt-4 flex flex-wrap gap-2"><Link href={`/certificates/${certificate.data.id}`} className="btn">View certificate</Link>
              <a href={`/api/certificates/${certificate.data.id}`} className="btn btn-quiet">Download PDF</a></div>
          </section>
        ) : (
          <p className="notice notice-warn">{requirements.length ? "Complete every step below to receive your certificate." : "Your certificate is not available yet. The organiser will issue it soon."}</p>
        )}
        {requirements.map(step)}
        <p><Link href="/my-sessions" className="link">Back to My sessions</Link></p>
      </div>
    </div>
  );
}
