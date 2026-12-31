import type { Metadata } from "next";
import { siteName } from "@/lib/env";

export const metadata: Metadata = { title: "Terms" };

// This is a starting draft. Have it reviewed before launch.
export default function Terms() {
  return (
    <article className="max-w-prose space-y-4 [&_li]:ml-5 [&_li]:list-disc">
      <h1>Terms</h1>
      <p>By creating an account on {siteName}, you agree to the following.</p>
      <ul>
        <li>Use your real name. It is printed on your certificates and helps the host let you into Zoom.</li>
        <li>Your seat is for you only. Do not share meeting links.</li>
        <li>Each session can be attended once, unless the organiser allows another attendance.</li>
        <li>Be respectful in discussions. The Betterinu team may remove posts that are abusive, misleading or spam.</li>
        <li>Submit your own work for quizzes and tasks.</li>
        <li>Organisers may change or cancel a date, correct attendance, or withdraw a certificate issued by mistake.</li>
      </ul>
    </article>
  );
}
