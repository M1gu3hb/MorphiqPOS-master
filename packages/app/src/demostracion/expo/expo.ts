import { conTransaccion, repoExpo } from '@morphiqpos/data';
import { aMinutos, entreDias, instanteDe, sumaDias } from '@morphiqpos/domain/reservas';

import type { Entorno } from '../../entorno.ts';
import { losDias, calendarioPara, DIAS_DE_HISTORIA, type Calendario } from './calendario.ts';
import { pasosDeLaCasa, ponerLaCasa, porNombrar } from './casa.ts';
import { llenarLaDespensa, pasosDeLaDespensa } from './despensa.ts';
import { apartarMesas, darDeAltaClientes, pasosDeLaGente } from './gente.ts';
import { RESERVAS } from './negocio-inventado.ts';
import { haySuPlan, suPlan } from './plan-guardado.ts';
import { comoQuedo, cuantoVaHoy } from './revision.ts';
import { vivirLasSemanas } from './semanas.ts';
import { abrirNegocio, abrirTaller, aparatosDe, PREFIJO, type Taller } from './taller.ts';
import { comoSeDice, SE_DETIENE, type ComoVa } from './todo-el-dia.ts';
import { leerSalon, planear } from './ventas.ts';

/**
 * Deja el negocio de prueba como si llevara tres semanas abierto. Cada cosa se hace con las acciones del motor, a nombre de
 * alguien de su equipo y con la hora en que habría pasado; sólo las ventas se escriben de una vez por día, ya terminadas.
 *
 * Correrlo otra vez sigue donde iba: lo que ya quedó no se repite, y lo que falta hasta este momento se pone al día. Si la expo es
 * otro día, hay tres semanas desde hoy, y las que falten se ponen al acercarse.
 */

export interface PorLlenar {
  readonly entorno: Entorno;
  readonly ahora: Date;
  /** El día de la expo, `AAAA-MM-DD`. Nulo: el que ya se había dicho o, la primera vez, hoy. */
  readonly para: string | null;
  /** Sólo dice qué haría. */
  readonly ensayo: boolean;
  /** Cuántos días de ventas hay antes. Las pruebas piden menos. */
  readonly dias?: number;
  readonly avisa: (texto: string) => void;
}

/** Algo que hay que arreglar antes de llenarlo. Su mensaje es para quien corre el guion. */
export class NoSeLlena extends Error {
  constructor(mensaje: string) {
    super(mensaje);
    this.name = 'NoSeLlena';
  }
}

interface Empezo {
  readonly para: string;
  readonly desde: string;
}
const EMPEZO = 'empieza';
/** Con la base lejos, una parte tarda minutos: cada cuánto se dice que no se paró. */
const SIGO_AQUI_MS = 20_000;
/** Una fecha más lejos que esto es un error de dedo. */
const MUY_LEJOS = 60;

/** Una vuelta del día de la expo, para repetirla mientras dura la visita. Nula: ya no toca, porque sigue el corte. */
export async function darUnaVuelta(por: Omit<PorLlenar, 'ensayo'>): Promise<ComoVa | null> {
  const { id, ajustes } = await abrirNegocio(por.entorno.organizacion, por.ahora);
  const { hoy, zona } = ajustes;
  const empezo = (await conTransaccion((tx) => repoExpo.hechos(tx, id, PREFIJO))).get(PREFIJO + EMPEZO) as Empezo | undefined;
  const elDia = empezo?.para ?? por.para ?? hoy;
  if (hoy !== elDia) throw new NoSeLlena(`--todo-el-dia es para el día de la expo, el ${elDia}, y hoy es ${hoy}.`);
  return por.ahora >= instanteDe({ dia: hoy, min: aMinutos(SE_DETIENE) }, zona) ? null : llenar({ ...por, ensayo: false });
}

