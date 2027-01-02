-- 566 · La demostración con ventas de verdad: dos negocios que van en pareja, uno se mueve solo y el otro no.
--
--   · demostracion           qué negocios son de demostración, y con cuál van. Sólo se escribe a mano: la app no puede
--   · demostracion_marcha    de quién es el turno de moverlo, a qué ritmo y hasta dónde va
--   · demostracion_cuentas   las cuentas que se mueven solas, y lo que le toca a cada una
--   · unir_demostracion()    marca un negocio y le da su pareja, vacía. Es del dueño de la base
--   · separar_demostracion()   quita la marca: se apaga del todo. También es del dueño de la base
--   · podar_demostracion()   quita lo que se movió solo hace mucho
--   · reiniciar_demostracion()   quita lo vendido y deja lo demás
--
-- Las dos últimas corren con los permisos del dueño, así que cada una comprueba la marca por su cuenta: en un negocio
-- que no la tiene no hacen nada. Sólo agrega.

create table public.demostracion (
  organizacion_id uuid    primary key references public.organizaciones (id) on delete cascade,
  pareja_id       uuid    not null unique references public.organizaciones (id) on delete cascade,
  -- Verdadero: es el que se mueve solo.
  es_viva         boolean not null,
  constraint demostracion_con_otro check (pareja_id <> organizacion_id)
);
comment on table public.demostracion is
  'Los negocios de demostración y su pareja. Ninguna acción escribe aquí: se marca a mano con unir_demostracion().';

create table public.demostracion_marcha (
  organizacion_id uuid        primary key references public.demostracion (organizacion_id) on delete cascade,
  ritmo           text        not null default 'demo' check (ritmo in ('demo', 'real')),
  -- La pantalla que lo mueve, mientras no se le pase la hora.
  pantalla        uuid,
  turno_hasta     timestamptz,
  siguiente_en    timestamptz,
  -- Cuándo se sienta la siguiente mesa.
  llega_en        timestamptz,
  -- Hasta dónde ya hay ventas. Nulo: nunca se ha movido.
  hecho_hasta     timestamptz,
  -- El aparato con el que cobra. Por él se sabe qué cajas son suyas.
  terminal_id     uuid        references public.terminales (id) on delete set null,
  detenido        text        check (detenido in ('sin_caja', 'sin_carta', 'sin_equipo', 'sin_mesas')),
  constraint marcha_turno_completo check ((pantalla is null) = (turno_hasta is null))
);

-- Sin llave hacia la cuenta: el negocio se puede dejar en ceros por su camino de siempre, y aquí se limpia después.
create table public.demostracion_cuentas (
  orden_id        uuid        primary key,
  organizacion_id uuid        not null references public.demostracion (organizacion_id) on delete cascade,
  -- Nulo: ya terminó.
  sigue           text        check (sigue in ('pedir', 'preparar', 'terminar', 'servir', 'cobrar', 'entregar', 'limpiar')),
  toca_en         timestamptz,
  -- Cómo la dejó la última vez. Si ya no está así, alguien la tocó y es suya.
  huella          text        not null default '',
  plan            jsonb       not null default '{}' check (jsonb_typeof(plan) = 'object'),
  constraint cuenta_con_su_hora check ((sigue is null) = (toca_en is null))
);
create index demostracion_cuentas_por_tocar on public.demostracion_cuentas (organizacion_id, toca_en) where sigue is not null;
create index demostracion_cuentas_del_negocio on public.demostracion_cuentas (organizacion_id);

/*
 * Marca un negocio como el que se mueve solo y le da su pareja, vacía: lo suyo lo pone el igualado de la app.
 *
 * Desde ese momento sus ventas se pueden borrar desde la pantalla. Si ya tiene cuentas se detiene y dice cuántas: quien lo
 * marca repite con ese número en `p_ya_tiene`, seguro de que todas son de prueba. Así no se marca por error uno que vende.
 */
