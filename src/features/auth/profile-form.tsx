import { ActionForm } from "@/components/action-form";
import type { Profile } from "@/lib/types";
import { saveProfile } from "./actions";

export function ProfileForm({ profile, next, submit }: { profile: Profile; next?: string; submit: string }) {
  return (
    <ActionForm action={saveProfile} submit={submit}>
      {next && <input type="hidden" name="next" value={next} />}
      <label className="field">Full name<input className="input" name="full_name" defaultValue={profile.full_name} autoComplete="name" maxLength={100} required />
        <span className="hint">Printed on your certificates. Use the same name in Zoom so the host can let you in.</span></label>
      <label className="field">Phone number<input className="input" type="tel" name="phone" defaultValue={profile.phone ?? ""} autoComplete="tel" placeholder="98765 43210" maxLength={40} required />
        <span className="hint">Only the Betterinu team can see this. Outside India, start with your country code.</span></label>
      <fieldset className="field">
        <legend className="mb-1.5">I am a</legend>
        {(["fresher", "professional"] as const).map((value) => (
          <label key={value} className="flex items-center gap-2 font-normal">
            <input type="radio" name="audience" value={value} defaultChecked={profile.audience === value} required className="size-4 accent-brand" />
            {value === "fresher" ? "Fresher" : "Professional"}
          </label>
        ))}
      </fieldset>
      <label className="field">LinkedIn profile (optional)<input className="input" type="url" name="linkedin_url" defaultValue={profile.linkedin_url ?? ""} placeholder="https://www.linkedin.com/in/your-name" /></label>
    </ActionForm>
  );
}
