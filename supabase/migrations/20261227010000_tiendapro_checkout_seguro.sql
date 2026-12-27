-- Checkout seguro: pedido atómico, producto piloto fuera del catálogo y funciones de servidor cerradas.
-- Aditiva y compatible con el código anterior. Aplicar ANTES de publicar el código que la usa.

-- 1) Productos vendibles por enlace que no deben verse en ningún canal público (tampoco por la API).
alter table public.products
  add column if not exists catalog_visible boolean not null default true;

comment on column public.products.catalog_visible is
  'false = fuera de todo canal público, incluida la API. Solo lo leen administradores y el servidor.';

update public.products
set catalog_visible = false
where sku in ('TEST-DIGITAL-1000', 'SMOKE-MP-PACK-150');

drop policy if exists "Productos activos públicos" on public.products;
create policy "Productos activos públicos"
  on public.products for select
  using (is_active = true and catalog_visible = true);

-- 2) Los pedidos se crean solo desde el servidor.
drop policy if exists "Pedidos propios insert" on public.orders;
drop policy if exists "Items pedido propios insert" on public.order_items;
revoke insert on public.orders, public.order_items from anon, authenticated;

-- 3) Funciones exclusivas del servidor. Quitar el permiso a PUBLIC no alcanza en Supabase:
--    anon y authenticated pueden tenerlo por los privilegios por defecto del esquema.
revoke all on function public.apply_mercadopago_order_payment(uuid, text, text, text, numeric, text) from public, anon, authenticated;
revoke all on function public.grant_digital_entitlements_for_paid_order(uuid) from public, anon, authenticated;
revoke all on function public.merge_anonymous_cart(text, uuid) from public, anon, authenticated;
revoke all on function public.log_integration_audit_event_core(text, text, uuid, uuid, jsonb, uuid) from public, anon, authenticated;
revoke all on function public.resolve_integration_oauth_callback(text, text) from public, anon, authenticated;
revoke all on function public.mark_integration_oauth_callback_used(uuid) from public, anon, authenticated;
revoke all on function public.get_active_integration_connection_id(text) from public, anon, authenticated;

-- 4) Pedido, ítems, stock y vaciado del carrito en una sola transacción. El precio sale de la base.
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
    if not found or not v_product.is_active then
      raise exception 'producto_no_disponible';
    end if;
    if v_product.track_stock then
      if v_product.stock < v_line.quantity then
        raise exception 'stock_insuficiente';
      end if;
      update public.products set stock = stock - v_line.quantity where id = v_product.id;
    end if;

    insert into public.order_items (order_id, product_id, product_name, product_sku, unit_price, quantity, line_total)
    values (v_order_id, v_product.id, v_product.name, v_product.sku, v_product.price, v_line.quantity,
            v_product.price * v_line.quantity);
    v_subtotal := v_subtotal + v_product.price * v_line.quantity;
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

notify pgrst, 'reload schema';
