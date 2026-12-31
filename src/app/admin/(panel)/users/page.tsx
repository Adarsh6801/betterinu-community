import type { Metadata } from "next";
import Link from "next/link";
import { LocalTime } from "@/components/local-time";
import { PersonTags } from "@/components/person-tags";
import { Empty, PageHeader } from "@/components/ui";
import { BulkUsers } from "@/features/admin/bulk-users";
import { containsFilter, Filters, FilterSelect, pageNumber, pageRange, Pager, TableCard, type Query } from "@/features/admin/ui";
import { requireAdmin } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import type { Profile } from "@/lib/types";

export const metadata: Metadata = { title: "Users" };

export default async function Users({ searchParams }: { searchParams: Promise<Query> }) {
  await requireAdmin();
  const query = await searchParams;
  const page = pageNumber(query.page);
  const supabase = await createClient();
  const [roles, batches] = await Promise.all([supabase.from("user_roles").select("user_id"), supabase.from("batches").select("id, name").order("name")]);
  if (roles.error) throw new Error(roles.error.message);
  const admins = new Set(roles.data.map((role) => role.user_id));
  let list = supabase.from("profiles").select(query.batch ? "*, batch_members!inner(batch_id, batches(name))" : "*, batch_members(batch_id, batches(name))", { count: "exact" }).order("created_at", { ascending: false }).range(...pageRange(page));
  if (query.audience === "fresher" || query.audience === "professional") list = list.eq("audience", query.audience);
  if (query.audience === "student") list = list.eq("is_student", true);
  if (/^[0-9a-f-]{36}$/.test(query.batch ?? "")) list = list.eq("batch_members.batch_id", query.batch!);
  if (query.audience === "admin") list = list.in("id", [...admins]);
  const search = containsFilter(query.q, ["full_name", "email", "phone"]);
  if (search) list = list.or(search);
  const { data, error, count } = await list;
  if (error) throw new Error(error.message);
  const users = data as unknown as (Profile & { batch_members: { batches: { name: string } }[] })[];
  const key = (user: Profile) => user.full_name.trim().toLowerCase();
  const names = new Map<string, number>();
  for (const user of users) if (key(user)) names.set(key(user), (names.get(key(user)) ?? 0) + 1);
  return (
    <>
      <PageHeader title="Users">Open a person to see their history or change their access. Tick several people to mark them as Betterinu students or put them in a batch.</PageHeader>
      <Filters placeholder="Search name, email or phone" query={query}>
        <FilterSelect name="audience" label="Everyone" value={query.audience} options={[["fresher", "Freshers"], ["professional", "Professionals"], ["student", "Betterinu students"], ["admin", "Admins"]]} />
        <FilterSelect name="batch" label="All batches" value={query.batch} options={(batches.data ?? []).map((b) => [b.id, b.name])} />
      </Filters>
      <BulkUsers batches={batches.data ?? []} />
      {users.length ? (
        <TableCard>
          <thead><tr><th><span className="sr-only">Tick</span></th><th>Name</th><th>Email and phone</th><th>Audience</th><th>Batch</th><th>Joined</th></tr></thead>
          <tbody>
            {users.map((user) => (
              <tr key={user.id}>
                <td><input type="checkbox" form="bulk" name="users" value={user.id} aria-label={`Tick ${user.full_name || user.email}`} className="size-4 accent-brand" /></td>
                <td><Link href={`/admin/users/${user.id}`} className="font-semibold text-brand hover:underline">{user.full_name || "Not given"}</Link>
                  {(admins.has(user.id) || user.is_student) && <span className="mt-1 flex flex-wrap gap-1"><PersonTags admin={admins.has(user.id)} student={user.is_student} /></span>}
                  {(names.get(key(user)) ?? 0) > 1 && <span className="block text-xs text-[#5c4a00]">Same name as another account</span>}</td>
                <td>{user.email}<span className="block text-xs text-muted">{user.phone ?? "No phone number"}</span></td><td className="capitalize">{user.audience ?? <span className="normal-case text-muted">Not given</span>}</td>
                <td>{user.batch_members.map((m) => m.batches.name).join(", ") || <span className="text-muted">None</span>}</td>
                <td className="whitespace-nowrap text-muted"><LocalTime iso={user.created_at} /></td>
              </tr>
            ))}
          </tbody>
        </TableCard>
      ) : <Empty>No users match.</Empty>}
      <Pager page={page} total={count ?? 0} query={query} />
    </>
  );
}
