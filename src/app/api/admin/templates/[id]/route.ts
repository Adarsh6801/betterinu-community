import { layoutSchema, sampleValues } from "@/features/certificates/layout";
import { certificatePdf } from "@/features/certificates/pdf";
import { getViewer } from "@/lib/auth";
import { siteUrl } from "@/lib/env";
import { createClient } from "@/lib/supabase/server";

/** A sample PDF of a saved design. */
export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!(await getViewer())?.isAdmin) return new Response("Not found", { status: 404 });
  const { id } = await params;
  const supabase = await createClient();
  const { data } = await supabase.from("certificate_templates").select("layout").eq("id", id).maybeSingle();
  if (!data) return new Response("Not found", { status: 404 });
  const pdf = await certificatePdf(layoutSchema.parse(data.layout), sampleValues, `${siteUrl}/verify/${sampleValues.certificate_id}`, async (path) => {
    const file = await supabase.storage.from("certificate-assets").download(path);
    if (file.error) throw file.error;
    return new Uint8Array(await file.data.arrayBuffer());
  });
  return new Response(Buffer.from(pdf), { headers: { "Content-Type": "application/pdf", "Cache-Control": "no-store" } });
}
