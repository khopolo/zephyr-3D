insert into storage.buckets (id, name, public)
values ('zephyr-app-downloads', 'zephyr-app-downloads', false)
on conflict (id) do nothing;

do $$
begin
  if exists (select 1 from storage.buckets where id = 'zephyr-app-downloads' and public) then
    raise exception 'The zephyr-app-downloads bucket must be private';
  end if;
end $$;

alter table public.catalog_items
  add column access_type text not null default 'coming-soon'
    check (access_type in ('coming-soon', 'enquire', 'download', 'play', 'open')),
  add column download_path text,
  add column access_note text,
  add constraint catalog_download_path_valid check (
    access_type <> 'download' or (download_path is not null and download_path ~ '^[a-zA-Z0-9][a-zA-Z0-9._-]*$')
  );

create policy "Signed-in customers can download published apps"
on storage.objects for select to authenticated
using (
  bucket_id = 'zephyr-app-downloads' and auth.uid() is not null and (
    name = 'SafeSpace.apk' or exists (
      select 1 from public.catalog_items
      where kind = 'product' and published and access_type = 'download' and download_path = storage.objects.name
    )
  )
);
