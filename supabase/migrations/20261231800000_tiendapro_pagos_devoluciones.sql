-- Mercado Pago: devoluciones (retiran el acceso digital) y registro financiero de cada pago.

create or replace function public.apply_mercadopago_order_refund(
  p_order_id uuid,
  p_mp_order_id text,
  p_mp_status_detail text
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_order public.orders%rowtype;
begin
  perform pg_advisory_xact_lock(hashtext('mp_order_pay:' || p_order_id::text));

  select * into v_order from public.orders where id = p_order_id for update;
  if not found then
    return jsonb_build_object('ok', false, 'reason', 'order_not_found');
  end if;
  if v_order.mp_order_id is distinct from nullif(trim(p_mp_order_id), '') then
    return jsonb_build_object('ok', false, 'reason', 'mp_order_mismatch');
  end if;

  update public.digital_entitlements
  set status = 'revoked', revoked_at = coalesce(revoked_at, now()), updated_at = now()
  where order_id = p_order_id and status <> 'revoked';

  if v_order.status = 'refunded' then
    return jsonb_build_object('ok', true, 'reason', 'refunded', 'idempotent', true);
  end if;

  update public.orders
  set status = 'refunded', mp_status = 'refunded', mp_status_detail = p_mp_status_detail,
      mp_last_event_at = now(), updated_at = now()
  where id = p_order_id;

  insert into public.digital_fulfillment_events (order_id, event_type, payload)
  values (p_order_id, 'refund_access_revoked', jsonb_build_object('mp_order_id', p_mp_order_id));

  return jsonb_build_object('ok', true, 'reason', 'refunded', 'idempotent', false);
end;
$$;

revoke all on function public.apply_mercadopago_order_refund(uuid, text, text) from public, anon, authenticated;
grant execute on function public.apply_mercadopago_order_refund(uuid, text, text) to service_role;

-- Un aviso de pago atrasado no puede revivir un pedido devuelto.
create or replace function public.guard_refunded_order()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if old.status = 'refunded' and new.status = 'paid' then
    raise exception 'pedido_devuelto';
  end if;
  return new;
end;
$$;

drop trigger if exists orders_guard_refunded on public.orders;
create trigger orders_guard_refunded before update of status on public.orders
  for each row execute function public.guard_refunded_order();

-- Registro financiero: una fila por pedido de Mercado Pago pagado; pasa a devuelto si se devuelve.
create or replace function public.record_mercadopago_payment()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.payment_provider = 'mercadopago' and new.status in ('paid', 'refunded')
     and (old.status is distinct from new.status or old.mp_status_detail is distinct from new.mp_status_detail) then
    insert into public.payments (order_id, provider, external_id, status, amount, currency, raw_response, webhook_processed_at, idempotency_key)
    values (
      new.id, 'mercadopago', new.mp_order_id,
      case when new.status = 'refunded' then 'refunded' else 'approved' end,
      new.total, new.currency,
      jsonb_build_object('mp_status', new.mp_status, 'mp_status_detail', new.mp_status_detail,
                         'prueba', coalesce(position('[DIGITAL_TEST]' in new.notes) > 0, false)),
      now(), 'mp:' || new.id::text
    )
    on conflict (idempotency_key) do update
      set status = excluded.status, raw_response = excluded.raw_response, updated_at = now();
  end if;
  return new;
end;
$$;

revoke all on function public.record_mercadopago_payment() from public, anon, authenticated;

drop trigger if exists orders_record_mp_payment on public.orders;
create trigger orders_record_mp_payment after update on public.orders
  for each row execute function public.record_mercadopago_payment();

notify pgrst, 'reload schema';
