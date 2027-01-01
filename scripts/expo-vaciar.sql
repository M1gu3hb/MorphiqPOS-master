-- Vacía el negocio de prueba para volver a llenarlo con scripts/expo.mjs. Lo corre el dueño de la base.
-- Se niega si no existe un negocio que se llame exactamente `prueba-restaurante`, y no toca ningún otro.
-- Se va: ventas, caja, almacén, compras, gastos, clientes, tarjetas, reservas y registros.
-- Se queda: carta, mesas, personas y sus PIN, aparatos, cajas, ajustes, página y programa de cliente frecuente.
-- Es una sola instrucción: o se hace todo, o nada.
do $$
declare
  v_org uuid;
  una record;
  v_tabla text;
begin
  select o.id into v_org from public.organizaciones o where o.slug = 'prueba-restaurante' for update;
  if v_org is null then
    raise exception 'Aquí no hay ningún negocio que se llame prueba-restaurante: no se borró nada.';
  end if;

  -- En el orden de siempre, para no cruzarse con quien esté usándolo.
  perform 1 from public.sucursales s where s.organizacion_id = v_org order by s.id for update;
  perform 1 from public.ordenes o where o.organizacion_id = v_org order by o.id for update;
  perform 1 from public.mesas m where m.organizacion_id = v_org order by m.id for update;
  perform 1 from public.sesiones_caja c where c.organizacion_id = v_org order by c.id for update;

  -- Cada mesa unida vuelve a donde estaba, y todas quedan libres.
  update public.mesas m set posicion_x = u.principal_x_original, posicion_y = u.principal_y_original
    from public.uniones_mesa u
   where u.organizacion_id = v_org and u.cerrada_en is null and m.id = u.mesa_principal_id
     and u.principal_x_original is not null and u.principal_y_original is not null;
  update public.mesas m set posicion_x = j.posicion_x_original, posicion_y = j.posicion_y_original
    from public.union_mesa_miembros j join public.uniones_mesa u on u.id = j.union_id
   where u.organizacion_id = v_org and u.cerrada_en is null and m.id = j.mesa_id
     and j.posicion_x_original is not null and j.posicion_y_original is not null;
  update public.mesas set orden_activa_id = null, estado = 'libre', personas_actuales = 0, ocupada_desde = null,
         empleado_atiende_id = null, unida_a_mesa_id = null, cliente_temporal = null, notas_alergias = null,
         celebracion_especial = false, tipo_celebracion = null
   where organizacion_id = v_org;
  update public.ordenes set union_id = null where organizacion_id = v_org and union_id is not null;

  -- Lo que apunta a algo que se va antes.
  foreach v_tabla in array array['fidelidad_lecturas', 'fidelidad_usados', 'fidelidad_movimientos', 'fidelidad_pases', 'fidelidad_tarjetas',
      'reservas_pagos', 'reservas_avisos_pago', 'reservas_anticipos', 'reservas_ocupa', 'reservas_linea', 'reservas_personas', 'reservas_mesa',
      'pagos_de_papeles', 'pagos_a_proveedor', 'documentos_por_pagar', 'compra_lineas', 'compras', 'gastos', 'gastos_fijos', 'categorias_de_gasto',
      'conteos_de_insumo', 'precios_cambiados', 'consumos_internos', 'movimientos_stock'] loop
    if to_regclass('public.' || v_tabla) is not null then
      execute format('delete from public.%I where organizacion_id = $1', v_tabla) using v_org;
    end if;
  end loop;

  -- Cuentas, pagos y cajas: la misma lista con que el sistema se deja en ceros.
  for una in select v.tabla, v.cuales from public.se_va_en_ceros() v order by v.orden loop
    execute format('delete from public.%I t where %s', una.tabla, una.cuales) using v_org;
  end loop;

  update public.productos set insumo_base_id = null, agotado_hasta = null
   where organizacion_id = v_org and (insumo_base_id is not null or agotado_hasta is not null);
  foreach v_tabla in array array['operaciones', 'existencias', 'receta_preparaciones', 'recetas', 'preparacion_renglones', 'preparaciones',
      'opcion_gasta', 'insumo_presentaciones', 'equivalencias', 'insumos', 'proveedores', 'autorizados_cuenta', 'clientes',
      'telefono_codigos', 'telefono_aparatos', 'folios', 'auditoria', 'comandos_ejecutados', 'respaldos'] loop
    if to_regclass('public.' || v_tabla) is not null then
      execute format('delete from public.%I where organizacion_id = $1', v_tabla) using v_org;
    end if;
  end loop;
end;
$$;
