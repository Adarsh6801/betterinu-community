"use client";

import { useState } from "react";
import { ActionForm } from "@/components/action-form";
import { LocalTime } from "@/components/local-time";
import { finishAttendance } from "./actions";

export type Attendee = { id: string; name: string; email: string; joinClickedAt: string | null };

export function AttendanceList({ scheduleId, people, started }: { scheduleId: string; people: Attendee[]; started: boolean }) {
  const [ticked, setTicked] = useState<Set<string>>(new Set());
  const [search, setSearch] = useState("");
  const term = search.trim().toLowerCase();
  const shown = people.filter((p) => !term || `${p.name} ${p.email}`.toLowerCase().includes(term));
  const toggle = (id: string) => setTicked((old) => {
    const next = new Set(old);
    if (!next.delete(id)) next.add(id);
    return next;
  });
  return (
    <ActionForm action={finishAttendance} submit="Finish attendance" disabled={!started}
      confirm={`${ticked.size} will be marked attended and ${people.length - ticked.size} missed. Certificates and emails go out now. Continue?`}>
      <input type="hidden" name="id" value={scheduleId} />
      {/* Kept outside the table so people hidden by a search are still included. */}
      {[...ticked].map((id) => <input key={id} type="hidden" name="attended" value={id} />)}
      <div className="flex flex-wrap items-center gap-3">
        <input className="input max-w-xs" type="search" aria-label="Search people" placeholder="Search name or email" value={search} onChange={(e) => setSearch(e.target.value)} />
        <button type="button" className="btn btn-quiet" onClick={() => setTicked(new Set(people.filter((p) => p.joinClickedAt).map((p) => p.id)))}>Select all who clicked Join</button>
        <button type="button" className="btn btn-quiet" onClick={() => setTicked(new Set())}>Clear</button>
        <span className="text-sm font-semibold" aria-live="polite">{ticked.size} of {people.length} ticked</span>
      </div>
      <div className="overflow-x-auto">
        <table className="table">
          <thead><tr><th>Attended</th><th>Name</th><th>Email</th><th>Clicked Join</th></tr></thead>
          <tbody>
            {shown.map((person) => (
              <tr key={person.id} className={person.joinClickedAt ? "bg-brand-soft/50" : ""}>
                <td><input type="checkbox" className="size-5 accent-brand" aria-label={`${person.name} attended`} checked={ticked.has(person.id)} onChange={() => toggle(person.id)} /></td>
                <td className="font-medium">{person.name}</td><td>{person.email}</td>
                <td>{person.joinClickedAt ? <LocalTime iso={person.joinClickedAt} /> : <span className="text-muted">No</span>}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="hint">{started ? "Clicking Join does not prove someone entered Zoom. Compare with the Zoom participant list before you finish." : "You can finish attendance once the session has started."}</p>
    </ActionForm>
  );
}
