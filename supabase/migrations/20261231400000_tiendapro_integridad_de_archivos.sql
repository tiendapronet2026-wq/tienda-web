-- La tarea "integridad" comprueba lo que sí se puede: el archivo en el depósito privado contra el inventario.
-- Lo que está en Google Drive sigue sin comprobarse y se informa así.

create or replace function public.office_integrity(p_product uuid, out st text, out s text, out ev jsonb)
language plpgsql stable security definer set search_path = public as $$
declare v_total int; v_storage int; v_ok int; v_bytes bigint; v_inv bigint;
begin
  select count(*), count(*) filter (where r.provider = 'supabase_storage') into v_total, v_storage
    from public.digital_delivery_resources r where r.product_id = p_product and r.active;
  select count(*), sum((o.metadata ->> 'size')::bigint) into v_ok, v_bytes
    from public.digital_delivery_resources r
    join storage.objects o on o.bucket_id = 'entregas' and o.name = r.external_resource_id
    where r.product_id = p_product and r.active and r.provider = 'supabase_storage' and coalesce((o.metadata ->> 'size')::bigint, 0) > 0;
  select sum(size_bytes) into v_inv from public.digital_inventory where product_id = p_product and size_bytes is not null;
  ev := jsonb_build_object('archivos', v_total, 'en_deposito', v_ok, 'bytes_en_deposito', v_bytes, 'bytes_en_inventario', v_inv);
  if v_total = 0 then st := 'falta_dato'; s := 'No hay archivo de entrega para comprobar.';
  elsif v_storage < v_total then st := 'sin_herramienta';
    s := 'Hay archivos en Google Drive que esta jornada no puede abrir. Registrá su tamaño y huella en el inventario y abrilos antes de publicar.';
  elsif v_ok < v_total then st := 'falta_dato'; s := 'Un archivo de entrega no está en el depósito privado o está vacío. Volvé a subirlo.';
  elsif v_inv is not null and v_inv <> v_bytes then st := 'falta_dato'; s := 'El tamaño en el depósito no coincide con el del inventario. Revisá la versión del archivo.';
  elsif v_inv is not null then st := 'hecho'; s := 'El archivo está en el depósito privado y su tamaño coincide con el inventario (' || v_bytes || ' bytes).';
  else st := 'hecho'; s := 'El archivo está en el depósito privado (' || v_bytes || ' bytes). No hay tamaño en el inventario para compararlo.';
  end if;
end $$;
revoke all on function public.office_integrity(uuid) from public, anon, authenticated;

-- Se corrige el resultado de la tarea después de que office_do la marca, sin reescribir esa función.
create or replace function public.office_integrity_guard()
returns trigger language plpgsql security definer set search_path = public as $$
declare r record;
begin
  if exists (select 1 from public.products where id = new.product_id and fulfillment_type = 'digital') then
    select * into r from public.office_integrity(new.product_id);
    new.status := r.st; new.summary := r.s; new.evidence := r.ev;
  end if;
  return new;
end $$;
revoke all on function public.office_integrity_guard() from public, anon, authenticated;

drop trigger if exists office_work_integridad on public.office_work;
create trigger office_work_integridad before update of status on public.office_work
  for each row when (new.kind = 'integridad' and new.status = 'sin_herramienta' and old.status = 'pendiente')
  execute function public.office_integrity_guard();

-- Las que ya estaban sin herramienta se vuelven a revisar en la próxima jornada.
update public.office_work set status = 'pendiente', attempts = 0 where kind = 'integridad' and status = 'sin_herramienta';
