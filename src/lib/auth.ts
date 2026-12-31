import "server-only";
import { cache } from "react";
import { notFound, redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import type { Profile } from "@/lib/types";

export type Viewer = { id: string; profile: Profile; isAdmin: boolean };

export const getViewer = cache(async (): Promise<Viewer | null> => {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const id = data?.claims.sub;
  if (!id) return null;
  const [profile, role] = await Promise.all([
    supabase.from("profiles").select("*").eq("id", id).maybeSingle(),
    supabase.from("user_roles").select("role").eq("user_id", id).maybeSingle(),
  ]);
  // The account was deleted but the browser still holds its cookie.
  if (!profile.data) return null;
  return { id, profile: profile.data as Profile, isAdmin: role.data?.role === "admin" };
});

export async function requireUser(returnTo: string) {
  return (await getViewer()) ?? redirect(`/sign-in?next=${encodeURIComponent(returnTo)}`);
}

export async function requireAdmin() {
  const viewer = (await getViewer()) ?? redirect("/admin/login");
  if (!viewer.isAdmin) notFound();
  return viewer;
}

export const isProfileComplete = (profile: Profile) => Boolean(profile.full_name.trim() && profile.audience && profile.phone);

/** Only allows returning to a page on this site. */
export function safePath(value: unknown, fallback = "/discussions") {
  if (typeof value !== "string" || !/^\/(?![/\\])/.test(value) || /[\u0000-\u001f\\]/.test(value)) return fallback;
  return value;
}
