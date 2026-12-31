insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
  ('session-images', 'session-images', true, 5242880, array['image/png', 'image/jpeg', 'image/webp']),
  ('certificate-assets', 'certificate-assets', false, 5242880, array['image/png', 'image/jpeg']),
  ('task-submissions', 'task-submissions', false, 10485760, array[
    'application/pdf', 'image/png', 'image/jpeg', 'text/plain', 'text/csv', 'application/zip',
    'application/x-zip-compressed', 'application/x-ipynb+json', 'application/json',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'application/vnd.openxmlformats-officedocument.presentationml.presentation',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'])
on conflict (id) do nothing;

-- Files are never overwritten, so issued certificates keep the images they were made with.
create policy "admins add images" on storage.objects for insert to authenticated
  with check (bucket_id in ('session-images', 'certificate-assets') and (select public.is_admin()));
create policy "admins read images" on storage.objects for select to authenticated
  using (bucket_id in ('session-images', 'certificate-assets') and (select public.is_admin()));
create policy "users add their task files" on storage.objects for insert to authenticated
  with check (bucket_id = 'task-submissions' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "users and admins read task files" on storage.objects for select to authenticated
  using (bucket_id = 'task-submissions'
    and ((storage.foldername(name))[1] = (select auth.uid())::text or (select public.is_admin())));