create function public.unir_demostracion(p_viva text, p_mano text, p_ya_tiene bigint default 0)
returns uuid
language plpgsql set search_path = pg_catalog, pg_temp as $$
declare
  v_viva public.organizaciones;
  v_mano uuid;
  v_cuentas bigint;
begin
  select * into v_viva from public.organizaciones o where o.slug = p_viva for update;
  if v_viva.id is null then raise exception 'No existe el negocio %', p_viva; end if;
  if v_viva.paquete <> 'restaurante' then raise exception '% no es un restaurante', p_viva; end if;
  if exists (select 1 from public.demostracion d where d.organizacion_id = v_viva.id) then
    raise exception '% ya tiene su pareja', p_viva;
  end if;
  -- Uno que ya dijo desde cuándo vende de verdad no se marca, tenga las cuentas que tenga.
  if exists (select 1 from public.configuracion c where c.organizacion_id = v_viva.id and c.valores ->> 'operacion_desde' is not null) then
    raise exception '«%» (%) ya vende de verdad', v_viva.nombre, p_viva using errcode = 'MP566';
  end if;
  select count(*) into v_cuentas from public.ordenes o where o.organizacion_id = v_viva.id;
  if v_cuentas is distinct from p_ya_tiene then
    raise exception '«%» (%) ya tiene % cuentas: se podrían borrar', v_viva.nombre, p_viva, v_cuentas
      using errcode = 'MP566', hint = 'Sólo si todas son de prueba, repítelo con ese número como tercer dato.';
  end if;
  -- Uno que ya existe podría ser de alguien: la pareja siempre nace aquí.
  if exists (select 1 from public.organizaciones o where o.slug = p_mano) then
    raise exception 'Ya hay un negocio que se llama %', p_mano;
  end if;
  insert into public.organizaciones (nombre, slug, paquete, giro, moneda, zona_horaria)
    values (v_viva.nombre, p_mano, v_viva.paquete, v_viva.giro, v_viva.moneda, v_viva.zona_horaria)
    returning id into v_mano;
  insert into public.demostracion (organizacion_id, pareja_id, es_viva) values (v_viva.id, v_mano, true), (v_mano, v_viva.id, false);
  insert into public.demostracion_marcha (organizacion_id) values (v_viva.id);
  -- Caben dos cajas abiertas: la suya y la de la gente. Nunca cobra en la de alguien.
  update public.cajas c set activa = true
    from public.sucursales s
   where s.id = c.sucursal_id and s.organizacion_id = v_viva.id and s.cajas_simultaneas <= 2 and c.lugar <= 2 and not c.activa;
  update public.sucursales s set cajas_simultaneas = 2 where s.organizacion_id = v_viva.id and s.cajas_simultaneas < 2;
  return v_mano;
end;
$$;

/*
 * Lo apaga del todo, en todos los aparatos a la vez. Lo vendido se queda, y las mesas a medias se atienden a mano. La pareja
 * queda cerrada, con lo suyo guardado: a quien estaba ahí se le termina la sesión, y ya no se entra.
 */
create function public.separar_demostracion(p_viva text)
returns void
language plpgsql set search_path = pg_catalog, pg_temp as $$
declare
  v_viva uuid;
  v_mano uuid;
begin
  select d.organizacion_id, d.pareja_id into v_viva, v_mano
    from public.demostracion d join public.organizaciones o on o.id = d.organizacion_id
   where o.slug = p_viva and d.es_viva;
  if not found then raise exception '% no es el que se mueve solo', p_viva using errcode = 'MP566'; end if;
  -- Una vuelta que venga en camino acaba primero; la siguiente ya no encuentra la marca.
  perform 1 from public.demostracion_marcha m where m.organizacion_id = v_viva for update;
  delete from public.demostracion d where d.organizacion_id in (v_viva, v_mano);
  update public.organizaciones o set activa = false where o.id = v_mano;
  update public.sesiones s set revocada_en = now() where s.organizacion_id = v_mano and s.revocada_en is null;
end;
$$;

