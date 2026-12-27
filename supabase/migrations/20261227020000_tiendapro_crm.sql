-- CRM: consulta -> cliente -> oportunidad -> producto -> pedido -> pago -> entrega -> seguimiento.
-- Reutiliza sales_conversations, orders y digital_entitlements. Solo agrega; no borra nada.
-- Los disparadores del CRM nunca frenan una venta: si fallan, avisan y el pedido sigue.

create table if not exists public.crm_contacts (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid unique references public.profiles(id) on delete set null,
  full_name text not null default '' check (char_length(full_name) <= 160),
  phone text check (char_length(phone) <= 40),
  phone_digits text generated always as (nullif(regexp_replace(phone, '\D', '', 'g'), '')) stored,
  email text check (char_length(email) <= 254),
  source text not null default 'manual' check (source in ('manual', 'web', 'whatsapp_business', 'facebook_messenger')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists crm_contacts_phone_idx on public.crm_contacts (phone_digits);
create index if not exists crm_contacts_created_idx on public.crm_contacts (created_at desc);

create table if not exists public.crm_opportunities (
  id uuid primary key default gen_random_uuid(),
  contact_id uuid not null references public.crm_contacts(id) on delete restrict,
  conversation_id uuid references public.sales_conversations(id) on delete set null,
  product_id uuid references public.products(id) on delete set null,
  order_id uuid unique references public.orders(id) on delete set null,
  stage text not null default 'consulta'
    check (stage in ('consulta', 'interesado', 'pedido', 'pagado', 'entregado', 'perdida')),
  lost_reason text check (char_length(lost_reason) <= 300),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists crm_opportunities_contact_idx on public.crm_opportunities (contact_id, created_at desc);
create index if not exists crm_opportunities_stage_idx on public.crm_opportunities (stage, updated_at desc);
create index if not exists crm_opportunities_conversation_idx on public.crm_opportunities (conversation_id);

create table if not exists public.crm_activities (
  id uuid primary key default gen_random_uuid(),
  contact_id uuid not null references public.crm_contacts(id) on delete restrict,
  opportunity_id uuid references public.crm_opportunities(id) on delete set null,
  kind text not null check (kind in ('nota', 'tarea', 'posventa')),
  body text not null check (char_length(trim(body)) between 1 and 2000),
  due_at timestamptz,
  done_at timestamptz,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists crm_activities_contact_idx on public.crm_activities (contact_id, created_at desc);
create index if not exists crm_activities_due_idx on public.crm_activities (due_at) where done_at is null and due_at is not null;
create unique index if not exists crm_activities_posventa_key on public.crm_activities (opportunity_id) where kind = 'posventa';

alter table public.sales_conversations
  add column if not exists contact_id uuid references public.crm_contacts(id) on delete set null,
  add column if not exists contact_name text;
create index if not exists sales_conversations_contact_idx on public.sales_conversations (contact_id);

drop trigger if exists crm_contacts_updated_at on public.crm_contacts;
create trigger crm_contacts_updated_at before update on public.crm_contacts
  for each row execute function public.set_updated_at();
drop trigger if exists crm_opportunities_updated_at on public.crm_opportunities;
create trigger crm_opportunities_updated_at before update on public.crm_opportunities
  for each row execute function public.set_updated_at();

-- Permisos: solo administración, sin borrado desde la aplicación.
alter table public.crm_contacts enable row level security;
alter table public.crm_opportunities enable row level security;
alter table public.crm_activities enable row level security;
revoke all on public.crm_contacts, public.crm_opportunities, public.crm_activities from anon, authenticated;
grant select, insert, update on public.crm_contacts, public.crm_opportunities, public.crm_activities to authenticated;
grant all on public.crm_contacts, public.crm_opportunities, public.crm_activities to service_role;

drop policy if exists "CRM contactos admin" on public.crm_contacts;
create policy "CRM contactos admin" on public.crm_contacts for all to authenticated
  using (public.is_admin()) with check (public.is_admin());
drop policy if exists "CRM oportunidades admin" on public.crm_opportunities;
create policy "CRM oportunidades admin" on public.crm_opportunities for all to authenticated
  using (public.is_admin()) with check (public.is_admin());
drop policy if exists "CRM actividades admin" on public.crm_activities;
create policy "CRM actividades admin" on public.crm_activities for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

-- Cliente que corresponde a un usuario registrado.
create or replace function public.crm_contact_for_profile(p_profile_id uuid)
returns uuid language plpgsql security definer set search_path = public as $$
declare v_id uuid;
begin
  select id into v_id from public.crm_contacts where profile_id = p_profile_id;
  if v_id is not null then return v_id; end if;
  insert into public.crm_contacts (profile_id, full_name, phone, email, source)
  select p.id, left(trim(p.first_name || ' ' || p.last_name), 160), left(p.phone, 40), left(u.email, 254), 'web'
  from public.profiles p left join auth.users u on u.id = p.id
  where p.id = p_profile_id
  on conflict (profile_id) do update set updated_at = now()
  returning id into v_id;
  return v_id;
end $$;

create or replace function public.crm_on_profile()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.role = 'customer' then perform public.crm_contact_for_profile(new.id); end if;
  return new;
exception when others then
  raise warning 'crm_on_profile: %', sqlerrm;
  return new;
end $$;
drop trigger if exists crm_profile on public.profiles;
create trigger crm_profile after insert on public.profiles
  for each row execute function public.crm_on_profile();

-- Una conversación nueva crea (o encuentra) al cliente y abre una oportunidad.
create or replace function public.crm_link_conversation(p_conversation_id uuid)
returns void language plpgsql security definer set search_path = public as $$
declare c public.sales_conversations; v_contact uuid;
begin
  select * into c from public.sales_conversations where id = p_conversation_id;
  if c.id is null then return; end if;
  v_contact := c.contact_id;
  if v_contact is null then
    if c.channel = 'whatsapp_business' then
      select id into v_contact from public.crm_contacts
      where phone_digits = regexp_replace(c.external_user_id, '\D', '', 'g')
      order by created_at limit 1;
    end if;
    if v_contact is null then
      insert into public.crm_contacts (full_name, phone, source)
      values (left(coalesce(trim(c.contact_name), ''), 160),
              case when c.channel = 'whatsapp_business' then '+' || left(c.external_user_id, 39) end, c.channel)
      returning id into v_contact;
    end if;
    update public.sales_conversations set contact_id = v_contact where id = c.id;
  end if;
  if not exists (select 1 from public.crm_opportunities where conversation_id = c.id) then
    insert into public.crm_opportunities (contact_id, conversation_id, stage)
    values (v_contact, c.id, case when c.state in ('interested', 'checkout_sent') then 'interesado' else 'consulta' end);
  end if;
end $$;

create or replace function public.crm_on_conversation()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    perform public.crm_link_conversation(new.id);
  elsif new.state is distinct from old.state and new.state in ('interested', 'checkout_sent') then
    update public.crm_opportunities set stage = 'interesado'
    where conversation_id = new.id and stage = 'consulta';
  end if;
  return new;
exception when others then
  raise warning 'crm_on_conversation: %', sqlerrm;
  return new;
end $$;
drop trigger if exists crm_conversation on public.sales_conversations;
create trigger crm_conversation after insert or update of state on public.sales_conversations
  for each row execute function public.crm_on_conversation();

-- Todo mensaje actualiza la bandeja, también cuando atiende una persona. Quien vuelve a escribir reabre.
create or replace function public.crm_on_message()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.direction = 'inbound' then
    update public.sales_conversations
    set last_message_at = greatest(last_message_at, new.created_at),
        state = case when state = 'closed' then 'new' else state end
    where id = new.conversation_id;
    -- Una consulta nueva después de una venta o una pérdida abre otra oportunidad.
    if not exists (select 1 from public.crm_opportunities
                   where conversation_id = new.conversation_id and stage not in ('entregado', 'perdida')) then
      insert into public.crm_opportunities (contact_id, conversation_id)
      select contact_id, id from public.sales_conversations
      where id = new.conversation_id and contact_id is not null;
    end if;
  end if;
  return new;
exception when others then
  raise warning 'crm_on_message: %', sqlerrm;
  return new;
end $$;
drop trigger if exists crm_message on public.sales_messages;
create trigger crm_message after insert on public.sales_messages
  for each row execute function public.crm_on_message();

-- El avance de la venta sale del pedido, el pago acreditado y la entrega; nadie lo escribe a mano.
create or replace function public.crm_sync_order(p_order_id uuid)
returns void language plpgsql security definer set search_path = public as $$
declare
  o public.orders;
  v_contact uuid;
  v_conversation uuid;
  v_conversation_contact uuid;
  v_opportunity uuid;
  v_product uuid;
  v_stage text;
begin
  select * into o from public.orders where id = p_order_id;
  if o.id is null or o.notes like '%[DIGITAL_TEST]%' then return; end if;

  select id, contact_id into v_conversation, v_conversation_contact
  from public.sales_conversations
  where tracking_token = substring(o.notes from '\[SALES_ATTRIBUTION\]\s+(?:facebook_messenger|whatsapp_business):([a-f0-9]+)');

  select id into v_contact from public.crm_contacts where profile_id = o.user_id;
  if v_contact is null then v_contact := public.crm_contact_for_profile(o.user_id); end if;
  if v_contact is null then return; end if;

  v_stage := case
    when o.status in ('cancelled', 'refunded') then 'perdida'
    when o.status = 'delivered' or exists (
      select 1 from public.digital_entitlements e where e.order_id = o.id and e.status = 'active') then 'entregado'
    when o.status in ('paid', 'preparing', 'ready', 'shipped') then 'pagado'
    else 'pedido' end;

  select product_id into v_product from public.order_items
  where order_id = o.id order by line_total desc, id limit 1;

  select id into v_opportunity from public.crm_opportunities where order_id = o.id;
  if v_opportunity is null then
    select id into v_opportunity from public.crm_opportunities
    where order_id is null and stage in ('consulta', 'interesado')
      and (conversation_id = v_conversation or contact_id = v_contact)
    order by (conversation_id is not distinct from v_conversation) desc, created_at desc
    limit 1 for update;
  end if;

  if v_opportunity is null then
    insert into public.crm_opportunities (contact_id, conversation_id, product_id, order_id, stage)
    values (v_contact, v_conversation, v_product, o.id, v_stage)
    returning id into v_opportunity;
  else
    update public.crm_opportunities
    set contact_id = v_contact, order_id = o.id, product_id = coalesce(v_product, product_id), stage = v_stage,
        lost_reason = case o.status when 'cancelled' then 'Pedido cancelado' when 'refunded' then 'Pago devuelto' end
    where id = v_opportunity;
  end if;

  if v_stage = 'entregado' then
    insert into public.crm_activities (contact_id, opportunity_id, kind, body, due_at)
    values (v_contact, v_opportunity, 'posventa', 'Confirmar que pudo abrir su compra', now() + interval '3 days')
    on conflict (opportunity_id) where kind = 'posventa' do nothing;
  end if;
end $$;

create or replace function public.crm_on_order()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if tg_table_name = 'orders' then perform public.crm_sync_order(new.id);
  else perform public.crm_sync_order(new.order_id); end if;
  return new;
exception when others then
  raise warning 'crm_on_order: %', sqlerrm;
  return new;
end $$;
drop trigger if exists crm_order on public.orders;
create trigger crm_order after insert or update of status, total on public.orders
  for each row execute function public.crm_on_order();
drop trigger if exists crm_entitlement on public.digital_entitlements;
create trigger crm_entitlement after insert or update of status on public.digital_entitlements
  for each row execute function public.crm_on_order();

-- Indicadores. Respeta RLS: quien no administra recibe ceros.
create or replace function public.crm_summary()
returns jsonb language sql stable security invoker set search_path = public as $$
  select jsonb_build_object(
    'etapas', (select coalesce(jsonb_object_agg(stage, n), '{}'::jsonb)
               from (select stage, count(*) n from public.crm_opportunities group by stage) t),
    'sin_atender', (select count(*) from public.sales_conversations
                    where state <> 'closed' and (handoff_requested or state = 'handoff')),
    'seguimientos_vencidos', (select count(*) from public.crm_activities where done_at is null and due_at < now()),
    'ventas_mes', (select count(*) from public.orders where mp_fulfilled_at >= date_trunc('month', now() at time zone 'America/Argentina/Buenos_Aires') at time zone 'America/Argentina/Buenos_Aires'
                    and status not in ('pending', 'awaiting_payment', 'cancelled', 'refunded') and coalesce(notes, '') not like '%[DIGITAL_TEST]%'),
    'cobrado_mes', (select coalesce(sum(total), 0) from public.orders where mp_fulfilled_at >= date_trunc('month', now() at time zone 'America/Argentina/Buenos_Aires') at time zone 'America/Argentina/Buenos_Aires'
                    and status not in ('pending', 'awaiting_payment', 'cancelled', 'refunded') and coalesce(notes, '') not like '%[DIGITAL_TEST]%'),
    'pagados_sin_entrega', (select count(*) from public.crm_opportunities where stage = 'pagado')
  ) where public.is_admin()
$$;

revoke execute on function
  public.crm_contact_for_profile(uuid), public.crm_on_profile(), public.crm_link_conversation(uuid),
  public.crm_on_conversation(), public.crm_on_message(), public.crm_sync_order(uuid), public.crm_on_order(),
  public.crm_summary()
from public, anon, authenticated;
grant execute on function public.crm_summary() to authenticated;

-- Historial existente.
do $$
declare r record;
begin
  for r in select id from public.profiles where role = 'customer' loop perform public.crm_contact_for_profile(r.id); end loop;
  for r in select id from public.sales_conversations order by created_at loop perform public.crm_link_conversation(r.id); end loop;
  for r in select id from public.orders order by created_at loop perform public.crm_sync_order(r.id); end loop;
end $$;
