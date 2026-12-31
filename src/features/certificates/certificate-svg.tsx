import { PAGE, type Shape } from "./layout";

export type CertificateImages = { background: string | null; logo: string | null; signature: string | null; qr?: string };

/** Draws a certificate on screen from the same shapes as the PDF. */
export function CertificateSvg({ shapes, images, label, className = "" }: { shapes: Shape[]; images: CertificateImages; label: string; className?: string }) {
  return (
    <svg viewBox={`0 0 ${PAGE.width} ${PAGE.height}`} role="img" aria-label={label} className={`block w-full bg-white ${className}`}>
      <style>{`@font-face{font-family:CertificateSans;src:url(/fonts/NotoSans-Regular.ttf);font-weight:400}@font-face{font-family:CertificateSans;src:url(/fonts/NotoSans-Bold.ttf);font-weight:700}`}</style>
      {shapes.map((shape, index) => {
        if (shape.kind === "rect") return <rect key={index} x={shape.x} y={shape.y} width={shape.w} height={shape.h} fill={shape.fill ?? "none"} stroke={shape.stroke} strokeWidth={shape.strokeWidth} />;
        if (shape.kind === "text") return <text key={index} x={shape.x} y={shape.y} fontSize={shape.size} fill={shape.color} fontWeight={shape.bold ? 700 : 400} textAnchor="middle" fontFamily="CertificateSans, sans-serif">{shape.text}</text>;
        const source = images[shape.asset];
        if (source) return <image key={index} href={source} x={shape.x} y={shape.y} width={shape.w} height={shape.h} preserveAspectRatio={shape.asset === "background" ? "none" : "xMidYMid meet"} />;
        return (
          <g key={index}>
            <rect x={shape.x} y={shape.y} width={shape.w} height={shape.h} fill="#e9edec" />
            <text x={shape.x + shape.w / 2} y={shape.y + shape.h / 2 + 3} fontSize={9} textAnchor="middle" fill="#56635b">{shape.asset === "qr" ? "QR code" : shape.asset}</text>
          </g>
        );
      })}
    </svg>
  );
}
