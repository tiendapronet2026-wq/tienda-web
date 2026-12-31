-- Fidelización: 10 % para la próxima compra, 30 días, un solo uso, código propio de cada cliente.
-- Aditiva y compatible con el código anterior. Aplicar ANTES de publicar el código que la usa.

alter table public.orders
  add column if not exists discount numeric(12, 2) not null default 0 check (discount >= 0);

create table if not exists public.crm_coupons (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  contact_id uuid not null references public.crm_contacts(id) on delete restrict,
  percent integer not null default 10 check (percent between 1 and 50),
  expires_at timestamptz not null,
  source_order_id uuid not null unique references public.orders(id) on delete cascade,
  used_order_id uuid unique references public.orders(id) on delete set null,
  used_at timestamptz,
  voided_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists crm_coupons_contact_idx on public.crm_coupons (contact_id, expires_at desc);

-- El cliente no lee la tabla: el servidor le muestra solo su código. La administración la consulta.
alter table public.crm_coupons enable row level security;
revoke all on public.crm_coupons from anon, authenticated;
grant select on public.crm_coupons to authenticated;
grant all on public.crm_coupons to service_role;
drop policy if exists "Cupones admin" on public.crm_coupons;
create policy "Cupones admin" on public.crm_coupons for select to authenticated using (public.is_admin());

-- Mismo correo confirmado: la conversación y el historial pasan al cliente con cuenta. No borra nada.
create or replace function public.crm_unify_by_email(p_contact_id uuid)
returns void language plpgsql security definer set search_path = public as $$
declare v_email text; v_dup uuid;
begin
  select lower(u.email) into v_email
  from public.crm_contacts c join auth.users u on u.id = c.profile_id
  where c.id = p_contact_id and u.email_confirmed_at is not null;
  if v_email is null then return; end if;
  for v_dup in
    select id from public.crm_contacts where profile_id is null and lower(email) = v_email and id <> p_contact_id
  loop
    update public.sales_conversations set contact_id = p_contact_id where contact_id = v_dup;
    update public.crm_opportunities set contact_id = p_contact_id where contact_id = v_dup;
    update public.crm_activities set contact_id = p_contact_id where contact_id = v_dup;
    update public.crm_contacts t
    set phone = coalesce(t.phone, d.phone), full_name = case when t.full_name = '' then d.full_name else t.full_name end
    from public.crm_contacts d where t.id = p_contact_id and d.id = v_dup;
    -- El duplicado queda vacío y sin datos de contacto, para que no vuelva a recibir mensajes ni pedidos.
    update public.crm_contacts set phone = null, email = null, full_name = 'Unificado con otra ficha' where id = v_dup;
  end loop;
end $$;

-- Una compra pagada genera el cupón; una devolución lo anula; un pedido cancelado devuelve el que había usado.
create or replace function public.crm_coupon_on_order()
returns trigger language plpgsql security definer set search_path = public as $$
declare v_contact uuid;
begin
  if new.status in ('cancelled', 'refunded') then
    update public.crm_coupons set used_order_id = null, used_at = null where used_order_id = new.id;
    update public.crm_coupons set voided_at = now() where source_order_id = new.id and used_order_id is null;
  elsif new.status in ('paid', 'preparing', 'ready', 'shipped', 'delivered')
    and new.total > 0 and coalesce(new.notes, '') not like '%[DIGITAL_TEST]%' then
    v_contact := public.crm_contact_for_profile(new.user_id);
    if v_contact is null then return new; end if;
    perform public.crm_unify_by_email(v_contact);
    insert into public.crm_coupons (code, contact_id, expires_at, source_order_id)
    values ('VUELVE-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 10)),
            v_contact, now() + interval '30 days', new.id)
    on conflict (source_order_id) do nothing;
  end if;
  return new;
exception when others then
  raise warning 'crm_coupon_on_order: %', sqlerrm;
  return new;
end $$;
drop trigger if exists crm_coupon on public.orders;
create trigger crm_coupon after update of status on public.orders
  for each row when (old.status is distinct from new.status)
  execute function public.crm_coupon_on_order();

-- El descuento lo aplica la base sobre un pedido propio, impago y todavía sin orden de pago creada.
create or replace function public.apply_loyalty_coupon(p_order_id uuid, p_user_id uuid, p_code text)
returns numeric language plpgsql set search_path = '' as $$
declare v_order public.orders%rowtype; v_coupon public.crm_coupons%rowtype; v_discount numeric(12, 2);
begin
  select * into v_order from public.orders where id = p_order_id and user_id = p_user_id for update;
  if not found or v_order.status <> 'pending' or v_order.mp_order_id is not null or v_order.discount > 0 then
    raise exception 'cupon_invalido';
  end if;
  select c.* into v_coupon from public.crm_coupons c
  join public.crm_contacts k on k.id = c.contact_id
  where c.code = upper(trim(p_code)) and k.profile_id = p_user_id
  for update of c;
  if not found or v_coupon.used_order_id is not null or v_coupon.voided_at is not null
     or v_coupon.expires_at <= now() or v_coupon.source_order_id = p_order_id then
    raise exception 'cupon_invalido';
  end if;
  v_discount := round(v_order.subtotal * v_coupon.percent / 100.0, 2);
  update public.orders set discount = v_discount, total = subtotal - v_discount + shipping_cost where id = p_order_id;
  update public.crm_coupons set used_order_id = p_order_id, used_at = now() where id = v_coupon.id;
  return v_discount;
end $$;

revoke all on function public.crm_unify_by_email(uuid), public.crm_coupon_on_order(),
  public.apply_loyalty_coupon(uuid, uuid, text) from public, anon, authenticated;
grant execute on function public.apply_loyalty_coupon(uuid, uuid, text) to service_role;

notify pgrst, 'reload schema';
