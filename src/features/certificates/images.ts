import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/server";
import type { Layout } from "./layout";

/** Short-lived links to a design's private images, for on-screen previews. */
export async function certificateImages(layout: Layout, client?: SupabaseClient) {
  const supabase = client ?? await createClient();
  const image = async (path: string | null) =>
    path && ((await supabase.storage.from("certificate-assets").createSignedUrl(path, 3600)).data?.signedUrl ?? null);
  const [background, logo, signature] = await Promise.all([image(layout.backgroundPath), image(layout.logoPath), image(layout.signaturePath)]);
  return { background, logo, signature };
}
