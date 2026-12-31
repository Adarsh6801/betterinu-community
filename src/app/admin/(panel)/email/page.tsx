import type { Metadata } from "next";
import { ActionForm } from "@/components/action-form";
import { PageHeader } from "@/components/ui";
import { saveEmailSettings, sendTestEmail } from "@/features/admin/actions";
import { getEmailSettings } from "@/features/emails/settings";
import { requireAdmin } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";

export const metadata: Metadata = { title: "Email" };

export default async function EmailSettingsPage() {
  await requireAdmin();
  const count = (status: string) => createAdminClient().from("email_outbox").select("id", { count: "exact", head: true }).eq("status", status);
  const [settings, waiting, failed] = await Promise.all([getEmailSettings(), count("pending"), count("failed")]);
  return (
    <div className="max-w-2xl">
      <PageHeader title="Email">{settings.enabled
        ? "Email is on. People confirm their email when they sign up, and get session updates and reminders."
        : "Email is off. Nothing is sent, and people can use their account as soon as they sign up."}</PageHeader>
      <section className="panel">
        <ActionForm action={saveEmailSettings} submit="Save email settings" busy="Checking the connection…" className="grid gap-5">
          <label className="flex items-start gap-3">
            <input type="checkbox" name="enabled" defaultChecked={settings.enabled} className="mt-1 size-5 accent-brand" />
            <span><strong>Send emails from this website</strong><span className="hint block">We check the connection before turning this on. Turning it off also cancels any emails still waiting.</span></span>
          </label>
          <div className="grid gap-4 sm:grid-cols-[2fr_1fr]">
            <label className="field">SMTP server<input className="input" name="host" defaultValue={settings.host} placeholder="smtp.gmail.com" autoComplete="off" /></label>
            <label className="field">Port
              <select className="input" name="port" defaultValue={settings.port}><option value={465}>465 (SSL)</option><option value={587}>587 (TLS)</option><option value={2525}>2525 (TLS)</option></select></label>
          </div>
          <label className="field">Username<input className="input" name="username" defaultValue={settings.username} placeholder="you@gmail.com" autoComplete="off" /></label>
          <label className="field">Password<input className="input" type="password" name="password" autoComplete="new-password" placeholder={settings.password_encrypted ? "Saved. Leave blank to keep it." : ""} />
            <span className="hint">For Gmail, create an app password in your Google account. It is stored encrypted and never shown again.</span></label>
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="field">Sender name<input className="input" name="from_name" defaultValue={settings.from_name} maxLength={80} required /></label>
            <label className="field">Sender email<input className="input" type="email" name="from_address" defaultValue={settings.from_address} /></label>
          </div>
        </ActionForm>
      </section>
      {settings.enabled && (
        <section className="panel mt-6">
          <h2 className="mb-4">Test it</h2>
          <ActionForm action={sendTestEmail} submit="Send me a test email" buttonClass="btn btn-quiet" />
          <p className="hint mt-4">{waiting.count ?? 0} waiting, {failed.count ?? 0} could not be sent after 5 tries.</p>
        </section>
      )}
    </div>
  );
}
