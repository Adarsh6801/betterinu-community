import "server-only";
import { createClient } from "@supabase/supabase-js";
import { supabaseSecretKey, supabaseUrl } from "@/lib/env";

/** Bypasses all access rules. Use only after checking who is asking. */
export const createAdminClient = () =>
  createClient(supabaseUrl(), supabaseSecretKey(), { auth: { persistSession: false, autoRefreshToken: false } });
