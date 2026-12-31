import "server-only";
import { createCipheriv, createDecipheriv, hkdfSync, randomBytes } from "node:crypto";
import nodemailer from "nodemailer";
import { supabaseSecretKey } from "@/lib/env";
import { createAdminClient } from "@/lib/supabase/admin";

export type EmailSettings = {
  enabled: boolean; host: string; port: number; username: string; password_encrypted: string; from_name: string; from_address: string;
};

// The SMTP password is encrypted before it is stored, using a key made from the Supabase secret key.
// If that secret key is ever replaced, an admin has to enter the SMTP password again.
const key = () => Buffer.from(hkdfSync("sha256", supabaseSecretKey(), "", "smtp-password", 32));

export function encryptPassword(password: string) {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key(), iv);
  const body = Buffer.concat([cipher.update(password, "utf8"), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), body]).toString("base64");
}

export function decryptPassword(stored: string) {
  const data = Buffer.from(stored, "base64");
  const decipher = createDecipheriv("aes-256-gcm", key(), data.subarray(0, 12));
  decipher.setAuthTag(data.subarray(12, 28));
  return Buffer.concat([decipher.update(data.subarray(28)), decipher.final()]).toString("utf8");
}

export async function getEmailSettings(): Promise<EmailSettings> {
  const { data, error } = await createAdminClient().from("email_settings").select("*").single();
  if (error) throw new Error(error.message);
  return data as EmailSettings;
}

export const emailsEnabled = async () => (await getEmailSettings()).enabled;

export function createMailer(settings: EmailSettings) {
  return nodemailer.createTransport({
    host: settings.host, port: settings.port, secure: settings.port === 465, requireTLS: settings.port !== 465,
    auth: { user: settings.username, pass: decryptPassword(settings.password_encrypted) },
    connectionTimeout: 10_000, greetingTimeout: 10_000, socketTimeout: 20_000,
  });
}

export const sender = (settings: EmailSettings) => ({ name: settings.from_name, address: settings.from_address });

/** Sends one message straight away. Used for account links and the test email. */
export async function sendNow(to: string, content: { subject: string; text: string; html: string }) {
  const settings = await getEmailSettings();
  if (!settings.enabled) throw new Error("Email is turned off");
  const mailer = createMailer(settings);
  try {
    await mailer.sendMail({ from: sender(settings), to, ...content });
  } finally {
    mailer.close();
  }
}
