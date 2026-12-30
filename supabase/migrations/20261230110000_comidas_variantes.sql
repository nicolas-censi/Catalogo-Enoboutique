-- 020 / T1: las comidas tienen variantes de precio con nombre (Unidad, Docena, Para 2…),
-- sin código ni descripción de Tango (no se importan). El resto de los tipos no cambia.

alter table public.anadas
  add column variante text
    constraint anadas_variante_valida check (variante is null or (btrim(variante) <> '' and char_length(variante) <= 40));

comment on column public.anadas.variante is
  'Nombre de la variante de una comida (Unidad, Docena, Para 2). Null en vinos y demás tipos.';

-- Dos variantes del mismo plato no se llaman igual (sin importar mayúsculas).
create unique index anadas_producto_variante_unica
  on public.anadas (producto_id, lower(btrim(variante)))
  where variante is not null;

-- Código y descripción de Tango: obligatorios salvo en las comidas (lo controla el trigger).
alter table public.anadas alter column codigo_tango drop not null;
alter table public.anadas alter column descripcion_tango drop not null;

create or replace function public.validar_presentacion_unica()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_producto_id uuid;
  v_tipo public.tipo_producto;
  v_cantidad integer;
begin
  -- Se arma desde jsonb porque cada tabla tiene columnas distintas en NEW.
  if tg_table_name = 'productos' then
    v_producto_id := (to_jsonb(new) ->> 'id')::uuid;
  else
    v_producto_id := (to_jsonb(new) ->> 'producto_id')::uuid;
  end if;

  -- Bloquea el producto para que dos inserciones simultáneas no esquiven la regla.
  select tipo into v_tipo from public.productos where id = v_producto_id for update;
  if v_tipo is null then
    return null;
  end if;

  -- Salvo las comidas, todo lleva código y descripción de Tango.
  if v_tipo::text <> 'comida' and exists (
    select 1 from public.anadas
    where producto_id = v_producto_id and (codigo_tango is null or descripcion_tango is null)
  ) then
    raise exception 'Un producto de tipo % necesita el código y la descripción de Tango.', v_tipo
      using errcode = 'check_violation';
  end if;

  -- Solo las comidas tienen variantes con nombre.
  if v_tipo::text <> 'comida' and exists (
    select 1 from public.anadas where producto_id = v_producto_id and variante is not null
  ) then
    raise exception 'Solo las comidas tienen variantes con nombre.'
      using errcode = 'check_violation';
  end if;

  if v_tipo = 'vino' then
    return null;
  end if;

  if exists (
    select 1 from public.anadas where producto_id = v_producto_id and tipo <> 'sin_anada'
  ) then
    raise exception 'Un producto de tipo % no lleva añada: la presentación tiene que ser sin_anada.', v_tipo
      using errcode = 'check_violation';
  end if;

  select count(*) into v_cantidad from public.anadas where producto_id = v_producto_id;

  if v_tipo::text = 'comida' then
    -- Con más de una variante, todas necesitan nombre.
    if v_cantidad > 1 and exists (
      select 1 from public.anadas where producto_id = v_producto_id and variante is null
    ) then
      raise exception 'Con más de una variante, cada una necesita un nombre.'
        using errcode = 'check_violation';
    end if;
    return null;
  end if;

  if v_cantidad > 1 then
    raise exception 'Un producto de tipo % admite una sola presentación.', v_tipo
      using errcode = 'check_violation';
  end if;

  return null;
end;
$$;

revoke execute on function public.validar_presentacion_unica() from public, anon, authenticated;

-- La regla también se revisa al cambiar la variante o el código de Tango.
drop trigger anadas_validar_tipo_producto on public.anadas;
create trigger anadas_validar_tipo_producto
  after insert or update of producto_id, tipo, variante, codigo_tango, descripcion_tango on public.anadas
  for each row execute function public.validar_presentacion_unica();

