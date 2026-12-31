"use client";

import { useState } from "react";
import { ActionForm } from "@/components/action-form";
import { changeUsers } from "./actions";

/** Applies one change to everyone ticked in the table below. The ticks belong to this form through its id. */
export function BulkUsers({ batches }: { batches: { id: string; name: string }[] }) {
  const [change, setChange] = useState("");
  const tickAll = (checked: boolean) => document.querySelectorAll<HTMLInputElement>('input[form="bulk"][name="users"]').forEach((box) => { box.checked = checked; });
  return (
    <ActionForm id="bulk" action={changeUsers} submit="Apply to ticked" buttonClass="btn btn-quiet" className="mb-4 flex flex-wrap items-center gap-2 rounded-xl border border-line bg-white p-3">
      <label className="flex items-center gap-2 px-1 text-sm font-semibold"><input type="checkbox" className="size-4 accent-brand" onChange={(e) => tickAll(e.target.checked)} />Tick all on this page</label>
      <select className="input w-auto" name="change" aria-label="What to change" value={change} onChange={(e) => setChange(e.target.value)} required>
        <option value="">Choose a change</option>
        <option value="student">Mark as Betterinu student</option>
        <option value="not_student">Remove Betterinu student</option>
        <option value="add">Add to batch</option>
        <option value="remove">Remove from batch</option>
      </select>
      {(change === "add" || change === "remove") && (
        <select className="input w-auto" name="batch_id" aria-label="Batch" required defaultValue="">
          <option value="">Choose a batch</option>
          {batches.map((batch) => <option key={batch.id} value={batch.id}>{batch.name}</option>)}
        </select>
      )}
    </ActionForm>
  );
}
