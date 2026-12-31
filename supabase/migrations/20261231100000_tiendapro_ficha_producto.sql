-- Ficha integral de producto: estados, tipos, promociones, imágenes, varios archivos, banners y disparador del circuito.
-- Aditiva y compatible con el código anterior. Aplicar ANTES de publicar el código que la usa.

alter table public.products
  add column if not exists status text not null default 'borrador'
    check (status in ('borrador', 'revision', 'autorizado', 'publicado', 'pausado', 'archivado')),
  add column if not exists product_type text not null default 'physical'
    check (product_type in ('digital', 'physical', 'mixed', 'pack')),
  add column if not exists brand text,
  add column if not exists subcategory text,
  add column if not exists tags text[] not null default '{}',
  add column if not exists promo_price numeric(10, 2) check (promo_price > 0),
  add column if not exists promo_starts_at timestamptz,
  add column if not exists promo_ends_at timestamptz,
  add column if not exists commerce jsonb not null default '{}',
  add column if not exists attributes jsonb not null default '{}';

update public.products set product_type = 'digital' where fulfillment_type = 'digital' and product_type = 'physical';
update public.products set status = 'publicado' where is_active and catalog_visible and status = 'borrador';

create or replace function public.product_defaults() returns trigger language plpgsql set search_path = '' as $$
begin
  if tg_op = 'INSERT' and new.fulfillment_type = 'digital' and new.product_type = 'physical' then
    new.product_type := 'digital';
  end if;
  -- Un producto pausado desde otra pantalla deja de figurar como publicado.
  if new.status = 'publicado' and not new.is_active then
    new.status := 'pausado';
  end if;
  return new;
end $$;
drop trigger if exists product_defaults on public.products;
create trigger product_defaults before insert or update on public.products
  for each row execute function public.product_defaults();

-- El precio que se cobra lo decide la base: la promoción vale solo dentro de sus fechas.
create or replace function public.product_effective_price(p public.products) returns numeric
language sql stable set search_path = '' as $$
  select case when p.promo_price < p.price
      and (p.promo_starts_at is null or p.promo_starts_at <= now())
      and (p.promo_ends_at is null or p.promo_ends_at > now())
    then p.promo_price else p.price end
$$;

create or replace function public.create_store_order(
  p_user_id uuid,
  p_idempotency_key text,
  p_items jsonb,
  p_shipping_address jsonb default null,
  p_notes text default null,
  p_cart_item_ids uuid[] default null
)
returns jsonb
language plpgsql
set search_path = ''
as $$
declare
  v_order public.orders%rowtype;
  v_line record;
  v_product public.products%rowtype;
  v_price numeric(12, 2);
  v_subtotal numeric(12, 2) := 0;
  v_order_id uuid := gen_random_uuid();
begin
  if p_user_id is null or length(coalesce(p_idempotency_key, '')) < 8 then
    raise exception 'checkout_invalido';
  end if;
  if jsonb_typeof(p_items) is distinct from 'array' or jsonb_array_length(p_items) = 0 then
    raise exception 'carrito_vacio';
  end if;

  perform pg_advisory_xact_lock(hashtext('store_order:' || p_idempotency_key));

  select * into v_order from public.orders where checkout_idempotency_key = p_idempotency_key;
  if found then
    if v_order.user_id is distinct from p_user_id then
      raise exception 'checkout_invalido';
    end if;
    return jsonb_build_object('order_id', v_order.id, 'created', false);
  end if;

  insert into public.orders (id, user_id, status, currency, shipping_address, notes, checkout_idempotency_key)
  values (v_order_id, p_user_id, 'pending', 'ARS', p_shipping_address, p_notes, p_idempotency_key);

  -- Orden fijo de bloqueo para que dos compras simultáneas no se traben entre sí.
  for v_line in
    select (i ->> 'product_id')::uuid as product_id, sum((i ->> 'quantity')::int)::int as quantity
    from jsonb_array_elements(p_items) i
    group by 1
    order by 1
  loop
    if v_line.quantity is null or v_line.quantity < 1 or v_line.quantity > 99 then
      raise exception 'cantidad_invalida';
    end if;

    select * into v_product from public.products where id = v_line.product_id for update;
    if not found or not v_product.is_active or v_product.status = 'archivado' then
      raise exception 'producto_no_disponible';
    end if;
    if v_product.track_stock then
      if v_product.stock < v_line.quantity then
        raise exception 'stock_insuficiente';
      end if;
      update public.products set stock = stock - v_line.quantity where id = v_product.id;
    end if;

    v_price := public.product_effective_price(v_product);
    insert into public.order_items (order_id, product_id, product_name, product_sku, unit_price, quantity, line_total)
    values (v_order_id, v_product.id, v_product.name, v_product.sku, v_price, v_line.quantity, v_price * v_line.quantity);
    v_subtotal := v_subtotal + v_price * v_line.quantity;
  end loop;

  update public.orders set subtotal = v_subtotal, total = v_subtotal + shipping_cost where id = v_order_id;

  if p_cart_item_ids is not null then
    delete from public.cart_items where id = any (p_cart_item_ids) and user_id = p_user_id;
  end if;

  return jsonb_build_object('order_id', v_order_id, 'created', true);
