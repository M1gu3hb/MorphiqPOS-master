-- 554 · Dejar un negocio en ceros después de las pruebas, con su respaldo.
--
--   · respaldos, respaldos_tablas   lo que había, renglón por renglón, antes de borrarlo
--   · se_va_en_ceros()              qué se borra y en qué orden: es la única lista
--   · vende_desde()                 desde cuándo vende de verdad; con eso ya no se puede
--   · dejar_en_ceros()              guarda el respaldo y borra, las dos cosas o ninguna
--   · regresar_respaldo()           lo regresa. La app no puede llamarla: es del dueño de la base
--
-- La app no puede borrar devoluciones, operaciones ni lo que pasó en cada cuenta, y así debe seguir. Por eso esto corre con los
-- permisos del dueño y no recibe nombres de tablas: lo que borra está escrito aquí.
--
-- Sólo agrega. De una tabla nuestra se afloja una regla: un pago en efectivo puede quedarse sin su caja, si su caja se fue así.

create table public.respaldos (
  id              uuid        primary key default gen_random_uuid(),
  organizacion_id uuid        not null references public.organizaciones (id) on delete cascade,
  hecho_en        timestamptz not null,
  empleado_id     uuid        not null,
  autoriza_id     uuid        not null,
  regresado_en    timestamptz,
  constraint respaldos_empleado_misma_org foreign key (empleado_id, organizacion_id)
    references public.empleos (id, organizacion_id) on delete restrict,
  constraint respaldos_autoriza_misma_org foreign key (autoriza_id, organizacion_id)
    references public.empleos (id, organizacion_id) on delete restrict
);
create index respaldos_por_negocio on public.respaldos (organizacion_id, hecho_en desc);

create table public.respaldos_tablas (
  respaldo_id uuid     not null references public.respaldos (id) on delete cascade,
  tabla       text     not null,
  -- Falso: no se borró, sólo se le quitó algo; aquí está como estaba.
  se_fue      boolean  not null,
  filas       jsonb    not null check (jsonb_typeof(filas) = 'array'),
  primary key (respaldo_id, tabla, se_fue)
);

alter table public.pagos_de_papeles
  add column sin_caja boolean not null default false,
  drop constraint pago_en_efectivo_sale_de_una_caja,
  add constraint pago_en_efectivo_sale_de_una_caja
    check ((forma = 'efectivo') = (movimiento_caja_id is not null or sin_caja));
comment on column public.pagos_de_papeles.sin_caja is 'Su caja se borró al dejar el negocio en ceros.';

-- Hijos antes que padres. `t` es la tabla y `$1` el negocio.
create function public.se_va_en_ceros()
returns table (orden int, tabla text, cuales text)
language sql immutable set search_path = pg_catalog, pg_temp as $$
  select row_number() over ()::int, v.tabla, coalesce(v.cuales, 't.organizacion_id = $1')
    from (values
      ('carrito_mesa_lineas', null),
      ('carritos_mesa', null),
      ('dispositivos_mesa', null),
      ('solicitudes_qr', null),
      ('lista_espera', null),
      ('llamados_pedido', null),
      ('comanda_items', null),
      ('comandas', null),
      ('orden_linea_modificadores', 't.orden_linea_id in (select l.id from public.orden_lineas l where l.organizacion_id = $1)'),
      ('devoluciones_lineas', null),
      ('devoluciones', null),
      ('propinas_entregadas', null),
      ('partes_cuenta', null),
      ('autorizaciones_descuento', 't.organizacion_id = $1 and t.orden_id is not null'),
      ('relevos_atencion', null),
      ('eventos_mesa', null),
      ('movimientos_cuenta', null),
      ('union_mesa_miembros', 't.union_id in (select u.id from public.uniones_mesa u where u.organizacion_id = $1)'),
      ('uniones_mesa', null),
      -- Lo que gastó una venta. Lo que se compró, se contó o se tiró se queda.
      ('movimientos_stock', 't.organizacion_id = $1 and (t.referencia_tipo = ''orden'' or t.renglon_id is not null
        or t.operacion_id in (select o.id from public.operaciones o where o.organizacion_id = $1 and o.orden_id is not null))'),
      ('consumos_internos', 't.organizacion_id = $1 and t.orden_id is not null'),
      ('orden_lineas', null),
      ('portal_intentos', 't.lugar_id in (select l.id from public.portal_lugares l where l.organizacion_id = $1)'),
      ('portal_renglones', null),
      ('portal_rondas', null),
      ('portal_lugares', null),
      ('portal_visitas', null),
      ('pagos', null),
      ('operaciones', 't.organizacion_id = $1 and t.orden_id is not null'),
      ('liquidacion_propina_beneficiarios',
        't.liquidacion_id in (select l.id from public.liquidaciones_propina l where l.organizacion_id = $1)'),
      ('liquidaciones_propina', null),
      ('pasivos_terceros', 't.organizacion_id = $1 and (t.sesion_caja_id is not null or t.movimiento_caja_id is not null)'),
      ('ordenes', null),
      ('cortes_corregidos', null),
      ('conteos_denominacion', null),
      ('presencias_turno', null),
      ('cortes_turno', null),
      ('movimientos_caja', null),
      ('sesiones_caja', null)
    ) v (tabla, cuales)
