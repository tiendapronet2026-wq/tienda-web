-- Jornadas de los profesionales: trabajo en la base, sin modelos pagos y sin depender de una computadora.
-- Cada tarea deja quién, cuándo, con qué y qué encontró. La clave única impide repetir lo mismo.

create table if not exists public.office_work (
  id uuid primary key default gen_random_uuid(),
  role text not null,
  kind text not null,
  product_id uuid references public.products(id) on delete cascade,
  unique_key text not null unique,
  status text not null default 'pendiente' check (status in ('pendiente', 'hecho', 'falta_dato', 'sin_herramienta', 'error')),
  attempts int not null default 0,
  summary text,
  evidence jsonb not null default '{}'::jsonb,
  tool text,
  created_at timestamptz not null default now(),
  finished_at timestamptz
);
create index if not exists office_work_producto_idx on public.office_work (product_id, created_at desc);
create index if not exists office_work_pendiente_idx on public.office_work (created_at) where status = 'pendiente';

create table if not exists public.office_runs (
  id uuid primary key default gen_random_uuid(),
  origin text not null check (origin in ('programada', 'manual')),
  started_at timestamptz not null default now(),
  finished_at timestamptz,
  created int not null default 0,
  processed int not null default 0,
  failed int not null default 0
);

alter table public.office_work enable row level security;
alter table public.office_runs enable row level security;
revoke all on public.office_work, public.office_runs from public, anon, authenticated;
grant select on public.office_work, public.office_runs to authenticated;
grant all on public.office_work, public.office_runs to service_role;
drop policy if exists office_work_lectura on public.office_work;
create policy office_work_lectura on public.office_work for select to authenticated
  using (public.is_control_operator() or public.is_admin());
drop policy if exists office_runs_lectura on public.office_runs;
create policy office_runs_lectura on public.office_runs for select to authenticated
  using (public.is_control_operator() or public.is_admin());

-- Huella de lo que se revisa de un producto: si no cambia, no se vuelve a trabajar sobre él.
create or replace function public.office_product_state(p_product uuid)
returns text language sql stable security definer set search_path = public as $$
  select md5(concat_ws('|', p.name, p.description, p.short_description, p.price, p.compare_at_price, p.cost_price,
    p.category_id, p.image_url, p.is_active, p.fulfillment_type, public.digital_rights_ok(p.id),
    (select string_agg(r.external_resource_id || ':' || r.active, ',' order by r.id)
       from public.digital_delivery_resources r where r.product_id = p.id)))
  from public.products p where p.id = p_product
$$;

create or replace function public.office_queue_product(p_product uuid)
returns int language plpgsql security definer set search_path = public as $$
declare v_state text := public.office_product_state(p_product); v_n int;
begin
  if v_state is null then return 0; end if;
  insert into public.office_work (role, kind, product_id, unique_key)
  select t.role, t.kind, p_product, p_product || ':' || t.kind || ':' || v_state
  from (values
    ('operaciones', 'archivos'), ('tecnologia', 'integridad'), ('seguridad', 'derechos'),
    ('estrategia', 'clasificacion'), ('estrategia', 'mercado'), ('estrategia', 'precio'),
    ('finanzas', 'rentabilidad'), ('ventas', 'descripcion'), ('creativo', 'imagenes'),
    ('redes', 'publicaciones'), ('publicidad', 'lanzamiento')) as t(role, kind)
  on conflict (unique_key) do nothing;
  get diagnostics v_n = row_count;
  return v_n;
end $$;

-- Resuelve una tarea con los datos de la tienda. Lo que no se puede comprobar se declara, no se completa.
create or replace function public.office_do(p_work uuid)
returns void language plpgsql security definer set search_path = public as $$
declare
  w public.office_work; p public.products; c_name text; v_files int; v_median numeric; v_margin numeric;
  s text; st text := 'hecho'; ev jsonb := '{}'::jsonb; tl text := 'consulta a la base'; price_txt text; desc_txt text;
