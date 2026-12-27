-- Entrega privada: archivos en un depósito cerrado, que solo el servidor puede firmar.
-- Aditiva y compatible con el código anterior. Aplicar ANTES de cargar un archivo privado.
insert into storage.buckets (id, name, public, file_size_limit)
values ('entregas', 'entregas', false, 52428800)
on conflict (id) do update set public = false;

alter table public.digital_delivery_resources
  drop constraint if exists digital_delivery_resources_provider_check;
alter table public.digital_delivery_resources
  add constraint digital_delivery_resources_provider_check
  check (provider in ('google_drive', 'supabase_storage'));