$$;

-- El motor de antes lo marcaba en los ajustes. Aquí es solo: el primer corte después de dejar en ceros. A quien nadie marcó y nunca
-- pasó por aquí, un mes después de su primer corte. Si de verdad sigue en pruebas se anota: `operacion_desde` en nulo.
create function public.vende_desde(p_org uuid)
returns timestamptz
language sql stable set search_path = pg_catalog, pg_temp as $$
  select coalesce(
    (select (c.valores ->> 'operacion_desde')::timestamptz from public.configuracion c where c.organizacion_id = p_org),
    (select min(s.cerrada_en) from public.sesiones_caja s
      where s.organizacion_id = p_org
        and s.cerrada_en > (select max(r.hecho_en) from public.respaldos r
                             where r.organizacion_id = p_org and r.regresado_en is null)),
    (select min(s.cerrada_en) from public.sesiones_caja s where s.organizacion_id = p_org
      having min(s.cerrada_en) < now() - interval '30 days'
         and not exists (select 1 from public.configuracion c where c.organizacion_id = p_org and c.valores ? 'operacion_desde')
         and not exists (select 1 from public.respaldos r where r.organizacion_id = p_org and r.regresado_en is null)))
$$;

create function public.dejar_en_ceros(p_org uuid, p_empleado uuid, p_autoriza uuid, p_ahora timestamptz, p_cuenta bigint, p_corte bigint)
returns uuid
language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare
  una record;
  v_respaldo uuid;
  v_hay boolean;
  v_guardadas bigint;
  v_borradas bigint;
