"use client";

import { useState } from "react";
import { ActionForm } from "@/components/action-form";
import { siteTimeZone } from "@/lib/env";
import { toLocalInput } from "@/lib/time";
import type { Schedule } from "@/lib/types";
import { saveSchedule, scheduleSession } from "./actions";

const zone = siteTimeZone.replace(/_/g, " ");
const zoomHint = "Create a new Zoom meeting for each date, with a passcode and the waiting room on. Users see the link only when they join. Free Zoom allows 40 minutes and 100 people, including you.";

/** Changes one scheduled date. */
export function ScheduleForm({ schedule, joinUrl }: { schedule: Schedule; joinUrl?: string }) {
  return (
    <ActionForm action={saveSchedule} submit="Save changes">
      <input type="hidden" name="session_id" value={schedule.session_id} />
      <input type="hidden" name="id" value={schedule.id} />
      <div className="grid grid-cols-2 gap-4 *:first:col-span-2">
        <label className="field">Date and time ({zone})
          <input className="input" type="datetime-local" name="starts_at" defaultValue={toLocalInput(schedule.starts_at, siteTimeZone)} required /></label>
        <label className="field">Minutes<input className="input" type="number" name="minutes" min={5} max={720} defaultValue={(Date.parse(schedule.ends_at) - Date.parse(schedule.starts_at)) / 60_000} required /></label>
        <label className="field">Seats<input className="input" type="number" name="seats" min={1} max={1000} defaultValue={schedule.seat_limit} required /></label>
      </div>
      <label className="field">Zoom link<input className="input" type="url" name="join_url" defaultValue={joinUrl} placeholder="https://us05web.zoom.us/j/..." />
        <span className="hint">{zoomHint}</span></label>
    </ActionForm>
  );
}

/** The same clock time one day later. */
const nextDay = (value: string) => {
  const date = new Date(`${value}:00Z`);
  return Number.isNaN(date.getTime()) ? "" : new Date(date.getTime() + 86_400_000).toISOString().slice(0, 16);
};

type Row = { key: number; starts: string; url: string };

/** Puts one session on as many dates as needed. */
export function NewScheduleForm({ sessions, selected }: { sessions: { id: string; title: string; status: string }[]; selected?: string }) {
  const [rows, setRows] = useState<Row[]>([{ key: 0, starts: "", url: "" }]);
  const change = (key: number, part: Partial<Row>) => setRows(rows.map((row) => (row.key === key ? { ...row, ...part } : row)));
  const last = rows.at(-1)!;
  return (
    <ActionForm action={scheduleSession} submit={rows.length === 1 ? "Schedule 1 date" : `Schedule ${rows.length} dates`} className="grid gap-6">
      <label className="field">Session
        <select className="input" name="session_id" defaultValue={selected ?? ""} required>
          <option value="">Choose a session</option>
          {sessions.map((session) => <option key={session.id} value={session.id}>{session.title}{session.status === "draft" ? " (draft)" : ""}</option>)}
        </select></label>
      <div className="grid grid-cols-2 gap-4">
        <label className="field">Minutes<input className="input" type="number" name="minutes" min={5} max={720} defaultValue={35} required /></label>
        <label className="field">Seats on each date<input className="input" type="number" name="seats" min={1} max={1000} defaultValue={95} required /></label>
      </div>
      <fieldset>
        <legend className="mb-1 font-semibold">Dates</legend>
        <p className="hint mb-3">Times are in {zone}. {zoomHint}</p>
        <ol className="grid gap-3">
          {rows.map((row, index) => (
            <li key={row.key} className="grid gap-3 rounded-lg bg-canvas p-4 sm:grid-cols-[14rem_1fr_auto] sm:items-end">
              <label className="field">Date and time {index + 1}
                <input className="input" type="datetime-local" name="starts_at" value={row.starts} onChange={(e) => change(row.key, { starts: e.target.value })} required /></label>
              <label className="field">Zoom link {index + 1} (can be added later)
                <input className="input" type="url" name="join_url" value={row.url} onChange={(e) => change(row.key, { url: e.target.value })} placeholder="https://us05web.zoom.us/j/..." /></label>
              {rows.length > 1 && <button type="button" className="btn btn-danger" aria-label={`Remove date ${index + 1}`} onClick={() => setRows(rows.filter((r) => r.key !== row.key))}>Remove</button>}
            </li>
          ))}
        </ol>
        <button type="button" className="btn btn-quiet mt-3" disabled={rows.length >= 30}
          onClick={() => setRows([...rows, { key: last.key + 1, starts: nextDay(last.starts), url: "" }])}>Add another date</button>
      </fieldset>
    </ActionForm>
  );
}
