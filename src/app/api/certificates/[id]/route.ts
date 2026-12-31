import { certificateValues, verifyUrl } from "@/features/certificates/issued";
import { layoutSchema } from "@/features/certificates/layout";
import { certificatePdf } from "@/features/certificates/pdf";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  // Read as the visitor, so only the owner or an admin finds it.
  const supabase = await createClient();
  const { data } = await supabase.from("certificates").select("*").eq("id", id).is("revoked_at", null).maybeSingle();
  if (!data) return new Response("Not found", { status: 404 });
  const pdf = await certificatePdf(
    layoutSchema.parse(data.layout),
    certificateValues(data),
    verifyUrl(data),
    async (path) => {
      const file = await createAdminClient().storage.from("certificate-assets").download(path);
      if (file.error) throw file.error;
      return new Uint8Array(await file.data.arrayBuffer());
    },
  );
  return new Response(Buffer.from(pdf), {
    headers: {
      "Content-Type": "application/pdf", "Cache-Control": "private, no-store",
      "Content-Disposition": `attachment; filename="certificate-${data.public_id}.pdf"`,
    },
  });
}
