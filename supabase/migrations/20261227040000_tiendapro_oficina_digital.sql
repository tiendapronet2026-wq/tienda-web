-- Oficina Digital de la Mente Maestra: reuniones, biblioteca, formación y una foto agregada de la operación.
-- Las órdenes de trabajo usan las tareas existentes (bridge_tasks); no se crea otro circuito.

create table if not exists public.office_meetings (
  id uuid primary key default gen_random_uuid(),
  topic text not null check (length(topic) between 8 and 200),
  topic_key text not null,
  objective text not null check (length(objective) between 8 and 400),
  participants text[] not null check (cardinality(participants) between 2 and 6),
  contributions jsonb not null default '[]'::jsonb,
  conclusion text not null,
  status text not null check (status in ('concluida', 'sin_resultado')),
  created_by uuid references auth.users(id),
  created_at timestamptz not null default now()
);
create index if not exists office_meetings_tema_idx on public.office_meetings (topic_key, created_at desc);

create table if not exists public.office_library (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('procedimiento', 'fuente', 'curso', 'decision')),
  role text not null,
  title text not null check (length(title) between 4 and 200),
  summary text not null default '' check (length(summary) <= 4000),
  url text check (url ~ '^https://'),
  status text not null default 'propuesto' check (status in ('propuesto', 'aprobado', 'retirado')),
  evidence text,
  completed_at timestamptz,
  approved_by uuid references auth.users(id),
  approved_at timestamptz,
  created_by uuid references auth.users(id),
  created_at timestamptz not null default now(),
  constraint office_library_formacion check (completed_at is null or (kind = 'curso' and length(trim(coalesce(evidence, ''))) >= 10)),
  constraint office_library_titulo_key unique (kind, role, title)
);

alter table public.office_meetings enable row level security;
alter table public.office_library enable row level security;
revoke all on public.office_meetings, public.office_library from public, anon, authenticated;
grant select, insert on public.office_meetings, public.office_library to authenticated;
grant update on public.office_library to authenticated;
grant all on public.office_meetings, public.office_library to service_role;

create policy office_meetings_lectura on public.office_meetings for select to authenticated using (public.is_control_operator());
create policy office_meetings_alta on public.office_meetings for insert to authenticated
  with check (public.is_control_operator() and created_by = auth.uid());
create policy office_library_lectura on public.office_library for select to authenticated using (public.is_control_operator());
create policy office_library_alta on public.office_library for insert to authenticated
  with check (public.is_control_operator() and created_by = auth.uid() and status = 'propuesto' and approved_by is null and completed_at is null);
create policy office_library_decision on public.office_library for update to authenticated
  using (public.is_control_owner()) with check (public.is_control_owner());

-- Fuentes oficiales y gratuitas de cada especialidad. Son planes de formación: ninguno figura como cumplido.
insert into public.office_library (kind, role, title, summary, url, status) values
  ('curso', 'ventas', 'WhatsApp Business: política de mensajes', 'Qué se puede responder, ventana de 24 horas y consentimiento.', 'https://business.whatsapp.com/policy', 'aprobado'),
  ('curso', 'operaciones', 'Mercado Pago: estados de un pago', 'Diferencia entre pago aprobado, acreditado, pendiente y devuelto.', 'https://www.mercadopago.com.ar/developers/es/docs', 'aprobado'),
  ('curso', 'seguridad', 'OWASP Top 10', 'Riesgos principales de una aplicación web y sus controles.', 'https://owasp.org/www-project-top-ten/', 'aprobado'),
  ('curso', 'seguridad', 'NIST Cybersecurity Framework', 'Identificar, proteger, detectar, responder y recuperar.', 'https://www.nist.gov/cyberframework', 'aprobado'),
  ('curso', 'creativo', 'WCAG: contraste y legibilidad', 'Criterios mínimos de accesibilidad visual.', 'https://www.w3.org/WAI/standards-guidelines/wcag/', 'aprobado'),
  ('curso', 'redes', 'Google Search Central: guía inicial de SEO', 'Títulos, descripciones e indexación de fichas.', 'https://developers.google.com/search/docs/fundamentals/seo-starter-guide', 'aprobado'),
  ('curso', 'publicidad', 'Meta Blueprint', 'Fundamentos de campañas y medición. Solo cursos sin costo.', 'https://www.facebook.com/business/learn', 'aprobado'),
  ('curso', 'tecnologia', 'Supabase: seguridad a nivel de fila', 'Permisos por fila y funciones seguras.', 'https://supabase.com/docs/guides/database/postgres/row-level-security', 'aprobado'),
  ('procedimiento', 'operaciones', 'Pago acreditado sin entrega', '1. Confirmar el pago en el pedido. 2. Revisar que el producto tenga archivo activo y derechos acreditados. 3. Volver a procesar la entrega desde el pedido. 4. Avisar al cliente solo con aprobación.', null, 'aprobado'),
  ('procedimiento', 'ventas', 'Consulta sin responder', '1. Leer la conversación completa. 2. No repetir preguntas ya contestadas. 3. Responder dentro de las 24 horas. 4. Registrar la próxima acción en la ficha.', null, 'aprobado'),
  ('procedimiento', 'estrategia', 'Alta de un producto digital', '1. Acreditar el derecho de venta con su evidencia. 2. Revisar el archivo completo. 3. Definir el precio. 4. Crear la ficha y cargar la entrega. 5. Publicar con aprobación.', null, 'aprobado')
