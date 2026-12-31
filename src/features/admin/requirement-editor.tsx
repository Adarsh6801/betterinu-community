"use client";

import { useState } from "react";
import { ActionForm } from "@/components/action-form";
import type { Requirement, RequirementType } from "@/lib/types";
import { saveRequirement } from "./actions";

type Draft = { key: string; kind: "choice" | "text" | "rating"; prompt: string; options: string[]; correct_index?: number };

const info = {
  quiz: { title: "Short quiz", hint: "People must reach the pass mark. Correct answers are never shown to them." },
  task: { title: "Hands-on task", hint: "People submit a link or file, and an admin approves it." },
  feedback: { title: "Feedback", hint: "People must answer every question." },
};

type Props = { sessionId: string; type: RequirementType; saved?: Requirement; answers: Record<string, number>; locked: boolean };

export function RequirementEditor({ sessionId, type, saved, answers, locked }: Props) {
  const [enabled, setEnabled] = useState(Boolean(saved));
  const [questions, setQuestions] = useState<Draft[]>(() => [...(saved?.questions ?? [])].sort((a, b) => a.position - b.position)
    .map((q) => ({ key: q.id, kind: q.kind, prompt: q.prompt, options: q.options, correct_index: answers[q.id] })));
  const change = (key: string, update: Partial<Draft>) => setQuestions((all) => all.map((q) => (q.key === key ? { ...q, ...update } : q)));
  const add = (kind: Draft["kind"]) => setQuestions((all) => [...all,
    { key: crypto.randomUUID(), kind, prompt: "", options: kind === "choice" ? ["", ""] : [], correct_index: kind === "choice" ? 0 : undefined }]);
  const { title, hint } = info[type];

  return (
    <ActionForm action={saveRequirement} submit={`Save ${title.toLowerCase()}`} className="grid gap-4 border-t border-line pt-5" disabled={locked}>
      <input type="hidden" name="session_id" value={sessionId} />
      <input type="hidden" name="type" value={type} />
      <input type="hidden" name="questions" value={JSON.stringify(questions.map(({ key: _, ...question }) => question))} />
      <label className="flex items-start gap-3">
        <input type="checkbox" name="enabled" checked={enabled} disabled={locked} onChange={(e) => setEnabled(e.target.checked)} className="mt-1 size-4 accent-brand" />
        <span><strong>{title}</strong><span className="hint block">{hint}</span></span>
      </label>
      {locked && <p className="notice notice-warn">Someone has already submitted this, so it is locked to keep things fair.</p>}
      {enabled && (
        <fieldset disabled={locked} className="grid gap-4">
          <label className="field">{type === "task" ? "What should people do?" : "Instructions (optional)"}
            <textarea className="input" name="instructions" rows={3} defaultValue={saved?.instructions} required={type === "task"} maxLength={5000} /></label>
          <div className="flex flex-wrap gap-4">
            {type === "quiz" && (
              <>
                <label className="field w-32">Pass mark (%)<input className="input" type="number" name="pass_mark" min={1} max={100} defaultValue={saved?.pass_mark ?? 60} required /></label>
                <label className="field w-32">Attempts<input className="input" type="number" name="max_attempts" min={1} max={20} defaultValue={saved?.max_attempts ?? 3} required /></label>
              </>
            )}
            <label className="field">Days to complete (optional)<input className="input" type="number" name="deadline_days" min={1} max={365} defaultValue={saved?.deadline_days ?? ""} /></label>
          </div>
          {type !== "task" && questions.map((question, index) => (
            <div key={question.key} className="grid gap-3 rounded-lg bg-canvas p-4">
              <label className="field">Question {index + 1}{question.kind === "rating" && " (rating from 1 to 5)"}
                <input className="input" value={question.prompt} onChange={(e) => change(question.key, { prompt: e.target.value })} required maxLength={1000} /></label>
              {question.kind === "choice" && question.options.map((option, position) => (
                <div key={position} className="flex items-center gap-2">
                  <input type="radio" name={`correct-${question.key}`} checked={question.correct_index === position} aria-label={`Option ${position + 1} is correct`}
                    onChange={() => change(question.key, { correct_index: position })} className="size-4 shrink-0 accent-brand" />
                  <input className="input" value={option} aria-label={`Option ${position + 1}`} placeholder={`Option ${position + 1}`} required maxLength={500}
                    onChange={(e) => change(question.key, { options: question.options.map((o, i) => (i === position ? e.target.value : o)) })} />
                  {question.options.length > 2 && (
                    <button type="button" className="btn btn-quiet btn-small" onClick={() => change(question.key, {
                      options: question.options.filter((_, i) => i !== position),
                      correct_index: question.correct_index === position ? 0 : question.correct_index! - (question.correct_index! > position ? 1 : 0),
                    })}>Remove</button>
                  )}
                </div>
              ))}
              {question.kind === "choice" && <p className="hint">Select the circle beside the correct answer.</p>}
              <div className="flex gap-2">
                {question.kind === "choice" && question.options.length < 10 && (
                  <button type="button" className="btn btn-quiet btn-small" onClick={() => change(question.key, { options: [...question.options, ""] })}>Add option</button>
                )}
                <button type="button" className="btn btn-danger btn-small" onClick={() => setQuestions((all) => all.filter((q) => q.key !== question.key))}>Delete question</button>
              </div>
            </div>
          ))}
          {type === "quiz" && <div><button type="button" className="btn btn-quiet" onClick={() => add("choice")}>Add question</button></div>}
          {type === "feedback" && (
            <div className="flex flex-wrap gap-2">
              <button type="button" className="btn btn-quiet" onClick={() => add("rating")}>Add rating question</button>
              <button type="button" className="btn btn-quiet" onClick={() => add("text")}>Add written question</button>
            </div>
          )}
        </fieldset>
      )}
    </ActionForm>
  );
}
