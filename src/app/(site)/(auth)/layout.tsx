export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="mx-auto my-4 grid max-w-4xl overflow-hidden rounded-xl border border-line bg-white md:grid-cols-[4fr_5fr]">
      <div className="hidden content-between gap-10 bg-deep p-9 text-white md:grid">
        <p className="font-display text-4xl leading-[1.15]">Learn it live at <span className="mark">Betterinu.</span></p>
        <p className="font-lead text-lg text-white/80">Webinars and workshops for freshers and professionals.</p>
      </div>
      <div className="p-6 sm:p-9">{children}</div>
    </div>
  );
}
