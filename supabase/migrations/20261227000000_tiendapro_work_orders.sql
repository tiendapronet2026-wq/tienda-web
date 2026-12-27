-- Órdenes de trabajo internas (módulo del Kit Alquimia sobre la base de Tienda PRO). Solo administradores.
-- Reversión: drop table public.work_orders; drop function public.work_order_guard();

create table if not exists public.work_orders (
  id uuid primary key default gen_random_uuid(),
  order_id uuid references public.orders(id) on delete set null,
  title text not null check (char_length(title) between 3 and 160),
  notes text check (notes is null or char_length(notes) <= 2000),
  priority text not null default 'media' check (priority in ('alta', 'media', 'baja')),
  status text not null default 'pendiente' check (status in ('pendiente', 'aprobada', 'en_proceso', 'completada', 'cancelada')),
  created_by uuid references auth.users(id) on delete set null,
  approved_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists work_orders_status_idx on public.work_orders (status, created_at desc);

-- Nada arranca sin aprobación: la base rechaza saltos de estado.
create or replace function public.work_order_guard()
returns trigger language plpgsql set search_path = public as $$
begin
  if tg_op = 'INSERT' and new.status <> 'pendiente' then
    raise exception 'WORK_ORDER_INVALID_TRANSITION';
  end if;
  if tg_op = 'UPDATE' and new.status <> old.status and not (
       (old.status = 'pendiente' and new.status in ('aprobada', 'cancelada'))
    or (old.status = 'aprobada' and new.status in ('en_proceso', 'cancelada'))
    or (old.status = 'en_proceso' and new.status in ('completada', 'cancelada'))
  ) then
    raise exception 'WORK_ORDER_INVALID_TRANSITION';
  end if;
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists work_orders_guard on public.work_orders;
create trigger work_orders_guard before insert or update on public.work_orders
  for each row execute function public.work_order_guard();

alter table public.work_orders enable row level security;

drop policy if exists "Work orders admin" on public.work_orders;
create policy "Work orders admin" on public.work_orders for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

revoke all on table public.work_orders from anon, authenticated;
grant select, insert, update on table public.work_orders to authenticated;
