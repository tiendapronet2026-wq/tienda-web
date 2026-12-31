-- Respaldo de la base, restauración probada, material de formación y ajustes de seguridad.

-- Material de formación interna, separado de lo que se vende.
alter table public.digital_inventory drop constraint if exists digital_inventory_collection_check;
alter table public.digital_inventory add constraint digital_inventory_collection_check
  check (collection in ('original', 'comercial', 'institucional', 'documentacion', 'formacion', 'respaldo'));

-- Huellas de las claves que pueden pedir un respaldo. La clave no se guarda.
create table if not exists public.respaldo_acceso (
  token_sha256 text primary key check (token_sha256 ~ '^[0-9a-f]{64}$'),
  creado_at timestamptz not null default now(),
  revocado_at timestamptz
);
create table if not exists public.respaldo_registro (
  id uuid primary key default gen_random_uuid(),
  creado_at timestamptz not null default now(),
  filas int not null,
  archivos int not null
);
alter table public.respaldo_acceso enable row level security;
alter table public.respaldo_registro enable row level security;
revoke all on public.respaldo_acceso, public.respaldo_registro from public, anon, authenticated;
grant all on public.respaldo_acceso, public.respaldo_registro to service_role;
grant select on public.respaldo_registro to authenticated;
drop policy if exists respaldo_registro_lectura on public.respaldo_registro;
create policy respaldo_registro_lectura on public.respaldo_registro for select to authenticated using (public.is_admin());

-- Todas las tablas propias en un solo documento. Quedan fuera las credenciales y las claves de un solo uso.
create or replace function public.respaldo_datos()
returns jsonb language plpgsql security definer set search_path = public as $$
declare t record; filas jsonb; tablas jsonb := '{}'::jsonb;
begin
  for t in select tablename from pg_tables where schemaname = 'public'
    and tablename not in ('integration_connection_credentials', 'integration_link_sessions', 'respaldo_acceso') order by tablename
  loop
    execute format('select coalesce(jsonb_agg(to_jsonb(x)), ''[]''::jsonb) from public.%I x', t.tablename) into filas;
    tablas := tablas || jsonb_build_object(t.tablename, filas);
  end loop;
  return jsonb_build_object(
    'generado', now(),
    'tablas', tablas,
    'usuarios', (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'email', email)), '[]'::jsonb) from auth.users),
    'archivos', (select coalesce(jsonb_agg(jsonb_build_object('bucket', bucket_id, 'nombre', name, 'bytes', (metadata ->> 'size')::bigint)), '[]'::jsonb) from storage.objects)
  );
end $$;

-- Ida y vuelta sobre los datos reales: cuántas filas no se reconstruyen igual desde el respaldo. Cero es correcto.
create or replace function public.respaldo_comprobar()
returns table (tabla text, filas bigint, distintas bigint) language plpgsql security definer set search_path = public as $$
declare datos jsonb := public.respaldo_datos() -> 'tablas'; t text;
begin
  for t in select jsonb_object_keys(datos) order by 1 loop
    return query execute format(
      'select %L::text, (select count(*) from public.%I), (select count(*) from (
         select to_jsonb(a) from public.%I a except all
         select to_jsonb(b) from jsonb_populate_recordset(null::public.%I, $1) b) d)', t, t, t, t) using datos -> t;
  end loop;
end $$;

-- Recuperación: sobre un proyecto nuevo con las migraciones aplicadas. Reemplaza el contenido de las tablas
-- incluidas. Solo se corre a mano desde el editor SQL.
create or replace function public.respaldo_restaurar(datos jsonb, confirmacion text)
returns bigint language plpgsql security definer set search_path = public as $$
declare t text; columnas text; n bigint; total bigint := 0;
begin
  if confirmacion is distinct from 'RESTAURAR' then raise exception 'falta_confirmacion'; end if;
  -- Sin disparadores ni claves foráneas mientras se carga: las filas ya venían consistentes.
  perform set_config('session_replication_role', 'replica', true);
  for t in select jsonb_object_keys(datos -> 'tablas') order by 1 loop
    if to_regclass(format('public.%I', t)) is null then raise exception 'falta_la_tabla %', t; end if;
    select string_agg(format('%I', column_name), ', ' order by ordinal_position) into columnas
      from information_schema.columns where table_schema = 'public' and table_name = t and is_generated = 'NEVER';
    execute format('delete from public.%I', t);
    execute format('insert into public.%I (%s) overriding system value select %s from jsonb_populate_recordset(null::public.%I, $1)', t, columnas, columnas, t)
      using datos -> 'tablas' -> t;
    get diagnostics n = row_count;
    total := total + n;
  end loop;
  perform set_config('session_replication_role', 'origin', true);
  return total;
end $$;

revoke all on function public.respaldo_datos(), public.respaldo_comprobar(), public.respaldo_restaurar(jsonb, text) from public, anon, authenticated;
revoke all on function public.respaldo_restaurar(jsonb, text) from service_role;
grant execute on function public.respaldo_datos(), public.respaldo_comprobar() to service_role;

-- Avisos de seguridad de Supabase: funciones de disparador que no tienen por qué llamarse desde la API,
-- y ruta de búsqueda fija.
do $$
declare f record;
begin
  for f in select p.oid::regprocedure as firma from pg_proc p where p.pronamespace = 'public'::regnamespace
    and p.proname in ('handle_new_user', 'profiles_prevent_privilege_self_escalation', 'rls_auto_enable')
  loop
    execute format('revoke execute on function %s from public, anon, authenticated', f.firma);
  end loop;
  for f in select p.oid::regprocedure as firma from pg_proc p where p.pronamespace = 'public'::regnamespace
    and p.proname in ('set_updated_at', 'generate_quote_number', '_process_resource_unit_cost', '_pricing_round_suggested',
      '_pricing_net_from_margin_on_sale', '_pricing_metrics_from_final', '_channel_profitability_core',
      '_channel_required_final_price', 'effective_channel_final_price')
  loop
    execute format('alter function %s set search_path = public, extensions', f.firma);
  end loop;
end $$;
