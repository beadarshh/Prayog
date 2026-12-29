-- File storage for Prayog. The signed-in user uploads with the anon key; these rules decide who may. They apply only
-- to the two Prayog buckets. Safe to run again.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('prayog', 'prayog', true, 4000000, array['image/png', 'image/jpeg', 'image/webp', 'application/pdf']),
       ('prayog-private', 'prayog-private', false, 4000000, array['image/png', 'image/jpeg', 'image/webp', 'application/pdf'])
on conflict (id) do nothing;

drop policy if exists "prayog upload" on storage.objects;
create policy "prayog upload" on storage.objects for insert to authenticated
  with check (bucket_id in ('prayog', 'prayog-private') and public.prayog_may_upload(name));

drop policy if exists "prayog own files" on storage.objects;
create policy "prayog own files" on storage.objects for select to authenticated
  using (bucket_id in ('prayog', 'prayog-private') and owner_id = auth.uid()::text);