export async function llenar({ entorno, ahora, para, ensayo, dias = DIAS_DE_HISTORIA, avisa }: PorLlenar): Promise<ComoVa> {
  const negocio = await abrirNegocio(entorno.organizacion, ahora);
  const { hoy, zona } = negocio.ajustes;
  const ya = await conTransaccion((tx) => repoExpo.hechos(tx, negocio.id, PREFIJO));
  const empezo = ya.get(PREFIJO + EMPEZO) as Empezo | undefined;
  if (empezo !== undefined && para !== null && para !== empezo.para) {
    throw new NoSeLlena(`Ya se llenó para el ${empezo.para}. Para cambiarlo al ${para} hay que vaciarlo primero (--de-nuevo).`);
  }
  const elDia = empezo?.para ?? para ?? hoy;
  if (entreDias(hoy, elDia) > MUY_LEJOS) throw new NoSeLlena(`Falta mucho para el ${elDia}. ¿Está bien el año?`);
  const calendario = calendarioPara(elDia, zona, empezo?.desde ?? sumaDias(elDia < hoy ? elDia : hoy, -dias));
  avisa(`${negocio.nombre} · sucursal ${negocio.sucursal} · hoy es ${hoy} · día de la expo: ${calendario.para}`);

  if (empezo === undefined) await exigirVacio(negocio.id);
  else avisa(`Ya se había empezado: van ${String(ya.size)} pasos. Sigue donde iba.`);

  if (ensayo) {
    // Sin aparato todavía: al ensayar no se da de alta nada.
    const taller = await abrirTaller({ ...negocio, aparatos: { principal: '', barra: '' } }, entorno.pimienta);
    await contarLoQueHaria(taller, { calendario, ahora, hoy, avisa });
    return { va: null, falta: [] };
  }

  const taller = await abrirTaller({ ...negocio, aparatos: await aparatosDe(negocio) }, entorno.pimienta);
  await taller.apunta<Empezo>(EMPEZO, { para: calendario.para, desde: calendario.desde });
  const parte = async (titulo: string, hacer: () => Promise<void>) => {
    const [antes, empezoA] = [taller.cuantos(), performance.now()];
    avisa(`▸ ${titulo}`);
    const van = setInterval(() => avisa(`  … van ${String(taller.cuantos() - antes)} pasos`), SIGO_AQUI_MS);
    try {
      await hacer();
    } finally {
      clearInterval(van);
    }
    avisa(`  ${String(taller.cuantos() - antes)} pasos, ${((performance.now() - empezoA) / 1000).toFixed(1)} s`);
  };
  await parte('El negocio, sus cajas, sus gastos fijos y su tarjeta', () => ponerLaCasa(taller, calendario, (texto) => avisa(`  ${texto}`)));
  await parte('El almacén y las recetas', () => llenarLaDespensa(taller, calendario));
  await parte('Los clientes', () => darDeAltaClientes(taller, calendario));
  const sinApartar: string[] = [];
  await parte('Las reservas de hoy y mañana', async () => {
    const { puestas, fallaron } = await apartarMesas(taller, calendario, entorno, ahora);
    avisa(`  ${String(puestas)} nuevas`);
    sinApartar.push(...fallaron.map((una) => `No se pudo: ${una}`));
    for (const una of sinApartar) avisa(`  ${una}`);
  });
  const sinHacer: string[] = [];
  const noSeHizo = (texto: string) => {
    sinHacer.push(`NO SE HIZO · ${texto}`);
    avisa(`  NO SE HIZO · ${texto}`);
  };
  await parte('Las semanas de ventas', () => vivirLasSemanas({ taller, calendario, ahora, hoy, avisa: (texto) => avisa(`  ${texto}`), noSeHizo }));
  avisa(sinHacer.length === 0 ? 'Cosas que no se hicieron: 0.' : `OJO. Cosas que no se hicieron: ${String(sinHacer.length)}. Lo demás siguió; arriba dice cuáles y por qué.`);
  const va = await cuantoVaHoy(taller, ahora);
  if (va !== null) avisa(comoSeDice(va));
  avisa(
    hoy < calendario.para
      ? `Listo por hoy. Córrelo otra vez la mañana del ${calendario.para}, antes de empezar.`
      : 'Listo. Las ventas llegan hasta este momento. Para que lo de hoy siga arriba de ayer hay que ponerlo al día cada minuto: eso hace --todo-el-dia.',
  );
  const { dice, bien } = await comoQuedo(taller, calendario, ahora);
  avisa(dice);
  return { va, falta: [...sinApartar, ...sinHacer, ...(bien ? [] : [dice])] };
}

