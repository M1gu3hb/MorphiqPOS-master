import type { Transaccion } from '@morphiqpos/data';

/** La carta de un negocio nuevo: estaciones de cocina, categorías, platillos y sus opciones. */

export interface CartaNueva {
  readonly estaciones: readonly {
    readonly nombre: string;
    readonly color: string;
    /** Recibe lo que no tiene estación propia. Una por negocio. */
    readonly esGeneral?: true;
  }[];
  readonly grupos: readonly {
    readonly nombre: string;
    /** `unica`: se elige una y es obligatoria. `multiple`: las que se quieran. */
    readonly tipo: 'unica' | 'multiple';
    readonly opciones: readonly { readonly nombre: string; readonly precioCentavos?: number }[];
  }[];
  readonly categorias: readonly {
    readonly nombre: string;
    /** Nula: la general. */
    readonly estacion: string | null;
    readonly area: 'cocina' | 'barra' | 'ninguno';
    readonly platillos: readonly {
      readonly nombre: string;
      readonly nota?: string;
      readonly precioCentavos: number;
      readonly costoCentavos?: number;
      readonly grupos?: readonly string[];
    }[];
  }[];
}

export interface CartaCreada {
  /** Por nombre. */
  readonly platillos: ReadonlyMap<string, string>;
  /** Por «grupo · opción». */
  readonly opciones: ReadonlyMap<string, { readonly grupoId: string; readonly opcionId: string }>;
}

const deLaLista = (mapa: ReadonlyMap<string, string>, nombre: string): string => {
  const id = mapa.get(nombre);
  if (id === undefined) throw new Error(`La carta nombra «${nombre}» y no lo define.`);
  return id;
};

export async function crearCarta(
  tx: Transaccion,
  organizacionId: string,
  carta: CartaNueva,
): Promise<CartaCreada> {
  const organizacion_id = organizacionId;
  const estaciones = new Map<string, string>();
  for (const [orden, { nombre, color, esGeneral }] of carta.estaciones.entries()) {
    const { id } = await tx
      .insertInto('estaciones_preparacion')
      .values({ organizacion_id, nombre, color, orden, es_general: esGeneral === true })
      .returning('id')
      .executeTakeFirstOrThrow();
    estaciones.set(nombre, id);
  }

  const grupos = new Map<string, string>();
  const opciones = new Map<string, { grupoId: string; opcionId: string }>();
  for (const grupo of carta.grupos) {
    const { id: grupoId } = await tx
      .insertInto('modificadores')
      .values({
        organizacion_id,
        nombre: grupo.nombre,
        tipo: grupo.tipo,
        obligatorio: grupo.tipo === 'unica',
      })
      .returning('id')
      .executeTakeFirstOrThrow();
    grupos.set(grupo.nombre, grupoId);
    for (const [orden, { nombre, precioCentavos = 0 }] of grupo.opciones.entries()) {
      const { id: opcionId } = await tx
        .insertInto('modificador_opciones')
        .values({
          modificador_id: grupoId,
          nombre,
          orden,
          precio_extra_centavos: BigInt(precioCentavos),
        })
        .returning('id')
        .executeTakeFirstOrThrow();
      opciones.set(`${grupo.nombre} · ${nombre}`, { grupoId, opcionId });
    }
  }

  const platillos = new Map<string, string>();
  for (const [orden, categoria] of carta.categorias.entries()) {
    const { id: categoria_id } = await tx
      .insertInto('categorias')
      .values({
        organizacion_id,
        nombre: categoria.nombre,
        orden,
        estacion_preparacion_id:
          categoria.estacion === null ? null : deLaLista(estaciones, categoria.estacion),
      })
      .returning('id')
      .executeTakeFirstOrThrow();
    for (const [lugar, platillo] of categoria.platillos.entries()) {
      const { id: producto_id } = await tx
        .insertInto('productos')
        .values({
          organizacion_id,
          categoria_id,
          nombre: platillo.nombre,
          descripcion: platillo.nota ?? null,
          precio_venta_centavos: BigInt(platillo.precioCentavos),
          costo_unitario_centavos: BigInt(platillo.costoCentavos ?? 0),
          area_preparacion: categoria.area,
          estrategia_consumo: 'ninguno',
          orden_en_categoria: lugar,
        })
        .returning('id')
        .executeTakeFirstOrThrow();
      platillos.set(platillo.nombre, producto_id);
      const suyos = platillo.grupos ?? [];
      if (suyos.length === 0) continue;
      await tx
        .insertInto('producto_modificadores')
        .values(
          suyos.map((nombre, i) => ({
            organizacion_id,
            producto_id,
            modificador_id: deLaLista(grupos, nombre),
            orden: i,
          })),
        )
        .execute();
    }
  }
  return { platillos, opciones };
}
