import type { InsumoEnInventario, InventarioEnPantalla, PorComprar } from '@morphiqpos/contracts';
import { repoConteos, repoInventario, repoRecetas } from '@morphiqpos/data';
import {
  alcanzaPara,
  cuantasComprar,
  diasQueAlcanza,
  minimoDe,
  nivelDe,
  valorDe,
  veces,
  type Cantidad,
} from '@morphiqpos/domain/inventario';
import { z } from 'zod';

import { leerAjustes, type Ajustes } from '../ajustes.ts';
import { definirComando } from '../definicion.ts';
import { aNumero } from '../entradas.ts';
import type { Contexto } from '../mesas/apartar.ts';
import { sucursalDe } from '../mesas/donde.ts';
import { leerAlmacen, quienesLoUsan, type Almacen } from './libro.ts';
import { masDias, pasaEn, ritmoDe } from './ritmo.ts';
import { DEL_ALMACEN } from './roles.ts';

const LOS_QUE_SE_DICEN = 3;
const MILISEGUNDOS_POR_DIA = 86_400_000;
/** Sin presentación, se pide por kilo, por litro o por pieza. */
export const SIN_PRESENTACION: Readonly<Record<string, Cantidad>> = { g: '1000', ml: '1000', pieza: '1' };

type Uno = Almacen['insumos'][number];

/** Los insumos como se enseñan. Con `solo`, ése nada más. */
export async function insumosEnPantalla(
  { tx, ambito, ahora }: Contexto,
  almacen: Almacen,
  { hoy }: Ajustes,
  solo: string | null = null,
): Promise<readonly InsumoEnInventario[]> {
  const { organizacionId } = ambito;
  const sucursalId = sucursalDe(ambito);
  const llenos = await repoInventario.loMasLleno(tx, organizacionId, sucursalId, ahora);
  const contados = await repoConteos.ultimosConteos(tx, organizacionId, sucursalId);
  const usan = quienesLoUsan(almacen.libro);
  const alcances = new Map(
    Object.keys(almacen.libro.recetas).map((id) => [id, alcanzaPara(almacen.libro, id)?.platillos ?? null]),
  );
  const nombres = new Map(
    (await repoRecetas.platillosDe(tx, organizacionId)).map((uno) => [uno.id, uno.nombre]),
  );

  const enPantalla = (uno: Uno): InsumoEnInventario => {
    const gasto = almacen.gastoDe(uno.id);
    const ritmo = ritmoDe(gasto, pasaEn(uno.proveedor?.pasa, hoy, 1));
    const valor = uno.existencia === null ? null : valorDe(uno.costo, uno.existencia);
    return {
      ...almacen.corto(uno),
      categoria: uno.categoria,
      lugar: uno.lugar && { id: uno.lugar.id, nombre: uno.lugar.nombre },
      minimo:
        uno.existencia === null || (uno.minimo === null && gasto === null)
          ? null
          : { cantidad: minimoDe(uno, ritmo), puesto: uno.minimo === null ? 'solo' : 'a_mano' },
      lleno: llenos.get(uno.id) ?? '0',
      gastoDiario: gasto,
      diasQueAlcanza: diasQueAlcanza(uno, ritmo),
      // Lo que está en negativo no resta: falta contarlo.
      valorCentavos: valor === null ? null : Math.max(0, aNumero(valor)),
      loUsan: (usan.get(uno.id) ?? [])
        .flatMap((platilloId) => {
          const nombre = nombres.get(platilloId);
          const alcanza = alcances.get(platilloId) ?? null;
          return nombre === undefined || alcanza === null ? [] : [{ platilloId, nombre, alcanzaPara: alcanza }];
        })
        .toSorted((a, b) => a.alcanzaPara - b.alcanzaPara || a.nombre.localeCompare(b.nombre, 'es'))
        .slice(0, LOS_QUE_SE_DICEN),
      proveedor: uno.proveedor && { id: uno.proveedor.id, nombre: uno.proveedor.nombre },
      presentaciones: uno.presentaciones,
      gratis: uno.gratis,
      contadoEn: contados.get(uno.id)?.en.toISOString() ?? null,
      version: uno.version,
    };
  };
  return almacen.insumos.filter((uno) => (solo === null ? uno.activo : uno.id === solo)).map(enPantalla);
}