end;
$$;
revoke all on function public.create_store_order(uuid, text, jsonb, jsonb, text, uuid[]) from public, anon, authenticated;
grant execute on function public.create_store_order(uuid, text, jsonb, jsonb, text, uuid[]) to service_role;

-- Varios archivos por producto, con versión y huella. removed_at = quitado del producto (el archivo se conserva).
alter table public.digital_delivery_resources
  add column if not exists file_name text,
  add column if not exists size_bytes bigint check (size_bytes >= 0),
  add column if not exists mime_type text,
  add column if not exists sha256 text,
  add column if not exists version integer not null default 1,
  add column if not exists inventory_id uuid references public.digital_inventory(id) on delete set null,
  add column if not exists removed_at timestamptz;

create table if not exists public.product_media (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products(id) on delete cascade,
  kind text not null check (kind in ('galeria', 'promocional', 'muestra', 'vista_previa', 'redes')),
  url text not null,
  path text not null,
  position integer not null default 0,
  created_at timestamptz not null default now()
);
create index if not exists product_media_product_idx on public.product_media (product_id, position);

create table if not exists public.store_banners (
  id uuid primary key default gen_random_uuid(),
  product_id uuid references public.products(id) on delete cascade,
  title text not null check (length(title) between 1 and 120),
  subtitle text,
  image_url text,
  link text check (link is null or link like '/%' or link like 'https://%'),
  placement text not null default 'inicio' check (placement in ('inicio', 'catalogo', 'producto')),
  template text not null default 'marca' check (template in ('marca', 'oferta', 'oscura')),
  starts_at timestamptz,
  ends_at timestamptz,
  active boolean not null default false,
  clicks integer not null default 0,
  created_at timestamptz not null default now()
);

-- Disparador del circuito comercial: la ficha anota lo que pasó y la Dirección General lo toma.
create table if not exists public.product_events (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products(id) on delete cascade,
  event text not null,
  detail jsonb not null default '{}',
  created_at timestamptz not null default now(),
  processed_at timestamptz
);
create index if not exists product_events_pendientes_idx on public.product_events (created_at) where processed_at is null;

alter table public.product_media enable row level security;
alter table public.store_banners enable row level security;
alter table public.product_events enable row level security;
revoke all on public.product_media, public.store_banners, public.product_events from public, anon, authenticated;
grant select on public.product_media, public.store_banners to anon, authenticated;
grant insert, update, delete on public.product_media, public.store_banners to authenticated;
grant select, insert on public.product_events to authenticated;
grant all on public.product_media, public.store_banners, public.product_events to service_role;

drop policy if exists "Imágenes de productos publicados" on public.product_media;
create policy "Imágenes de productos publicados" on public.product_media for select
  using (exists (select 1 from public.products p where p.id = product_id and p.is_active and p.catalog_visible));
drop policy if exists "Imágenes de productos admin" on public.product_media;
create policy "Imágenes de productos admin" on public.product_media for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

drop policy if exists "Banners vigentes" on public.store_banners;
create policy "Banners vigentes" on public.store_banners for select
  using (active and (starts_at is null or starts_at <= now()) and (ends_at is null or ends_at > now())
    and (product_id is null or exists (select 1 from public.products p where p.id = product_id and p.is_active and p.catalog_visible)));
drop policy if exists "Banners admin" on public.store_banners;
create policy "Banners admin" on public.store_banners for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

drop policy if exists "Eventos de producto admin" on public.product_events;
create policy "Eventos de producto admin" on public.product_events for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

create or replace function public.register_banner_click(p_banner uuid) returns text
language sql set search_path = '' as $$
  update public.store_banners set clicks = clicks + 1
  where id = p_banner and active and (starts_at is null or starts_at <= now()) and (ends_at is null or ends_at > now())
  returning coalesce(link, '/productos')
$$;
revoke all on function public.register_banner_click(uuid), public.product_defaults() from public, anon, authenticated;
grant execute on function public.register_banner_click(uuid) to service_role;

-- Muestras gratuitas en PDF, además de imágenes (depósito público).
update storage.buckets set allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'application/pdf'],
  file_size_limit = 10485760 where id = 'product-images';

notify pgrst, 'reload schema';

-- Lo que ya estaba apagado queda como quitado: acreditar derechos no lo vuelve a encender.
update public.digital_delivery_resources set removed_at = updated_at where not active and removed_at is null;
