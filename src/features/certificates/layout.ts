import { z } from "zod";

export const PAGE = { width: 842, height: 595 };

const color = z.string().regex(/^#[0-9a-f]{6}$/i);
const asset = z.string().regex(/^[\w-]+\.(png|jpg|jpeg)$/i).nullable();

export const layoutSchema = z.object({
  design: z.enum(["classic", "band", "plain"]),
  accent: color,
  logoPath: asset,
  backgroundPath: asset,
  signaturePath: asset,
  texts: z.array(z.object({
    text: z.string().max(200),
    y: z.number().min(0).max(PAGE.height),
    size: z.number().min(6).max(80),
    color,
    bold: z.boolean(),
  })).min(1).max(12),
  signatoryName: z.string().max(80),
  signatoryTitle: z.string().max(80),
});
export type Layout = z.infer<typeof layoutSchema>;

export const defaultLayout: Layout = {
  design: "classic", accent: "#186332", logoPath: null, backgroundPath: null, signaturePath: null,
  texts: [
    { text: "Certificate of Participation", y: 130, size: 34, color: "#101613", bold: true },
    { text: "This certificate is presented to", y: 190, size: 14, color: "#56635b", bold: false },
    { text: "{{name}}", y: 245, size: 38, color: "#186332", bold: true },
    { text: "for attending the {{session_type}}", y: 295, size: 14, color: "#56635b", bold: false },
    { text: "{{session_title}}", y: 332, size: 22, color: "#101613", bold: true },
    { text: "held on {{date}}", y: 364, size: 14, color: "#56635b", bold: false },
  ],
  signatoryName: "",
  signatoryTitle: "Betterinu",
};

export type Values = { name: string; session_title: string; session_type: string; date: string; certificate_id: string };
export const fields = ["name", "session_title", "session_type", "date", "certificate_id"] as const;

export const sampleValues: Values = {
  name: "Alexandria Catherine Montgomery-Fernandez",
  session_title: "Building Your First AI Agent",
  session_type: "workshop",
  date: "29 December 2026",
  certificate_id: "SAMPLE0000000000",
};

export type Shape =
  | { kind: "rect"; x: number; y: number; w: number; h: number; fill?: string; stroke?: string; strokeWidth?: number }
  | { kind: "text"; x: number; y: number; size: number; color: string; bold: boolean; text: string }
  | { kind: "image"; asset: "background" | "logo" | "signature" | "qr"; x: number; y: number; w: number; h: number };

type Measure = (text: string, size: number, bold: boolean) => number;

/**
 * Describes the certificate as simple shapes, with y measured from the top.
 * The on-screen preview and the PDF both draw this, so they always match.
 */
export function certificateShapes(layout: Layout, values: Values, measure: Measure): Shape[] {
  const { width, height } = PAGE;
  const shapes: Shape[] = [{ kind: "rect", x: 0, y: 0, w: width, h: height, fill: "#ffffff" }];
  const left = layout.design === "band" ? 64 : 0;
  const center = left + (width - left) / 2;
  const maxWidth = width - left - 130;

  if (layout.backgroundPath) shapes.push({ kind: "image", asset: "background", x: 0, y: 0, w: width, h: height });
  if (layout.design === "classic") {
    shapes.push({ kind: "rect", x: 22, y: 22, w: width - 44, h: height - 44, stroke: layout.accent, strokeWidth: 3 });
    shapes.push({ kind: "rect", x: 30, y: 30, w: width - 60, h: height - 60, stroke: layout.accent, strokeWidth: 0.75 });
  }
  if (layout.design === "band") shapes.push({ kind: "rect", x: 0, y: 0, w: left, h: height, fill: layout.accent });
  if (layout.logoPath) shapes.push({ kind: "image", asset: "logo", x: center - 70, y: 42, w: 140, h: 46 });

  const text = (raw: string, x: number, y: number, size: number, color: string, bold: boolean, room: number) => {
    const content = raw.replace(/\{\{\s*(\w+)\s*\}\}/g, (all, key) => values[key as keyof Values] ?? all);
    if (!content.trim()) return;
    const actual = measure(content, size, bold);
    shapes.push({ kind: "text", x, y, size: actual > room ? (size * room) / actual : size, color, bold, text: content });
  };
  for (const line of layout.texts) text(line.text, center, line.y, line.size, line.color, line.bold, maxWidth);

  const signX = left + 190;
  if (layout.signaturePath) shapes.push({ kind: "image", asset: "signature", x: signX - 70, y: 412, w: 140, h: 48 });
  if (layout.signatoryName.trim() || layout.signatoryTitle.trim()) {
    shapes.push({ kind: "rect", x: signX - 85, y: 466, w: 170, h: 0.75, fill: "#8a949e" });
  }
  text(layout.signatoryName, signX, 484, 12, "#101613", true, 200);
  text(layout.signatoryTitle, signX, 500, 10, "#56635b", false, 200);

  shapes.push({ kind: "image", asset: "qr", x: width - 170, y: 412, w: 72, h: 72 });
  text("Certificate {{certificate_id}}", width - 134, 500, 9, "#56635b", false, 190);
  return shapes;
}

/** Sizes an image to fit its box without stretching it. */
export function fitImage(box: { x: number; y: number; w: number; h: number }, image: { width: number; height: number }) {
  const scale = Math.min(box.w / image.width, box.h / image.height);
  const w = image.width * scale;
  const h = image.height * scale;
  return { x: box.x + (box.w - w) / 2, y: box.y + (box.h - h) / 2, w, h };
}
