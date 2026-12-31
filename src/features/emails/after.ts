import "server-only";
import { after } from "next/server";
import { sendPendingEmails } from "./send";

/** Sends queued emails once the page has responded. Anything that fails is retried by the job. */
export function sendEmailsSoon() {
  after(async () => {
    try {
      await sendPendingEmails();
    } catch (error) {
      console.error("Sending emails failed:", error);
    }
  });
}