begin
  -- En el orden de siempre. Con su cuenta y su caja apartadas, a nada de lo que se va se le puede agregar algo.
  perform 1 from public.sucursales s where s.organizacion_id = p_org order by s.id for update;
  perform 1 from public.ordenes o where o.organizacion_id = p_org order by o.id for update;
  perform 1 from public.mesas m where m.organizacion_id = p_org order by m.id for update;
  perform 1 from public.sesiones_caja c where c.organizacion_id = p_org order by c.id for update;
  perform 1 from public.folios f where f.organizacion_id = p_org order by f.sucursal_id, f.serie for update;

  if public.vende_desde(p_org) is not null then
    raise exception 'Este negocio ya vende de verdad' using errcode = 'MP554';
  end if;

  -- Algo que no está en la lista apunta a lo que se va: se borraría sin respaldo, o a medias.
  for una in
    select k.conrelid::regclass as hija, a.attname as columna, v.tabla, v.cuales
      from public.se_va_en_ceros() v
      join pg_catalog.pg_constraint k on k.contype = 'f' and k.confrelid = ('public.' || v.tabla)::regclass
      join pg_catalog.pg_attribute a on a.attrelid = k.conrelid and a.attnum = any (k.conkey) and a.attname <> 'organizacion_id'
     where k.conrelid <> all (array(select ('public.' || s.tabla)::regclass from public.se_va_en_ceros() s))
       and k.conrelid::regclass::text not in ('public.mesas', 'mesas')
       and (k.conrelid, a.attname) not in (('public.gastos'::regclass, 'sesion_caja_id'), ('public.pagos_de_papeles'::regclass, 'movimiento_caja_id'),
                                           ('public.pagos_a_proveedor'::regclass, 'sesion_caja_id'))
  loop
    execute format('select exists (select 1 from %s h where h.%I in (select t.id from public.%I t where %s))',
                   una.hija, una.columna, una.tabla, una.cuales) into v_hay using p_org;
    if v_hay then raise exception 'Hay algo en % que no se sabe borrar', una.hija using errcode = 'MP554'; end if;
  end loop;

  insert into public.respaldos (organizacion_id, hecho_en, empleado_id, autoriza_id)
    values (p_org, p_ahora, p_empleado, p_autoriza) returning id into v_respaldo;

  -- Primero se guarda todo. Lo que cambia sin borrarse, también.
  for una in
    select v.tabla, v.cuales, true as se_fue from public.se_va_en_ceros() v
    union all
    select c.tabla, c.cuales, false from (values
      ('mesas', 't.organizacion_id = $1'),
      ('folios', 't.organizacion_id = $1 and t.serie in (''A'', ''CC'', ''CT'', ''D'')'),
      ('gastos', 't.organizacion_id = $1 and t.sesion_caja_id is not null'),
      ('pagos_de_papeles', 't.organizacion_id = $1 and t.movimiento_caja_id is not null'),
      ('pagos_a_proveedor', 't.organizacion_id = $1 and t.sesion_caja_id is not null'),
      ('movimientos_stock', 't.organizacion_id = $1 and t.sesion_caja_id is not null')
    ) c (tabla, cuales)
  loop
    execute format('insert into public.respaldos_tablas (respaldo_id, tabla, se_fue, filas)
                    select $2, %L, %L, jsonb_agg(to_jsonb(t)) from public.%I t where %s having count(*) > 0',
                   una.tabla, una.se_fue, una.tabla, una.cuales) using p_org, v_respaldo;
  end loop;

  -- Lo que gastaron las ventas regresa al almacén, leído de lo que de verdad salió.
  execute format('update public.existencias e set cantidad = e.cantidad - x.movido, actualizado_en = $2
                    from (select t.almacen_id, t.insumo_id, sum(t.cantidad) as movido from public.movimientos_stock t
                           where %s group by 1, 2) x
                   where e.organizacion_id = $1 and e.almacen_id = x.almacen_id and e.insumo_id = x.insumo_id',
                 (select v.cuales from public.se_va_en_ceros() v where v.tabla = 'movimientos_stock')) using p_org, p_ahora;

  -- Cada mesa unida vuelve a donde estaba, y todas quedan libres.
  update public.mesas m set posicion_x = u.principal_x_original, posicion_y = u.principal_y_original
    from public.uniones_mesa u
   where u.organizacion_id = p_org and u.cerrada_en is null and m.id = u.mesa_principal_id
     and u.principal_x_original is not null and u.principal_y_original is not null;
  update public.mesas m set posicion_x = j.posicion_x_original, posicion_y = j.posicion_y_original
    from public.union_mesa_miembros j join public.uniones_mesa u on u.id = j.union_id
   where u.organizacion_id = p_org and u.cerrada_en is null and m.id = j.mesa_id
     and j.posicion_x_original is not null and j.posicion_y_original is not null;
  update public.mesas set orden_activa_id = null, estado = 'libre', personas_actuales = 0, ocupada_desde = null,
         empleado_atiende_id = null, unida_a_mesa_id = null, cliente_temporal = null, notas_alergias = null,
         celebracion_especial = false, tipo_celebracion = null
   where organizacion_id = p_org;

  update public.ordenes set union_id = null where organizacion_id = p_org and union_id is not null;
  update public.gastos set sesion_caja_id = null where organizacion_id = p_org and sesion_caja_id is not null;
  update public.pagos_de_papeles set movimiento_caja_id = null, sin_caja = true
   where organizacion_id = p_org and movimiento_caja_id is not null;
  update public.pagos_a_proveedor set sesion_caja_id = null where organizacion_id = p_org and sesion_caja_id is not null;
  update public.movimientos_stock set sesion_caja_id = null where organizacion_id = p_org and sesion_caja_id is not null;

  for una in select v.tabla, v.cuales from public.se_va_en_ceros() v order by v.orden loop
    execute format('delete from public.%I t where %s', una.tabla, una.cuales) using p_org;
    get diagnostics v_borradas = row_count;
    select coalesce(sum(jsonb_array_length(r.filas)), 0) into v_guardadas
      from public.respaldos_tablas r where r.respaldo_id = v_respaldo and r.tabla = una.tabla and r.se_fue;
    -- Alguien vendió mientras tanto: nada de esto pasó, y se vuelve a intentar.
    if v_borradas <> v_guardadas then
      raise exception '% cambió mientras se guardaba', una.tabla using errcode = 'serialization_failure';
    end if;
  end loop;

  -- Los de los cortes ciegos y los de las devoluciones nacen otra vez en el 1.
  delete from public.folios where organizacion_id = p_org and serie in ('CT', 'D');
  update public.folios set siguiente = case serie when 'A' then p_cuenta else p_corte end
   where organizacion_id = p_org and serie in ('A', 'CC');
  return v_respaldo;
