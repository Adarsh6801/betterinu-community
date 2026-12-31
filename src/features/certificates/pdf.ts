import { readFile } from "node:fs/promises";
import path from "node:path";
import fontkit from "@pdf-lib/fontkit";
import { PDFDocument, rgb } from "pdf-lib";
import QRCode from "qrcode";
import { certificateShapes, fitImage, PAGE, type Layout, type Values } from "./layout";

const hex = (value: string) =>
  rgb(...([1, 3, 5].map((i) => parseInt(value.slice(i, i + 2), 16) / 255) as [number, number, number]));

const font = (name: string) => readFile(path.join(process.cwd(), "public", "fonts", name));

export type LoadAsset = (assetPath: string) => Promise<Uint8Array>;

export async function certificatePdf(layout: Layout, values: Values, verifyUrl: string, loadAsset: LoadAsset) {
  const pdf = await PDFDocument.create();
  pdf.registerFontkit(fontkit);
  pdf.setTitle(`Certificate - ${values.session_title}`);
  const [regular, bold] = await Promise.all(
    ["NotoSans-Regular.ttf", "NotoSans-Bold.ttf"].map(async (name) => pdf.embedFont(await font(name), { subset: true })),
  );
  const page = pdf.addPage([PAGE.width, PAGE.height]);
  const paths = { background: layout.backgroundPath, logo: layout.logoPath, signature: layout.signaturePath };

  const embed = async (bytes: Uint8Array) =>
    bytes[0] === 0x89 ? pdf.embedPng(bytes) : pdf.embedJpg(bytes);

  for (const shape of certificateShapes(layout, values, (text, size, isBold) =>
    (isBold ? bold : regular).widthOfTextAtSize(text, size))) {
    if (shape.kind === "rect") {
      page.drawRectangle({
        x: shape.x, y: PAGE.height - shape.y - shape.h, width: shape.w, height: shape.h,
        color: shape.fill ? hex(shape.fill) : undefined,
        borderColor: shape.stroke ? hex(shape.stroke) : undefined,
        borderWidth: shape.stroke ? shape.strokeWidth : undefined,
      });
    } else if (shape.kind === "text") {
      const face = shape.bold ? bold : regular;
      page.drawText(shape.text, {
        x: shape.x - face.widthOfTextAtSize(shape.text, shape.size) / 2,
        y: PAGE.height - shape.y, size: shape.size, font: face, color: hex(shape.color),
      });
    } else {
      const bytes = shape.asset === "qr"
        ? await QRCode.toBuffer(verifyUrl, { margin: 0, width: 288 })
        : await loadAsset(paths[shape.asset]!);
      const image = await embed(bytes);
      const box = shape.asset === "background" ? shape : fitImage(shape, image);
      page.drawImage(image, { x: box.x, y: PAGE.height - box.y - box.h, width: box.w, height: box.h });
    }
  }
  return pdf.save();
}
