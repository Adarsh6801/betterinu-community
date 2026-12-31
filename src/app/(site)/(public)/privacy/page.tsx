import type { Metadata } from "next";
import { siteName } from "@/lib/env";

export const metadata: Metadata = { title: "Privacy" };

// This is a starting draft that describes what the software does. Have it reviewed before launch.
export default function Privacy() {
  return (
    <article className="max-w-prose space-y-4 [&_h2]:pt-3 [&_li]:ml-5 [&_li]:list-disc">
      <h1>Privacy</h1>
      <p>This page explains what {siteName} stores about you and why.</p>
      <h2>What we store</h2>
      <ul>
        <li>Your name, email address, phone number and whether you are a fresher or a professional.</li>
        <li>Your LinkedIn address, if you add it.</li>
        <li>Your time zone, so times in emails match your local time.</li>
        <li>The sessions you register for, when you click Join, and whether you attended.</li>
        <li>Your quiz answers, task files, feedback and certificates.</li>
        <li>What you write in discussions, how you vote and which posts you have opened, and any batch the organisers add you to.</li>
      </ul>
      <h2>How we use it</h2>
      <p>To run the community and the sessions, confirm attendance, issue certificates and, when email is turned on, send you messages about sessions you registered for.</p>
      <h2>Who can see it</h2>
      <p>You and the organisers. Everyone who is signed in can see your name, your discussion posts and whether you are a Betterinu student. Vote and view totals are shown, but not who voted or looked. Only the organisers can see your phone number and email. Anyone with your certificate number can see the name, session and dates on that certificate.</p>
      <h2>Zoom</h2>
      <p>Sessions take place on Zoom, which has its own privacy policy. Other participants can see your Zoom name. The host will tell you if a session is recorded.</p>
      <h2>Deleting your account</h2>
      <p>You can delete your account from your profile page. This removes your registrations, answers, files, certificates and discussion posts, including other people's comments on your posts, and those certificates can no longer be verified.</p>
    </article>
  );
}
