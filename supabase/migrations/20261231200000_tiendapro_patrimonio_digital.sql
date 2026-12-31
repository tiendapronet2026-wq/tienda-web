-- Patrimonio digital: amplía el inventario con ubicación, huella, procedencia, respaldo e historial.
-- Aditiva. No mueve ni copia archivos: solo registra dónde está cada uno.

alter table public.digital_inventory
  add column if not exists collection text not null default 'comercial'
    check (collection in ('original', 'comercial', 'institucional', 'documentacion', 'respaldo')),
  add column if not exists location text,
  add column if not exists format text,
  add column if not exists size_bytes bigint check (size_bytes >= 0),
  add column if not exists sha256 text check (sha256 ~ '^[0-9a-f]{64}$'),
  add column if not exists version text,
  add column if not exists file_date date,
  add column if not exists provenance text,
  add column if not exists backup_status text not null default 'sin_copia'
    check (backup_status in ('sin_copia', 'con_copia', 'copia_verificada'));

create table if not exists public.digital_inventory_history (
  id uuid primary key default gen_random_uuid(),
  inventory_id uuid not null references public.digital_inventory(id) on delete cascade,
  changed_at timestamptz not null default now(),
  changed_by uuid,
  previous jsonb not null
);
create index if not exists digital_inventory_history_idx on public.digital_inventory_history (inventory_id, changed_at desc);

alter table public.digital_inventory_history enable row level security;
revoke all on public.digital_inventory_history from public, anon, authenticated;
grant select on public.digital_inventory_history to authenticated;
grant all on public.digital_inventory_history to service_role;
drop policy if exists "Historial de patrimonio admin" on public.digital_inventory_history;
create policy "Historial de patrimonio admin" on public.digital_inventory_history for select to authenticated
  using (public.is_admin());

create or replace function public.digital_inventory_log()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if (to_jsonb(old) - 'updated_at') is distinct from (to_jsonb(new) - 'updated_at') then
    insert into public.digital_inventory_history (inventory_id, changed_by, previous)
    values (old.id, auth.uid(), to_jsonb(old));
  end if;
  return new;
end $$;
revoke all on function public.digital_inventory_log() from public, anon, authenticated;

drop trigger if exists digital_inventory_log on public.digital_inventory;
create trigger digital_inventory_log after update on public.digital_inventory
  for each row execute function public.digital_inventory_log();
