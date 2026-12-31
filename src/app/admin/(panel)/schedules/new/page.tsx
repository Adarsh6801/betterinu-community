import type { Metadata } from "next";
import Link from "next/link";
import { Empty, PageHeader } from "@/components/ui";
import { NewScheduleForm } from "@/features/admin/schedule-form";
import { Back, type Query } from "@/features/admin/ui";
import { requireAdmin } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Schedule a session" };

export default async function NewSchedule({ searchParams }: { searchParams: Promise<Query> }) {
  await requireAdmin();
  const { session } = await searchParams;
  const supabase = await createClient();
  const { data, error } = await supabase.from("sessions").select("id, title, status").neq("status", "archived").order("title");
  if (error) throw new Error(error.message);
  return (
    <div className="max-w-3xl">
      <Back href="/admin/schedules">Schedule</Back>
      <PageHeader title="Schedule a session">Choose a session you have already created and add every date you will run it. People register for one of the dates.</PageHeader>
      {data.length ? <section className="panel"><NewScheduleForm sessions={data} selected={data.some((s) => s.id === session) ? session : undefined} /></section>
        : <Empty>Create a session first. <Link className="link" href="/admin/sessions/new">Add session</Link></Empty>}
    </div>
  );
}
