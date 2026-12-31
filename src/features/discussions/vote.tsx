"use client";

import { useState, useTransition } from "react";
import { castVote } from "./actions";
import { DownIcon, UpIcon } from "./icons";
import type { Vote } from "./queries";

export function VoteButtons({ target, score, myVote }: { target: { discussion?: string; reply?: string }; score: number; myVote: Vote }) {
  const [state, setState] = useState({ vote: myVote, score });
  const [pending, start] = useTransition();
  const click = (value: 1 | -1) => {
    const before = state;
    const vote: Vote = before.vote === value ? 0 : value;
    // Shown at once, and put back if it could not be saved.
    setState({ vote, score: before.score + vote - before.vote });
    start(async () => { if ((await castVote(target, vote).catch(() => ({ error: "failed" }))).error) setState(before); });
  };
  const style = (on: boolean) => `grid size-9 place-items-center rounded-full hover:bg-white ${on ? "text-brand" : "text-muted"}`;
  return (
    <span role="group" aria-label="Votes" className="inline-flex items-center rounded-full bg-brand-soft/70 text-sm font-semibold">
      <button type="button" aria-label="Vote up" aria-pressed={state.vote === 1} disabled={pending} className={style(state.vote === 1)} onClick={() => click(1)}><UpIcon on={state.vote === 1} /></button>
      <span data-score className="min-w-5 text-center tabular-nums">{state.score}</span>
      <button type="button" aria-label="Vote down" aria-pressed={state.vote === -1} disabled={pending} className={style(state.vote === -1)} onClick={() => click(-1)}><DownIcon on={state.vote === -1} /></button>
    </span>
  );
}