end;
$$;

-- Regresa lo que se fue. Sólo si desde entonces no se ha vendido ni abierto caja: los folios chocarían.
create function public.regresar_respaldo(p_respaldo uuid)
returns void
language plpgsql set search_path = pg_catalog, pg_temp as $$
declare
  una record;
  v_org uuid;
  v_columnas text;
begin
  select r.organizacion_id into v_org from public.respaldos r where r.id = p_respaldo and r.regresado_en is null for update;
  if v_org is null then raise exception 'Ese respaldo no existe o ya se regresó'; end if;
  perform 1 from public.sucursales s where s.organizacion_id = v_org order by s.id for update;
  if exists (select 1 from public.ordenes o where o.organizacion_id = v_org)
     or exists (select 1 from public.sesiones_caja c where c.organizacion_id = v_org) then
    raise exception 'Ya hay cuentas o cajas nuevas: no se puede regresar encima';
  end if;

  -- Al revés de como se borró. La cuenta entra sin su unión ni su reparto de propina, que apuntan a algo que entra después.
  for una in
    select v.tabla, r.filas from public.se_va_en_ceros() v
      join public.respaldos_tablas r on r.respaldo_id = p_respaldo and r.tabla = v.tabla and r.se_fue
     order by v.orden desc
  loop
    select string_agg(quote_ident(a.attname), ', ' order by a.attnum) into v_columnas
      from pg_catalog.pg_attribute a
     where a.attrelid = ('public.' || una.tabla)::regclass and a.attnum > 0 and not a.attisdropped and a.attgenerated = ''
       and not (una.tabla = 'ordenes' and a.attname in ('union_id', 'propina_liquidacion_id'));
    execute format('insert into public.%I (%s) select %s from jsonb_populate_recordset(null::public.%I, $1)',
                   una.tabla, v_columnas, v_columnas, una.tabla) using una.filas;
  end loop;

  update public.ordenes o set union_id = x.union_id, propina_liquidacion_id = x.propina_liquidacion_id
    from public.respaldos_tablas r, jsonb_populate_recordset(null::public.ordenes, r.filas) x
   where r.respaldo_id = p_respaldo and r.tabla = 'ordenes' and r.se_fue and o.id = x.id
     and num_nonnulls(x.union_id, x.propina_liquidacion_id) > 0;
  update public.mesas m
     set posicion_x = x.posicion_x, posicion_y = x.posicion_y, orden_activa_id = x.orden_activa_id, estado = x.estado,
         personas_actuales = x.personas_actuales, ocupada_desde = x.ocupada_desde, empleado_atiende_id = x.empleado_atiende_id,
         unida_a_mesa_id = x.unida_a_mesa_id, cliente_temporal = x.cliente_temporal, notas_alergias = x.notas_alergias,
         celebracion_especial = x.celebracion_especial, tipo_celebracion = x.tipo_celebracion
    from public.respaldos_tablas r, jsonb_populate_recordset(null::public.mesas, r.filas) x
   where r.respaldo_id = p_respaldo and r.tabla = 'mesas' and not r.se_fue and m.id = x.id;
  update public.gastos g set sesion_caja_id = x.sesion_caja_id
    from public.respaldos_tablas r, jsonb_populate_recordset(null::public.gastos, r.filas) x
   where r.respaldo_id = p_respaldo and r.tabla = 'gastos' and not r.se_fue and g.id = x.id;
  update public.pagos_de_papeles p set movimiento_caja_id = x.movimiento_caja_id, sin_caja = false
    from public.respaldos_tablas r, jsonb_populate_recordset(null::public.pagos_de_papeles, r.filas) x
   where r.respaldo_id = p_respaldo and r.tabla = 'pagos_de_papeles' and not r.se_fue and p.id = x.id;
  update public.pagos_a_proveedor p set sesion_caja_id = x.sesion_caja_id
    from public.respaldos_tablas r, jsonb_populate_recordset(null::public.pagos_a_proveedor, r.filas) x
   where r.respaldo_id = p_respaldo and r.tabla = 'pagos_a_proveedor' and not r.se_fue and p.id = x.id;
  update public.movimientos_stock s set sesion_caja_id = x.sesion_caja_id
    from public.respaldos_tablas r, jsonb_populate_recordset(null::public.movimientos_stock, r.filas) x
   where r.respaldo_id = p_respaldo and r.tabla = 'movimientos_stock' and not r.se_fue and s.id = x.id;
  -- El almacén pudo moverse desde entonces: se vuelve a restar lo que gastaron las ventas, no se pone lo de antes.
  update public.existencias e set cantidad = e.cantidad + s.movido
    from (select x.almacen_id, x.insumo_id, sum(x.cantidad) as movido
            from public.respaldos_tablas r, jsonb_populate_recordset(null::public.movimientos_stock, r.filas) x
           where r.respaldo_id = p_respaldo and r.tabla = 'movimientos_stock' and r.se_fue group by 1, 2) s
   where e.organizacion_id = v_org and e.almacen_id = s.almacen_id and e.insumo_id = s.insumo_id;
  insert into public.folios (organizacion_id, sucursal_id, serie, siguiente)
    select x.organizacion_id, x.sucursal_id, x.serie, x.siguiente
      from public.respaldos_tablas r, jsonb_populate_recordset(null::public.folios, r.filas) x
     where r.respaldo_id = p_respaldo and r.tabla = 'folios'
    on conflict (organizacion_id, sucursal_id, serie) do update set siguiente = excluded.siguiente;
  update public.respaldos set regresado_en = now() where id = p_respaldo;