/*
 * Quita las cuentas que se movieron solas y se cerraron antes de esa fecha, con lo suyo, y las cajas donde ya no queda
 * nada. La cuenta donde alguien hizo algo a mano se queda: una devolución, una visita de cliente frecuente, un anticipo. Y la
 * caja donde quede un cobro se queda completa: si se le quitaran los demás, su corte ya no diría lo que se contó.
 *
 * Lo que gastaron esas ventas no regresa al almacén: se junta en un solo ajuste por insumo, para que la suma de los
 * movimientos siga siendo la existencia. Devuelve cuántas cuentas quitó.
 */
create function public.podar_demostracion(p_org uuid, p_antes timestamptz, p_tope int)
returns int
language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare
  v_terminal uuid;
  v_cuentas uuid[];
  v_cajas uuid[];
begin
  select m.terminal_id into v_terminal
    from public.demostracion d join public.demostracion_marcha m on m.organizacion_id = d.organizacion_id
   where d.organizacion_id = p_org and d.es_viva
     -- Apartada: nadie le quita la marca mientras se borra.
     for share of d;
  if not found then raise exception 'Este negocio no es de demostración' using errcode = 'MP566'; end if;

  -- Sus cajas donde nadie más hizo nada. Las demás se quedan con todas sus cuentas: si no, su corte ya no cuadra.
  select coalesce(array_agg(s.id), '{}') into v_cajas from public.sesiones_caja s
   where s.organizacion_id = p_org and s.terminal_id = v_terminal
     and not exists (select 1 from public.devoluciones d where d.sesion_caja_id = s.id or d.corte_id = s.id)
     and not exists (select 1 from public.gastos g where g.sesion_caja_id = s.id)
     and not exists (select 1 from public.pagos_a_proveedor g where g.sesion_caja_id = s.id)
     and not exists (select 1 from public.reservas_pagos r where r.corte_id = s.id)
     and not exists (select 1 from public.cortes_corregidos k where k.sesion_caja_id = s.id)
     and not exists (select 1 from public.cambios_de_billetes k where k.sesion_caja_id = s.id)
     and not exists (select 1 from public.movimientos_caja m where m.sesion_caja_id = s.id and m.tipo <> 'propina_entregada');

  with pueden as (
    select o.id from public.demostracion_cuentas c join public.ordenes o on o.id = c.orden_id and o.organizacion_id = p_org
     where c.organizacion_id = p_org and c.sigue is null and o.estado in ('pagada', 'cancelada')
       and coalesce(o.cerrada_en, o.cancelada_en, o.created_at) < p_antes and o.orden_padre_id is null and o.union_id is null
       and not exists (select 1 from public.ordenes h where h.orden_padre_id = o.id)
       and not exists (select 1 from public.devoluciones d where d.orden_id = o.id)
       and not exists (select 1 from public.operaciones p where p.orden_id = o.id)
       and not exists (select 1 from public.consumos_internos i where i.orden_id = o.id)
       and not exists (select 1 from public.fidelidad_movimientos f where f.cuenta_id = o.id)
       and not exists (select 1 from public.fidelidad_pases f where f.cuenta_id = o.id)
       and not exists (select 1 from public.reservas_linea r where r.cuenta_id = o.id)
       and not exists (select 1 from public.reservas_anticipos r where r.orden_id = o.id)
  ), se_quedan as (
    select distinct p.sesion_caja_id as caja from public.pagos p
     where p.organizacion_id = p_org and (p.sesion_caja_id <> all (v_cajas) or not exists (select 1 from pueden u where u.id = p.orden_id))
  ), se_van as (
    select u.id from pueden u join public.ordenes o on o.id = u.id
     where not exists (select 1 from public.pagos p join se_quedan q on q.caja = p.sesion_caja_id where p.orden_id = u.id)
     order by coalesce((select min(s.abierta_en) from public.pagos p join public.sesiones_caja s on s.id = p.sesion_caja_id where p.orden_id = u.id), o.created_at)
     fetch first p_tope rows with ties
  )
  select coalesce(array_agg(x.id), '{}') into v_cuentas from (
    select o.id from public.ordenes o where o.id in (select v.id from se_van v) order by o.id for update) x;

  with idos as (
    delete from public.movimientos_stock m
     where m.organizacion_id = p_org
       and ((m.referencia_tipo = 'orden' and m.referencia_id = any (v_cuentas))
         or m.renglon_id in (select l.id from public.orden_lineas l where l.orden_id = any (v_cuentas))
         or (m.referencia_tipo = 'manual' and m.referencia_id = p_org and coalesce(m.ocurrio_en, m.created_at) < p_antes))
    returning m.almacen_id, m.insumo_id, m.unidad, m.cantidad)
  insert into public.movimientos_stock (organizacion_id, almacen_id, insumo_id, tipo, cantidad, unidad, referencia_tipo, referencia_id, created_at)
    select p_org, i.almacen_id, i.insumo_id, 'ajuste', sum(i.cantidad), i.unidad, 'manual', p_org, p_antes - interval '1 second'
      from idos i group by 2, 3, 6 having sum(i.cantidad) <> 0;

  delete from public.eventos_mesa e where e.organizacion_id = p_org and e.orden_id = any (v_cuentas);
  delete from public.movimientos_cuenta m where m.organizacion_id = p_org and (m.orden_origen_id = any (v_cuentas) or m.orden_destino_id = any (v_cuentas));
  delete from public.autorizaciones_descuento a where a.organizacion_id = p_org and a.orden_id = any (v_cuentas);
  delete from public.pagos p where p.organizacion_id = p_org and p.orden_id = any (v_cuentas);
  delete from public.ordenes o where o.organizacion_id = p_org and o.id = any (v_cuentas);
  delete from public.demostracion_cuentas c
   where c.organizacion_id = p_org and c.sigue is null and not exists (select 1 from public.ordenes o where o.id = c.orden_id);

  -- Las que ya se quedaron sin nada. Lo que se sacó para la propina se fue con sus pagos.
  if v_terminal is not null then
    select coalesce(array_agg(s.id), '{}') into v_cajas from public.sesiones_caja s
     where s.id = any (v_cajas) and s.estado = 'cerrada' and s.cerrada_en < p_antes
       and not exists (select 1 from public.pagos p where p.sesion_caja_id = s.id)
       and not exists (select 1 from public.ordenes o where o.sesion_caja_id = s.id);
    delete from public.resumenes_de_corte r where r.organizacion_id = p_org and r.sesion_caja_id = any (v_cajas);
    delete from public.movimientos_caja m where m.organizacion_id = p_org and m.sesion_caja_id = any (v_cajas);
    delete from public.sesiones_caja s where s.organizacion_id = p_org and s.id = any (v_cajas);
    -- De la cuenta y la caja que se quedan, también se queda lo que se anotó.
    delete from public.auditoria a where a.organizacion_id = p_org and a.terminal_id = v_terminal and a.created_at < p_antes
       and not exists (select 1 from public.ordenes o where o.organizacion_id = p_org and o.id = a.entidad_id)
       and not exists (select 1 from public.sesiones_caja s where s.organizacion_id = p_org and s.id = a.entidad_id);
  end if;
  return cardinality(v_cuentas);