begin
  select * into w from public.office_work where id = p_work;
  select * into p from public.products where id = w.product_id;
  if w.product_id is not null and p.id is null then raise exception 'producto_inexistente'; end if;
  select name into c_name from public.categories where id = p.category_id;
  select count(*) into v_files from public.digital_delivery_resources r where r.product_id = p.id and r.active;
  price_txt := case when coalesce(p.price, 0) > 0 then '$' || trim(to_char(p.price, 'FM999999999990')) end;
  desc_txt := coalesce(nullif(trim(p.short_description), ''), nullif(left(trim(p.description), 200), ''));

  case w.kind
  when 'archivos' then
    if p.fulfillment_type <> 'digital' then s := 'No es un producto digital: no lleva archivo de entrega.';
    elsif v_files = 0 then st := 'falta_dato'; s := 'Falta cargar el archivo de entrega.';
    else s := 'Tiene ' || v_files || ' archivo(s) de entrega activo(s).'; end if;
    ev := jsonb_build_object('archivos_activos', v_files);
  when 'integridad' then
    if p.fulfillment_type <> 'digital' then s := 'No corresponde a un producto físico.';
    else st := 'sin_herramienta';
      s := 'Todavía no hay huella digital de los archivos: no se puede comprobar que estén completos. Abrí cada archivo antes de publicar.'; end if;
  when 'derechos' then
    if p.fulfillment_type <> 'digital' then s := 'Producto físico: no requiere licencia de archivo.';
    elsif public.digital_rights_ok(p.id) then s := 'El derecho de venta está acreditado en el inventario.';
    else st := 'falta_dato'; s := 'No hay derecho de venta acreditado. No se puede vender ni promocionar.'; end if;
    ev := jsonb_build_object('derechos', public.digital_rights_ok(p.id));
  when 'clasificacion' then
    if c_name is null then st := 'falta_dato'; s := 'Falta elegir la categoría.';
    else s := 'Clasificado en ' || c_name || '.'; end if;
  when 'mercado' then
    st := 'sin_herramienta'; s := 'La investigación de mercado necesita búsqueda externa, que esta jornada automática no tiene.';
  when 'precio' then
    select percentile_cont(0.5) within group (order by price) into v_median
      from public.products where is_active and price > 0 and id <> p.id and category_id = p.category_id;
    if coalesce(p.price, 0) <= 0 then st := 'falta_dato'; s := 'Falta el precio de venta.';
    elsif v_median is null then s := 'Precio ' || price_txt || '. No hay otros productos activos en la categoría para comparar.';
    else s := 'Precio ' || price_txt || '; la mitad de la categoría está en $' || trim(to_char(v_median, 'FM999999999990')) || ' o menos.'; end if;
    ev := jsonb_build_object('precio', p.price, 'mediana_categoria', v_median);
  when 'rentabilidad' then
    if coalesce(p.price, 0) <= 0 or p.cost_price is null then st := 'falta_dato'; s := 'Falta el precio o el costo para calcular el margen.';
    else v_margin := round((p.price - p.cost_price) * 100 / p.price, 1);
      s := 'Margen bruto ' || v_margin || ' %, sin contar la comisión del medio de cobro.'; end if;
    ev := jsonb_build_object('precio', p.price, 'costo', p.cost_price, 'margen', v_margin);
  when 'descripcion' then
    tl := 'plantilla con datos de la ficha';
    if length(trim(coalesce(p.description, ''))) >= 120 then s := 'La descripción ya tiene un largo suficiente.';
    else st := 'falta_dato'; s := 'La descripción es corta. Contá qué incluye, para quién es y cómo se recibe.'; end if;
    ev := jsonb_build_object('borrador', p.name || coalesce('. ' || desc_txt, '') ||
      case when p.fulfillment_type = 'digital' then '. Producto digital: se recibe por descarga después de acreditado el pago.' else '.' end);
  when 'imagenes' then
    if coalesce(p.image_url, '') = '' then st := 'falta_dato'; s := 'Falta la portada del producto.';
    else s := 'La portada está cargada.'; end if;
  when 'publicaciones', 'lanzamiento' then
    tl := 'plantilla con datos de la ficha';
    if not public.digital_rights_ok(p.id) then st := 'falta_dato'; s := 'Sin derecho de venta acreditado no se prepara promoción.';
    elsif price_txt is null then st := 'falta_dato'; s := 'Falta el precio para preparar la promoción.';
    elsif w.kind = 'publicaciones' then
      s := 'Borrador para Facebook e Instagram listo para revisar. No se publicó.';
      ev := jsonb_build_object('borrador', p.name || coalesce(E'\n' || desc_txt, '') || E'\nPrecio: ' || price_txt || E'\nEscribinos por WhatsApp.');
    else
      s := 'Propuesta de lanzamiento orgánico lista para revisar. Sin pauta paga.';
      ev := jsonb_build_object('borrador', '1. Publicar ' || p.name || ' en Facebook e Instagram. 2. Subir una historia con la portada. 3. Responder consultas dentro de las 24 horas. 4. Revisar consultas y ventas a los 7 días.');
    end if;
  when 'diario' then
    s := w.summary; ev := w.evidence;
  else raise exception 'tarea_desconocida';
  end case;

  update public.office_work set status = st, summary = s, evidence = ev, tool = tl, finished_at = now(), attempts = attempts + 1
  where id = p_work;
