import type { EnlacePublico } from '@morphiqpos/contracts';
import { repoExpo, repoFidelidad, repoPublico, repoReservasEnLinea } from '@morphiqpos/data';

import { agregarCaja, cambiarCaja, fijarFondo, verCajasDelNegocio } from '../../caja/cajas-del-negocio.ts';
import { guardarCategoriaDeGasto, guardarGastoFijo } from '../../compras/gastos.ts';
import { guardarPrograma } from '../../fidelidad/programa.ts';
import { guardarNegocio } from '../../negocio/datos.ts';
import { guardarHorario } from '../../negocio/horario.ts';
import { ponerNombre } from '../../personas/cambiar.ts';
import { ponerEnlace } from '../../publico/enlace.ts';
import type { Calendario } from './calendario.ts';
import { CAJAS, CATEGORIAS_DE_GASTO, EQUIPO, GASTOS_QUE_SE_REPITEN, HORARIO, NEGOCIO, PROGRAMA } from './negocio-inventado.ts';
import { NoSalio, type Como, type Persona, type Taller } from './taller.ts';

/** El negocio: cómo se llama, a qué hora abre, sus dos cajas, lo que paga cada mes y su tarjeta de cliente frecuente. */

/** La dirección de su página, si no tiene una. No se abre: eso lo decide el servidor. */
const ENLACE = 'tepalcate';

export const pasosDeLaCasa = 3 + 4 + CATEGORIAS_DE_GASTO.length + GASTOS_QUE_SE_REPITEN.length + 1;

export async function ponerLaCasa(taller: Taller, calendario: Calendario, avisa: (texto: string) => void): Promise<void> {
  const { negocio } = taller;
  const { duena, gerente } = negocio.equipo;
  const donde = { organizacionId: negocio.id, sucursalId: negocio.sucursalId };
  const como = { quien: duena, en: calendario.a(calendario.inicio, '10:00') };

  await nombrarAlEquipo(taller, como, avisa);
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

/** A quién se le pondría otro nombre: sólo a quien sigue como lo dejó la instalación, con su mismo puesto. */
export const porNombrar = (equipo: readonly Persona[]) =>
  EQUIPO.flatMap((uno) => {
    const suyo = equipo.find(({ nombre, rol }) => nombre === uno.era && rol === uno.rol);
    return suyo === undefined ? [] : [{ ...uno, empleoId: suyo.empleoId }];
  });

/** Sólo el nombre, con la misma acción que la pantalla de Personas. Si el motor no deja, esa persona se queda como está. */
async function nombrarAlEquipo(taller: Taller, como: Como, avisa: (texto: string) => void): Promise<void> {
  const { id, sucursalId } = taller.negocio;
  const equipo = await taller.lee((tx) => repoExpo.equipo(tx, id, sucursalId, new Date()));
  for (const { era, nombre, empleoId } of porNombrar(equipo)) {
    try {
      await taller.hace(`nombre:${empleoId}`, ponerNombre, { persona: empleoId, nombre }, como);
      avisa(`«${era}» ahora es ${nombre}`);
    } catch (error) {
      if (!(error instanceof NoSalio && error.esRegla)) throw error;
      avisa(`«${era}» se queda con ese nombre: ${error.message}`);
    }
  }
}

async function ponerLasCajas(taller: Taller, como: Como): Promise<void> {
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