on conflict do nothing;

-- Solo totales: no devuelve nombres, teléfonos ni mensajes.
create or replace function public.office_snapshot()
returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_control_operator() then return null; end if;
  return (
    with ventas as (
      select o.id, o.status, o.total, o.created_at, o.mp_fulfilled_at from public.orders o
      where coalesce(o.notes, '') not like '%[DIGITAL_TEST]%'
    ), ultimo as (
      select distinct on (m.conversation_id) m.conversation_id, m.direction, m.created_at
      from public.sales_messages m order by m.conversation_id, m.created_at desc
    ), digitales as (
      select p.id, p.is_active, coalesce(p.image_url, '') = '' sin_imagen,
        length(trim(coalesce(p.description, ''))) < 40 sin_descripcion,
        exists (select 1 from public.digital_delivery_resources r where r.product_id = p.id and r.active) con_archivo,
        public.digital_rights_ok(p.id) con_derechos
      from public.products p where p.fulfillment_type = 'digital'
    )
    select jsonb_build_object(
      'medido_en', now(),
      'sin_responder', (select count(*) from ultimo u join public.sales_conversations c on c.id = u.conversation_id
                        where u.direction = 'inbound' and c.state <> 'closed' and u.created_at < now() - interval '1 hour'),
      'esperan_persona', (select count(*) from public.sales_conversations where state <> 'closed' and (handoff_requested or state = 'handoff')),
      'seguimientos_vencidos', (select count(*) from public.crm_activities where done_at is null and due_at < now()),
      'pagados_sin_entrega', (select count(*) from ventas v where v.mp_fulfilled_at < now() - interval '10 minutes'
          and v.status not in ('cancelled', 'refunded')
          and exists (select 1 from public.order_items i join public.products p on p.id = i.product_id
                      where i.order_id = v.id and p.fulfillment_type = 'digital'
                        and not exists (select 1 from public.digital_entitlements e
                                        where e.order_id = v.id and e.product_id = p.id and e.status = 'active'))),
      'pedidos_sin_pagar', (select count(*) from ventas where status in ('pending', 'awaiting_payment')
          and created_at between now() - interval '14 days' and now() - interval '1 day'),
      'ventas_30d', (select count(*) from ventas where mp_fulfilled_at > now() - interval '30 days' and status not in ('cancelled', 'refunded')),
      'cobrado_30d', (select coalesce(sum(total), 0) from ventas where mp_fulfilled_at > now() - interval '30 days' and status not in ('cancelled', 'refunded')),
      'devueltos_30d', (select count(*) from ventas where status = 'refunded' and created_at > now() - interval '30 days'),
      'consultas_30d', (select count(*) from public.sales_conversations where created_at > now() - interval '30 days'),
      'mensajes_30d', (select count(*) from public.sales_messages where created_at > now() - interval '30 days'),
      'digitales_activos', (select count(*) from digitales where is_active),
      'activos_sin_archivo', (select count(*) from digitales where is_active and not con_archivo),
      'activos_sin_derechos', (select count(*) from digitales where is_active and not con_derechos),
      'activos_sin_imagen', (select count(*) from digitales where is_active and sin_imagen),
      'activos_sin_descripcion', (select count(*) from digitales where is_active and sin_descripcion),
      'inventario_total', (select count(*) from public.digital_inventory),
      'inventario_sin_derechos', (select count(*) from public.digital_inventory where rights_status = 'pendiente'),
      'inventario_sin_precio', (select count(*) from public.digital_inventory where rights_status in ('acreditado', 'propio') and price_ars is null),
      'administradores', (select count(*) from public.profiles where role = 'admin'),
      'base_mb', round(pg_database_size(current_database()) / 1048576.0)
    ));
end $$;
revoke all on function public.office_snapshot() from public, anon, authenticated;
grant execute on function public.office_snapshot() to authenticated;
