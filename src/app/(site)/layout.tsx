import Link from "next/link";
import { FooterArt } from "@/components/footer-art";
import { Nav } from "@/components/nav";
import { getViewer } from "@/lib/auth";
import { siteName } from "@/lib/env";

/** The public website. The admin panel has its own layout. */
export default async function SiteLayout({ children }: { children: React.ReactNode }) {
  const viewer = await getViewer();
  return (
    <>
      <a href="#main" className="sr-only focus:not-sr-only focus:p-3">Skip to content</a>
      <header className="sticky top-0 z-20 border-b border-line bg-white">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-4 gap-y-3 px-4 py-3 sm:px-6">
          <Link href="/" className="shrink-0"><img src="/betterinu-logo.svg" alt={siteName} width={130} height={36} /></Link>
          <Nav signedIn={Boolean(viewer)} isAdmin={Boolean(viewer?.isAdmin)} />
        </div>
      </header>
      <main id="main" className="mx-auto w-full max-w-6xl flex-1 px-4 py-10 sm:px-6">{children}</main>
      <footer className="mt-10 border-t border-line bg-white">
        <div className="mx-auto grid max-w-6xl gap-8 px-4 py-10 text-sm sm:grid-cols-[2fr_1fr_1fr_1.4fr] sm:px-6 [&_a:hover]:text-brand [&_a]:py-0.5 [&_h2]:mb-3 [&_h2]:text-sm [&_ul]:grid [&_ul]:gap-1.5 [&_ul]:text-muted">
          <p className="max-w-xs text-base text-muted">Practical, personal, and AI-powered learning, built for the next generation of developers.</p>
          <div><h2>Sessions</h2><ul>
            <li><Link href="/sessions?type=webinar">Webinars</Link></li><li><Link href="/sessions?type=workshop">Workshops</Link></li>
            <li><Link href="/privacy">Privacy</Link></li><li><Link href="/terms">Terms</Link></li></ul></div>
          <div><h2>Betterinu</h2><ul>
            <li><a href="https://www.betterinu.com/">Main website</a></li><li><a href="https://www.betterinu.com/c-kit">C-KIT programs</a></li>
            <li><a href="https://www.instagram.com/betterinuithub">Instagram</a></li><li><a href="https://www.linkedin.com/company/betterinu">LinkedIn</a></li></ul></div>
          <div><h2>Visit or call</h2><address className="grid gap-1.5 not-italic text-muted">
            <a href="tel:+918138802562">+91 81388 02562</a>
            <a href="https://maps.app.goo.gl/wUkbWfz63U4Pq82bA">Opp. Moosakutty Bus stand, Perinthalmanna, Kerala 679322, India</a></address></div>
        </div>
        <FooterArt />
        <p className="px-4 pb-6 pt-3 text-center text-xs text-muted">© {new Date().getFullYear()} Betterinu. All rights reserved.</p>
      </footer>
    </>
  );
}
