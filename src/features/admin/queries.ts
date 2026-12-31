import "server-only";
import { createClient } from "@/lib/supabase/server";

export type Totals = { registered: number; attended: number; missed: number; cancelled: number };
export const noTotals: Totals = { registered: 0, attended: 0, missed: 0, cancelled: 0 };

/** How many people are in each state for each date. */
export async function scheduleTotals(ids: string[]) {
  if (!ids.length) return new Map<string, Totals>();
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("admin_schedule_totals", { p_schedules: ids });
  if (error) throw new Error(error.message);
  return new Map((data as (Totals & { schedule_id: string })[]).map((row) => [row.schedule_id, row]));
}