/** Lo que falta, hecho nota por proveedor y en presentaciones enteras. El que pasa antes, primero. */
export function porComprar(almacen: Almacen, { hoy }: Ajustes, ahora: Date): readonly PorComprar[] {
  type Renglon = PorComprar['renglones'][number];
  const notas = new Map<string | null, { viene: number; de: Uno['proveedor']; renglones: Renglon[] }>();
  for (const uno of almacen.insumos.filter(({ activo }) => activo)) {
    const pasa = uno.proveedor?.pasa;
    const gasto = almacen.gastoDe(uno.id);
    const alSiguiente = ritmoDe(gasto, pasaEn(pasa, hoy, 1));
    const nivel = nivelDe(uno, alSiguiente);
    if (nivel !== 'poco' && nivel !== 'nada') continue;
    const viene = pasaEn(pasa, hoy);
    const presentacion = uno.presentaciones[0] ?? null;
    const trae = presentacion?.trae ?? SIN_PRESENTACION[uno.unidad] ?? '1';
    // Hasta la vez que sigue después de que venga. De lo que ya no hay, al menos una: si no se gastó fue
    // porque no había.
    const enteras = Math.max(
      cuantasComprar(uno, ritmoDe(gasto, pasaEn(pasa, hoy, viene + 1)), trae),
      nivel === 'nada' ? 1 : 0,
    );
    if (enteras === 0) continue;
    const dias = diasQueAlcanza(uno, alSiguiente);
    const lleva = veces(trae, String(enteras));
    const costo = valorDe(uno.costo, lleva);
    const clave = uno.proveedor?.id ?? null;
    const nota = notas.get(clave) ?? { viene, de: uno.proveedor, renglones: [] };
    nota.renglones.push({
      insumoId: uno.id,
      nombre: uno.nombre,
      presentacion,
      cuantas: presentacion === null ? lleva : String(enteras),
      costoCentavos: costo === null ? null : aNumero(costo),
      porque:
        nivel === 'nada'
          ? { tipo: 'no_hay' }
          : dias === null || dias > alSiguiente.diasParaComprar
            ? { tipo: 'bajo_minimo' }
            : { tipo: 'se_acaba', el: new Date(ahora.getTime() + dias * MILISEGUNDOS_POR_DIA).toISOString() },
    });
    notas.set(clave, nota);
  }
  const suma = (renglones: readonly Renglon[]) =>
    renglones.reduce((total, uno) => total + (uno.costoCentavos ?? 0), 0);
  return [...notas.values()]
    .toSorted((a, b) => a.viene - b.viene || suma(b.renglones) - suma(a.renglones))
    .map(({ viene, de, renglones }) => ({
      proveedor: de && {
        id: de.id,
        nombre: de.nombre,
        vieneEl: de.pasa.length === 0 ? null : masDias(hoy, viene),
      },
      renglones,
      totalCentavos: renglones.every((uno) => uno.costoCentavos === null) ? null : suma(renglones),
    }));
}

/** Primero lo que ya no hay, luego lo que se acaba antes; al final, lo que no lleva cuenta. */
function loQueUrge(a: InsumoEnInventario, b: InsumoEnInventario): number {
  const turno = (uno: InsumoEnInventario) =>
    uno.nivel === 'nada' ? 0 : uno.nivel === 'sin_cuenta' ? 3 : uno.diasQueAlcanza === null ? 2 : 1;
  return (
    turno(a) - turno(b) ||
    (a.diasQueAlcanza ?? 0) - (b.diasQueAlcanza ?? 0) ||
    a.nombre.localeCompare(b.nombre, 'es')
  );
}

/** Lo que hay, lo que vale y lo que falta comprar. */
export const verInventario = definirComando({
  nombre: 'inventario.ver',
  entidad: 'insumo',
  escribe: false,
  roles: DEL_ALMACEN,
  modulo: 'inventario',
  entrada: z.object({}),
  ejecutar: async (ctx: Contexto): Promise<InventarioEnPantalla> => {
    const { tx, ambito, ahora } = ctx;
    const ajustes = await leerAjustes(tx, ambito.organizacionId, ahora);
    const almacen = await leerAlmacen(tx, ambito.organizacionId, sucursalDe(ambito), ajustes);
    const insumos = await insumosEnPantalla(ctx, almacen, ajustes);
    const conCuenta = insumos.filter((uno) => uno.existencia !== null);
    return {
      ahora: ahora.toISOString(),
      valorCentavos: conCuenta.reduce((total, uno) => total + (uno.valorCentavos ?? 0), 0),
      sinCosto: conCuenta.filter((uno) => uno.costo === null).length,
      insumos: insumos.toSorted(loQueUrge),
      porComprar: porComprar(almacen, ajustes, ahora),
    };
  },
});