end $$;

create or replace function public.office_run(p_origin text default 'programada')
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_run uuid; v_created int := 0; v_done int := 0; v_failed int := 0; v_n int; r record;
  v_day text := to_char(now() at time zone 'America/Argentina/Buenos_Aires', 'YYYY-MM-DD');
begin
  if auth.uid() is not null and not (public.is_control_operator() or public.is_admin()) then
    raise exception 'sin_permiso';
  end if;
  -- Una sola jornada a la vez.
  if not pg_try_advisory_xact_lock(hashtext('office_run')) then return jsonb_build_object('ocupada', true); end if;

  -- Avisos de la ficha de producto. La tabla la crea el módulo de productos.
  if to_regclass('public.product_events') is not null then
    for r in execute 'select id, product_id from public.product_events where processed_at is null order by created_at limit 200 for update skip locked' loop
      v_created := v_created + public.office_queue_product(r.product_id);
      execute 'update public.product_events set processed_at = now() where id = $1' using r.id;
    end loop;
  end if;

  -- Productos digitales que cambiaron y nadie avisó.
  for r in select id from public.products where fulfillment_type = 'digital' loop
    v_created := v_created + public.office_queue_product(r.id);
  end loop;

  -- Ronda diaria: solo se anota a quien tiene algo para mirar.
  insert into public.office_work (role, kind, unique_key, summary, evidence)
  select d.role, 'diario', 'diario:' || d.role || ':' || v_day, d.n || ' ' || d.what, jsonb_build_object('cantidad', d.n, 'dia', v_day)
  from (
    select 'ventas' as role, 'seguimiento(s) vencido(s).' as what, (select count(*) from public.crm_activities where done_at is null and due_at < now()) as n
    union all select 'operaciones', 'pedido(s) de más de un día sin pagar.', (select count(*) from public.orders
      where status in ('pending', 'awaiting_payment') and created_at between now() - interval '14 days' and now() - interval '1 day'
        and coalesce(notes, '') not like '%[DIGITAL_TEST]%')
    union all select 'seguridad', 'producto(s) a la venta sin derechos acreditados.', (select count(*) from public.products
      where is_active and fulfillment_type = 'digital' and not public.digital_rights_ok(id))
    union all select 'finanzas', 'pago(s) acreditado(s) en las últimas 24 horas.', (select count(*) from public.orders
      where mp_fulfilled_at > now() - interval '1 day' and coalesce(notes, '') not like '%[DIGITAL_TEST]%')
  ) d where d.n > 0
  on conflict (unique_key) do nothing;
  get diagnostics v_n = row_count;
  v_created := v_created + v_n;

  if exists (select 1 from public.office_work where status = 'pendiente' or (status = 'error' and attempts < 3)) then
    insert into public.office_runs (origin) values (case when p_origin = 'manual' then 'manual' else 'programada' end) returning id into v_run;
    for r in select id from public.office_work where status = 'pendiente' or (status = 'error' and attempts < 3)
             order by created_at limit 300 for update skip locked loop
      begin
        perform public.office_do(r.id);
        v_done := v_done + 1;
      exception when others then
        -- Queda para reintentar; a la tercera se detiene.
        update public.office_work set status = 'error', attempts = attempts + 1, summary = 'No se pudo completar: ' || sqlerrm where id = r.id;
        v_failed := v_failed + 1;
      end;
    end loop;
    update public.office_runs set finished_at = now(), created = v_created, processed = v_done, failed = v_failed where id = v_run;
  end if;
  return jsonb_build_object('creadas', v_created, 'resueltas', v_done, 'fallidas', v_failed);
end $$;

revoke all on function public.office_product_state(uuid), public.office_queue_product(uuid), public.office_do(uuid) from public, anon, authenticated;
revoke all on function public.office_run(text) from public, anon;
grant execute on function public.office_run(text) to authenticated, service_role;

-- Jornada cada 10 minutos dentro de Supabase (plan gratuito). La base de pruebas no trae pg_cron.
do $$
begin
  if exists (select 1 from pg_available_extensions where name = 'pg_cron') then
    create extension if not exists pg_cron;
    perform cron.schedule('oficina-jornada', '*/10 * * * *', 'select public.office_run(''programada'')');
  end if;
end $$;
