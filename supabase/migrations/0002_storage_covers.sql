-- Public bucket for compressed 16:9 trip cover images
-- Clients have NO direct insert/update/delete policies; uploads go through the cover-upload Edge Function.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('trip-covers', 'trip-covers', true, 307200, array['image/jpeg'])
on conflict (id) do update
set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

-- Public read access for objects in trip-covers bucket
drop policy if exists "Public read trip covers" on storage.objects;
create policy "Public read trip covers"
on storage.objects for select
to public
using (bucket_id = 'trip-covers');