end;
$$;

-- ── Seguridad por filas, como en las demás tablas ───────────────────────────
do $$
declare
  tabla text;
  funcion text;
  roles_publicos text;
begin
  select string_agg(quote_ident(rolname), ', ' order by rolname)
    into roles_publicos
    from pg_catalog.pg_roles
   where rolname in ('anon', 'authenticated', 'service_role');
  foreach tabla in array array['respaldos', 'respaldos_tablas'] loop
    execute format('alter table public.%I enable row level security', tabla);
    execute format('alter table public.%I force row level security', tabla);
    if roles_publicos is not null then
      execute format('revoke all privileges on table public.%I from %s', tabla, roles_publicos);
    end if;
  end loop;
  foreach funcion in array array['se_va_en_ceros()', 'vende_desde(uuid)', 'regresar_respaldo(uuid)',
                                 'dejar_en_ceros(uuid, uuid, uuid, timestamptz, bigint, bigint)'] loop
    execute format('revoke execute on function public.%s from public', funcion);
    if roles_publicos is not null then
      execute format('revoke execute on function public.%s from %s', funcion, roles_publicos);
    end if;
  end loop;
  if exists (select 1 from pg_catalog.pg_roles where rolname = 'morphiqpos_app') then
    revoke all privileges on table public.respaldos, public.respaldos_tablas from morphiqpos_app;
    revoke execute on function public.regresar_respaldo(uuid), public.se_va_en_ceros() from morphiqpos_app;
    -- Cuándo se hizo uno, sí. Lo que trae adentro, no: son teléfonos y nombres.
    grant select on table public.respaldos to morphiqpos_app;
    grant execute on function public.vende_desde(uuid), public.dejar_en_ceros(uuid, uuid, uuid, timestamptz, bigint, bigint) to morphiqpos_app;
  end if;
end;
$$;
