import "server-only";
import { readFile } from "node:fs/promises";
import path from "node:path";
import fontkit from "@pdf-lib/fontkit";
import QRCode from "qrcode";
import { siteTimeZone, siteUrl } from "@/lib/env";
import { createAdminClient } from "@/lib/supabase/admin";
import { formatDate } from "@/lib/time";
import { CertificateSvg } from "./certificate-svg";
import { certificateImages } from "./images";
import { certificateShapes, layoutSchema, type Values } from "./layout";

export type IssuedCertificate = {
  id: string; public_id: string; recipient_name: string; session_title: string; session_type: string; event_date: string; issued_at: string; layout: unknown;
};

export const certificateValues = (row: IssuedCertificate): Values => ({
  name: row.recipient_name, session_title: row.session_title, session_type: row.session_type,
  date: formatDate(row.event_date, siteTimeZone), certificate_id: row.public_id,
});
export const verifyUrl = (row: IssuedCertificate) => `${siteUrl}/verify/${row.public_id}`;

let fonts: Promise<ReturnType<typeof fontkit.create>[]> | undefined;
const loadFonts = () => (fonts ??= Promise.all(["NotoSans-Regular.ttf", "NotoSans-Bold.ttf"]
  .map(async (name) => fontkit.create(await readFile(path.join(process.cwd(), "public", "fonts", name))))));

/**
 * An issued certificate as it looks in the PDF. Only pass a row the visitor was allowed to read:
 * its private images are opened with full access.
 */
export async function CertificateImage({ row, className }: { row: IssuedCertificate; className?: string }) {
  const layout = layoutSchema.parse(row.layout);
  const [[regular, bold], images, qr] = await Promise.all([
    loadFonts(), certificateImages(layout, createAdminClient()), QRCode.toDataURL(verifyUrl(row), { margin: 0, width: 288 }),
  ]);
  const shapes = certificateShapes(layout, certificateValues(row), (text, size, isBold) => {
    const font = isBold ? bold : regular;
    return (font.layout(text).advanceWidth * size) / font.unitsPerEm;
  });
  return <CertificateSvg shapes={shapes} images={{ ...images, qr }} label={`Certificate for ${row.recipient_name}, ${row.session_title}`} className={className} />;
}
