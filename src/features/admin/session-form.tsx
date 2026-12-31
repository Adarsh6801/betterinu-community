import { ActionForm } from "@/components/action-form";
import { FileUpload } from "@/components/file-upload";
import type { Session, Tag } from "@/lib/types";
import { saveSession } from "./actions";

type Props = { session?: Session; selectedTags?: string[]; tags: Tag[]; templates: { id: string; name: string }[] };

export function SessionForm({ session, selectedTags = [], tags, templates }: Props) {
  return (
    <ActionForm action={saveSession} submit={session ? "Save session" : "Create session"} className="grid gap-5">
      {session && <input type="hidden" name="id" value={session.id} />}
      <fieldset className="field">
        <legend className="mb-1.5">Type</legend>
        <div className="flex gap-6">
          {(["webinar", "workshop"] as const).map((type) => (
            <label key={type} className="flex items-center gap-2 font-normal">
              <input type="radio" name="type" value={type} defaultChecked={session?.type === type} required className="size-4 accent-brand" />
              {type === "webinar" ? "Webinar" : "Workshop"}
            </label>
          ))}
        </div>
      </fieldset>
      <label className="field">Title<input className="input" name="title" defaultValue={session?.title} minLength={3} maxLength={140} required /></label>
      <label className="field">Short summary<input className="input" name="summary" defaultValue={session?.summary} maxLength={300} /></label>
      <label className="field">Description<textarea className="input" name="description" rows={7} defaultValue={session?.description} maxLength={20000} /></label>
      <label className="field">Speaker<input className="input" name="speaker" defaultValue={session?.speaker} maxLength={200} /></label>
      <fieldset className="field">
        <legend className="mb-1.5">Tags</legend>
        <div className="flex flex-wrap gap-x-6 gap-y-2">
          {tags.map((tag) => (
            <label key={tag.id} className="flex items-center gap-2 font-normal">
              <input type="checkbox" name="tags" value={tag.id} defaultChecked={selectedTags.includes(tag.id)} className="size-4 accent-brand" />{tag.name}
            </label>
          ))}
        </div>
      </fieldset>
      <FileUpload name="image_path" label="Image (optional)" bucket="session-images" accept=".png,.jpg,.jpeg,.webp" maxMb={5} initial={session?.image_path} hint="Looks best twice as wide as it is tall." />
      <div className="grid gap-5 sm:grid-cols-2">
        <label className="field">Certificate design
          <select className="input" name="certificate_template_id" defaultValue={session?.certificate_template_id ?? ""}>
            <option value="">No certificate</option>
            {templates.map((template) => <option key={template.id} value={template.id}>{template.name}</option>)}
          </select></label>
        <label className="field">Visibility
          <select className="input" name="status" defaultValue={session?.status ?? "draft"}>
            <option value="draft">Draft (admins only)</option>
            <option value="published">Published</option>
            <option value="archived">Archived (hidden from the list)</option>
          </select></label>
      </div>
    </ActionForm>
  );
}
