import type { Metadata } from "next";
import Link from "next/link";
import { Empty, PageHeader } from "@/components/ui";
import { certificateImages } from "@/features/certificates/images";
import { layoutSchema } from "@/features/certificates/layout";
import { CertificatePreview } from "@/features/certificates/template-editor";
import { createTemplate } from "@/features/admin/actions";
import { requireAdmin } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Certificate designs" };

export default async function Templates() {
  await requireAdmin();
  const supabase = await createClient();
  const { data, error } = await supabase.from("certificate_templates").select("id, name, layout, sessions(count)").order("name");
  if (error) throw new Error(error.message);
  const designs = await Promise.all(data.map(async (row) => {
    const layout = layoutSchema.parse(row.layout);
    return { ...row, layout, used: (row.sessions as unknown as { count: number }[])[0]?.count ?? 0, images: await certificateImages(layout) };
  }));
  return (
    <>
      <PageHeader title="Certificate designs" actions={<form action={createTemplate}><button className="btn">New design</button></form>}>
        Make a design here, then choose it on a session.
      </PageHeader>
      {data.length ? (
        <ul className="grid gap-6 sm:grid-cols-2 xl:grid-cols-3">
          {designs.map((design) => (
            <li key={design.id}>
              <Link href={`/admin/templates/${design.id}`} className="group block">
                <CertificatePreview layout={design.layout} images={design.images} />
                <h3 className="mt-3 group-hover:text-brand">{design.name}</h3>
                <p className="text-sm text-muted">{design.used ? `Used by ${design.used} session${design.used === 1 ? "" : "s"}` : "Not used yet"}</p>
              </Link>
            </li>
          ))}
        </ul>
      ) : <Empty>Create your first design to start issuing certificates.</Empty>}
    </>
  );
}