end;
$$;

/*
 * Lo que se anota de vender: con las ventas se va también su renglón en Registros. Los ajustes del negocio se quedan, y también
 * lo de una reserva, una mesa fuera de servicio o un cliente nuevo: eso no se borra, y sin su renglón no se sabría quién lo hizo.
 */
create function public.es_de_la_venta(p_accion text)
returns boolean
language sql immutable set search_path = pg_catalog, pg_temp as $$
  select (split_part(p_accion, '.', 1) in ('mesa', 'orden', 'cuenta', 'para_llevar', 'propinas', 'ventas', 'espera')
          and p_accion not in ('mesa.reservar', 'mesa.mover_reserva', 'mesa.cancelar_reserva', 'mesa.sacar_de_servicio',
                               'mesa.regresar_a_servicio', 'cuenta.cliente_nuevo'))
      or p_accion in ('cocina.mover', 'cocina.regresar', 'cocina.enterado', 'portal.mandar', 'portal.anotar_impresos', 'portal.no_salieron',
                      'caja.abrir', 'caja.cerrar', 'caja.contar', 'caja.corte_completo', 'caja.devolver', 'caja.mover', 'caja.deshacer',
                      'caja.reabrir', 'caja.cambiar_billetes', 'caja.abrir_cajon', 'caja.traer', 'caja.arreglar_terminal',
                      'fidelidad.sumar', 'fidelidad.canjear',
                      'fidelidad.deshacer', 'fidelidad.sumar_a_mano', 'fidelidad.premio_en_cuenta', 'fidelidad.ticket')
