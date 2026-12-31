import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ActionForm } from "@/components/action-form";
import { PageHeader } from "@/components/ui";
import { deleteTemplate } from "@/features/admin/actions";
import { certificateImages } from "@/features/certificates/images";
import { layoutSchema } from "@/features/certificates/layout";
import { TemplateEditor } from "@/features/certificates/template-editor";
import { Back } from "@/features/admin/ui";
import { requireAdmin } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Edit certificate" };

export default async function EditTemplate({ params }: { params: Promise<{ id: string }> }) {
  await requireAdmin();
  const { id } = await params;
  const supabase = await createClient();
  const { data } = await supabase.from("certificate_templates").select("*").eq("id", id).maybeSingle();
  if (!data) notFound();
  const layout = layoutSchema.parse(data.layout);
  return (
    <>
      <Back href="/admin/templates">Designs</Back>
      <PageHeader title="Edit certificate" actions={<a href={`/api/admin/templates/${id}`} target="_blank" rel="noreferrer" className="btn btn-quiet">Open saved design as PDF</a>} />
      <TemplateEditor id={id} name={data.name} initial={layout} initialImages={await certificateImages(layout)} />
      <div className="mt-8">
        <ActionForm action={deleteTemplate} submit="Delete design" buttonClass="btn btn-danger" confirm="Delete this design? Certificates already issued are not affected.">
          <input type="hidden" name="id" value={id} />
        </ActionForm>
      </div>
    </>
  );
}
