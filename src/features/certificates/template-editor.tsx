"use client";

import { useState } from "react";
import { ActionForm } from "@/components/action-form";
import { FileUpload } from "@/components/file-upload";
import { saveTemplate } from "@/features/admin/actions";
import { CertificateSvg, type CertificateImages } from "./certificate-svg";
import { certificateShapes, fields, sampleValues, type Layout } from "./layout";

let canvas: CanvasRenderingContext2D | null = null;
function measure(text: string, size: number, bold: boolean) {
  if (typeof document === "undefined") return text.length * size * 0.55;
  canvas ??= document.createElement("canvas").getContext("2d");
  canvas!.font = `${bold ? 700 : 400} ${size}px CertificateSans, sans-serif`;
  return canvas!.measureText(text).width;
}

type Images = CertificateImages;

export function CertificatePreview({ layout, images }: { layout: Layout; images: Images }) {
  return <CertificateSvg shapes={certificateShapes(layout, sampleValues, measure)} images={images} label="Certificate preview" className="rounded-lg border border-line" />;
}

export function TemplateEditor({ id, name, initial, initialImages }: { id: string; name: string; initial: Layout; initialImages: Images }) {
  const [layout, setLayout] = useState(initial);
  const [images, setImages] = useState(initialImages);
  const set = (update: Partial<Layout>) => setLayout((old) => ({ ...old, ...update }));
  const setText = (index: number, update: Partial<Layout["texts"][number]>) =>
    set({ texts: layout.texts.map((line, i) => (i === index ? { ...line, ...update } : line)) });
  const upload = (label: string, key: "background" | "logo" | "signature", hint: string) => (
    <FileUpload name={`${key}-file`} label={label} bucket="certificate-assets" accept=".png,.jpg,.jpeg" maxMb={5} hint={hint}
      initial={layout[`${key}Path`]} onChange={(path, preview) => { set({ [`${key}Path`]: path }); setImages((old) => ({ ...old, [key]: preview })); }} />
  );
  return (
    <div className="grid items-start gap-6 lg:grid-cols-[2fr_3fr]">
      <div className="lg:sticky lg:top-4 lg:order-2">
        <CertificatePreview layout={layout} images={images} />
        <p className="hint mt-2">Shown with a long sample name. Long names shrink to fit.</p>
      </div>
      <ActionForm action={saveTemplate} submit="Save design" className="panel grid gap-5">
        <input type="hidden" name="id" value={id} />
        <input type="hidden" name="layout" value={JSON.stringify(layout)} />
        <label className="field">Name<input className="input" name="name" defaultValue={name} maxLength={100} required /></label>
        <div className="flex flex-wrap gap-4">
          <label className="field flex-1">Style
            <select className="input" value={layout.design} onChange={(e) => set({ design: e.target.value as Layout["design"] })}>
              <option value="classic">Classic border</option><option value="band">Side band</option><option value="plain">Plain</option>
            </select></label>
          <label className="field">Colour<input type="color" className="h-10 w-20 rounded-lg border border-control bg-white p-1" value={layout.accent} onChange={(e) => set({ accent: e.target.value })} /></label>
        </div>
        <fieldset className="grid gap-4">
          <legend className="mb-1 font-semibold">Text</legend>
          <p className="hint">These are filled in for each person: {fields.map((field) => `{{${field}}}`).join(" ")}</p>
          {layout.texts.map((line, index) => (
            <div key={index} className="grid gap-2 rounded-lg bg-canvas p-3">
              <input className="input" aria-label={`Line ${index + 1}`} value={line.text} maxLength={200} onChange={(e) => setText(index, { text: e.target.value })} />
              <div className="flex flex-wrap items-end gap-3 text-xs">
                <label className="grid gap-1">Down<input className="input w-20" type="number" min={0} max={595} value={line.y} onChange={(e) => setText(index, { y: e.target.valueAsNumber || 0 })} /></label>
                <label className="grid gap-1">Size<input className="input w-18" type="number" min={6} max={80} value={line.size} onChange={(e) => setText(index, { size: e.target.valueAsNumber || 0 })} /></label>
                <label className="grid gap-1">Colour<input type="color" className="h-9 w-12 rounded border border-control bg-white p-0.5" value={line.color} onChange={(e) => setText(index, { color: e.target.value })} /></label>
                <label className="flex h-9 items-center gap-1.5"><input type="checkbox" className="size-4 accent-brand" checked={line.bold} onChange={(e) => setText(index, { bold: e.target.checked })} />Bold</label>
                {layout.texts.length > 1 && <button type="button" className="btn btn-danger btn-small" onClick={() => set({ texts: layout.texts.filter((_, i) => i !== index) })}>Remove</button>}
              </div>
            </div>
          ))}
          {layout.texts.length < 12 && <div><button type="button" className="btn btn-quiet" onClick={() => set({ texts: [...layout.texts, { text: "New line", y: 390, size: 14, color: "#101613", bold: false }] })}>Add line</button></div>}
        </fieldset>
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="field">Signed by<input className="input" value={layout.signatoryName} maxLength={80} onChange={(e) => set({ signatoryName: e.target.value })} /></label>
          <label className="field">Their title<input className="input" value={layout.signatoryTitle} maxLength={80} onChange={(e) => set({ signatoryTitle: e.target.value })} /></label>
        </div>
        {upload("Logo", "logo", "PNG with a clear background works best.")}
        {upload("Signature", "signature", "PNG with a clear background works best.")}
        {upload("Background", "background", "Fills the page. Use A4 landscape, such as 1754 by 1240 pixels.")}
      </ActionForm>
    </div>
  );
}