$$;

/*
 * Quita lo vendido, lo hecho a mano y lo que se movió solo, y deja lo demás. Es como `dejar_en_ceros`, pero sin respaldo
 * y sin contar cuánto lleva vendiendo: en la demostración se hace seguido. Si alguien anotó desde cuándo vende de verdad se
 * niega, aunque siga marcado. Qué se va y en qué orden lo dice `se_va_en_ceros()`.
 */
create function public.reiniciar_demostracion(p_org uuid, p_ahora timestamptz, p_cuenta bigint, p_corte bigint)
returns void
language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare
  una record;
  v_que text := (select v.cuales from public.se_va_en_ceros() v where v.tabla = 'movimientos_stock')
                || ' or (t.organizacion_id = $1 and t.referencia_tipo = ''manual'' and t.referencia_id = $1)';
begin
  -- Apartada: nadie le quita la marca mientras se borra.
  perform 1 from public.demostracion d where d.organizacion_id = p_org for share;
  if not found then raise exception 'Este negocio no es de demostración' using errcode = 'MP566'; end if;
  if exists (select 1 from public.configuracion c where c.organizacion_id = p_org and c.valores ->> 'operacion_desde' is not null) then
    raise exception 'Este negocio ya vende de verdad' using errcode = 'MP566';
  end if;

  -- En el orden de siempre. Con su cuenta y su caja apartadas, a nada de lo que se va se le puede agregar algo.
  perform 1 from public.sucursales s where s.organizacion_id = p_org order by s.id for update;
  perform 1 from public.ordenes o where o.organizacion_id = p_org order by o.id for update;
  perform 1 from public.mesas m where m.organizacion_id = p_org order by m.id for update;
  perform 1 from public.sesiones_caja c where c.organizacion_id = p_org order by c.id for update;
  perform 1 from public.folios f where f.organizacion_id = p_org order by f.sucursal_id, f.serie for update;

  -- Lo que gastaron las ventas regresa al almacén, y lo que se resurtió solo se quita.
  execute format('update public.existencias e set cantidad = e.cantidad - x.movido, actualizado_en = $2
                    from (select t.almacen_id, t.insumo_id, sum(t.cantidad) as movido from public.movimientos_stock t
                           where %s group by 1, 2) x
                   where e.organizacion_id = $1 and e.almacen_id = x.almacen_id and e.insumo_id = x.insumo_id', v_que) using p_org, p_ahora;
  execute format('delete from public.movimientos_stock t where %s', v_que) using p_org;
  -- Lo que alguien contó o tiró traía adentro lo resurtido: sin eso el almacén podría quedar debiendo. Se deja en cero.
  insert into public.movimientos_stock (organizacion_id, almacen_id, insumo_id, tipo, cantidad, unidad, referencia_tipo, created_at)
    select p_org, e.almacen_id, e.insumo_id, 'ajuste', -e.cantidad, i.unidad_base, 'manual', p_ahora
      from public.existencias e join public.insumos i on i.id = e.insumo_id
     where e.organizacion_id = p_org and e.cantidad < 0;
  update public.existencias e set cantidad = 0, actualizado_en = p_ahora where e.organizacion_id = p_org and e.cantidad < 0;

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

  -- Lo que apunta a una venta y no es una venta. Las tarjetas de los clientes se quedan, en cero.
  update public.fidelidad_lecturas set canje_id = null where organizacion_id = p_org and canje_id is not null;
  delete from public.fidelidad_usados where organizacion_id = p_org;
  delete from public.fidelidad_movimientos where organizacion_id = p_org;
  delete from public.fidelidad_pases where organizacion_id = p_org;
  delete from public.reservas_anticipos where organizacion_id = p_org and orden_id is not null;
  update public.reservas_linea set cuenta_id = null where organizacion_id = p_org and cuenta_id is not null;
  update public.reservas_pagos set corte_id = null where organizacion_id = p_org and corte_id is not null;
  update public.ordenes set union_id = null where organizacion_id = p_org and union_id is not null;
  update public.gastos set sesion_caja_id = null where organizacion_id = p_org and sesion_caja_id is not null;
  update public.pagos_de_papeles set movimiento_caja_id = null, sin_caja = true
   where organizacion_id = p_org and movimiento_caja_id is not null;
  update public.pagos_a_proveedor set sesion_caja_id = null where organizacion_id = p_org and sesion_caja_id is not null;
  update public.movimientos_stock set sesion_caja_id = null where organizacion_id = p_org and sesion_caja_id is not null;

  -- Lo que todavía apunte a algo de esto detiene todo: la base no deja borrar a medias.
  for una in select v.tabla, v.cuales from public.se_va_en_ceros() v where v.tabla <> 'movimientos_stock' order by v.orden loop
    execute format('delete from public.%I t where %s', una.tabla, una.cuales) using p_org;
  end loop;
  delete from public.demostracion_cuentas where organizacion_id = p_org;
  delete from public.auditoria a where a.organizacion_id = p_org and public.es_de_la_venta(a.accion);

  delete from public.folios where organizacion_id = p_org and serie in ('CT', 'D');
  update public.folios set siguiente = case serie when 'A' then p_cuenta else p_corte end
   where organizacion_id = p_org and serie in ('A', 'CC');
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
  foreach tabla in array array['demostracion', 'demostracion_marcha', 'demostracion_cuentas'] loop
    execute format('alter table public.%I enable row level security', tabla);
    execute format('alter table public.%I force row level security', tabla);
    if roles_publicos is not null then
      execute format('revoke all privileges on table public.%I from %s', tabla, roles_publicos);
    end if;
  end loop;
  foreach funcion in array array['unir_demostracion(text, text, bigint)', 'separar_demostracion(text)', 'podar_demostracion(uuid, timestamptz, int)',
                                 'es_de_la_venta(text)', 'reiniciar_demostracion(uuid, timestamptz, bigint, bigint)'] loop
    execute format('revoke execute on function public.%s from public', funcion);
    if roles_publicos is not null then
      execute format('revoke execute on function public.%s from %s', funcion, roles_publicos);
    end if;
  end loop;
  if exists (select 1 from pg_catalog.pg_roles where rolname = 'morphiqpos_app') then
    revoke all privileges on table public.demostracion, public.demostracion_marcha, public.demostracion_cuentas from morphiqpos_app;
    revoke execute on function public.unir_demostracion(text, text, bigint), public.separar_demostracion(text), public.es_de_la_venta(text) from morphiqpos_app;
    -- La marca se lee y nada más: ninguna acción convierte un negocio en uno de demostración.
    grant select on table public.demostracion to morphiqpos_app;
    grant select, insert, update on table public.demostracion_marcha to morphiqpos_app;
    grant select, insert, update, delete on table public.demostracion_cuentas to morphiqpos_app;
    grant execute on function public.podar_demostracion(uuid, timestamptz, int),
                              public.reiniciar_demostracion(uuid, timestamptz, bigint, bigint) to morphiqpos_app;
  end if;
end;
$$;