/** Lo que ya tuviera no es de este guion: no se le encima nada. */
async function exigirVacio(negocioId: string): Promise<void> {
  const tiene = Object.entries(await conTransaccion((tx) => repoExpo.loQueHay(tx, negocioId))).filter(([, cuantos]) => cuantos > 0);
  if (tiene.length === 0) return;
  const lista = tiene.map(([que, cuantos]) => `${que}: ${String(cuantos)}`).join(', ');
  throw new NoSeLlena(`El negocio de prueba ya tiene cosas que no puso este guion (${lista}). Hay que vaciarlo primero (--de-nuevo).`);
}

interface Ensayo {
  readonly calendario: Calendario;
  readonly ahora: Date;
  readonly hoy: string;
  readonly avisa: (texto: string) => void;
}

const CON_RECIBO = new Intl.NumberFormat('es-MX', { style: 'currency', currency: 'MXN', maximumFractionDigits: 0 });

async function contarLoQueHaria(taller: Taller, { calendario, ahora, hoy, avisa }: Ensayo): Promise<void> {
  const falta = (cuantos: number, que: string) => avisa(`  ${String(cuantos).padStart(4)} ${que}`);
  avisa('ENSAYO: no se escribió nada. Esto haría, si no lo ha hecho ya:');
  const { id, sucursalId } = taller.negocio;
  const nombres = porNombrar(await taller.lee((tx) => repoExpo.equipo(tx, id, sucursalId, ahora)));
  falta(nombres.length, `nombres del equipo, sin tocar puesto, PIN ni sucursal: ${nombres.map(({ era, nombre }) => `«${era}» será ${nombre}`).join(', ') || 'ya todos tienen el suyo'}`);
  falta(pasosDeLaCasa, 'del negocio: nombre, dirección, horario, dos cajas, categorías y gastos fijos, y la tarjeta encendida');
  falta(pasosDeLaDespensa, 'del almacén: proveedores, insumos, preparaciones, recetas y extras');
  falta(pasosDeLaGente, 'de los clientes y sus tarjetas');
  falta(RESERVAS.length, 'reservas para el día de la expo y el siguiente');
  const salon = await leerSalon(taller, ahora);
  let [cuentas, pesos] = [0, 0];
  for (const dia of losDias(calendario.desde, hoy)) {
    const todas = haySuPlan(taller, dia) ? suPlan(taller, dia) : planear(taller.negocio.id, calendario, salon, dia);
    const suyas = todas.filter((una) => una.dia.terminaEn <= ahora);
    const precio = new Map([...salon.carta.orden, ...salon.carta.llevar].map(({ id, precioCentavos }) => [id, Number(precioCentavos)]));
    const vende = suyas.reduce(
      (suma, { dia: { plan } }) => suma + plan.rondas.flat().reduce((van, uno) => van + (precio.get(uno.productoId) ?? 0) * uno.cantidad, 0),
      0,
    );
    avisa(`  ${dia}: ${String(suyas.length)} cuentas, cerca de ${CON_RECIBO.format(vende / 100)}`);
    cuentas += suyas.length;
    pesos += vende / 100;
  }
  avisa(`  En total ${String(cuentas)} cuentas, cerca de ${CON_RECIBO.format(pesos)}, con sus compras, gastos, mermas, conteos, propinas y cortes.`);
}
