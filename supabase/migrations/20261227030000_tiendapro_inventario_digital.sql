-- Inventario privado de productos digitales. Nada se vende ni se entrega sin derechos acreditados.

create table if not exists public.digital_inventory (
  id uuid primary key default gen_random_uuid(),
  sku text not null unique check (length(sku) between 2 and 60),
  title text not null default '',
  category text not null default 'Sin clasificar',
  pack_skus text[] not null default '{}',
  source_url text,
  access_status text not null default 'sin_revisar',
  rights_status text not null default 'pendiente'
    check (rights_status in ('pendiente', 'acreditado', 'propio', 'rechazado')),
  rights_evidence text,
  price_ars numeric(12, 2) check (price_ars > 0),
  priority text not null default 'normal',
  notes text,
  product_id uuid unique references public.products(id) on delete set null,
  checked_at date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint digital_inventory_evidencia check (
    rights_status not in ('acreditado', 'propio') or length(trim(coalesce(rights_evidence, ''))) >= 10)
);
create index if not exists digital_inventory_estado_idx on public.digital_inventory (rights_status, category);

drop trigger if exists digital_inventory_updated_at on public.digital_inventory;
create trigger digital_inventory_updated_at before update on public.digital_inventory
  for each row execute function public.set_updated_at();

alter table public.digital_inventory enable row level security;
revoke all on public.digital_inventory from public, anon, authenticated;
grant select, insert, update on public.digital_inventory to authenticated;
grant all on public.digital_inventory to service_role;
drop policy if exists "Inventario digital admin" on public.digital_inventory;
create policy "Inventario digital admin" on public.digital_inventory for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

-- Solo el piloto usa un archivo original. SMOKE-MP-PACK-150 apunta al material del pack y queda sin derechos.
insert into public.digital_inventory (sku, title, category, rights_status, rights_evidence, price_ars, product_id)
select p.sku, p.name, 'Pruebas internas', 'propio', 'Archivo de prueba original de Tienda Pro, sin contenido de terceros', nullif(p.price, 0), p.id
from public.products p
where p.sku = 'TEST-DIGITAL-1000' and p.fulfillment_type = 'digital'
on conflict (sku) do nothing;

create or replace function public.digital_rights_ok(p_product uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select not exists (select 1 from public.products where id = p_product and fulfillment_type = 'digital')
      or exists (select 1 from public.digital_inventory
                 where product_id = p_product and rights_status in ('acreditado', 'propio'))
$$;

create or replace function public.digital_rights_guard()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  -- La prueba interna del administrador no es una venta.
  if tg_table_name = 'order_items' and exists (
    select 1 from public.orders where id = (to_jsonb(new) ->> 'order_id')::uuid and notes like '[DIGITAL_TEST]%') then
    return new;
  end if;
  if not public.digital_rights_ok(new.product_id) then
    raise exception 'derechos_no_acreditados' using errcode = 'P0001';
  end if;
  return new;
end $$;

drop trigger if exists digital_rights_order on public.order_items;
create trigger digital_rights_order before insert on public.order_items
  for each row execute function public.digital_rights_guard();
drop trigger if exists digital_rights_resource on public.digital_delivery_resources;
create trigger digital_rights_resource before insert or update of active, external_resource_id, product_id
  on public.digital_delivery_resources
  for each row when (new.active) execute function public.digital_rights_guard();

revoke all on function public.digital_rights_ok(uuid), public.digital_rights_guard() from public, anon, authenticated;
