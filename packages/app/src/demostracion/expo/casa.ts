import type { EnlacePublico } from '@morphiqpos/contracts';
import { repoFidelidad, repoPublico, repoReservasEnLinea } from '@morphiqpos/data';

import { agregarCaja, cambiarCaja, fijarFondo, verCajasDelNegocio } from '../../caja/cajas-del-negocio.ts';
import { guardarCategoriaDeGasto, guardarGastoFijo } from '../../compras/gastos.ts';
import { guardarPrograma } from '../../fidelidad/programa.ts';
import { guardarNegocio } from '../../negocio/datos.ts';
import { guardarHorario } from '../../negocio/horario.ts';
import { ponerEnlace } from '../../publico/enlace.ts';
import type { Calendario } from './calendario.ts';
import { CAJAS, CATEGORIAS_DE_GASTO, GASTOS_QUE_SE_REPITEN, HORARIO, NEGOCIO, PROGRAMA } from './negocio-inventado.ts';
import type { Taller } from './taller.ts';

/** El negocio: cómo se llama, a qué hora abre, sus dos cajas, lo que paga cada mes y su tarjeta de cliente frecuente. */

/** La dirección de su página, si no tiene una. No se abre: eso lo decide el servidor. */
const ENLACE = 'tepalcate';

export const pasosDeLaCasa = 3 + 4 + CATEGORIAS_DE_GASTO.length + GASTOS_QUE_SE_REPITEN.length + 1;

export async function ponerLaCasa(taller: Taller, calendario: Calendario): Promise<void> {
  const { negocio } = taller;
  const { duena, gerente } = negocio.equipo;
  const donde = { organizacionId: negocio.id, sucursalId: negocio.sucursalId };
  const como = { quien: duena, en: calendario.a(calendario.inicio, '10:00') };

  await taller.hace('negocio', guardarNegocio, NEGOCIO, como);
  const reservas = await taller.lee((tx) => repoReservasEnLinea.leerAjustes(tx, donde));
  await taller.hace('horario', guardarHorario, { semana: HORARIO, cerrados: [], version: reservas?.version ?? 0 }, como);
  if ((await taller.lee((tx) => repoPublico.leerEnlace(tx, negocio.id, negocio.sucursalId))) === null) {
    await taller.hace<typeof ponerEnlace.entrada, EnlacePublico>('enlace', ponerEnlace, { enlace: ENLACE }, como);
  }

  await ponerLasCajas(taller, como);

  const categorias = new Map<string, string>();
  for (const nombre of CATEGORIAS_DE_GASTO) {
    const { id } = await taller.hace(`categoria:${nombre}`, guardarCategoriaDeGasto, { id: null, nombre }, como);
    categorias.set(nombre, id);
  }
  for (const { clave, concepto, categoria, centavos, cada } of GASTOS_QUE_SE_REPITEN) {
    const entrada = { id: null, concepto, categoriaId: categorias.get(categoria) ?? null, ultimoCentavos: centavos, cada };
    await taller.hace(`fijo:${clave}`, guardarGastoFijo, entrada, { ...como, quien: gerente });
  }

  const programa = await taller.lee((tx) => repoFidelidad.leerPrograma(tx, negocio.id));
  await taller.hace('programa', guardarPrograma, { programa: PROGRAMA, version: programa?.version ?? 0 }, como);
}

async function ponerLasCajas(taller: Taller, como: Parameters<Taller['ve']>[2]): Promise<void> {
  const { principal, barra } = CAJAS;
  await taller.hace('fondo', fijarFondo, { fondoFijoCentavos: principal.fondoCentavos }, como);
  const { cajas, quitadas } = await taller.ve(verCajasDelNegocio, {}, como);
  if (!cajas.some(({ lugar }) => lugar === barra.lugar)) {
    // Si ya la hubo y se quitó, vuelve con su nombre y sus cortes.
    const vuelve = quitadas.some(({ lugar }) => lugar === barra.lugar);
    await taller.hace('caja:agregar', agregarCaja, vuelve ? { lugar: barra.lugar } : { nombre: barra.nombre }, como);
  }
  for (const { lugar, nombre, fondoCentavos } of [principal, barra]) {
    await taller.hace(`caja:${String(lugar)}`, cambiarCaja, { lugar, nombre, fondoFijoCentavos: fondoCentavos }, como);
  }
}

