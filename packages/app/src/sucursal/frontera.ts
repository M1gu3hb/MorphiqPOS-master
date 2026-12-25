import { veConsolidado, type Ambito } from '@morphiqpos/contracts';

/**
 * La frontera por sucursal: que el cajero del norte no pueda cobrar una cuenta del centro mandando su
 * id.
 *
 * Cada acción declara qué campos de su entrada son ids de algo que es de UNA sucursal
 * (`{ ordenId: 'ordenes' }`). Antes de correrla, el envoltorio cambia los que son de otra sucursal por
 * uno que no existe, y la acción contesta lo mismo que a un id al azar: ni siquiera se sabe que existe.
 *
 *   · Quien no ve todo el negocio: siempre, al leer y al escribir. Sin sucursal en su sesión no puede
 *     tocar nada que sea de una.
 *   · Dueño y administrador: leen todo; al ESCRIBIR desde un aparato operan esa sucursal, porque el
 *     dinero entra en esa caja.
 */

interface EnSuColumna {
  readonly columna: string;
  /** La fila sin sucursal es del negocio entero. */
  readonly nulaEsDelNegocio?: true;
}

interface PorSuPadre {
  readonly porPadre: EnSuColumna & { readonly tabla: string };
}

export type Frontera = EnSuColumna | PorSuPadre;

/** Las tablas de restaurante que son de una sucursal y que una acción puede recibir por id. */
export const FRONTERA_DE_TABLAS = {
  ordenes: { columna: 'sucursal_id' },
  orden_lineas: { porPadre: { columna: 'orden_id', tabla: 'ordenes' } },
  sesiones_caja: { columna: 'sucursal_id' },
  terminales: { columna: 'sucursal_id' },
  mesas: { columna: 'sucursal_id' },
  uniones_mesa: { columna: 'sucursal_id' },
  lista_espera: { columna: 'sucursal_id' },
  solicitudes_qr: { porPadre: { columna: 'mesa_id', tabla: 'mesas' } },
  comandas: { columna: 'sucursal_id', nulaEsDelNegocio: true },
  comanda_items: {
    porPadre: { columna: 'comanda_id', tabla: 'comandas', nulaEsDelNegocio: true },
  },
  esquemas_propina: { columna: 'sucursal_id' },
  empleos: { columna: 'sucursal_id', nulaEsDelNegocio: true },
  compras: { columna: 'sucursal_id' },
  compra_lineas: { porPadre: { columna: 'compra_id', tabla: 'compras' } },
  almacenes: { columna: 'sucursal_id' },
  tomas_inventario: { porPadre: { columna: 'almacen_id', tabla: 'almacenes' } },
  ubicaciones: { porPadre: { columna: 'almacen_id', tabla: 'almacenes' } },
  caducidades: { porPadre: { columna: 'almacen_id', tabla: 'almacenes' } },
  presencias_turno: { porPadre: { columna: 'sesion_caja_id', tabla: 'sesiones_caja' } },
  // Un traspaso lo recibe la sucursal del almacén destino: quien lo manda es otra.
  traspasos: { porPadre: { columna: 'almacen_destino', tabla: 'almacenes' } },
} as const satisfies Readonly<Record<string, Frontera>>;

export type TablaDeSucursal = keyof typeof FRONTERA_DE_TABLAS;

/**
 * El camino de cada id dentro de la entrada. `[]` recorre una lista: `lineas[].ordenLineaId`. Un id que
 * puede ser de varias tablas las declara todas.
 */
export type FronteraDelComando = Readonly<
  Record<string, TablaDeSucursal | readonly TablaDeSucursal[]>
>;

/** `partes[].tomas[].lineaId` → `['partes', '[]', 'tomas', '[]', 'lineaId']`. */
export function segmentosDe(camino: string): readonly string[] {
  return camino.split('.').flatMap((parte) => {
    const nombre = parte.replace(/(\[\])+$/, '');
    const listas = (parte.length - nombre.length) / 2;
    return [...(nombre === '' ? [] : [nombre]), ...Array.from({ length: listas }, () => '[]')];
  });
}

/** De qué sucursal tiene que ser lo que se toca, o `null` si no hay frontera. */
export function fronteraDelAmbito(
  ambito: Pick<Ambito, 'rol' | 'sucursalId'>,
  escribe: boolean,
): { readonly sucursalId: string | null } | null {
  if (!veConsolidado(ambito.rol)) return { sucursalId: ambito.sucursalId };
  return escribe && ambito.sucursalId !== null ? { sucursalId: ambito.sucursalId } : null;
}

function idsEn(dato: unknown, segmentos: readonly string[]): string[] {
  const [primero, ...resto] = segmentos;
  if (primero === undefined) return typeof dato === 'string' ? [dato] : [];
  if (primero === '[]') return Array.isArray(dato) ? dato.flatMap((d) => idsEn(d, resto)) : [];
  if (typeof dato !== 'object' || dato === null) return [];
  return idsEn((dato as Record<string, unknown>)[primero], resto);
}

/** `dato` con los ids de `cambios` cambiados. No toca el original. */
function cambiarEn(
  dato: unknown,
  segmentos: readonly string[],
  cambios: ReadonlyMap<string, string>,
): unknown {
  const [primero, ...resto] = segmentos;
  if (primero === undefined) {
    return typeof dato === 'string' ? (cambios.get(dato) ?? dato) : dato;
  }
  if (primero === '[]') {
    return Array.isArray(dato) ? dato.map((d) => cambiarEn(d, resto, cambios)) : dato;
  }
  if (typeof dato !== 'object' || dato === null || !(primero in dato)) return dato;
  const objeto = dato as Record<string, unknown>;
  return { ...objeto, [primero]: cambiarEn(objeto[primero], resto, cambios) };
}

/** La entrada tal como la verá la acción: los ids de otra sucursal, cambiados por uno inexistente. */
export async function dentroDeLaSucursal(
  declaracion: FronteraDelComando,
  entrada: unknown,
  fuera: (tabla: TablaDeSucursal, ids: readonly string[]) => Promise<ReadonlySet<string>>,
  nuevoId: () => string,
): Promise<unknown> {
  const porTabla = new Map<TablaDeSucursal, Set<string>>();
  for (const [camino, tablas] of Object.entries(declaracion)) {
    const ids = idsEn(entrada, segmentosDe(camino));
    for (const tabla of typeof tablas === 'string' ? [tablas] : tablas) {
      porTabla.set(tabla, new Set([...(porTabla.get(tabla) ?? []), ...ids]));
    }
  }

  const cambios = new Map<string, string>();
  for (const [tabla, ids] of porTabla) {
    if (ids.size === 0) continue;
    for (const id of await fuera(tabla, [...ids])) {
      if (!cambios.has(id)) cambios.set(id, nuevoId());
    }
  }
  if (cambios.size === 0) return entrada;
  return Object.keys(declaracion).reduce(
    (dato, camino) => cambiarEn(dato, segmentosDe(camino), cambios),
    entrada,
  );
}