-- La carta pública suma la variante (al final, para no cambiar las columnas existentes).
create or replace view public.carta_publica
with (security_invoker = false)
as
select
  coalesce(padre.id, s.id) as seccion_id,
  coalesce(padre.nombre, s.nombre) as seccion_nombre,
  coalesce(padre.orden, s.orden) as seccion_orden,
  p.id as producto_id,
  p.tipo as producto_tipo,
  p.nombre as producto_nombre,
  b.nombre as bodega_nombre,
  p.varietal,
  p.descripcion,
  p.foto_path,
  p.orden as producto_orden,
  a.id as anada_id,
  a.tipo as anada_tipo,
  a.anio,
  a.precio,
  b.nombre_orden as bodega_orden,
  (select min(a2.precio) from public.anadas a2 where a2.producto_id = p.id and a2.en_stock)
    as producto_precio_min,
  case when padre.id is not null then s.id end as subseccion_id,
  case when padre.id is not null then s.nombre end as subseccion_nombre,
  case when padre.id is not null then s.orden end as subseccion_orden,
  a.variante
from public.anadas a
join public.productos p on p.id = a.producto_id
join public.secciones s on s.id = p.seccion_id
left join public.secciones padre on padre.id = s.seccion_padre_id
left join public.bodegas b on b.id = p.bodega_id
where a.en_stock
  and p.visible
  and s.visible
  and (padre.id is null or padre.visible);

-- buscar_carta devuelve también la variante: cambia el tipo de resultado, así que se
-- vuelve a crear (mismos permisos que antes: la puede llamar cualquiera).
drop function public.buscar_carta(text, integer);

create function public.buscar_carta(texto text, limite integer default 30)
returns table (
  seccion_id uuid,
  seccion_nombre text,
  seccion_orden integer,
  producto_id uuid,
  producto_tipo public.tipo_producto,
  producto_nombre text,
  bodega_nombre text,
  varietal text,
  descripcion text,
  foto_path text,
  producto_orden integer,
  anada_id uuid,
  anada_tipo public.tipo_anada,
  anio smallint,
  precio numeric,
  relevancia real,
  variante text
)
language sql
stable
security definer
set search_path = ''
as $$
  with consulta as (
    select
      public.normalizar_busqueda(texto) as q,
      -- Solo dígitos, entre 8 y 14: es un código de barras (EAN-8, UPC, EAN-13, GTIN-14).
      coalesce(btrim(texto) ~ '^[0-9]{8,14}$', false) as es_codigo
  ),
  por_codigo as (
    select
      r.seccion_id, r.seccion_nombre, r.seccion_orden, r.producto_id, r.producto_tipo,
      r.producto_nombre, r.bodega_nombre, r.varietal, r.descripcion, r.foto_path,
      r.producto_orden, r.anada_id, r.anada_tipo, r.anio, r.precio, 1::real as relevancia,
      r.variante
    from consulta, public.buscar_por_codigo_barras(btrim(texto)) r
    where consulta.es_codigo
  ),
  candidatos as (
    select distinct c.producto_id, c.producto_nombre, c.varietal, c.bodega_nombre
    from public.carta_publica c
  ),
  puntuados as (
    select
      cand.producto_id,
      cand.producto_nombre,
      greatest(
        extensions.word_similarity(
          consulta.q,
          public.normalizar_busqueda(cand.producto_nombre || ' ' || coalesce(cand.varietal, ''))
        ),
        coalesce(
          extensions.word_similarity(consulta.q, public.normalizar_busqueda(cand.bodega_nombre)),
          0
        )
      ) as relevancia
    from candidatos cand, consulta
    where char_length(consulta.q) >= 2 and not consulta.es_codigo
  ),
  elegidos as (
    select producto_id, relevancia
    from puntuados
    where relevancia >= 0.5
    order by relevancia desc, producto_nombre
    limit greatest(limite, 0)
  )
  select
    c.seccion_id, c.seccion_nombre, c.seccion_orden, c.producto_id, c.producto_tipo,
    c.producto_nombre, c.bodega_nombre, c.varietal, c.descripcion, c.foto_path,
    c.producto_orden, c.anada_id, c.anada_tipo, c.anio, c.precio, e.relevancia, c.variante
  from elegidos e
  join public.carta_publica c on c.producto_id = e.producto_id
  union all
  select * from por_codigo
  order by relevancia desc, producto_nombre, anio desc nulls last;
$$;

revoke execute on function public.buscar_carta(text, integer) from public;
grant execute on function public.buscar_carta(text, integer) to anon, authenticated, service_role;
